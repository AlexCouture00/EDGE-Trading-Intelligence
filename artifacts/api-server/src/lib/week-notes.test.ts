import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import express from "express";
import { ZodError } from "zod";
import { and, eq } from "drizzle-orm";
import { db, weekNotes, pool } from "@workspace/db";
import { ListWeekNotesResponse, SaveWeekNoteResponse } from "@workspace/api-zod";
import weekNotesRouter from "../routes/edge-week-notes";
import { AuthFailure, privateSessionMiddleware } from "./private-auth";

test("weekly reviews persist, validate weeks and ratings, and isolate every owner operation", async (t) => {
  const ownerA = `week-notes-test-${randomUUID()}`, ownerB = `week-notes-test-${randomUUID()}`;
  const app = express();
  app.use(express.json());
  // Test-only identities. Production uses the Supabase verifier and its exact owner allowlist.
  app.use(privateSessionMiddleware(async (authorization) => {
    if (authorization === "Bearer owner-a") return { id: ownerA };
    if (authorization === "Bearer owner-b") return { id: ownerB };
    throw new AuthFailure(401, "Unauthorized");
  }));
  app.use(weekNotesRouter);
  app.use((err: Error & { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(err instanceof ZodError ? 400 : err.status ?? 500).json({ error: err.message });
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const request = (path: string, method = "GET", data?: unknown, token = "owner-a") =>
    fetch(`http://127.0.0.1:${address.port}${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    });
  const mine = () => db.select().from(weekNotes).where(eq(weekNotes.ownerId, ownerA));
  // 2026-11-29 is a Sunday.
  const range = "/week-notes?from=2026-11-01&to=2026-12-31";
  const path = "/week-notes/2026-11-29";
  const good = { learned: "Size down after two losses.\nWait for the London close.", didWell: "Followed my plan on every entry.", rating: 8 };
  try {
    await t.test("all operations require authentication", async () => {
      assert.equal((await request(range, "GET", undefined, "")).status, 401);
      assert.equal((await request(path, "PUT", good, "")).status, 401);
      assert.equal((await request(path, "DELETE", undefined, "")).status, 401);
      assert.equal((await mine()).length, 0);
    });
    await t.test("save a review with a score; reload preserves week, multiline text and rating", async () => {
      const saved = await request(path, "PUT", good);
      assert.equal(saved.status, 200, await saved.clone().text());
      const raw = await saved.json();
      const row = SaveWeekNoteResponse.parse(raw);
      assert.equal(row.weekStart, "2026-11-29");
      assert.equal(row.learned, good.learned);
      assert.equal(row.didWell, good.didWell);
      assert.equal(row.rating, 8);
      assert.equal("ownerId" in (raw as object), false);
      assert.deepEqual(ListWeekNotesResponse.parse(await (await request(range)).json()), [row]);
    });
    await t.test("same week is unique per owner; edits replace, and a rating can be cleared or saved alone", async () => {
      const edited = await request(path, "PUT", { ...good, didWell: "", rating: null });
      assert.equal(edited.status, 200);
      const row = SaveWeekNoteResponse.parse(await edited.json());
      assert.equal(row.didWell, ""); assert.equal(row.rating, null);
      const scoreOnly = await request(path, "PUT", { learned: "", didWell: "", rating: 10 });
      assert.equal(scoreOnly.status, 200);
      const rows = await mine();
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.rating, 10);
    });
    await t.test("other owner cannot read, change or remove the first owner's review", async () => {
      assert.deepEqual(await (await request(range, "GET", undefined, "owner-b")).json(), []);
      const before = await mine();
      // A forged owner field is rejected, never used to determine ownership.
      assert.equal((await request(path, "PUT", { ...good, ownerId: ownerA }, "owner-b")).status, 400);
      assert.equal((await request(path, "DELETE", undefined, "owner-b")).status, 204);
      assert.deepEqual(await mine(), before);
      assert.equal((await request(path, "PUT", { learned: "B's own week", didWell: "", rating: 3 }, "owner-b")).status, 200);
      assert.deepEqual(await mine(), before);
      assert.equal((await request(path, "DELETE", undefined, "owner-b")).status, 204);
      assert.deepEqual(await mine(), before);
    });
    await t.test("non-Sunday weeks, bad dates, ratings outside 1-10 and empty reviews cannot change saved data", async () => {
      const before = await mine();
      // 2026-11-30 is a Monday; weeks are keyed by their Sunday.
      for (const date of ["2026-11-30", "2026-12-05", "2026-02-30", "0000-01-01", "bad-date"]) {
        assert.equal((await request(`/week-notes/${date}`, "PUT", good)).status, 400, date);
        assert.equal((await request(`/week-notes/${date}`, "DELETE")).status, 400, date);
      }
      for (const query of ["?from=2026-11-30&to=2026-11-01", "?from=2020-01-01&to=2026-11-30", "?from=2026-11-01"]) {
        assert.equal((await request(`/week-notes${query}`)).status, 400, query);
      }
      for (const data of [
        { learned: " ", didWell: "\n", rating: null }, { ...good, rating: 0 }, { ...good, rating: 11 },
        { ...good, rating: 7.5 }, { ...good, rating: "8" }, { learned: "x".repeat(10001), didWell: "", rating: 5 },
        { learned: "Missing fields" },
      ]) assert.equal((await request(path, "PUT", data)).status, 400, JSON.stringify(data).slice(0, 60));
      assert.deepEqual(await mine(), before);
    });
    await t.test("the database itself refuses an out-of-range rating", async () => {
      await assert.rejects(db.insert(weekNotes).values({ ownerId: ownerA, weekStart: "2026-12-06", rating: 11 }));
    });
    await t.test("inclusive ranges and deletion persist", async () => {
      assert.equal(ListWeekNotesResponse.parse(await (await request("/week-notes?from=2026-11-29&to=2026-11-29")).json()).length, 1);
      assert.equal(ListWeekNotesResponse.parse(await (await request("/week-notes?from=2026-11-30&to=2026-12-31")).json()).length, 0);
      assert.equal((await request(path, "DELETE")).status, 204);
      assert.deepEqual(await (await request(range)).json(), []);
      assert.equal((await db.select().from(weekNotes).where(and(eq(weekNotes.ownerId, ownerA), eq(weekNotes.weekStart, "2026-11-29")))).length, 0);
    });
  } finally {
    await db.delete(weekNotes).where(eq(weekNotes.ownerId, ownerA));
    await db.delete(weekNotes).where(eq(weekNotes.ownerId, ownerB));
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  }
});
