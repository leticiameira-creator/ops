"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { CosmicBackground } from "@/components/CosmicBackground";
import { HermesDrawer } from "@/components/hermes/HermesDrawer";
import { useOps } from "@/components/layout/OpsContext";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopKpiBar } from "@/components/layout/TopKpiBar";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { mockMode, hermesOpen, hermesPinned } = useOps();
  const isHome = pathname === "/";

  if (pathname === "/login") {
    return <>{children}</>;
  }

  return (
    <div className="isolate relative flex h-screen w-full overflow-hidden bg-transparent text-[#F4F4F5]">
      <CosmicBackground />

      {/* Área 1: Sidebar Esquerda (travada em h-screen shrink-0 no shell flex) */}
      <Sidebar />

      {/* Área 2: Coluna Principal Operacional */}
      <div
        className={cn(
          "flex flex-1 min-w-0 flex-col h-screen overflow-hidden bg-transparent transition-all duration-200",
          !isHome && hermesOpen && hermesPinned && "xl:mr-[390px]",
        )}
      >
        {mockMode ? (
          <div className="flex h-7 shrink-0 items-center justify-center gap-2 border-b border-white/[0.06] bg-[#09090d]/85 px-3 text-[11px] text-[#A1A1AA]">
            <FlaskConical className="h-3.5 w-3.5 text-[#F97316]" />
            <span>
              <strong className="text-[#F4F4F5]">Modo Demonstração</strong> —
              Dados simulados localmente. Configure Notion, Hermes e n8n no{" "}
              <code className="font-mono text-[#E4E4E7]">.env</code>.
            </span>
          </div>
        ) : null}

        <TopKpiBar />

        <main
          className="flex-1 min-h-0 overflow-y-auto bg-transparent px-4 py-5 sm:px-6 lg:px-8"
          style={{ contain: "layout style" }}
        >
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>

      {/* Área 3: Drawer Direito do Hermes AI (disponível via ⌘K em páginas secundárias) */}
      {!isHome ? <HermesDrawer /> : null}
    </div>
  );
}
