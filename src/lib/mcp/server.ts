import "server-only";
import { addRequester } from "@/lib/requesters";
import { McpServer } from "@modelcontextprotocol/server";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import type { TokenUser } from "@/lib/api-tokens";
import { listProjectMembers, listVisibleProjects } from "@/lib/access";
import { getPersonalProjectId } from "@/lib/personal";
import { getTaskDetail, listMyTasks, listProjectTasks, listStatuses } from "@/lib/tasks";
import { PRIORITIES } from "@/lib/task-meta";
import { getSetting } from "@/lib/settings";
import { addComment, createTask, updateTask } from "@/lib/task-ops";

/**
 * The built-in MCP server. Every tool acts as the person who owns the API
 * token, with exactly their permissions: they only see their own projects and
 * personal list, and a read-only token can't change anything.
 */

type Ctx = { user: TokenUser; base: string };

const PERSONAL = "personal";

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
});
const fail = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true });

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .describe("Due date as YYYY-MM-DD");

function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: getSetting("app.timezone") || undefined, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** Projects the token's owner can see, plus their personal list. */
function projectsFor(ctx: Ctx) {
  const shared = listVisibleProjects(ctx.user).map((p) => ({ id: p.id, name: p.name, description: p.description, archived: p.archived, personal: false }));
  return [...shared, { id: getPersonalProjectId(ctx.user.id), name: "Personal tasks", description: "Your private list. Only you can see it.", archived: false, personal: true }];
}

/** Finds a project by id, exact name or "personal". */
function findProject(ctx: Ctx, ref: string) {
  const all = projectsFor(ctx);
  const r = ref.trim().toLowerCase();
  if (r === PERSONAL || r === "personal tasks") return { project: all.find((p) => p.personal)! };
  const hit = all.find((p) => p.id === ref.trim()) ?? all.find((p) => p.name.toLowerCase() === r);
  if (hit) return { project: hit };
  const partial = all.filter((p) => !p.personal && p.name.toLowerCase().includes(r));
  if (partial.length === 1) return { project: partial[0] };
  return { error: `No project matches “${ref}”. Projects you can use: ${all.map((p) => p.name).join(", ")}.` };
}

function findStatus(ref: string | number) {
  const all = listStatuses();
  const hit = typeof ref === "number" ? all.find((s) => s.id === ref) : all.find((s) => s.name.toLowerCase() === String(ref).trim().toLowerCase() || String(s.id) === String(ref));
  return hit ? { status: hit } : { error: `Unknown status “${ref}”. Statuses: ${all.map((s) => s.name).join(", ")}.` };
}

/** Turns names, emails, ids or "me" into member ids for a project. */
function findAssignees(ctx: Ctx, projectId: string, refs: (string | number)[]) {
  const members = listProjectMembers(projectId);
  const ids: number[] = [];
  for (const ref of refs) {
    const r = String(ref).trim().toLowerCase();
    const hit =
      r === "me"
        ? members.find((m) => m.id === ctx.user.id)
        : (members.find((m) => String(m.id) === r || m.email.toLowerCase() === r) ??
          (members.filter((m) => m.name.toLowerCase() === r).length === 1 ? members.find((m) => m.name.toLowerCase() === r) : undefined));
    if (!hit) return { error: `“${ref}” isn't a member of this project. Members: ${members.map((m) => `${m.name} <${m.email}>`).join(", ")}.` };
    ids.push(hit.id);
  }
  return { ids };
}

function taskUrl(ctx: Ctx, projectId: string, taskId: string, personal: boolean) {
  return personal ? `${ctx.base}/personal/${taskId}` : `${ctx.base}/projects/${projectId}/${taskId}`;
}

function userNames(ids: number[]) {
  if (!ids.length) return new Map<number, string>();
  return new Map(getDb().select({ id: schema.users.id, name: schema.users.name }).from(schema.users).where(inArray(schema.users.id, ids)).all().map((u) => [u.id, u.name]));
}

function needsWrite(ctx: Ctx) {
  return ctx.user.scope === "write" ? null : fail("This API token is read-only. Create one with write access in Settings › Claude & API to make changes.");
}

