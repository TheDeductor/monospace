import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch (error) {}
          },
        },
      }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { subjects, folders, files, notes, tasks, resources, focusLogs } = body;

    // We use a transaction to ensure all syncs happen together
    await prisma.$transaction(async (tx) => {
      // 1. Subjects
      if (subjects) {
        const subjectIds = subjects.map((s: any) => s.id);
        await tx.subject.deleteMany({
          where: { userId: user.id, id: { notIn: subjectIds } }
        });
        for (const s of subjects) {
          await tx.subject.upsert({
            where: { id: s.id },
            update: { name: s.name, color: s.color },
            create: { id: s.id, userId: user.id, name: s.name, color: s.color, createdAt: new Date(s.createdAt) }
          });
        }
      }

      // 2. Folders
      if (folders) {
        const folderIds = folders.map((f: any) => f.id);
        await tx.folder.deleteMany({
          where: { userId: user.id, id: { notIn: folderIds } }
        });
        for (const f of folders) {
          await tx.folder.upsert({
            where: { id: f.id },
            update: { name: f.name, parentId: f.parentId, subjectId: f.subjectId },
            create: { id: f.id, userId: user.id, name: f.name, parentId: f.parentId, subjectId: f.subjectId, createdAt: new Date(f.createdAt) }
          });
        }
      }

      // 3. Files
      if (files) {
        const fileIds = files.map((f: any) => f.id);
        await tx.file.deleteMany({
          where: { userId: user.id, id: { notIn: fileIds } }
        });
        for (const f of files) {
          await tx.file.upsert({
            where: { id: f.id },
            update: { name: f.name, url: f.url, size: f.size, type: f.type, folderId: f.folderId, subjectId: f.subjectId, isFavorite: f.isFavorite, lastOpenedAt: new Date(f.lastOpenedAt) },
            create: { id: f.id, userId: user.id, name: f.name, url: f.url, size: f.size, type: f.type, folderId: f.folderId, subjectId: f.subjectId, isFavorite: f.isFavorite, lastOpenedAt: new Date(f.lastOpenedAt), createdAt: new Date(f.createdAt) }
          });
        }
      }

      // 4. Notes
      if (notes) {
        const noteIds = notes.map((n: any) => n.id);
        await tx.note.deleteMany({
          where: { userId: user.id, id: { notIn: noteIds } }
        });
        for (const n of notes) {
          await tx.note.upsert({
            where: { id: n.id },
            update: { title: n.title, content: n.content, folderId: n.folderId, subjectId: n.subjectId, isFavorite: n.isFavorite, lastOpenedAt: new Date(n.lastOpenedAt) },
            create: { id: n.id, userId: user.id, title: n.title, content: n.content, folderId: n.folderId, subjectId: n.subjectId, isFavorite: n.isFavorite, lastOpenedAt: new Date(n.lastOpenedAt), createdAt: new Date(n.createdAt) }
          });
        }
      }

      // 5. Tasks
      if (tasks) {
        const taskIds = tasks.map((t: any) => t.id);
        await tx.task.deleteMany({
          where: { userId: user.id, id: { notIn: taskIds } }
        });
        for (const t of tasks) {
          await tx.task.upsert({
            where: { id: t.id },
            update: { title: t.title, description: t.description, dueDate: t.dueDate, priority: t.priority, status: t.status, recurrence: t.recurrence, subjectId: t.subjectId, subtasks: t.subtasks },
            create: { id: t.id, userId: user.id, title: t.title, description: t.description, dueDate: t.dueDate, priority: t.priority, status: t.status, recurrence: t.recurrence, subjectId: t.subjectId, subtasks: t.subtasks, createdAt: new Date(t.createdAt) }
          });
        }
      }

      // 6. Resources
      if (resources) {
        const resourceIds = resources.map((r: any) => r.id);
        await tx.resource.deleteMany({
          where: { userId: user.id, id: { notIn: resourceIds } }
        });
        for (const r of resources) {
          await tx.resource.upsert({
            where: { id: r.id },
            update: { title: r.title, url: r.url, description: r.description, type: r.type, subjectId: r.subjectId, isFavorite: r.isFavorite, status: r.status },
            create: { id: r.id, userId: user.id, title: r.title, url: r.url, description: r.description, type: r.type, subjectId: r.subjectId, isFavorite: r.isFavorite, status: r.status, createdAt: new Date(r.createdAt) }
          });
        }
      }

      // 7. Focus Logs
      if (focusLogs) {
        const focusIds = focusLogs.map((f: any) => f.id);
        await tx.focusLog.deleteMany({
          where: { userId: user.id, id: { notIn: focusIds } }
        });
        for (const f of focusLogs) {
          await tx.focusLog.upsert({
            where: { id: f.id },
            update: { subjectId: f.subjectId, durationSeconds: f.durationSeconds },
            create: { id: f.id, userId: user.id, subjectId: f.subjectId, durationSeconds: f.durationSeconds, createdAt: new Date(f.createdAt) }
          });
        }
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Sync error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch (error) {}
          },
        },
      }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [subjects, folders, files, notes, tasks, resources, focusLogs] = await Promise.all([
      prisma.subject.findMany({ where: { userId: user.id } }),
      prisma.folder.findMany({ where: { userId: user.id } }),
      prisma.file.findMany({ where: { userId: user.id } }),
      prisma.note.findMany({ where: { userId: user.id } }),
      prisma.task.findMany({ where: { userId: user.id } }),
      prisma.resource.findMany({ where: { userId: user.id } }),
      prisma.focusLog.findMany({ where: { userId: user.id } }),
    ]);

    return NextResponse.json({
      subjects,
      folders,
      files,
      notes,
      tasks,
      resources,
      focusLogs
    });
  } catch (error) {
    console.error("GET sync error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
