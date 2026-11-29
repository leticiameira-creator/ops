"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  FlaskConical,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  Sliders,
  XCircle,
} from "lucide-react";
import { useOps } from "@/components/layout/OpsContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn, formatDateBR } from "@/lib/utils";
import type {
  HealthResponse,
  HealthStatus,
  MaskedIntegration,
  RadarCutoffRules,
} from "@/types";

const HEALTH_STYLE: Record<
  HealthStatus,
  {
    label: string;
    variant: "emerald" | "danger" | "muted";
    dot: string;
  }
> = {
  online: {
    label: "Online",
    variant: "emerald",
    dot: "bg-[#10B981]",
  },
  offline: {
    label: "Offline",
    variant: "danger",
    dot: "bg-[#EF4444]",
  },
  mock: {
    label: "Mock",
    variant: "muted",
    dot: "bg-[#71717A]",
  },
};

export function SettingsView({
  initialRules,
  maskedIntegrations,
}: {
  initialRules: RadarCutoffRules;
  maskedIntegrations: MaskedIntegration[];
}) {
  const { refreshSummary } = useOps();
  const { pushToast } = useToast();

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(true);
  const [rules, setRules] = useState<RadarCutoffRules>(initialRules);
  const [savingRules, setSavingRules] = useState(false);

  const loadHealth = useCallback(
    async (withToast = false) => {
      setLoadingHealth(true);
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as HealthResponse;
          setHealth(data);
          await refreshSummary();
          if (withToast) {
            pushToast({
              title: "Conexões verificadas",
              description: "Latência e status dos serviços atualizados.",
              type: "success",
            });
          }
        }
      } catch {
        pushToast({
          title: "Erro ao consultar /api/health",
          type: "error",
        });
      } finally {
        setLoadingHealth(false);
      }
    },
    [pushToast, refreshSummary],
  );

  useEffect(() => {
    void loadHealth(false);
  }, [loadHealth]);

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRules(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rules),
      });
      const data = (await res.json()) as {
        rules?: RadarCutoffRules;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Falha ao salvar parâmetros.");
      }
      if (data.rules) setRules(data.rules);
      pushToast({
        title: "Regras de corte salvas",
        description: "Parâmetros padrão de Ofertas do Dia atualizados.",
        type: "success",
      });
    } catch (err) {
      pushToast({
        title: "Erro ao salvar configurações",
        description: err instanceof Error ? err.message : "Erro inesperado.",
        type: "error",
      });
    } finally {
      setSavingRules(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[#F4F4F5]">
            Sistema & Saúde
            <span
              aria-hidden="true"
              className="inline-block ml-1.5 h-2 w-2 rounded-full bg-gradient-to-tr from-[#7c3aed] via-[#ec4899] to-[#fb923c]"
            />
          </h1>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            Telemetria dos serviços externos, regras de corte e variáveis
            mascaradas do servidor
          </p>
        </div>

        <div className="flex items-center gap-3">
          {health ? (
            <span className="hidden sm:inline font-mono text-[11px] text-[#71717A]">
              Atualizado em {formatDateBR(health.timestamp)}
            </span>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadHealth(true)}
            disabled={loadingHealth}
          >
            {loadingHealth ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Testar Conexões
          </Button>
        </div>
      </div>

      {/* Topo: Faixa Horizontal de System Health (5 Cards) */}
      <section aria-label="System Health" className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#A1A1AA]">
          <Activity className="h-3.5 w-3.5 text-[#10B981]" />
          <span>System Health</span>
        </div>

        {loadingHealth && !health ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-28 rounded-xl border border-white/[0.08] bg-[#111113] p-3.5 animate-pulse flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="h-2.5 w-2.5 rounded-full bg-[#18181B]" />
                  <div className="h-4 w-14 rounded bg-[#18181B]" />
                </div>
                <div className="space-y-1.5">
                  <div className="h-3.5 w-24 rounded bg-[#18181B]" />
                  <div className="h-3 w-full rounded bg-[#18181B]/70" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {(health?.services ?? []).map((svc) => {
              const style = HEALTH_STYLE[svc.status];
              return (
                <div
                  key={svc.id}
                  className="rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 hover:border-fuchsia-500/30 transition-colors p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("h-2 w-2 rounded-full", style.dot)} />
                      <Badge variant={style.variant}>{style.label}</Badge>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#F4F4F5]">
                        {svc.name}
                      </p>
                      <p
                        title={svc.detail}
                        className="mt-1 text-[11px] text-[#71717A] line-clamp-2 leading-snug"
                      >
                        {svc.detail}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between font-mono text-[11px]">
                    <span className="text-[#71717A]">Latência</span>
                    <span className="text-[#E4E4E7]">
                      {svc.latencyMs !== null ? `${svc.latencyMs}ms` : "—"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Abaixo: Grid de 2 Colunas (Regras de Corte + Tabela .env Read-Only) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Esquerda: Regras de Corte do Radar */}
        <section className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3">
            <Sliders className="h-4 w-4 text-[#A1A1AA]" />
            <h2 className="text-sm font-semibold text-[#F4F4F5]">
              Regras de Corte do Radar
            </h2>
          </div>

          <form onSubmit={handleSaveRules} className="p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="rule-profit"
                  className="text-xs font-medium text-[#A1A1AA]"
                >
                  Lucro Mínimo (R$)
                </label>
                <Input
                  id="rule-profit"
                  type="number"
                  min="0"
                  step="0.5"
                  value={rules.min_profit_brl}
                  onChange={(e) =>
                    setRules({
                      ...rules,
                      min_profit_brl: Number(e.target.value),
                    })
                  }
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="rule-comm"
                  className="text-xs font-medium text-[#A1A1AA]"
                >
                  Comissão Mínima (%)
                </label>
                <Input
                  id="rule-comm"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={rules.min_commission_pct}
                  onChange={(e) =>
                    setRules({
                      ...rules,
                      min_commission_pct: Number(e.target.value),
                    })
                  }
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="rule-max-price"
                  className="text-xs font-medium text-[#A1A1AA]"
                >
                  Preço Máximo (R$)
                </label>
                <Input
                  id="rule-max-price"
                  type="number"
                  min="1"
                  step="1"
                  value={rules.max_price_brl}
                  onChange={(e) =>
                    setRules({
                      ...rules,
                      max_price_brl: Number(e.target.value),
                    })
                  }
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="rule-sales"
                  className="text-xs font-medium text-[#A1A1AA]"
                >
                  Vendas Mínimas
                </label>
                <Input
                  id="rule-sales"
                  type="number"
                  min="0"
                  step="50"
                  value={rules.min_sales}
                  onChange={(e) =>
                    setRules({
                      ...rules,
                      min_sales: Number(e.target.value),
                    })
                  }
                  className="font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-white/[0.08]">
              <Button type="submit" variant="primary" size="sm" disabled={savingRules}>
                {savingRules ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Salvar Regras
              </Button>
            </div>
          </form>
        </section>

        {/* Direita: Variáveis .env Somente Leitura */}
        <section className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#A1A1AA]" />
              <h2 className="text-sm font-semibold text-[#F4F4F5]">
                Variáveis de Ambiente (.env)
              </h2>
            </div>
            <Badge variant="muted">Somente leitura</Badge>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="border-b border-white/[0.08] bg-[#0A0A0B]/70 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                <tr>
                  <th className="px-4 py-2.5">Variável</th>
                  <th className="px-4 py-2.5">Serviço</th>
                  <th className="px-4 py-2.5">Valor Mascarado</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {maskedIntegrations.map((item) => (
                  <tr
                    key={item.key}
                    className="hover:bg-[#18181B]/50 transition-colors"
                  >
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[#F4F4F5] whitespace-nowrap">
                      {item.key}
                    </td>
                    <td className="px-4 py-2.5 text-[#A1A1AA] whitespace-nowrap">
                      {item.label}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[#71717A] max-w-[200px] truncate">
                      {item.preview}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {item.key === "USE_MOCK_DATA" ? (
                        item.preview.startsWith("true") ? (
                          <Badge variant="warning">
                            <FlaskConical className="h-3 w-3" />
                            Mock Ativo
                          </Badge>
                        ) : (
                          <Badge variant="emerald">
                            <CheckCircle2 className="h-3 w-3" />
                            Ativo
                          </Badge>
                        )
                      ) : item.configured ? (
                        <Badge variant="emerald">
                          <CheckCircle2 className="h-3 w-3" />
                          Definida
                        </Badge>
                      ) : (
                        <Badge variant="muted">
                          <XCircle className="h-3 w-3" />
                          Ausente
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
