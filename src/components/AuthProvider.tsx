"use client";

import { useEffect, useRef } from "react";
import { useDatabase } from "@/context/DatabaseContext";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const initializeAuthListener = useDatabase((s) => s.initializeAuthListener);
  const initialized = useRef(false);

  useEffect(() => {
    if (!initialized.current) {
      initializeAuthListener();
      initialized.current = true;
    }
  }, [initializeAuthListener]);

  return <>{children}</>;
}
