import { Router, type IRouter } from "express";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db, weekNotes } from "@workspace/db";
import {
  ListWeekNotesQueryParams, ListWeekNotesResponse,
  SaveWeekNoteParams, SaveWeekNoteBody, SaveWeekNoteResponse, DeleteWeekNoteParams,
} from "@workspace/api-zod";
import { HttpError } from "../lib/edge-data";

const router: IRouter = Router();

// Calendar dates stay date-only, independent of the session timezone.
function calendarDay(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number(value.slice(0, 4)) < 1 ||
      !Number.isFinite(Date.parse(`${value}T00:00:00Z`)) ||
      new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, "Use a valid calendar date (YYYY-MM-DD).");
  }
  return value;
}
// Trading weeks run Sunday to Saturday, so a week is keyed by its Sunday.
function weekStart(value: string): string {
  const day = calendarDay(value);
  if (new Date(`${day}T00:00:00Z`).getUTCDay() !== 0) {
    throw new HttpError(400, "A week must be identified by its first day (a Sunday).");
  }
  return day;
}
const view = (row: typeof weekNotes.$inferSelect) => ({
  weekStart: row.weekStart, learned: row.learned, didWell: row.didWell, rating: row.rating,
  updatedAt: row.updatedAt.toISOString(),
});

router.get("/week-notes", async (req, res): Promise<void> => {
  const query = ListWeekNotesQueryParams.parse(req.query);
  const from = calendarDay(query.from), to = calendarDay(query.to);
  if (from > to || Date.parse(to) - Date.parse(from) > 366 * 86400000) {
    throw new HttpError(400, "Choose an ordered date range of at most one year.");
  }
  const rows = await db.select().from(weekNotes).where(and(
    eq(weekNotes.ownerId, res.locals.ownerId), gte(weekNotes.weekStart, from), lte(weekNotes.weekStart, to),
  )).orderBy(asc(weekNotes.weekStart));
  res.json(ListWeekNotesResponse.parse(rows.map(view)));
});

router.put("/week-notes/:weekStart", async (req, res): Promise<void> => {
  const start = weekStart(SaveWeekNoteParams.parse(req.params).weekStart);
  const data = SaveWeekNoteBody.strict().parse(req.body);
  if (!data.learned.trim() && !data.didWell.trim() && data.rating === null) {
    throw new HttpError(400, "Write a reflection or give the week a score before saving, or use Remove review.");
  }
  const [row] = await db.insert(weekNotes).values({
    ownerId: res.locals.ownerId, weekStart: start, ...data,
  }).onConflictDoUpdate({
    target: [weekNotes.ownerId, weekNotes.weekStart],
    set: { ...data, updatedAt: new Date() },
  }).returning();
  res.json(SaveWeekNoteResponse.parse(view(row!)));
});

router.delete("/week-notes/:weekStart", async (req, res): Promise<void> => {
  const start = weekStart(DeleteWeekNoteParams.parse(req.params).weekStart);
  await db.delete(weekNotes).where(and(eq(weekNotes.ownerId, res.locals.ownerId), eq(weekNotes.weekStart, start)));
  res.sendStatus(204);
});

export default router;
