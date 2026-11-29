"use client";

import React, { useId, useMemo, useState } from "react";
import type { ShopeeDailyPoint } from "@/lib/shopee-analytics";
import { formatBRL } from "@/lib/utils";

interface DailyCommissionChartProps {
  data: ShopeeDailyPoint[];
}

interface Coord {
  x: number;
  y: number;
  point: ShopeeDailyPoint;
}

function buildSmoothLinePath(coords: Coord[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;

  let path = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[i - 1] ?? coords[i];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[i + 2] ?? p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return path;
}

export function DailyCommissionChart({ data }: DailyCommissionChartProps) {
  const uid = useId().replace(/:/g, "");
  const areaGradientId = `area-${uid}`;
  const lineGradientId = `line-${uid}`;
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 360;
  const height = 160;
  const padLeft = 8;
  const padRight = 8;
  const padTop = 14;
  const padBottom = 22;
  const innerWidth = width - padLeft - padRight;
  const innerHeight = height - padTop - padBottom;

  const { coords, maxVal, linePath, areaPath } = useMemo(() => {
    const safeData = data.length > 0 ? data : [];
    const peak = Math.max(...safeData.map((d) => d.commission), 0);
    const scaleMax = peak > 0 ? peak * 1.15 : 10;

    const mapped: Coord[] = safeData.map((point, idx) => {
      const ratioX = safeData.length > 1 ? idx / (safeData.length - 1) : 0.5;
      const x = padLeft + ratioX * innerWidth;
      const clampedY = Math.max(0, Math.min(1, point.commission / scaleMax));
      const y = padTop + innerHeight - clampedY * innerHeight;
      return { x, y, point };
    });

    const line = buildSmoothLinePath(mapped);
    const baselineY = padTop + innerHeight;
    const area =
      mapped.length > 0
        ? `${line} L ${mapped[mapped.length - 1].x.toFixed(2)} ${baselineY} L ${mapped[0].x.toFixed(2)} ${baselineY} Z`
        : "";

    return {
      coords: mapped,
      maxVal: peak,
      linePath: line,
      areaPath: area,
    };
  }, [data, innerHeight, innerWidth]);

  const activeCoord =
    hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : null;

  return (
    <div className="relative select-none">
      {/* Tooltip */}
      {activeCoord ? (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-fuchsia-500/30 bg-[#09090d] px-2.5 py-1.5 shadow-xl"
          style={{
            left: `${Math.min(82, Math.max(18, (activeCoord.x / width) * 100))}%`,
          }}
        >
          <p className="font-mono text-[10px] text-[#71717A]">
            {activeCoord.point.label}
          </p>
          <p className="font-mono text-xs font-semibold text-[#10B981]">
            {formatBRL(activeCoord.point.commission)}
          </p>
          <p className="font-mono text-[10px] text-[#A1A1AA]">
            {activeCoord.point.orders}{" "}
            {activeCoord.point.orders === 1 ? "venda" : "vendas"}
          </p>
        </div>
      ) : null}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[160px] overflow-visible"
        role="img"
        aria-label="Evolução diária de comissões dos últimos 14 dias"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={areaGradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0.32" />
            <stop offset="55%" stopColor="#ec4899" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#ec4899" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={lineGradientId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
        </defs>

        {/* Linhas de grade sutis */}
        {[0.25, 0.5, 0.75, 1].map((fraction) => {
          const y = padTop + innerHeight * fraction;
          return (
            <line
              key={fraction}
              x1={padLeft}
              x2={width - padRight}
              y1={y}
              y2={y}
              stroke="rgba(255,255,255,0.06)"
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Área e linha suave roxo -> magenta */}
        {areaPath ? (
          <path d={areaPath} fill={`url(#${areaGradientId})`} />
        ) : null}
        {linePath ? (
          <path
            d={linePath}
            fill="none"
            stroke={`url(#${lineGradientId})`}
            strokeWidth={2}
            strokeLinecap="round"
          />
        ) : null}

        {/* Guia e ponto ativo */}
        {activeCoord ? (
          <>
            <line
              x1={activeCoord.x}
              x2={activeCoord.x}
              y1={padTop}
              y2={padTop + innerHeight}
              stroke="rgba(236, 72, 153, 0.4)"
              strokeDasharray="3 3"
            />
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={4}
              fill="#ec4899"
              stroke="#060608"
              strokeWidth={2}
            />
          </>
        ) : null}

        {/* Rótulos do eixo X */}
        {coords.map((c, idx) => {
          const showLabel =
            idx === 0 ||
            idx === Math.floor(coords.length / 2) ||
            idx === coords.length - 1;
          if (!showLabel) return null;
          return (
            <text
              key={c.point.date}
              x={c.x}
              y={height - 4}
              textAnchor={
                idx === 0
                  ? "start"
                  : idx === coords.length - 1
                    ? "end"
                    : "middle"
              }
              fill="#71717A"
              fontSize="10"
              fontFamily="var(--font-jetbrains), monospace"
            >
              {c.point.label}
            </text>
          );
        })}

        {/* Áreas invisíveis para hover preciso por dia */}
        {coords.map((c, idx) => {
          const step =
            coords.length > 1 ? innerWidth / (coords.length - 1) : innerWidth;
          return (
            <rect
              key={c.point.date}
              x={c.x - step / 2}
              y={padTop}
              width={step}
              height={innerHeight}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          );
        })}
      </svg>

      {maxVal === 0 ? (
        <p className="mt-1 text-center text-[11px] text-[#71717A]">
          Sem comissões registradas nos últimos 14 dias
        </p>
      ) : null}
    </div>
  );
}
