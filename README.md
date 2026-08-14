# Monospace

> A distraction-free, subject-oriented workspace for deep study and focus.

![Monospace Banner](./public/banner.png) *(Replace with your banner image)*

---

## ⚡ Overview

**Monospace** is a web application designed for students and researchers who need a clean, single-window environment for studying. It unifies note-taking, task management, PDF reading, bookmarking, and time tracking under dedicated subject workspaces.

Built with Next.js 16 App Router, React 19, Supabase for authentication & storage, Prisma with PostgreSQL, and Zustand with local storage persistence for fast performance.

---

## ✨ Features

- **Subject Workspaces**: Organize materials, notes, files, and tasks by subject with color-coded tags.
- **Distraction-Free Focus Overlay**: A multi-pane overlay with side-by-side PDF reader, quick notes editor, task list, and bookmark drawer.
- **Markdown Note Editor**: Live rendering editor with auto-save, code highlighting, and full-screen focus view.
- **PDF & Document Vault**: Embedded client-side PDF viewer powered by PDF.js, with instant local preview and background cloud synchronization.
- **Task & Calendar Planner**: Kanban-style task queues with priority badges (Low, Medium, High, Urgent), subtask support, and recurring events.
- **Command Palette (`Ctrl+K` / `Cmd+K`)**: Instant global search across subjects, notes, tasks, and uploaded files.
- **Focus Timer & Logging**: Track focus time per subject with session logs and stats.
- **Resource Hub**: Save and organize reference links, YouTube videos, and web articles per subject.
- **Theme Support**: Seamless Light Mode (warm paper tint) and Dark Mode (deep space palette).

---

## 🖼️ Screenshots

| Workspace Dashboard | Focus Mode Overlay |
| :---: | :---: |
| ![Dashboard Screenshot](./public/screenshots/dashboard.png) | ![Focus Mode Screenshot](./public/screenshots/focus-mode.png) |

| Planner & Calendar | Resource Hub |
| :---: | :---: |
| ![Planner Screenshot](./public/screenshots/planner.png) | ![Resources Screenshot](./public/screenshots/resources.png) |

*(Place your images in `public/screenshots/` and update paths as needed)*

---

## 🛠️ Tech Stack

### Core Framework & UI
- **Framework**: [Next.js 16](https://nextjs.org/) (App Router, Turbopack)
- **UI & React**: React 19, Lucide Icons, Canvas Confetti
- **Styling**: Tailwind CSS v4, Vanilla CSS Design Tokens
- **State Management**: Zustand 5 (with `persist` middleware & `idb-keyval`)

### Backend & Database
- **Auth & Storage**: [Supabase](https://supabase.com/) (OAuth Google, Email Auth, Cloud Bucket Storage)
- **ORM & Database**: [Prisma](https://prisma.io/) with PostgreSQL (Supabase Connection Pooling)
- **PDF Rendering**: `pdfjs-dist` (Client-side dynamic render)

---

## 🚀 Getting Started

### Prerequisites

- Node.js `20.x` or higher
- npm, yarn, or pnpm
- A Supabase project (for database, auth, and file storage)

### 1. Clone the Repository

```bash
git clone https://github.com/your-username/monospace.git
cd monospace
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env.local` file in the project root (you can copy from `.env.example`):

```bash
cp .env.example .env.local
```

Fill in your Supabase and PostgreSQL connection details:

```env
NEXT_PUBLIC_SUPABASE_URL="https://your-project.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-key"
SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"

DATABASE_URL="postgresql://postgres:password@db.your-project.supabase.co:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres:password@db.your-project.supabase.co:5432/postgres"
```

### 4. Setup Prisma Database Schema

```bash
npx prisma generate
npx prisma db push
```

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🌐 Deploying to Netlify

This project includes a pre-configured `netlify.toml` file for deployment.

### Deploy Steps:

1. Push your code to your GitHub repository.
2. Go to [Netlify Dashboard](https://app.netlify.com/) → **Add new site** → **Import an existing project**.
3. Connect your GitHub account and select your repository.
4. Set Build Settings:
   - **Build command**: `npm run build`
   - **Publish directory**: `.next`
5. Under **Site configuration > Environment variables**, add the following:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `DATABASE_URL`
   - `DIRECT_URL`
   - `NETLIFY_NEXT_PLUGIN_SKIP` = `false`
6. Click **Deploy Site**. Netlify will automatically build and deploy your app.

---

## 📁 Repository Structure

```
monospace/
├── prisma/
│   └── schema.prisma         # Database models (User, Subject, Note, Task, etc.)
├── public/                   # Static assets & icons
├── src/
│   ├── app/                  # Next.js App Router pages & API routes
│   │   ├── api/              # Sync & Auth API endpoints
│   │   ├── dashboard/        # Main overview dashboard
│   │   ├── planner/          # Calendar and task planner
│   │   ├── settings/         # User preferences
│   │   └── subject/[id]/     # Dynamic subject view
│   ├── components/           # Reusable UI components
│   │   ├── AppLayout.tsx     # Workspace shell & sidebar
│   │   ├── CommandPalette.tsx# Ctrl+K global search
│   │   ├── CustomPdfViewer.tsx # Custom PDF reader engine
│   │   └── FocusModeOverlay.tsx# Multi-pane focus mode
│   ├── context/
│   │   └── DatabaseContext.tsx# Zustand database store & Supabase sync
│   ├── utils/
│   │   └── supabase/         # Client & Server Supabase helpers
│   └── globals.css           # Design tokens, variables, & utility classes
├── netlify.toml              # Netlify build configuration
├── .env.example              # Environment variable template
└── package.json
```

---

## 📄 License

This project is open-source and available under the [MIT License](LICENSE).
