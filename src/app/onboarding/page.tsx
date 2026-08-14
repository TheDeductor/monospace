"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Plus, UserCheck, ArrowRight } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { useDatabase } from "@/context/DatabaseContext";

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = createClient();
  const login = useDatabase((s) => s.login);
  const initializeAuthListener = useDatabase((s) => s.initializeAuthListener);

  const [step, setStep] = useState(1);
  const [nameInput, setNameInput] = useState("");
  const [selectedColor, setSelectedColor] = useState("#00c9c8");
  const [subjectInputs, setSubjectInputs] = useState(["", "", ""]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const avatarColors = ["#00c9c8", "#8b5cf6", "#ec4899", "#f59e0b", "#3b82f6", "#10b981"];

  const handleNextStep = () => {
    if (step === 1 && !nameInput.trim()) return;
    setStep((prev) => prev + 1);
  };

  const handlePrevStep = () => {
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubjectInputChange = (index: number, val: string) => {
    const next = [...subjectInputs];
    next[index] = val;
    setSubjectInputs(next);
  };

  const addSubjectInputField = () => {
    setSubjectInputs([...subjectInputs, ""]);
  };

  const handleFinalSubmit = async () => {
    setIsSubmitting(true);
    
    // 1. Update Supabase Auth Profile
    const { data, error } = await supabase.auth.updateUser({
      data: {
        name: nameInput.trim(),
        avatar_color: selectedColor,
      }
    });

    if (error) {
      console.error("Error updating user profile:", error);
      setIsSubmitting(false);
      return;
    }

    // 2. Generate local Subjects scaffolding via DatabaseContext
    login(nameInput.trim(), selectedColor, subjectInputs.filter(Boolean));

    // 3. Force the auth listener to grab the new metadata instantly
    initializeAuthListener();

    // 4. Send to Dashboard
    router.push("/dashboard");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-mesh-gradient selection:bg-cyan-500/20 p-4">
      <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-2xl shadow-premium p-6 flex flex-col space-y-6 animate-slide-up">
        {/* Header */}
        <div className="flex flex-col items-center justify-center border-b border-[var(--border-light)] pb-4 space-y-2">
          <div className="w-10 h-10 bg-[var(--bg-primary)] border border-[var(--border-light)] rounded-xl flex items-center justify-center shadow-xs">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 54" className="w-6 h-6">
              <style dangerouslySetInnerHTML={{__html: `
                .bg { fill: transparent; }
                .fg { fill: var(--text-primary); }
              `}} />
              <rect x="0" y="0" width="54" height="6" className="fg"/>
              <rect x="0" y="48" width="54" height="6" className="fg"/>
              <rect x="0" y="6" width="6" height="42" className="fg"/>
              <rect x="48" y="6" width="6" height="42" className="fg"/>
              <rect x="12" y="12" width="6" height="30" className="fg"/>
              <rect x="18" y="18" width="6" height="6"  className="fg"/>
              <rect x="24" y="24" width="6" height="12" className="fg"/>
              <rect x="30" y="18" width="6" height="6"  className="fg"/>
              <rect x="36" y="12" width="6" height="30" className="fg"/>
            </svg>
          </div>
          <span className="text-xs font-bold text-[var(--text-muted)] tracking-wider uppercase">
            Workspace Setup ({step}/3)
          </span>
        </div>

        {/* Step 1: Profile Details */}
        {step === 1 && (
          <div className="space-y-6 animate-fade-in">
            <div className="text-center space-y-2">
              <h3 className="text-xl font-extrabold font-display text-[var(--text-primary)]">
                Welcome. What is your name?
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                This will be used to personalize your local workspace.
              </p>
            </div>
            
            <div className="space-y-4">
              <div>
                <input
                  type="text"
                  className="w-full px-4 py-3 text-sm bg-[var(--bg-primary)] border border-[var(--border-light)] rounded-xl outline-hidden text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-cyan-500 transition-colors shadow-xs"
                  placeholder="Enter your name..."
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && nameInput.trim()) handleNextStep();
                  }}
                />
              </div>
              <div className="bg-[var(--bg-primary)] border border-[var(--border-light)] rounded-xl p-4 space-y-3 shadow-xs">
                <span className="block text-xs font-bold text-[var(--text-primary)]">
                  Pick an Accent Color
                </span>
                <div className="flex items-center justify-between px-1">
                  {avatarColors.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setSelectedColor(color)}
                      className={`w-8 h-8 rounded-full border-2 transition-all cursor-pointer ${
                        selectedColor === color ? "scale-115 border-[var(--bg-surface)] shadow-[0_0_0_2px_rgba(0,201,200,1)]" : "border-black/5 hover:scale-110"
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Subjects Setup */}
        {step === 2 && (
          <div className="space-y-6 animate-fade-in">
            <div className="text-center space-y-2">
              <h3 className="text-xl font-extrabold font-display text-[var(--text-primary)]">
                What subjects are you studying?
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                We'll organize notes, files, and tasks around these.
              </p>
            </div>

            <div className="space-y-3 max-h-[220px] overflow-y-auto pr-2 custom-scrollbar">
              {subjectInputs.map((sub, idx) => (
                <input
                  key={idx}
                  type="text"
                  className="w-full px-4 py-3 text-sm bg-[var(--bg-primary)] border border-[var(--border-light)] rounded-xl outline-hidden text-[var(--text-primary)] focus:border-cyan-500 transition-colors shadow-xs"
                  placeholder={`e.g. Subject ${idx + 1}...`}
                  value={sub}
                  onChange={(e) => handleSubjectInputChange(idx, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleNextStep();
                  }}
                />
              ))}
            </div>
            
            <button
              type="button"
              onClick={addSubjectInputField}
              className="flex items-center justify-center w-full py-3 border border-dashed border-[var(--border-medium)] rounded-xl text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--text-primary)] transition-colors"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              <span>Add another subject</span>
            </button>
          </div>
        )}

        {/* Step 3: Welcome Confirmation */}
        {step === 3 && (
          <div className="text-center space-y-6 py-4 animate-fade-in">
            <div 
              className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto shadow-lg"
              style={{ backgroundColor: selectedColor + "20", color: selectedColor }}
            >
              <UserCheck className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-extrabold font-display text-[var(--text-primary)]">
                Ready to Study, {nameInput}?
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-xs mx-auto">
                Your profile is saved and your local workspace is ready to go. Welcome to Monospace.
              </p>
            </div>
          </div>
        )}

        {/* Footer Navigation */}
        <div className="flex items-center justify-between border-t border-[var(--border-light)] pt-4 mt-auto">
          {step > 1 ? (
            <button
              type="button"
              onClick={handlePrevStep}
              disabled={isSubmitting}
              className="px-4 py-2.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-50"
            >
              Back
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              disabled={step === 1 && !nameInput.trim()}
              onClick={handleNextStep}
              className="flex items-center px-6 py-2.5 text-sm font-bold bg-[var(--text-primary)] text-[var(--bg-primary)] rounded-xl hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer shadow-md"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleFinalSubmit}
              className="flex items-center px-6 py-2.5 text-sm font-bold bg-cyan-500 text-white rounded-xl hover:bg-cyan-600 disabled:opacity-50 transition-opacity cursor-pointer shadow-md"
            >
              {isSubmitting ? "Saving..." : "Enter Workspace"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
