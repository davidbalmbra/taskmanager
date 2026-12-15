import "server-only";
import { getDb, schema } from "./db";
import { personalProjectId } from "./access";

/** Every user has one private task list. It's stored as a hidden project so tasks work the same everywhere. */
export function getPersonalProjectId(userId: number): string {
  const existing = personalProjectId(userId);
  if (existing) return existing;
  const row = getDb()
    .insert(schema.projects)
    .values({ name: "Personal tasks", color: "violet", icon: "user-round", personalOwnerId: userId, createdById: userId })
    .onConflictDoNothing()
    .returning({ id: schema.projects.id })
    .get();
  return row?.id ?? personalProjectId(userId)!;
}
