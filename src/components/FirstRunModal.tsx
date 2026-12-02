"use client";

import React, { useState, useEffect } from "react";
import { useDatabase } from "@/context/DatabaseContext";
import { LogoIcon } from "@/components/LogoIcon";
import { Sparkles, ArrowRight } from "lucide-react";

const ACCENT_COLORS = [
  { hex: "#00c9c8", label: "Teal" },
  { hex: "#8b5cf6", label: "Violet" },
  { hex: "#ec4899", label: "Pink" },
  { hex: "#f59e0b", label: "Amber" },
  { hex: "#3b82f6", label: "Blue" },
  { hex: "#10b981", label: "Emerald" },
];

const SUBJECT_PRESETS = [
  "Mathematics",
  "Physics",
  "Chemistry",
  "Biology",
  "Computer Science",
  "History",
  "Literature",
  "Economics",
];

/**
 * FirstRunModal
 *
 * Shown once when the workspace has no user profile set up yet.
 * Lets the user set their name, pick an accent color, and seed
 * 1-3 initial subjects — all stored locally, no account required.
 */
export function FirstRunModal() {
  const user = useDatabase((s) => s.user);
  const setProfile = useDatabase((s) => s.setProfile);

  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [avatarColor, setAvatarColor] = useState(ACCENT_COLORS[0].hex);
  const [selectedPresets, setSelectedPresets] = useState<string[]>([]);
  const [customSubject, setCustomSubject] = useState("");
  const [step, setStep] = useState<"welcome" | "subjects">("welcome");
  const [submitting, setSubmitting] = useState(false);

  // Small delay so the app shell renders first. Visibility is derived, not
  // stored: a stored flag could be set before the store hydrated and then never
  // cleared, leaving the overlay stuck on top of the app for returning users.
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 400);
    return () => clearTimeout(t);
  }, []);

  if (!ready || user) return null;

  const togglePreset = (preset: string) => {
    setSelectedPresets((prev) =>
      prev.includes(preset) ? prev.filter((p) => p !== preset) : [...prev, preset]
    );
  };

  const handleWelcomeNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setStep("subjects");
  };

  const handleFinish = () => {
    setSubmitting(true);
    const allSubjects = [
      ...selectedPresets,
      ...(customSubject.trim() ? [customSubject.trim()] : []),
    ];
    setProfile(name.trim(), avatarColor, allSubjects.length > 0 ? allSubjects : ["My First Subject"]);
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-md mx-4 bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-2xl shadow-2xl overflow-hidden">
        {/* Top accent bar */}
        <div
          className="h-1 w-full"
          style={{ background: `linear-gradient(90deg, ${avatarColor}, ${avatarColor}88)` }}
        />

        <div className="p-8">
          {/* Logo */}
          <div className="flex items-center space-x-2 mb-6">
            <LogoIcon />
            <span className="font-bold text-[var(--text-primary)] text-sm tracking-tight">
              Monospace
            </span>
          </div>

          {step === "welcome" ? (
            /* ---- Step 1: Name + Color ---- */
            <form onSubmit={handleWelcomeNext} className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-[var(--text-primary)] leading-tight">
                  Welcome to your workspace
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
                  No account needed. Everything stays on your device.
                </p>
              </div>

              <div className="space-y-2">
                <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">
                  What should we call you?
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  autoFocus
                  className="w-full px-4 py-3 text-sm bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-xl outline-none text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--border-medium)] transition-colors"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">
                  Pick your accent color
                </label>
                <div className="flex items-center space-x-2">
                  {ACCENT_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setAvatarColor(c.hex)}
                      title={c.label}
                      className={`w-7 h-7 rounded-full border-2 transition-all ${
                        avatarColor === c.hex
                          ? "scale-110 border-white/60"
                          : "border-transparent hover:scale-105"
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={!name.trim()}
                className="w-full flex items-center justify-center space-x-2 px-4 py-3 text-sm font-bold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: avatarColor,
                  color: "#fff",
                }}
              >
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            /* ---- Step 2: Subjects ---- */
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-[var(--text-primary)] leading-tight">
                  Add your subjects
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
                  Choose from common subjects or type your own. You can always add more later.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {SUBJECT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => togglePreset(preset)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all ${
                      selectedPresets.includes(preset)
                        ? "border-transparent text-white"
                        : "border-[var(--border-light)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-medium)]"
                    }`}
                    style={
                      selectedPresets.includes(preset)
                        ? { backgroundColor: avatarColor }
                        : {}
                    }
                  >
                    {selectedPresets.includes(preset) ? "✓ " : ""}
                    {preset}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">
                  Or add a custom subject
                </label>
                <input
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="e.g. Organic Chemistry"
                  className="w-full px-4 py-2.5 text-sm bg-[var(--bg-sidebar)] border border-[var(--border-light)] rounded-xl outline-none text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--border-medium)] transition-colors"
                />
              </div>

              <div className="flex items-center space-x-3">
                <button
                  type="button"
                  onClick={() => setStep("welcome")}
                  className="px-4 py-2.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={handleFinish}
                  disabled={submitting}
                  className="flex-1 flex items-center justify-center space-x-2 px-4 py-3 text-sm font-bold rounded-xl transition-all disabled:opacity-60"
                  style={{ backgroundColor: avatarColor, color: "#fff" }}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Open my workspace</span>
                </button>
              </div>

              <p className="text-center text-[10px] text-[var(--text-muted)]">
                All data is stored locally on this device. No account required.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
