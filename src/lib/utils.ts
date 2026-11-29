import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return brlFormatter.format(safe);
}

/**
 * Formats a fractional commission rate (e.g. 0.14) or already-percentage number
 * when isPercent=true into a Brazilian percentage string.
 */
export function formatPercent(value: number, isPercent = false): string {
  const pct = isPercent ? value : value * 100;
  return `${pct.toFixed(pct % 1 === 0 ? 0 : 1).replace(".", ",")}%`;
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(".", ",")}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(".", ",")}k`;
  }
  return new Intl.NumberFormat("pt-BR").format(value);
}

const dateFormatterBR = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

export function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return dateFormatterBR.format(parsed);
}

export function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  // Format in America/Sao_Paulo so SSR and client match cleanly
  const parts = new Intl.DateTimeFormat("sv-SE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/Sao_Paulo",
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  if (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    navigator.clipboard?.writeText
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback via textarea abaixo para contextos HTTP/IP local
    }
  }

  if (typeof document === "undefined") return false;

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "-9999px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);

  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

function extractContentFromNotionNode(node: unknown): string | null {
  if (!node || typeof node !== "object") return null;

  if (Array.isArray(node)) {
    const parts = node
      .map((item) => extractContentFromNotionNode(item))
      .filter((part): part is string => Boolean(part));
    return parts.length > 0 ? parts.join("") : null;
  }

  const record = node as Record<string, unknown>;
  if (Array.isArray(record.rich_text)) {
    return extractContentFromNotionNode(record.rich_text);
  }
  if (record.text && typeof record.text === "object") {
    const textObj = record.text as Record<string, unknown>;
    if (typeof textObj.content === "string") {
      return textObj.content;
    }
  }
  if (typeof record.content === "string") {
    return record.content;
  }
  if (typeof record.plain_text === "string") {
    return record.plain_text;
  }

  for (const val of Object.values(record)) {
    const nested = extractContentFromNotionNode(val);
    if (nested) return nested;
  }
  return null;
}

export function cleanFlowPrompt(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";

  const looksLikeNotionJson =
    trimmed.includes('"rich_text"') ||
    trimmed.includes('"Notas Refacao"') ||
    (trimmed.startsWith("{") && trimmed.includes('"content"'));

  if (!looksLikeNotionJson) {
    return trimmed;
  }

  const normalizedCandidate = trimmed.replace(/,\s*$/, "");
  const jsonCandidates = [normalizedCandidate, `{${normalizedCandidate}}`];

  for (const candidate of jsonCandidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      const extracted = extractContentFromNotionNode(parsed);
      if (extracted !== null) {
        return extracted.trim();
      }
    } catch {
      // Tenta o próximo formato ou fallback regex
    }
  }

  const regexMatches = Array.from(
    trimmed.matchAll(/"content"\s*:\s*"((?:\\.|[^"\\])*)"/g),
  );
  if (regexMatches.length > 0) {
    const decoded = regexMatches
      .map((match) => {
        try {
          return JSON.parse(`"${match[1]}"`) as string;
        } catch {
          return match[1];
        }
      })
      .join("");
    return decoded.trim();
  }

  return trimmed;
}

export function isMp4VideoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    return false;
  }
  try {
    const pathname = new URL(trimmed).pathname.toLowerCase();
    return (
      pathname.endsWith(".mp4") ||
      pathname.endsWith(".webm") ||
      pathname.endsWith(".mov") ||
      pathname.endsWith(".m4v")
    );
  } catch {
    return trimmed.includes(".mp4");
  }
}
