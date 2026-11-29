"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Flame,
  Loader2,
  LogOut,
  SlidersHorizontal,
  Tv2,
  X,
} from "lucide-react";
import { useOps } from "@/components/layout/OpsContext";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Central Hermes", icon: Cpu },
  { href: "/radar", label: "Ofertas do Dia", icon: Flame },
  { href: "/fila", label: "Aprovações", icon: CheckSquare, badge: true },
  { href: "/canais", label: "Canais", icon: Tv2 },
  { href: "/configuracoes", label: "Sistema", icon: SlidersHorizontal },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    kpis,
    syncMode,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
  } = useOps();

  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setPendingPath(null);
  }, [pathname]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setMobileNavOpen(false);
      router.replace("/login");
      router.refresh();
      setLoggingOut(false);
    }
  };

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string,
    isMobile: boolean,
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }

    const alreadyActive =
      href === "/" ? pathname === "/" : pathname.startsWith(href);

    if (alreadyActive) {
      if (isMobile) setMobileNavOpen(false);
      return;
    }

    if (pendingPath === href) {
      e.preventDefault();
      return;
    }

    setPendingPath(href);
    if (isMobile) setMobileNavOpen(false);
  };

  const navContent = (collapsed: boolean, isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-[#09090d]/90 border-r border-white/[0.06]">
      {/* Brand Header minimalista */}
      <div>
        <div
          className={cn(
            "flex h-14 items-center border-b border-white/[0.06] px-3.5",
            collapsed ? "justify-center" : "justify-between",
          )}
        >
          <Link
            href="/"
            onClick={(e) => handleNavClick(e, "/", isMobile)}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/[0.12] bg-[#121218] text-[#F4F4F5] font-mono text-xs font-bold tracking-tighter">
              0/
            </div>
            {!collapsed ? (
              <span className="text-[15px] font-semibold tracking-tight text-[#F4F4F5]">
                Ops
              </span>
            ) : null}
          </Link>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Fechar menu"
              className="rounded-md p-1.5 text-[#71717A] hover:bg-[#121218] hover:text-[#F4F4F5]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {/* Navigation Links */}
        <nav className="space-y-0.5 p-2.5" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const isCurrent =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const isPending = pendingPath === item.href;
            const isActive = pendingPath ? isPending : isCurrent;
            const Icon = item.icon;
            const pending = item.badge ? kpis.pendingVideos : 0;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href, isMobile)}
                aria-busy={isPending}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "group relative flex items-center rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                  collapsed ? "justify-center" : "justify-between gap-2.5",
                  isActive
                    ? "bg-gradient-to-r from-violet-600/20 via-fuchsia-500/15 to-transparent text-[#F4F4F5] border-l-2 border-l-fuchsia-500 border-y border-r border-y-white/[0.04] border-r-transparent"
                    : "text-[#A1A1AA] hover:bg-[#121218]/80 hover:text-[#F4F4F5] border border-transparent",
                  isPending && "opacity-90",
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isPending ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-fuchsia-400" />
                  ) : (
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors",
                        isActive
                          ? "text-fuchsia-400"
                          : "text-[#71717A] group-hover:text-[#E4E4E7]",
                      )}
                    />
                  )}
                  {!collapsed ? (
                    <span className="truncate">{item.label}</span>
                  ) : null}
                </div>

                {item.badge && pending > 0 ? (
                  <span
                    className={cn(
                      "inline-flex items-center justify-center rounded-md bg-[#121218] border border-white/[0.10] font-mono text-[10px] font-medium text-[#E4E4E7]",
                      collapsed
                        ? "absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1"
                        : "h-5 min-w-[20px] px-1.5",
                    )}
                  >
                    {pending}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer status & collapse toggle */}
      <div className="border-t border-white/[0.06] p-2.5 space-y-2">
        <div
          className={cn(
            "flex items-center rounded-lg border border-white/[0.07] bg-[#060608]/80 px-2.5 py-1.5",
            collapsed ? "justify-center" : "justify-between gap-2",
          )}
          title={
            syncMode === "notion"
              ? "Conectado à Notion API"
              : "Modo Mock local ativo"
          }
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                "h-2 w-2 shrink-0 rounded-full",
                syncMode === "notion" ? "bg-[#10B981]" : "bg-[#F97316]",
              )}
            />
            {!collapsed ? (
              <span className="truncate text-[11px] text-[#A1A1AA]">
                {syncMode === "notion" ? "Notion Online" : "Modo Mock"}
              </span>
            ) : null}
          </div>
          {!collapsed ? (
            <span className="font-mono text-[10px] text-[#71717A]">v2</span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          title="Sair da conta"
          aria-label="Sair da conta"
          className={cn(
            "flex w-full items-center gap-2 rounded-lg border border-white/[0.08] bg-transparent py-1.5 text-xs text-[#A1A1AA] hover:border-[#EF4444]/35 hover:bg-[#EF4444]/10 hover:text-[#FCA5A5] transition-colors disabled:opacity-50",
            collapsed ? "justify-center px-0" : "px-2.5",
          )}
        >
          {loggingOut ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : (
            <LogOut className="h-3.5 w-3.5 shrink-0" />
          )}
          {!collapsed ? <span>Sair da conta</span> : null}
        </button>

        {!isMobile ? (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/[0.08] bg-[#18181B]/60 py-1.5 text-xs text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#F4F4F5] transition-colors"
            aria-label={
              collapsed ? "Expandir barra lateral" : "Recolher barra lateral"
            }
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <>
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Recolher</span>
              </>
            )}
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar — h-screen shrink-0 dentro do flex shell, nunca some ao rolar */}
      <aside
        className={cn(
          "hidden lg:block h-screen shrink-0 overflow-y-auto transition-all duration-200",
          sidebarCollapsed ? "w-16" : "w-[220px]",
        )}
      >
        {navContent(sidebarCollapsed, false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/75 backdrop-blur-sm"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="w-[220px] max-w-[85vw] h-full"
            onClick={(e) => e.stopPropagation()}
          >
            {navContent(false, true)}
          </div>
        </div>
      ) : null}
    </>
  );
}
