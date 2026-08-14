"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Play, Pause, RotateCcw, Volume2, VolumeX, Maximize2, Minimize2, Eye, EyeOff, GripHorizontal } from "lucide-react";
import { useDatabase } from "@/context/DatabaseContext";

// Extracted outside the component — pure function, no need to recreate per render
const formatTime = (secs: number) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
};

export const FocusWidget: React.FC = () => {
  const activeSubjectId = useDatabase(s => s.activeSubjectId);
  const addFocusSeconds = useDatabase(s => s.addFocusSeconds);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [mode, setMode] = useState<"pomodoro" | "stopwatch">("pomodoro");
  const [isFocusPhase, setIsFocusPhase] = useState(true); // Focus vs Break
  const [timerState, setTimerState] = useState<"idle" | "running" | "paused">("idle");
  const [timeLeft, setTimeLeft] = useState(25 * 60); // 25 minutes default
  const [stopwatchSeconds, setStopwatchSeconds] = useState(0);

  // Drag state
  const [position, setPosition] = useState({ x: 16, y: -1 }); // y=-1 means "use bottom:16px initially"
  const [isDragging, setIsDragging] = useState(false);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const widgetRef = useRef<HTMLDivElement>(null);
  const [initialized, setInitialized] = useState(false);

  // Audio settings
  const [ambientSound, setAmbientSound] = useState<"none" | "white-noise" | "rain">("none");
  const audioContextRef = useRef<AudioContext | null>(null);
  const noiseNodeRef = useRef<AudioWorkletNode | ScriptProcessorNode | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);

  // Interval reference
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  
  // Custom Timer settings
  const focusDuration = 25 * 60;
  const breakDuration = 5 * 60;

  // Initialize position to bottom-left once mounted
  useEffect(() => {
    if (!initialized && widgetRef.current) {
      const rect = widgetRef.current.getBoundingClientRect();
      setPosition({
        x: 16,
        y: window.innerHeight - rect.height - 16,
      });
      setInitialized(true);
    }
  }, [initialized, isVisible]);

  // Drag handlers
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (!widgetRef.current) return;
    e.preventDefault();
    const rect = widgetRef.current.getBoundingClientRect();
    dragOffsetRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    setIsDragging(true);
  }, []);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!widgetRef.current) return;
      const rect = widgetRef.current.getBoundingClientRect();
      const newX = e.clientX - dragOffsetRef.current.x;
      const newY = e.clientY - dragOffsetRef.current.y;

      // Clamp to viewport bounds
      const clampedX = Math.max(0, Math.min(newX, window.innerWidth - rect.width));
      const clampedY = Math.max(0, Math.min(newY, window.innerHeight - rect.height));

      setPosition({ x: clampedX, y: clampedY });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging]);

  // Initialize Web Audio Context
  const getAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return audioContextRef.current;
  };

  // Synthesize Chime for Timer completions
  const playChime = (type: "start" | "complete") => {
    try {
      const ctx = getAudioContext();
      if (ctx.state === "suspended") {
        ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === "start") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(440, ctx.currentTime); // A4
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.3);
      } else {
        // Double chime
        osc.type = "triangle";
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12); // A5
        gain.gain.setValueAtTime(0.4, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.4);
      }
    } catch (e) {
      console.warn("Failed to play chime audio", e);
    }
  };

  // Synthesize Ambient Noise
  const stopAmbientNoise = () => {
    if (noiseNodeRef.current) {
      noiseNodeRef.current.disconnect();
      noiseNodeRef.current = null;
    }
    if (filterNodeRef.current) {
      filterNodeRef.current.disconnect();
      filterNodeRef.current = null;
    }
  };

  const playAmbientNoise = (type: "white-noise" | "rain") => {
    stopAmbientNoise();
    try {
      const ctx = getAudioContext();
      if (ctx.state === "suspended") {
        ctx.resume();
      }

      // Generate White Noise Buffer
      const bufferSize = 2 * ctx.sampleRate;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoiseSource = ctx.createBufferSource();
      whiteNoiseSource.buffer = noiseBuffer;
      whiteNoiseSource.loop = true;

      // Filter Node
      const filter = ctx.createBiquadFilter();
      if (type === "rain") {
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(450, ctx.currentTime); // Deep rain rumble
      } else {
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(800, ctx.currentTime); // Soft static white noise
        filter.Q.setValueAtTime(0.6, ctx.currentTime);
      }

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(type === "rain" ? 0.07 : 0.03, ctx.currentTime);

      whiteNoiseSource.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      whiteNoiseSource.start();
      
      // Save refs to shut down later
      noiseNodeRef.current = whiteNoiseSource as any;
      filterNodeRef.current = filter;
    } catch (e) {
      console.warn("Failed to play ambient synthesis", e);
    }
  };

  // Toggle Sound State
  const toggleAmbient = () => {
    let nextSound: typeof ambientSound = "none";
    if (ambientSound === "none") {
      nextSound = "white-noise";
      playAmbientNoise("white-noise");
    } else if (ambientSound === "white-noise") {
      nextSound = "rain";
      playAmbientNoise("rain");
    } else {
      nextSound = "none";
      stopAmbientNoise();
    }
    setAmbientSound(nextSound);
  };

  // Stop sound and close AudioContext on unmount
  useEffect(() => {
    return () => {
      stopAmbientNoise();
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    };
  }, []);

  // Timer Tick Core Logic
  useEffect(() => {
    if (timerState === "running") {
      intervalRef.current = setInterval(() => {
        if (mode === "pomodoro") {
          setTimeLeft((prev) => {
            if (prev <= 1) {
              // Period completed!
              clearInterval(intervalRef.current!);
              playChime("complete");
              
              if (isFocusPhase) {
                // Completed focus session! Save log
                addFocusSeconds(activeSubjectId, focusDuration);
                setIsFocusPhase(false);
                setTimeLeft(breakDuration);
              } else {
                // Break ended
                setIsFocusPhase(true);
                setTimeLeft(focusDuration);
              }
              setTimerState("idle");
              return 0;
            }
            return prev - 1;
          });
        } else {
          // Stopwatch counts up
          setStopwatchSeconds((prev) => {
            const next = prev + 1;
            // Auto log increments every 5 minutes (300 seconds)
            if (next % 300 === 0) {
              addFocusSeconds(activeSubjectId, 300);
            }
            return next;
          });
        }
      }, 1000);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    }

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [timerState, mode, isFocusPhase, activeSubjectId]);

  // Controls
  const handleStart = () => {
    playChime("start");
    setTimerState("running");
  };

  const handlePause = () => {
    setTimerState("paused");
  };

  const handleReset = () => {
    setTimerState("idle");
    if (mode === "pomodoro") {
      setTimeLeft(isFocusPhase ? focusDuration : breakDuration);
    } else {
      // Log stopwatch seconds on reset
      if (stopwatchSeconds > 5) {
        addFocusSeconds(activeSubjectId, stopwatchSeconds);
      }
      setStopwatchSeconds(0);
    }
  };

  // Ring progress calculation
  const totalSeconds = isFocusPhase ? focusDuration : breakDuration;
  const progressRatio = mode === "pomodoro" ? (totalSeconds - timeLeft) / totalSeconds : 1;

  if (!isVisible) {
    return (
      <button
        onClick={() => setIsVisible(true)}
        className="fixed bottom-4 left-4 z-50 p-2.5 bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-full shadow-[var(--shadow-premium)] text-[var(--text-muted)] hover:text-cyan-500 hover:scale-105 active:scale-95 transition-all duration-200"
        title="Show Focus Space"
      >
        <Eye className="w-4 h-4" />
      </button>
    );
  }

  return (
    <div
      ref={widgetRef}
      className={`fixed z-50 bg-[var(--bg-surface)] border border-[var(--border-light)] rounded-[var(--radius-lg)] shadow-[var(--shadow-premium)] transition-shadow duration-300 ${
        isExpanded ? "w-64 p-4" : "w-[72px] p-2"
      }`}
      style={{
        left: position.x,
        top: initialized ? position.y : undefined,
        bottom: initialized ? undefined : 16,
        userSelect: isDragging ? "none" : undefined,
      }}
    >
      {/* Drag handle bar */}
      <div
        onMouseDown={handleMouseDown}
        className={`flex items-center justify-center mb-1 cursor-grab active:cursor-grabbing rounded-sm hover:bg-[var(--bg-sidebar)] transition-colors ${
          isDragging ? "bg-[var(--bg-sidebar)]" : ""
        }`}
        title="Drag to move"
      >
        <GripHorizontal className="w-4 h-3 text-[var(--text-muted)]" />
      </div>

      {/* Top action row */}
      <div className="flex items-center justify-between mb-2">
        <button
          onClick={() => setIsVisible(false)}
          className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-sidebar)] transition-colors"
          title="Hide Focus"
        >
          <EyeOff className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-sidebar)] transition-colors"
          title={isExpanded ? "Collapse View" : "Expand View"}
        >
          {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </div>

      {isExpanded ? (
        // Expanded Full Controller
        <div className="flex flex-col space-y-4">
          {/* Mode Switcher */}
          <div className="flex bg-[var(--bg-sidebar)] p-1 rounded-md">
            <button
              onClick={() => {
                setMode("pomodoro");
                setTimerState("idle");
                setTimeLeft(focusDuration);
              }}
              className={`flex-1 text-xs font-semibold py-1 rounded-sm transition-colors ${
                mode === "pomodoro"
                  ? "bg-[var(--bg-surface)] text-cyan-500 shadow-sm"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Pomodoro
            </button>
            <button
              onClick={() => {
                setMode("stopwatch");
                setTimerState("idle");
                setStopwatchSeconds(0);
              }}
              className={`flex-1 text-xs font-semibold py-1 rounded-sm transition-colors ${
                mode === "stopwatch"
                  ? "bg-[var(--bg-surface)] text-cyan-500 shadow-sm"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Stopwatch
            </button>
          </div>

          {/* Core Display */}
          <div className="text-center py-2">
            {mode === "pomodoro" ? (
              <>
                <div className="text-3xl font-bold font-mono tracking-tight text-[var(--text-primary)]">
                  {formatTime(timeLeft)}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mt-1">
                  {isFocusPhase ? (
                    <span className="text-cyan-500">Focus Session</span>
                  ) : (
                    <span className="text-emerald-500">Break Period</span>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="text-3xl font-bold font-mono tracking-tight text-[var(--text-primary)]">
                  {formatTime(stopwatchSeconds)}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mt-1">
                  Stopwatch Running
                </div>
              </>
            )}
          </div>

          {/* Controls Bar */}
          <div className="flex items-center justify-center space-x-3">
            <button
              onClick={handleReset}
              className="p-2 bg-[var(--bg-sidebar)] hover:bg-[var(--bg-active)] rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all duration-200"
              title="Reset Timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {timerState === "running" ? (
              <button
                onClick={handlePause}
                className="p-3 bg-amber-500 hover:bg-amber-600 rounded-full text-white shadow-md hover:scale-105 transition-all duration-200"
                title="Pause Focus"
              >
                <Pause className="w-5 h-5 fill-white" />
              </button>
            ) : (
              <button
                onClick={handleStart}
                className={`p-3 rounded-full text-white shadow-md hover:scale-105 transition-all duration-200 ${
                  !isFocusPhase && mode === "pomodoro"
                    ? "bg-emerald-500 hover:bg-emerald-600"
                    : "bg-cyan-500 hover:bg-cyan-600"
                }`}
                title="Start Focus"
              >
                <Play className="w-5 h-5 fill-white" />
              </button>
            )}

            <button
              onClick={toggleAmbient}
              className={`p-2 rounded-full transition-all duration-200 ${
                ambientSound !== "none"
                  ? "bg-cyan-500/10 text-cyan-500 hover:bg-cyan-500/20"
                  : "bg-[var(--bg-sidebar)] text-[var(--text-secondary)] hover:bg-[var(--bg-active)]"
              }`}
              title={`Ambient Sound: ${ambientSound}`}
            >
              {ambientSound !== "none" ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>

          {/* Status logs detail */}
          <div className="text-[10px] text-[var(--text-muted)] text-center flex items-center justify-center gap-1.5 border-t border-[var(--border-light)] pt-2.5">
            {ambientSound !== "none" && (
              <span className="capitalize animate-pulse">
                Playing {ambientSound.replace("-", " ")}
              </span>
            )}
            {timerState === "running" && <div className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-ping" />}
          </div>
        </div>
      ) : (
        // Collapsed Circular Ring Indicator
        <div className="flex flex-col items-center justify-center py-2 space-y-2">
          <button
            onClick={timerState === "running" ? handlePause : handleStart}
            className="relative w-11 h-11 flex items-center justify-center rounded-full hover:scale-105 active:scale-95 transition-transform"
          >
            {/* SVG Ring Progress */}
            <svg className="absolute w-full h-full transform -rotate-90">
              <circle
                cx="22"
                cy="22"
                r="18"
                stroke="var(--border-light)"
                strokeWidth="2.5"
                fill="transparent"
              />
              <circle
                cx="22"
                cy="22"
                r="18"
                stroke={!isFocusPhase && mode === "pomodoro" ? "#10b981" : "#00c9c8"}
                strokeWidth="2.5"
                fill="transparent"
                strokeDasharray="113"
                strokeDashoffset={113 - (progressRatio * 113)}
                className="transition-all duration-300"
              />
            </svg>
            
            {timerState === "running" ? (
              <Pause className="w-4 h-4 text-[var(--text-primary)] z-10 fill-[var(--text-primary)]" />
            ) : (
              <Play className="w-4 h-4 text-[var(--text-primary)] z-10 fill-[var(--text-primary)] ml-0.5" />
            )}
          </button>
          
          <div className="text-[10px] font-bold font-mono text-[var(--text-primary)]">
            {mode === "pomodoro" ? formatTime(timeLeft) : formatTime(stopwatchSeconds)}
          </div>
        </div>
      )}
    </div>
  );
};
