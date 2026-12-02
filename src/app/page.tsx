"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDatabase } from "@/context/DatabaseContext";
import { FirstRunModal } from "@/components/FirstRunModal";

/**
 * Root route — shows the welcome / first-run modal when there is no profile,
 * otherwise redirects to the dashboard.
 */
export default function Home() {
  const user = useDatabase((s) => s.user);
  const router = useRouter();

  // Redirect once a profile exists. This has to run before any early return:
  // finishing the FirstRunModal creates the profile on this very page, and a
  // hook called after the early return would change the hook order mid-render
  // (React: "Rendered more hooks than during the previous render").
  useEffect(() => {
    if (user) router.replace("/dashboard");
  }, [user, router]);

  // If no user profile exists yet, render the FirstRunModal overlay.
  // The modal handles name entry, avatar color, and initial subjects.
  if (!user) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-primary)]">
        <FirstRunModal />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-primary)]">
      <div className="w-5 h-5 rounded-full border-2 border-[var(--border-medium)] border-t-[var(--text-primary)] animate-spin" />
    </div>
  );
}
