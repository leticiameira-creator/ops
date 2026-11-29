"use client";

import React, { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  Clapperboard,
  Copy,
  ExternalLink,
  EyeOff,
  ImagePlus,
  LayoutGrid,
  List,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
} from "lucide-react";
import { GenerateImagePostModal } from "@/components/dashboard/GenerateImagePostModal";
import { GenerateVideoModal } from "@/components/dashboard/GenerateVideoModal";
import { useOps } from "@/components/layout/OpsContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductImage } from "@/components/ui/ProductImage";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import {
  cn,
  formatBRL,
  formatCompactNumber,
  formatPercent,
} from "@/lib/utils";
import type { ProductStatus, ShopeeProduct } from "@/types";

const STATUS_BADGE: Record<
  ProductStatus,
  { label: string; variant: "shopee" | "warning" | "emerald" | "muted" }
> = {
  radar: { label: "Pendente", variant: "shopee" },
  na_fila: { label: "Na Fila", variant: "warning" },
  publicado: { label: "Publicado", variant: "emerald" },
  ignorado: { label: "Ignorado", variant: "muted" },
};

type RadarStatusFilter = "available" | ProductStatus | "all";
type SortOption =
  | "profit_desc"
  | "commission_desc"
  | "sales_desc"
  | "price_asc"
  | "discount_desc";

