import { NextRequest, NextResponse } from "next/server";
import { OPS_SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ALLOWED_VIDEO_HOST = "n8n.mirau.com.br";

function sanitizeMp4Filename(raw: string | null): string {
  const withoutExt = (raw ?? "")
    .trim()
    .replace(/\.mp4$/i, "");
  const cleaned = withoutExt
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 80);

  return `${cleaned || "video"}.mp4`;
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(OPS_SESSION_COOKIE)?.value;
  const session = await verifySessionToken(token);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const rawUrl = request.nextUrl.searchParams.get("url")?.trim() ?? "";
  if (!rawUrl) {
    return NextResponse.json(
      { error: "Parâmetro url é obrigatório." },
      { status: 400 },
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return NextResponse.json(
      { error: "URL de vídeo inválida." },
      { status: 400 },
    );
  }

  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.hostname.toLowerCase() !== ALLOWED_VIDEO_HOST ||
    parsedUrl.username ||
    parsedUrl.password
  ) {
    return NextResponse.json(
      { error: "Host não autorizado para download." },
      { status: 403 },
    );
  }

  const filename = sanitizeMp4Filename(
    request.nextUrl.searchParams.get("filename"),
  );

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(parsedUrl.toString(), {
      method: "GET",
      cache: "no-store",
      redirect: "error",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Falha ao baixar vídeo do servidor de mídia.",
        detail: err instanceof Error ? err.message : "Erro de rede.",
      },
      { status: 502 },
    );
  }

  if (!upstreamRes.ok || !upstreamRes.body) {
    return NextResponse.json(
      {
        error: `Servidor de mídia retornou HTTP ${upstreamRes.status}.`,
      },
      { status: upstreamRes.status >= 400 ? upstreamRes.status : 502 },
    );
  }

  const headers = new Headers();
  headers.set("Content-Type", "video/mp4");
  headers.set("Content-Disposition", `attachment; filename="${filename}"`);
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");

  const contentLength = upstreamRes.headers.get("content-length");
  if (contentLength) {
    headers.set("Content-Length", contentLength);
  }

  return new Response(upstreamRes.body, {
    status: 200,
    headers,
  });
}
