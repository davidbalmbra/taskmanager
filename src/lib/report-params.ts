import "server-only";
import type { SessionUser } from "./auth";
import { listVisibleProjects } from "./access";
import { isUuid } from "./ids";
import { reportFilters } from "./prefs";
import { RANGES, type Range } from "./reports-shared";

/** The range and project for a report page: from the address, or else the ones this user last picked. */
export function reportParams(user: SessionUser, sp: Record<string, string | string[] | undefined>): { days: Range; project: string | null } {
  const saved = sp.days === undefined && sp.project === undefined ? reportFilters(user.id) : null;
  const days = saved ? saved.days : (RANGES as readonly number[]).includes(Number(sp.days)) ? (Number(sp.days) as Range) : 30;
  let project = saved ? saved.project : typeof sp.project === "string" && isUuid(sp.project) ? sp.project : null;
  if (saved && project && !listVisibleProjects(user).some((p) => p.id === project && !p.archived)) project = null;
  return { days, project };
}