export function buildMcpServer(ctx: Ctx) {
  const appName = getSetting("app.name") || "Taskmanager";
  const server = new McpServer(
    { name: "taskmanager", title: appName, version: "1.0.0" },
    {
      instructions: `This is ${appName}, a team task manager. You act as ${ctx.user.name} (${ctx.user.email}). Start with list_projects to see what they can use. Tasks belong to a project; "personal" is their private list. Dates are YYYY-MM-DD; today is ${today()}. Prefer create_tasks to add several tasks at once, and check list_tasks first so you don't add duplicates.`,
    },
  );
  const statusName = new Map(listStatuses().map((s) => [s.id, s.name]));

  server.registerTool(
    "whoami",
    { title: "Who am I", description: "The person this token acts as, their role and whether the token can make changes.", inputSchema: z.object({}), annotations: { readOnlyHint: true } },
    async () => text({ name: ctx.user.name, email: ctx.user.email, role: ctx.user.role, tokenAccess: ctx.user.scope, today: today(), app: ctx.base }),
  );

  server.registerTool(
    "list_projects",
    {
      title: "List projects",
      description: "Projects you can see, with their members and open task counts. Archived projects are listed but can't take new tasks.",
      inputSchema: z.object({ includeArchived: z.boolean().default(false).describe("Also list archived projects") }),
      annotations: { readOnlyHint: true },
    },
    async ({ includeArchived }) => {
      const list = projectsFor(ctx).filter((p) => includeArchived || !p.archived);
      const doneIds = new Set(listStatuses().filter((s) => s.isDone).map((s) => s.id));
      return text(
        list.map((p) => {
          const tasks = listProjectTasks(p.id);
          return {
            id: p.id,
            name: p.name,
            description: p.description || undefined,
            personal: p.personal || undefined,
            archived: p.archived || undefined,
            openTasks: tasks.filter((t) => !t.statusId || !doneIds.has(t.statusId)).length,
            members: p.personal ? undefined : listProjectMembers(p.id).map((m) => ({ id: m.id, name: m.name, email: m.email })),
            url: p.personal ? `${ctx.base}/personal` : `${ctx.base}/projects/${p.id}`,
          };
        }),
      );
    },
  );

  server.registerTool(
    "list_statuses",
    { title: "List statuses", description: "The task statuses in this workspace, in board order. Statuses marked done count as complete.", inputSchema: z.object({}), annotations: { readOnlyHint: true } },
    async () => text(listStatuses().map((s) => ({ id: s.id, name: s.name, done: s.isDone || undefined, default: s.isDefault || undefined }))),
  );

  server.registerTool(
    "list_tasks",
    {
      title: "List tasks",
      description: "Tasks in one project, newest first. By default only open tasks are listed.",
      inputSchema: z.object({
        project: z.string().describe('Project id or name, or "personal"'),
        includeDone: z.boolean().default(false).describe("Also list tasks in a done status"),
        status: z.string().optional().describe("Only tasks in this status (name)"),
        assignee: z.string().optional().describe('Only tasks assigned to this person: "me", a name or an email'),
        search: z.string().optional().describe("Only tasks whose title contains this text"),
        limit: z.number().int().min(1).max(500).default(200),
      }),
      annotations: { readOnlyHint: true },
    },
    async (a) => {
      const found = findProject(ctx, a.project);
      if (!found.project) return fail(found.error!);
      const p = found.project;
      const statuses = listStatuses();
      const done = new Set(statuses.filter((s) => s.isDone).map((s) => s.id));
      let tasks = listProjectTasks(p.id);
      if (!a.includeDone && !a.status) tasks = tasks.filter((t) => !t.statusId || !done.has(t.statusId));
      if (a.status) {
        const s = findStatus(a.status);
        if (!s.status) return fail(s.error!);
        tasks = tasks.filter((t) => t.statusId === s.status!.id);
      }
      if (a.assignee) {
        const who = findAssignees(ctx, p.id, [a.assignee]);
        if (!who.ids) return fail(who.error!);
        tasks = tasks.filter((t) => t.assigneeIds.includes(who.ids![0]));
      }
      if (a.search) tasks = tasks.filter((t) => t.title.toLowerCase().includes(a.search!.toLowerCase()));
      const names = userNames([...new Set(tasks.flatMap((t) => t.assigneeIds))]);
      return text({
        project: p.name,
        count: tasks.length,
        tasks: tasks.slice(0, a.limit).map((t) => ({
          id: t.id,
          title: t.title,
          status: t.statusId ? statusName.get(t.statusId) : null,
          priority: t.priority,
          startDate: t.startDate ?? undefined,
          dueDate: t.dueDate,
          assignees: t.assigneeIds.map((id) => names.get(id)).filter(Boolean),
          comments: t.commentCount || undefined,
          url: taskUrl(ctx, p.id, t.id, p.personal),
        })),
      });
    },
  );

  server.registerTool(
    "list_my_tasks",
    {
      title: "List my tasks",
      description: "Open tasks assigned to you across all projects, plus your personal list, sorted by due date then priority.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () =>
      text(
        listMyTasks(ctx.user).map((t) => ({
          id: t.id,
          title: t.title,
          project: t.personal ? "Personal tasks" : t.projectName,
          status: t.statusId ? statusName.get(t.statusId) : null,
          priority: t.priority,
          dueDate: t.dueDate,
          url: taskUrl(ctx, t.projectId, t.id, t.personal),
        })),
      ),
  );

  server.registerTool(
    "get_task",
    {
      title: "Get task",
      description: "One task in full: description, subtasks, assignees, comments and attachment names.",
      inputSchema: z.object({ taskId: z.string().describe("The task id") }),
      annotations: { readOnlyHint: true },
    },
    async ({ taskId }) => {
      const t = getTaskDetail(ctx.user, taskId.trim());
      if (!t) return fail("Task not found, or you can't see it.");
      const personal = t.projectId === getPersonalProjectId(ctx.user.id);
      const project = getDb().select({ name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.id, t.projectId)).get();
      const names = userNames(t.assigneeIds);
      return text({
        id: t.id,
        title: t.title,
        project: personal ? "Personal tasks" : project?.name,
        status: t.statusId ? statusName.get(t.statusId) : null,
        priority: t.priority,
        startDate: t.startDate ?? undefined,
        dueDate: t.dueDate,
        assignees: t.assigneeIds.map((id) => names.get(id)),
        requestedBy: t.requester ? `${t.requester.name} <${t.requester.email}>` : undefined,
        description: t.description || undefined,
        subtasks: t.subtasks.length ? t.subtasks.map((s) => ({ title: s.title, done: s.done })) : undefined,
        createdBy: t.createdBy?.name,
        createdAt: t.createdAt,
        completedAt: t.completedAt ?? undefined,
        comments: t.comments.map((c) => ({ by: c.userName, at: c.createdAt, body: c.body })),
        attachments: t.attachments.map((f) => f.fileName),
        url: taskUrl(ctx, t.projectId, t.id, personal),
      });
    },
  );

  const requesterField = z
    .object({ email: z.string().describe("Their email address"), name: z.string().optional().describe("Needed only if they aren't in People yet") })
    .describe("Who asked for this task. They're emailed when its status changes. Looked up in People by email, or added if you give a name.");

  /** Finds a requester by email, or adds them when a name is given. */
  const resolveRequester = (r: { email: string; name?: string }): { id?: string; error?: string } => {
    const email = r.email.trim().toLowerCase();
    const found = getDb().select({ id: schema.requesters.id }).from(schema.requesters).where(eq(schema.requesters.email, email)).get();
    if (found) return { id: found.id };
    if (!r.name?.trim()) return { error: `${email} isn't in People yet. Pass their name too and they'll be added.` };
    const added = addRequester({ name: r.name, email }, ctx.user.id);
    return added.requester ? { id: added.requester.id } : { error: added.error };
  };

  const newTask = z.object({
    title: z.string().min(1).max(200),
    description: z.string().max(20000).optional().describe("Details, in plain text"),
    priority: z.enum(PRIORITIES).optional().describe("Defaults to medium"),
    startDate: dateField.optional().describe("When work begins, for the timeline; not after the due date"),
    dueDate: dateField.optional(),
    status: z.string().optional().describe("Status name; defaults to the workspace's default status"),
    assignees: z.array(z.string()).optional().describe('People to assign: "me", names or emails of project members'),
    requestedBy: requesterField.optional(),
  });

  server.registerTool(
    "create_tasks",
    {
      title: "Create tasks",
      description: "Adds one or more tasks to a project. Assigned people get the usual email, and everyone viewing the project sees them appear live.",
      inputSchema: z.object({
        project: z.string().describe('Project id or name, or "personal"'),
        tasks: z.array(newTask).min(1).max(50),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ project, tasks }) => {
      const denied = needsWrite(ctx);
      if (denied) return denied;
      const found = findProject(ctx, project);
      if (!found.project) return fail(found.error!);
      const p = found.project;
      if (p.archived) return fail(`${p.name} is archived. Ask an admin to restore it first.`);
      // Check every task before adding any, so a mistake doesn't leave half a batch behind.
      const prepared = [];
      for (const [i, t] of tasks.entries()) {
        const s = t.status ? findStatus(t.status) : null;
        if (s && !s.status) return fail(`Task ${i + 1}: ${s.error}`);
        const who = t.assignees?.length ? findAssignees(ctx, p.id, t.assignees) : { ids: [] as number[] };
        if (!who.ids) return fail(`Task ${i + 1}: ${who.error}`);
        if (p.personal && who.ids.some((id) => id !== ctx.user.id)) return fail("Personal tasks can't be assigned to other people.");
        const req = t.requestedBy ? resolveRequester(t.requestedBy) : {};
        if (req.error) return fail(`Task ${i + 1}: ${req.error}`);
        prepared.push({ ...t, statusId: s?.status?.id, assigneeIds: who.ids, requesterId: req.id ?? null });
      }
      const created = [];
      for (const t of prepared) {
        const r = createTask(ctx.user, {
          projectId: p.id,
          title: t.title,
          description: t.description ?? "",
          priority: t.priority,
          startDate: t.startDate ?? undefined,
          dueDate: t.dueDate,
          statusId: t.statusId,
          assigneeIds: t.assigneeIds,
          requesterId: t.requesterId,
        });
        if (r.error) return fail(`Added ${created.length} of ${prepared.length}. “${t.title}” failed: ${r.error}`);
        created.push({ id: r.id!, title: t.title, url: taskUrl(ctx, p.id, r.id!, p.personal) });
      }
      return text({ project: p.name, created });
    },
  );

  server.registerTool(
    "update_task",
    {
      title: "Update task",
      description: "Changes a task's title, description, status, priority, start date, due date, assignees or requester. Only the fields you pass change. To complete a task, set its status to a done status.",
      inputSchema: z.object({
        taskId: z.string(),
        title: z.string().min(1).max(200).optional(),
        description: z.string().max(20000).optional(),
        status: z.string().optional().describe("Status name"),
        priority: z.enum(PRIORITIES).optional(),
        startDate: dateField.nullable().optional().describe("YYYY-MM-DD, or null to clear"),
        dueDate: dateField.nullable().optional().describe("YYYY-MM-DD, or null to clear"),
        assignees: z.array(z.string()).optional().describe('Replaces the assignee list: "me", names or emails. [] clears it.'),
        requestedBy: requesterField.nullable().optional().describe("Who asked for it (email, plus name if new), or null to clear"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (a) => {
      const denied = needsWrite(ctx);
      if (denied) return denied;
      const task = getDb().select({ projectId: schema.tasks.projectId }).from(schema.tasks).where(eq(schema.tasks.id, a.taskId.trim())).get();
      const detail = task ? getTaskDetail(ctx.user, a.taskId.trim()) : null;
      if (!task || !detail) return fail("Task not found, or you can't see it.");
      const archived = getDb().select({ a: schema.projects.archived }).from(schema.projects).where(eq(schema.projects.id, task.projectId)).get()?.a;
      if (archived) return fail("This task's project is archived, so it can't be changed.");
      const patch: Parameters<typeof updateTask>[2] = {};
      if (a.title !== undefined) patch.title = a.title;
      if (a.description !== undefined) patch.description = a.description;
      if (a.priority !== undefined) patch.priority = a.priority;
      if (a.startDate !== undefined) patch.startDate = a.startDate;
      if (a.dueDate !== undefined) patch.dueDate = a.dueDate;
      if (a.status !== undefined) {
        const s = findStatus(a.status);
        if (!s.status) return fail(s.error!);
        patch.statusId = s.status.id;
      }
      if (a.assignees !== undefined) {
        const who = findAssignees(ctx, task.projectId, a.assignees);
        if (!who.ids) return fail(who.error!);
        patch.assigneeIds = who.ids;
      }
      if (a.requestedBy !== undefined) {
        const req = a.requestedBy ? resolveRequester(a.requestedBy) : { id: undefined };
        if ("error" in req && req.error) return fail(req.error);
        patch.requesterId = req.id ?? null;
      }
      const r = updateTask(ctx.user, a.taskId.trim(), patch);
      if (r.error) return fail(r.error);
      const personal = task.projectId === getPersonalProjectId(ctx.user.id);
      return text({ updated: a.taskId.trim(), url: taskUrl(ctx, task.projectId, a.taskId.trim(), personal) });
    },
  );

  server.registerTool(
    "add_comment",
    {
      title: "Add comment",
      description: "Posts a comment on a task as you. Assignees are emailed as usual.",
      inputSchema: z.object({ taskId: z.string(), body: z.string().min(1).max(20000) }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ taskId, body }) => {
      const denied = needsWrite(ctx);
      if (denied) return denied;
      const r = addComment(ctx.user, taskId.trim(), body);
      return r.error ? fail(r.error) : text({ commented: taskId.trim() });
    },
  );

  return server;
}

/** Used by the Settings page to show what the MCP server offers. */
export const MCP_TOOL_SUMMARY = [
  ["list_projects", "Your projects, members and open task counts"],
  ["list_tasks", "Tasks in a project, with filters"],
  ["list_my_tasks", "Your open tasks everywhere"],
  ["get_task", "A task with its subtasks and comments"],
  ["create_tasks", "Add one or many tasks"],
  ["update_task", "Change status, priority, due date, assignees…"],
  ["add_comment", "Comment on a task"],
] as const;