export function ShopeeRadarView({
  initialProducts,
  configuredMinProfit = 8,
}: {
  initialProducts: ShopeeProduct[];
  configuredMinProfit?: number;
}) {
  const { refreshSummary } = useOps();
  const { pushToast } = useToast();

  const [products, setProducts] = useState<ShopeeProduct[]>(initialProducts);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [search, setSearch] = useState("");
  const [minProfit, setMinProfit] = useState("");
  const [minCommission, setMinCommission] = useState("");
  const [minSales, setMinSales] = useState("");
  const [hideLowCommission, setHideLowCommission] = useState(false);
  const [statusFilter, setStatusFilter] =
    useState<RadarStatusFilter>("available");
  const [sortBy, setSortBy] = useState<SortOption>("profit_desc");

  const [syncing, setSyncing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [modalProduct, setModalProduct] = useState<ShopeeProduct | null>(null);
  const [imageModalProduct, setImageModalProduct] =
    useState<ShopeeProduct | null>(null);

  const reloadProducts = useCallback(async () => {
    const res = await fetch("/api/products?sortBy=profit_desc", {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { products: ShopeeProduct[] };
      setProducts(data.products);
    }
    await refreshSummary();
  }, [refreshSummary]);

  const handleSyncOffers = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/n8n/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_offers",
          payload: {},
        }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
        detail?: string;
      };
      if (!res.ok) {
        const reason = [data.error, data.detail].filter(Boolean).join(" — ");
        throw new Error(reason || "Erro ao sincronizar ofertas");
      }
      await reloadProducts();
      pushToast({
        title: "Ofertas sincronizadas",
        description:
          data.message ?? "Radar da Shopee atualizado com sucesso.",
        type: "success",
      });
    } catch (err) {
      pushToast({
        title: "Falha na sincronização",
        description: err instanceof Error ? err.message : "Tente novamente.",
        type: "error",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleChangeStatus = async (
    pageId: string,
    nextStatus: ProductStatus,
  ) => {
    setUpdatingId(pageId);
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(pageId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(
          errData.error ?? "Não foi possível atualizar o status do produto.",
        );
      }
      await reloadProducts();
      pushToast({
        title:
          nextStatus === "ignorado"
            ? "Produto ignorado"
            : "Produto restaurado para o Radar",
        type: "info",
      });
    } catch (err) {
      pushToast({
        title: "Erro ao atualizar produto",
        description: err instanceof Error ? err.message : "Erro inesperado.",
        type: "error",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCopyOfferLink = async (link: string) => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      pushToast({
        title: "Link de afiliado copiado",
        description: link,
        type: "success",
      });
    } catch {
      pushToast({
        title: "Não foi possível copiar o link",
        type: "error",
      });
    }
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minP = Number(minProfit) || 0;
    const minC = Number(minCommission) || 0;
    const minS = Number(minSales) || 0;

    const list = products.filter((p) => {
      if (statusFilter === "available") {
        if (p.status !== "radar" && p.status !== "na_fila") return false;
      } else if (statusFilter !== "all" && p.status !== statusFilter) {
        return false;
      }
      if (
        q &&
        !p.product_name.toLowerCase().includes(q) &&
        !p.item_id.toLowerCase().includes(q) &&
        !p.category_keyword.toLowerCase().includes(q) &&
        !p.shop_name.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (hideLowCommission && p.estimated_profit < 5) return false;
      if (minP > 0 && p.estimated_profit < minP) return false;
      if (minC > 0 && p.commission_rate * 100 < minC) return false;
      if (minS > 0 && p.sales < minS) return false;
      return true;
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case "sales_desc":
          return b.sales - a.sales;
        case "commission_desc":
          return b.commission_rate - a.commission_rate;
        case "price_asc":
          return a.price_min - b.price_min;
        case "discount_desc":
          return b.price_discount_rate - a.price_discount_rate;
        case "profit_desc":
        default:
          return b.estimated_profit - a.estimated_profit;
      }
    });

    return list;
  }, [
    products,
    search,
    minProfit,
    minCommission,
    minSales,
    hideLowCommission,
    statusFilter,
    sortBy,
  ]);

  const effectiveMinProfit =
    Number(minProfit) > 0 ? Number(minProfit) : configuredMinProfit;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[#F4F4F5]">
              Ofertas do Dia
              <span
                aria-hidden="true"
                className="inline-block ml-1.5 h-2 w-2 rounded-full bg-gradient-to-tr from-[#7c3aed] via-[#ec4899] to-[#fb923c]"
              />
            </h1>
            <span className="rounded-md border border-white/[0.08] bg-[#0c0c13]/82 px-2 py-0.5 font-mono text-xs text-[#A1A1AA]">
              {filteredProducts.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            Curadoria ordenada por lucro líquido estimado • corte configurado:{" "}
            <span className="font-mono text-[#E4E4E7]">
              {formatBRL(effectiveMinProfit)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Alternador Lista Densa vs Grade Editorial */}
          <div
            className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#0c0c13]/82 p-0.5"
            role="group"
            aria-label="Modo de visualização"
          >
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "list"
                  ? "bg-[#181822] text-[#F4F4F5]"
                  : "text-[#71717A] hover:text-[#E4E4E7]",
              )}
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Lista Densa</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "grid"
                  ? "bg-[#181822] text-[#F4F4F5]"
                  : "text-[#71717A] hover:text-[#E4E4E7]",
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Grade Editorial</span>
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleSyncOffers()}
            disabled={syncing}
          >
            {syncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Sincronizar Ofertas
          </Button>
        </div>
      </div>

      {/* Barra de Filtros em Linha Única */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 p-2.5">
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
          <div className="relative w-full lg:flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#71717A]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar produto, ID ou categoria..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          <Input
            type="number"
            min="0"
            step="1"
            value={minProfit}
            onChange={(e) => setMinProfit(e.target.value)}
            placeholder="Lucro mín R$"
            aria-label="Lucro mínimo em reais"
            className="h-8 w-[calc(50%-0.25rem)] sm:w-28 font-mono text-xs"
          />

          <Input
            type="number"
            min="0"
            max="100"
            step="1"
            value={minCommission}
            onChange={(e) => setMinCommission(e.target.value)}
            placeholder="Com. mín %"
            aria-label="Comissão mínima em porcentagem"
            className="h-8 w-[calc(50%-0.25rem)] sm:w-24 font-mono text-xs"
          />

          <Input
            type="number"
            min="0"
            step="100"
            value={minSales}
            onChange={(e) => setMinSales(e.target.value)}
            placeholder="Vendas mín."
            aria-label="Vendas mínimas"
            className="h-8 w-[calc(50%-0.25rem)] sm:w-28 font-mono text-xs"
          />

          <Select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as RadarStatusFilter)
            }
            aria-label="Filtrar por status"
            className="h-8 w-[calc(50%-0.25rem)] sm:w-32 text-xs"
          >
            <option value="available">Disponíveis</option>
            <option value="all">Todos</option>
            <option value="radar">Pendente</option>
            <option value="na_fila">Na Fila</option>
            <option value="publicado">Publicado</option>
            <option value="ignorado">Ignorado</option>
          </Select>

          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Ordenar por"
            className="h-8 w-full sm:w-36 text-xs"
          >
            <option value="profit_desc">Maior Lucro (R$)</option>
            <option value="commission_desc">Maior Comissão (%)</option>
            <option value="sales_desc">Mais Vendidos</option>
            <option value="price_asc">Menor Preço</option>
            <option value="discount_desc">Maior Desconto</option>
          </Select>

          <button
            type="button"
            role="switch"
            aria-checked={hideLowCommission}
            onClick={() => setHideLowCommission((v) => !v)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap",
              hideLowCommission
                ? "border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]"
                : "border-white/[0.08] bg-[#18181B] text-[#A1A1AA] hover:text-[#F4F4F5]",
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                hideLowCommission ? "bg-[#10B981]" : "bg-[#71717A]",
              )}
            />
            <span>Ocultar &lt; R$ 5</span>
          </button>
        </div>
      </div>

      {/* Estado Vazio */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#0c0c13]/82 py-14 text-center px-4">
          <p className="text-sm font-medium text-[#F4F4F5]">
            Nenhuma oferta encontrada com os filtros atuais.
          </p>
          <p className="mt-1 text-xs text-[#71717A]">
            Ajuste os parâmetros acima ou sincronize novas ofertas da Shopee.
          </p>
        </div>
      ) : viewMode === "list" ? (
        /* MODO PADRÃO: LISTA DENSA (Tabela de Alta Eficiência) */
        <div
          className="rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 overflow-hidden"
          style={{ contain: "layout style" }}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-white/[0.06] bg-[#09090d]/70 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                <tr>
                  <th className="py-2.5 pl-4 pr-3">Produto</th>
                  <th className="py-2.5 px-3 text-right">Lucro Est.</th>
                  <th className="py-2.5 px-3 text-right">Comissão</th>
                  <th className="py-2.5 px-3 text-right">Preço</th>
                  <th className="py-2.5 px-3 text-right hidden md:table-cell">
                    Vendas / Nota
                  </th>
                  <th className="py-2.5 pl-3 pr-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredProducts.map((product) => {
                  const badge = STATUS_BADGE[product.status];
                  const pageId = product.notion_page_id || product.item_id;
                  const hasNoCommission = product.commission_rate === 0;
                  const isBelowMinProfit =
                    product.estimated_profit < effectiveMinProfit;

                  return (
                    <tr
                      key={pageId}
                      className="group hover:bg-[#18181B]/60 transition-colors"
                    >
                      {/* Produto */}
                      <td className="py-2.5 pl-4 pr-3 max-w-[420px]">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#0A0A0B]">
                            <ProductImage
                              src={product.image_url}
                              alt={product.product_name}
                              fallbackLabel="Shopee"
                            />
                          </div>

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p
                              title={product.product_name}
                              className="truncate text-xs sm:text-[13px] font-medium text-[#F4F4F5]"
                            >
                              {product.product_name}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#71717A]">
                              <Badge
                                variant={badge.variant}
                                className="text-[10px] px-1.5 py-0"
                              >
                                {badge.label}
                              </Badge>
                              {product.price_discount_rate > 0 ? (
                                <span className="rounded bg-[#F97316]/10 border border-[#F97316]/25 px-1.5 py-0 font-mono text-[10px] text-[#FB923C]">
                                  -{product.price_discount_rate}%
                                </span>
                              ) : null}
                              {product.category_keyword ? (
                                <span className="truncate max-w-[140px]">
                                  {product.category_keyword}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Lucro Estimado (Destaque absoluto em Esmeralda) */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end">
                          <span
                            className={cn(
                              "font-mono text-sm font-semibold",
                              hasNoCommission
                                ? "text-[#EF4444]"
                                : isBelowMinProfit
                                  ? "text-[#71717A]"
                                  : "text-[#10B981]",
                            )}
                          >
                            {formatBRL(product.estimated_profit)}
                          </span>
                          {hasNoCommission ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-[#FCA5A5]">
                              <AlertTriangle className="h-2.5 w-2.5 text-[#EF4444]" />
                              sem comissão
                            </span>
                          ) : null}
                        </div>
                      </td>

                      {/* Comissão */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono text-xs text-[#E4E4E7]">
                        {formatPercent(product.commission_rate)}
                      </td>

                      {/* Preço */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono text-xs text-[#A1A1AA]">
                        {formatBRL(product.price_min)}
                      </td>

                      {/* Vendas / Nota */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap hidden md:table-cell">
                        <div className="inline-flex items-center gap-2 font-mono text-xs text-[#A1A1AA]">
                          <span>{formatCompactNumber(product.sales)}</span>
                          <span className="text-[#71717A]">•</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-300/90">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {product.rating_star.toFixed(1)}
                          </span>
                        </div>
                      </td>

                      {/* Ações Hierárquicas */}
                      <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            variant="primary"
                            size="sm"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => setModalProduct(product)}
                          >
                            <Clapperboard className="h-3.5 w-3.5" />
                            Gerar Vídeo
                          </Button>

                          <Button
                            variant="secondary"
                            size="sm"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => setImageModalProduct(product)}
                          >
                            <ImagePlus className="h-3.5 w-3.5" />
                            Post
                          </Button>

                          {product.status === "ignorado" ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              disabled={updatingId === pageId}
                              onClick={() =>
                                void handleChangeStatus(pageId, "radar")
                              }
                              title="Restaurar para o Radar"
                              aria-label="Restaurar oferta"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-[#71717A] hover:text-[#EF4444]"
                              disabled={updatingId === pageId}
                              onClick={() =>
                                void handleChangeStatus(pageId, "ignorado")
                              }
                              title="Ignorar oferta"
                              aria-label="Ignorar oferta"
                            >
                              <EyeOff className="h-3.5 w-3.5" />
                            </Button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyOfferLink(product.offer_link)
                            }
                            title="Copiar link de afiliado"
                            aria-label="Copiar link de afiliado"
                            className="hidden sm:inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717A] hover:bg-[#18181B] hover:text-[#F4F4F5] transition-colors"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>

                          {product.offer_link ? (
                            <a
                              href={product.offer_link}
                              target="_blank"
                              rel="noreferrer"
                              title="Abrir oferta na Shopee"
                              aria-label="Abrir oferta na Shopee"
                              className="hidden sm:inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717A] hover:bg-[#18181B] hover:text-[#F4F4F5] transition-colors"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* MODO SECUNDÁRIO: GRADE EDITORIAL */
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
          style={{ contain: "layout style" }}
        >
          {filteredProducts.map((product) => {
            const badge = STATUS_BADGE[product.status];
            const pageId = product.notion_page_id || product.item_id;
            const hasNoCommission = product.commission_rate === 0;
            const isBelowMinProfit =
              product.estimated_profit < effectiveMinProfit;

            return (
              <div
                key={pageId}
                className="flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 hover:border-fuchsia-500/30 transition-colors"
              >
                {/* Imagem */}
                <div className="relative h-44 w-full bg-[#0A0A0B] border-b border-white/[0.08]">
                  <ProductImage
                    src={product.image_url}
                    alt={product.product_name}
                    fallbackLabel="Produto Shopee"
                  />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    {product.price_discount_rate > 0 ? (
                      <span className="rounded-md border border-[#F97316]/35 bg-[#0A0A0B]/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#FB923C]">
                        -{product.price_discount_rate}%
                      </span>
                    ) : null}
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>
                  {product.category_keyword ? (
                    <span className="absolute bottom-2 right-2 rounded-md bg-black/80 px-2 py-0.5 font-mono text-[10px] text-[#A1A1AA] border border-white/[0.08]">
                      {product.category_keyword}
                    </span>
                  ) : null}
                </div>

                {/* Conteúdo */}
                <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                  <div className="space-y-1">
                    <h3
                      title={product.product_name}
                      className="text-sm font-medium text-[#F4F4F5] line-clamp-2 leading-snug"
                    >
                      {product.product_name}
                    </h3>
                    <div className="flex items-center justify-between text-[11px] text-[#71717A]">
                      <span className="truncate">{product.shop_name}</span>
                      <span className="inline-flex items-center gap-1 text-amber-300/90 shrink-0 font-mono">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {product.rating_star.toFixed(1)}
                      </span>
                    </div>
                  </div>

                  {/* Métricas */}
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-white/[0.08] bg-[#0A0A0B] p-2.5">
                    <div>
                      <p className="text-[10px] text-[#71717A]">Lucro Est.</p>
                      <p
                        className={cn(
                          "text-xs font-semibold font-mono",
                          hasNoCommission
                            ? "text-[#EF4444]"
                            : isBelowMinProfit
                              ? "text-[#A1A1AA]"
                              : "text-[#10B981]",
                        )}
                      >
                        {formatBRL(product.estimated_profit)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#71717A]">Comissão</p>
                      <p className="text-xs font-medium font-mono text-[#E4E4E7]">
                        {formatPercent(product.commission_rate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#71717A]">Preço</p>
                      <p className="text-xs font-medium font-mono text-[#A1A1AA]">
                        {formatBRL(product.price_min)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#71717A]">
                    <span>
                      Vendas:{" "}
                      <strong className="font-mono text-[#E4E4E7]">
                        {formatCompactNumber(product.sales)}
                      </strong>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyOfferLink(product.offer_link)
                        }
                        title="Copiar link de afiliado"
                        className="rounded p-1 text-[#71717A] hover:bg-[#18181B] hover:text-[#F4F4F5]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {product.offer_link ? (
                        <a
                          href={product.offer_link}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir oferta na Shopee"
                          className="rounded p-1 text-[#71717A] hover:bg-[#18181B] hover:text-[#F4F4F5]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}
                    </div>
                  </div>

                  {/* Ações */}
                  <div className="flex items-center gap-1.5 pt-1 border-t border-white/[0.06]">
                    <Button
                      variant="primary"
                      size="sm"
                      className="flex-1"
                      onClick={() => setModalProduct(product)}
                    >
                      <Clapperboard className="h-3.5 w-3.5" />
                      Gerar Vídeo
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setImageModalProduct(product)}
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Post
                    </Button>

                    {product.status === "ignorado" ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={updatingId === pageId}
                        onClick={() => void handleChangeStatus(pageId, "radar")}
                        title="Restaurar para o Radar"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={updatingId === pageId}
                        onClick={() =>
                          void handleChangeStatus(pageId, "ignorado")
                        }
                        title="Ignorar produto"
                        className="text-[#71717A] hover:text-[#EF4444]"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <GenerateVideoModal
        product={modalProduct}
        onClose={() => setModalProduct(null)}
        onSuccess={() => void reloadProducts()}
      />

      <GenerateImagePostModal
        product={imageModalProduct}
        onClose={() => setImageModalProduct(null)}
        onSuccess={() => void reloadProducts()}
      />
    </div>
  );
}
