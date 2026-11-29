"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Clock3,
  Coins,
  Command,
  Flame,
  Menu,
  Tv2,
} from "lucide-react";
import { useOps } from "@/components/layout/OpsContext";
import { cn, formatBRL } from "@/lib/utils";

const ROUTE_TITLES: Array<{ match: string; title: string }> = [
  { match: "/radar", title: "Ofertas do Dia" },
  { match: "/fila", title: "Aprovações" },
  { match: "/canais", title: "Canais de Distribuição" },
  { match: "/configuracoes", title: "Sistema & Saúde" },
  { match: "/", title: "Central Hermes" },
];

export function TopKpiBar() {
  const pathname = usePathname();
  const { kpis, setMobileNavOpen, hermesOpen, setHermesOpen } = useOps();
  const isHome = pathname === "/";

  const currentTitle =
    ROUTE_TITLES.find((r) =>
      r.match === "/" ? pathname === "/" : pathname.startsWith(r.match),
    )?.title ?? "Central Hermes";

  // Garante que o drawer lateral fecha ao entrar na home (onde o chat já é central)
  useEffect(() => {
    if (isHome && hermesOpen) {
      setHermesOpen(false);
    }
  }, [isHome, hermesOpen, setHermesOpen]);

  // Atalho global ⌘K / Ctrl+K
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isHome) {
          const inputEl = document.getElementById("central-hermes-input");
          inputEl?.focus();
        } else {
          setHermesOpen((prev) => !prev);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isHome, setHermesOpen]);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#09090d]/90 px-4 sm:px-6 lg:px-8">
      {/* Esquerda: Menu mobile + Breadcrumb / Título */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Abrir navegação"
          className="lg:hidden rounded-lg border border-white/[0.07] bg-[#0e0e14] p-1.5 text-[#A1A1AA] hover:text-[#F4F4F5]"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-xs min-w-0">
          <span className="hidden sm:inline font-mono text-[#71717A]">Ops</span>
          <span className="hidden sm:inline text-[#71717A]">/</span>
          <span className="truncate text-sm font-medium text-[#F4F4F5]">
            {currentTitle}
          </span>
        </div>
      </div>

      {/* Direita: KPIs compactos + ⌘K nas rotas secundárias */}
      <div className="flex items-center gap-2 shrink-0 overflow-x-auto py-1">
        <Link
          href="/canais"
          className="hidden sm:flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0c0c13]/82 px-2.5 py-1 text-xs hover:border-fuchsia-500/30 transition-colors"
        >
          <Tv2 className="h-3.5 w-3.5 text-[#71717A]" />
          <span className="text-[11px] text-[#A1A1AA] hidden md:inline">
            Canais
          </span>
          <span className="font-mono text-xs font-medium text-[#F4F4F5]">
            {kpis.activeChannels}
          </span>
        </Link>

        <Link
          href="/radar"
          className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0c0c13]/82 px-2.5 py-1 text-xs hover:border-fuchsia-500/30 transition-colors"
        >
          <Flame className="h-3.5 w-3.5 text-[#F97316]" />
          <span className="text-[11px] text-[#A1A1AA] hidden md:inline">
            Radar
          </span>
          <span className="font-mono text-xs font-medium text-[#F4F4F5]">
            {kpis.radarOffersToday}
          </span>
        </Link>

        <Link
          href="/fila"
          className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0c0c13]/82 px-2.5 py-1 text-xs hover:border-fuchsia-500/30 transition-colors"
        >
          <Clock3 className="h-3.5 w-3.5 text-[#A1A1AA]" />
          <span className="text-[11px] text-[#A1A1AA] hidden md:inline">
            Fila
          </span>
          <span
            className={cn(
              "font-mono text-xs font-medium",
              kpis.pendingVideos > 0 ? "text-[#F4F4F5]" : "text-[#71717A]",
            )}
          >
            {kpis.pendingVideos}
          </span>
        </Link>

        <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-[#10B981]/25 bg-[#10B981]/10 px-2.5 py-1 text-xs">
          <Coins className="h-3.5 w-3.5 text-[#10B981]" />
          <span className="text-[11px] text-[#A1A1AA] hidden xl:inline">
            Comissão Est.
          </span>
          <span className="font-mono text-xs font-semibold text-[#10B981]">
            {formatBRL(kpis.estimatedCommissionBrl)}
          </span>
        </div>

        {/* Nas rotas secundárias, botão discreto ⌘K abre o Drawer do Hermes */}
        {!isHome ? (
          <button
            type="button"
            onClick={() => setHermesOpen((prev) => !prev)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
              hermesOpen
                ? "border-fuchsia-500/40 bg-[#121218] text-[#F4F4F5]"
                : "border-white/[0.08] bg-[#0c0c13]/82 text-[#A1A1AA] hover:border-fuchsia-500/30 hover:text-[#F4F4F5]",
            )}
            title="Abrir Copiloto Hermes (⌘K / Ctrl+K)"
          >
            <Command className="h-3 w-3" />
            <span className="hidden sm:inline">Hermes</span>
            <kbd className="rounded bg-[#121218] px-1 py-0.5 font-mono text-[10px] text-[#71717A] border border-white/[0.07]">
              ⌘K
            </kbd>
          </button>
        ) : null}
      </div>
    </header>
  );
}
