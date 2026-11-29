"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { OpsKpiSummary } from "@/types";

type SyncMode = "notion" | "mock";

interface OpsContextValue {
  kpis: OpsKpiSummary;
  mockMode: boolean;
  syncMode: SyncMode;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  mobileNavOpen: boolean;
  setMobileNavOpen: React.Dispatch<React.SetStateAction<boolean>>;
  hermesOpen: boolean;
  setHermesOpen: React.Dispatch<React.SetStateAction<boolean>>;
  hermesPinned: boolean;
  setHermesPinned: React.Dispatch<React.SetStateAction<boolean>>;
  refreshSummary: () => Promise<void>;
}

const OpsContext = createContext<OpsContextValue | null>(null);

export function OpsProvider({
  initialKpis,
  initialMockMode,
  children,
}: {
  initialKpis: OpsKpiSummary;
  initialMockMode: boolean;
  children: React.ReactNode;
}) {
  const [kpis, setKpis] = useState<OpsKpiSummary>(initialKpis);
  const [mockMode, setMockMode] = useState<boolean>(initialMockMode);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [hermesOpen, setHermesOpen] = useState(false);
  const [hermesPinned, setHermesPinned] = useState(false);

  const syncMode: SyncMode = mockMode ? "mock" : "notion";
  const sidebarCollapsedRef = useRef(sidebarCollapsed);
  const savedCollapsedBeforeHermesRef = useRef(false);
  const prevHermesOpenRef = useRef(false);

  useEffect(() => {
    sidebarCollapsedRef.current = sidebarCollapsed;
  }, [sidebarCollapsed]);

  // Recolhe automaticamente a sidebar ao abrir o Hermes AI e restaura ao fechar
  useEffect(() => {
    const wasOpen = prevHermesOpenRef.current;
    if (!wasOpen && hermesOpen) {
      savedCollapsedBeforeHermesRef.current = sidebarCollapsedRef.current;
      setSidebarCollapsed(true);
    } else if (wasOpen && !hermesOpen) {
      setSidebarCollapsed(savedCollapsedBeforeHermesRef.current);
    }
    prevHermesOpenRef.current = hermesOpen;
  }, [hermesOpen]);

  const refreshSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/summary", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        kpis: OpsKpiSummary;
        mockMode: boolean;
      };
      setKpis(data.kpis);
      setMockMode(data.mockMode);
    } catch {
      // Silencioso em refresh auxiliar
    }
  }, []);

  return (
    <OpsContext.Provider
      value={{
        kpis,
        mockMode,
        syncMode,
        sidebarCollapsed,
        setSidebarCollapsed,
        mobileNavOpen,
        setMobileNavOpen,
        hermesOpen,
        setHermesOpen,
        hermesPinned,
        setHermesPinned,
        refreshSummary,
      }}
    >
      {children}
    </OpsContext.Provider>
  );
}

export function useOps() {
  const ctx = useContext(OpsContext);
  if (!ctx) {
    throw new Error("useOps deve ser utilizado dentro de OpsProvider");
  }
  return ctx;
}
