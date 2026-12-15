import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ListTodo } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { canSeeProject } from "@/lib/access";
import { getDb, schema } from "@/lib/db";
import { Avatar, Card } from "@/components/ui";
import { FadeIn } from "@/components/motion";
import { gradient } from "@/lib/colors";
import { ProjectIcon } from "@/lib/icons";
import { ProjectAdminBar } from "./project-admin-bar";
import { MembersPanel } from "./members-panel";

export default async function ProjectPage(props: PageProps<"/projects/[id]">) {
  const user = await requireUser();
  const id = Number((await props.params).id);
  if (!Number.isInteger(id) || !canSeeProject(user, id)) notFound();
  const db = getDb();
  const project = db.select().from(schema.projects).where(eq(schema.projects.id, id)).get();
  if (!project) notFound();

  const members = db
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, role: schema.users.role })
    .from(schema.projectMembers)
    .innerJoin(schema.users, eq(schema.projectMembers.userId, schema.users.id))
    .where(eq(schema.projectMembers.projectId, id))
    .orderBy(asc(schema.users.name))
    .all();
  const isAdmin = user.role === "admin";
  const allUsers = isAdmin
    ? db.select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, role: schema.users.role })
        .from(schema.users).where(eq(schema.users.active, true)).orderBy(asc(schema.users.name)).all()
    : [];
  
  return (
    <div className="mx-auto max-w-6xl">
      <div className="relative mb-8 overflow-hidden rounded-3xl border border-white/[0.08] p-8">
        <div className="absolute inset-0 opacity-25" style={{ background: gradient(project.color) }} />
        <div className="absolute inset-0 bg-gradient-to-r from-zinc-950/90 via-zinc-950/70 to-transparent" />
        <div className="relative flex flex-wrap items-center gap-5">
          <FadeIn y={0} className="flex h-16 w-16 items-center justify-center rounded-2xl text-on-accent shadow-2xl" style={{ background: gradient(project.color) }}>
            <ProjectIcon name={project.icon} size={30} />
          </FadeIn>
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-semibold tracking-tight">{project.name}</h1>
            {project.description && <p className="mt-1 max-w-2xl text-zinc-300">{project.description}</p>}
          </div>
          {isAdmin && <ProjectAdminBar project={project} />}
        </div>
        <div className="relative mt-6 flex -space-x-2">
          {members.slice(0, 8).map((m) => (
            <Avatar key={m.id} name={m.name} size={30} />
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <FadeIn delay={0.1}>
          <Card className="flex flex-col items-center p-14 text-center">
            <ListTodo className="mb-3 text-violet-300" size={28} />
            <p className="font-medium">Tasks are coming next</p>
            <p className="mt-1 text-sm text-zinc-400">Tasks, comments and attachments arrive in the next build step.</p>
          </Card>
        </FadeIn>
        <FadeIn delay={0.2}>
          <MembersPanel projectId={id} members={members} allUsers={allUsers} isAdmin={isAdmin} />
        </FadeIn>
      </div>
    </div>
  );
}
