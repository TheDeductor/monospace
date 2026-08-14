"use client";

import React, { useState, useEffect } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import {
  ArrowRight, FolderOpen, CheckSquare, FileText, Link2, Play, Moon
} from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { LogoIcon } from "@/components/LogoIcon";

export default function Home() {
  const user = useDatabase(s => s.user);
  const isAuthLoaded = useDatabase(s => s.isAuthLoaded);
  const router = useRouter();

  // Landing Page & Auth states
  const [isOnboarding, setIsOnboarding] = useState(false);
  const [authMode, setAuthMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [isLoadingAuth, setIsLoadingAuth] = useState(false);

  const handleStartOnboarding = () => {
    setIsOnboarding(true);
    setAuthMode("signup");
    setAuthError("");
  };

  const handleLoginToggle = () => {
    setIsOnboarding(true);
    setAuthMode("login");
    setAuthError("");
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setIsLoadingAuth(true);

    const supabase = createClient();

    if (authMode === "signup") {
      const { error } = await supabase.auth.signUp({ 
        email, 
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` }
      });
      if (error) setAuthError(error.message);
      else {
        setAuthError("Check your email for a confirmation link, or try logging in if you enabled instant access.");
        setAuthMode("login");
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthError(error.message);
      else router.push("/dashboard");
    }

    setIsLoadingAuth(false);
  };

  const handleGoogleLogin = async () => {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  };

  useEffect(() => {
    if (user && isAuthLoaded) {
      router.push("/dashboard");
    }
  }, [user, isAuthLoaded, router]);

  if (!isAuthLoaded || user) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-primary)]">
        <div className="w-5 h-5 rounded-full border-2 border-[var(--border-medium)] border-t-[var(--text-primary)] animate-spin" />
      </div>
    );
  }

  // --- SPLIT SCREEN ONBOARDING ---
  if (isOnboarding) {
    return (
      <div className="min-h-screen w-full flex bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-hidden">
        {/* Left Side: Branding / Quote */}
        <div className="hidden lg:flex flex-1 flex-col justify-between bg-[var(--bg-surface)] border-r border-[var(--border-light)] p-12 relative overflow-hidden">
          {/* Subtle dot pattern inside the branding pane */}
          <div className="absolute inset-0 pointer-events-none opacity-20" style={{ backgroundImage: 'radial-gradient(var(--border-medium) 1px, transparent 1px)', backgroundSize: '16px 16px' }} />
          
          <div className="logo-wrapper relative z-10">
            <LogoIcon className="w-6 h-6" />
            <span className="logo-text text-base">Monospace</span>
          </div>

          <div className="max-w-md relative z-10 space-y-6">
            <h2 className="text-3xl font-display font-medium leading-[1.2] tracking-tight text-[var(--text-primary)]">
              "Focus is not about saying yes to the things you have to focus on. It's about saying no to the hundred other good ideas that there are."
            </h2>
            <div className="flex items-center space-x-3">
              <div className="w-8 h-px bg-[var(--text-primary)]" />
              <p className="text-xs font-mono font-semibold uppercase tracking-widest text-[var(--text-secondary)]">Steve Jobs</p>
            </div>
          </div>
          
          <div className="text-xs font-mono uppercase tracking-widest text-[var(--text-muted)] relative z-10">
            Designed for deep work.
          </div>
        </div>

        {/* Right Side: Auth Form */}
        <div className="flex-1 flex flex-col justify-center px-8 sm:px-16 lg:px-24 bg-[var(--bg-primary)]">
          <div className="w-full max-w-sm mx-auto space-y-8 animate-fade-in">
            <div className="flex items-center justify-between border-b border-[var(--border-light)] pb-4">
              <div>
                <h1 className="text-2xl font-display font-semibold text-[var(--text-primary)]">
                  {authMode === "signup" ? "Create workspace" : "Welcome back"}
                </h1>
                <p className="text-xs font-mono text-[var(--text-muted)] mt-1 uppercase tracking-wider">
                  {authMode === "signup" ? "Start studying today." : "Log into your account."}
                </p>
              </div>
              <button onClick={() => setIsOnboarding(false)} className="p-2 hover:bg-[var(--bg-active)] rounded-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
                <span className="text-[10px] font-mono uppercase tracking-wider">Esc</span>
              </button>
            </div>

            <button 
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center space-x-3 px-4 py-3 bg-[var(--bg-surface)] border border-[var(--border-medium)] hover:bg-[var(--bg-active)] text-[var(--text-primary)] transition-colors text-sm font-semibold rounded-sm shadow-sm"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              <span>Continue with Google</span>
            </button>

            <div className="flex items-center space-x-4">
              <div className="flex-1 h-px bg-[var(--border-light)]" />
              <span className="text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-mono">Or</span>
              <div className="flex-1 h-px bg-[var(--border-light)]" />
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">Email Address</label>
                  <input
                    type="email"
                    required
                    className="w-full px-3 py-2.5 text-sm bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-sm text-[var(--text-primary)] focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 outline-hidden transition-all shadow-sm"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">Password</label>
                  <input
                    type="password"
                    required
                    className="w-full px-3 py-2.5 text-sm bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-sm text-[var(--text-primary)] focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 outline-hidden transition-all shadow-sm"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              </div>

              {authError && (
                <div className="text-[11px] text-red-500 bg-red-500/10 border border-red-500/20 p-3 rounded-sm font-medium">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={isLoadingAuth}
                className="w-full px-4 py-3 text-sm font-bold bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-90 rounded-sm transition-opacity disabled:opacity-50 shadow-md"
              >
                {isLoadingAuth ? "Working..." : authMode === "signup" ? "Create Account" : "Sign In"}
              </button>
            </form>

            <div className="text-center pt-6">
              <button 
                type="button"
                onClick={() => setAuthMode(authMode === "signup" ? "login" : "signup")}
                className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              >
                {authMode === "signup" ? "Already have an account? Log in" : "Need an account? Sign up"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- MAIN LANDING PAGE ---
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] selection:bg-[var(--text-primary)] selection:text-[var(--bg-primary)] overflow-x-hidden relative">
      
      {/* Subtle Dot Pattern Overlay */}
      <div className="absolute inset-0 z-0 pointer-events-none" style={{ backgroundImage: 'radial-gradient(var(--border-medium) 1px, transparent 1px)', backgroundSize: '24px 24px', opacity: 0.3 }} />

      {/* Header */}
      <header className="w-full px-6 py-5 flex items-center justify-between bg-[var(--bg-primary)]/90 backdrop-blur-md sticky top-0 z-40 border-b border-[var(--border-light)]">
        <div className="logo-wrapper">
          <LogoIcon className="w-5 h-5" />
          <span className="logo-text text-[15px]">Monospace</span>
        </div>
        <div className="flex items-center space-x-6">
          <button onClick={handleLoginToggle} className="text-[11px] font-mono uppercase tracking-widest font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors hidden sm:block">
            Log in
          </button>
          <button
            onClick={handleStartOnboarding}
            className="flex items-center space-x-1.5 px-5 py-2 text-xs font-bold bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-90 transition-opacity rounded-sm shadow-md"
          >
            <span>Start Workspace</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="w-full max-w-6xl mx-auto px-6 pt-32 pb-20 flex flex-col items-center text-center relative z-10 animate-slide-up">
        <h1 className="text-5xl md:text-7xl font-display font-semibold tracking-tight text-[var(--text-primary)] leading-[1.05] max-w-4xl">
          A minimalist workspace<br />for <span className="italic font-serif font-light opacity-90 text-[var(--text-secondary)]">deep focus.</span>
        </h1>
        <p className="mt-8 text-sm md:text-base text-[var(--text-secondary)] font-mono max-w-2xl leading-relaxed">
          Unify your markdown notes, task boards, PDF readers, and Pomodoro timers in a single, distraction-free environment.
        </p>
        <div className="mt-12 flex items-center space-x-4">
          <button
            onClick={handleStartOnboarding}
            className="px-8 py-3.5 text-sm font-bold bg-[var(--text-primary)] text-[var(--bg-primary)] rounded-sm shadow-xl hover:scale-[1.02] active:scale-95 transition-all flex items-center space-x-2"
          >
            <span>Enter Monospace</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <a
            href="#features"
            className="px-8 py-3.5 text-sm font-bold bg-transparent border border-[var(--border-medium)] text-[var(--text-primary)] hover:bg-[var(--bg-active)] rounded-sm transition-all"
          >
            Features
          </a>
        </div>
      </section>

      {/* App Mockup Visual (Built with CSS to look exactly like the app) */}
      <section className="w-full px-4 md:px-8 max-w-[1100px] mx-auto pb-32 relative z-10 animate-fade-in" style={{ animationDelay: '0.2s', opacity: 0, animationFillMode: 'forwards' }}>
        <div className="w-full aspect-[16/10] bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl shadow-[var(--shadow-premium)] overflow-hidden flex flex-col relative group ring-1 ring-black/5 dark:ring-white/5">
          
          <div className="flex flex-1 overflow-hidden">
            {/* Mock Sidebar (Dashboard Style) */}
            <div className="w-56 border-r border-[var(--border-light)] bg-[#f4f4f2] dark:bg-[var(--bg-sidebar)] hidden md:flex flex-col shrink-0">
              <div className="h-16 flex items-center px-6 border-b border-[var(--border-light)]">
                 <div className="flex items-center space-x-2.5">
                   <div className="w-6 h-6 bg-[var(--text-primary)] text-[var(--bg-primary)] font-bold text-[11px] flex items-center justify-center rounded-sm">M</div>
                   <span className="font-bold text-[15px] text-[var(--text-primary)]">Monospace</span>
                 </div>
              </div>

              <div className="p-6 space-y-8 flex-1">
                <div className="text-[13px] font-bold text-[var(--text-primary)]">Home</div>
                
                <div className="space-y-4">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-semibold">Subjects</div>
                  <div className="flex items-center space-x-3 px-3 py-2 bg-black/5 dark:bg-white/5 rounded-md text-[13px] font-semibold text-[var(--text-primary)]">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                    <span>Computer Science</span>
                  </div>
                  <div className="flex items-center space-x-3 px-3 py-2 text-[13px] font-medium text-[var(--text-secondary)]">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                    <span>Calculus 101</span>
                  </div>
                  <div className="flex items-center space-x-3 px-3 py-2 text-[13px] font-medium text-[var(--text-secondary)]">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span>Biology</span>
                  </div>
                  <div className="flex items-center space-x-3 px-3 py-2 text-[13px] font-medium text-[var(--text-secondary)] opacity-60">
                    <span>+ Add Subject</span>
                  </div>
                </div>
              </div>

              <div className="p-6 flex items-center space-x-3">
                <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center text-xs font-bold shadow-xs">A</div>
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">Settings</span>
              </div>
            </div>

            {/* Mock Main Content (Dashboard Style) */}
            <div className="flex-1 flex flex-col p-12 bg-[#fafaf8] dark:bg-[var(--bg-primary)] relative overflow-hidden items-center text-center">
              <h2 className="text-4xl font-display text-[var(--text-primary)] mt-10 mb-10 tracking-tight font-medium">Good evening, Alex</h2>
              
              <div className="w-full max-w-md bg-white dark:bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-xl shadow-[0_4px_12px_-2px_rgba(0,0,0,0.03)] p-6 text-left mb-16 hover:border-[var(--border-medium)] transition-colors cursor-pointer flex justify-between items-center group">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)] mb-2.5 font-semibold">Continue Studying</div>
                  <div className="flex items-center space-x-2.5 text-[15px] font-semibold text-[var(--text-primary)]">
                    <span className="w-3 h-3 rounded-full bg-blue-500" />
                    <span>Computer Science</span>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors" />
              </div>

              <div className="w-full max-w-2xl border-t border-[var(--border-light)] pt-10">
                <div className="text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)] text-left mb-5 font-semibold">Global Tasks</div>
                
                <div className="space-y-3 text-left">
                  <div className="flex items-center space-x-4 p-4 bg-white dark:bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-lg shadow-xs">
                    <div className="w-4 h-4 rounded-full border border-[var(--border-medium)]" />
                    <span className="text-[13px] font-medium text-[var(--text-primary)]">Finish Sorting Algorithms implementation</span>
                    <span className="ml-auto text-[10px] font-mono text-rose-500 font-semibold px-2.5 py-1 bg-rose-500/10 rounded-sm uppercase tracking-wider">Due Tomorrow</span>
                  </div>
                  <div className="flex items-center space-x-4 p-4 bg-white dark:bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-lg shadow-xs">
                    <div className="w-4 h-4 rounded-full border border-[var(--border-medium)]" />
                    <span className="text-[13px] font-medium text-[var(--text-primary)]">Read Chapter 4 PDF notes (Calculus)</span>
                    <span className="ml-auto text-[10px] font-mono text-yellow-600 font-semibold px-2.5 py-1 bg-yellow-500/10 rounded-sm uppercase tracking-wider">Due in 3 Days</span>
                  </div>
                  <div className="flex items-center space-x-4 p-4 bg-white dark:bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-lg shadow-xs opacity-60">
                    <div className="w-4 h-4 rounded-full border-[2px] border-emerald-500 bg-emerald-500 flex items-center justify-center">
                      <CheckSquare className="w-2.5 h-2.5 text-white" />
                    </div>
                    <span className="text-[13px] font-medium text-[var(--text-primary)] line-through">Submit Biology Assignment</span>
                  </div>
                </div>
              </div>

              <div className="absolute bottom-8 right-8 flex items-center space-x-2 px-3.5 py-1.5 bg-white dark:bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-full shadow-xs">
                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-[10px] text-[var(--text-secondary)] font-mono uppercase tracking-wider font-semibold">Cloud Synced</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="w-full max-w-6xl mx-auto px-6 py-24 border-t border-[var(--border-light)] z-10">
        <div className="mb-16">
          <h2 className="text-3xl font-display font-semibold text-[var(--text-primary)]">The anti-distraction toolkit.</h2>
          <p className="text-sm font-mono text-[var(--text-muted)] mt-2 uppercase tracking-wider">Everything you need, in one place.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-16">
          
          <div className="space-y-4">
            <div className="w-10 h-10 border border-[var(--border-medium)] rounded-lg bg-[var(--bg-surface)] flex items-center justify-center shadow-sm">
              <CheckSquare className="w-4 h-4 text-cyan-500" />
            </div>
            <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider font-mono">Task Boards</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Draggable checklist priorities, color-coded subjects, and due dates. Keep your actionable items right next to your study material.
            </p>
          </div>

          <div className="space-y-4">
            <div className="w-10 h-10 border border-[var(--border-medium)] rounded-lg bg-[var(--bg-surface)] flex items-center justify-center shadow-sm">
              <FileText className="w-4 h-4 text-[var(--text-primary)]" />
            </div>
            <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider font-mono">Markdown Notes</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Fast, distraction-free markdown editor. Support for code blocks, live preview, formatting, and seamless auto-saving.
            </p>
          </div>

          <div className="space-y-4">
            <div className="w-10 h-10 border border-[var(--border-medium)] rounded-lg bg-[var(--bg-surface)] flex items-center justify-center shadow-sm">
              <FolderOpen className="w-4 h-4 text-[var(--text-primary)]" />
            </div>
            <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider font-mono">PDF Vault</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Upload lectures directly to your workspace. Built-in minimalist PDF viewer means you never have to leave the app.
            </p>
          </div>

          <div className="space-y-4">
            <div className="w-10 h-10 border border-[var(--border-medium)] rounded-lg bg-[var(--bg-surface)] flex items-center justify-center shadow-sm">
              <Play className="w-4 h-4 text-[var(--text-primary)]" />
            </div>
            <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider font-mono">Focus Mode</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              A full-screen, distraction-free environment. Built-in Pomodoro timers, ambient white noise, and progress tracking.
            </p>
          </div>

          <div className="space-y-4">
            <div className="w-10 h-10 border border-[var(--border-medium)] rounded-lg bg-[var(--bg-surface)] flex items-center justify-center shadow-sm">
              <Link2 className="w-4 h-4 text-[var(--text-primary)]" />
            </div>
            <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider font-mono">Resource Hub</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Bookmark external articles and YouTube tutorials. Everything categorizes under your core subjects automatically.
            </p>
          </div>

          <div className="space-y-4">
            <div className="w-10 h-10 border border-[var(--border-medium)] rounded-lg bg-[var(--bg-surface)] flex items-center justify-center shadow-sm">
              <Moon className="w-4 h-4 text-[var(--text-primary)]" />
            </div>
            <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider font-mono">Light/Dark Theme</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Late night cramming? Instantly toggle our beautifully tuned Deep Space Dark mode that rests your eyes without losing contrast.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="w-full border-t border-[var(--border-light)] bg-[var(--bg-surface)] text-center relative z-10 mt-auto">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col md:flex-row items-center justify-between text-[11px] font-mono text-[var(--text-muted)] uppercase tracking-wider">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 bg-cyan-500 rounded-full" />
            <span>&copy; {new Date().getFullYear()} Monospace. Study focused.</span>
          </div>
          <div className="flex space-x-6 mt-4 md:mt-0">
            <a href="#" className="hover:text-[var(--text-primary)] transition-colors">Privacy</a>
            <a href="#" className="hover:text-[var(--text-primary)] transition-colors">Terms</a>
            <a href="#" className="hover:text-[var(--text-primary)] transition-colors">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
