import { z } from "zod";
import { PRIORITIES } from "./task-meta";

/** Task list filters. `who` is "any", "me", "none" or a user id as a string. */
export const boardFilterSchema = z.object({
  who: z.string().max(20).default("any"),
  priority: z.enum(["any", ...PRIORITIES]).default("any"),
  showDone: z.boolean().default(true),
});
export type BoardFilters = z.infer<typeof boardFilterSchema>;
export const DEFAULT_BOARD_FILTERS: BoardFilters = { who: "any", priority: "any", showDone: true };

export const reportFilterSchema = z.object({
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
  project: z.uuid().nullable(),
});
export type ReportFilters = z.infer<typeof reportFilterSchema>;
