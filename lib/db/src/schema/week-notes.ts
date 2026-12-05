import { check, date, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Weekly review. A week is identified by its first calendar day (a Sunday).
export const weekNotes = pgTable("edge_week_notes", {
  ownerId: text("owner_id").notNull(),
  weekStart: date("week_start", { mode: "string" }).notNull(),
  learned: text("learned").notNull().default(""),
  didWell: text("did_well").notNull().default(""),
  rating: integer("rating"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.ownerId, t.weekStart] }),
  check("edge_week_notes_rating_range", sql`${t.rating} IS NULL OR (${t.rating} BETWEEN 1 AND 10)`),
]);

export const insertWeekNoteSchema = createInsertSchema(weekNotes).omit({ updatedAt: true });
export type InsertWeekNote = z.infer<typeof insertWeekNoteSchema>;
export type WeekNote = typeof weekNotes.$inferSelect;
