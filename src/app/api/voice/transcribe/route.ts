import { NextRequest, NextResponse } from "next/server";
import { getServerEnv, isMockMode } from "@/lib/env";

export const dynamic = "force-dynamic";

const MOCK_VOICE_TRANSCRIPTS = [
  "Top 3 ofertas com maior lucro hoje",
  "Listar vídeos pendentes na fila de aprovação",
  "Buscar ofertas de cozinha com maior comissão",
];

export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Esperado multipart/form-data com campo 'file'." },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!file || !(file instanceof Blob)) {
    return NextResponse.json(
      { error: "Campo de áudio 'file' obrigatório." },
      { status: 400 },
    );
  }

  if (file.size === 0) {
    return NextResponse.json(
      { error: "Arquivo de áudio vazio." },
      { status: 400 },
    );
  }

  if (file.size > 25 * 1024 * 1024) {
    return NextResponse.json(
      { error: "Áudio excede o limite de 25MB." },
      { status: 413 },
    );
  }

  const env = getServerEnv();
  const mockMode = isMockMode();

  if (!mockMode && env.groqApiKey) {
    try {
      const groqBody = new FormData();
      const filename =
        file instanceof File && file.name ? file.name : "gravacao.webm";
      groqBody.append("file", file, filename);
      groqBody.append("model", "whisper-large-v3-turbo");
      groqBody.append("language", "pt");
      groqBody.append("response_format", "json");

      const res = await fetch(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.groqApiKey}`,
          },
          body: groqBody,
          cache: "no-store",
        },
      );

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        return NextResponse.json(
          {
            error: `Groq Whisper retornou HTTP ${res.status}`,
            detail: errBody.slice(0, 300),
          },
          { status: 502 },
        );
      }

      const data = (await res.json()) as { text?: string };
      return NextResponse.json({
        text: (data.text ?? "").trim(),
        mock: false,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error: "Falha ao transcrever áudio na Groq API",
          detail: err instanceof Error ? err.message : "Erro de conexão",
        },
        { status: 502 },
      );
    }
  }

  if (!mockMode && !env.groqApiKey) {
    return NextResponse.json(
      { error: "GROQ_API_KEY não configurada no servidor." },
      { status: 503 },
    );
  }

  // Modo Mock: retorna transcrição simulada realista em português
  const idx = file.size % MOCK_VOICE_TRANSCRIPTS.length;
  return NextResponse.json({
    text: MOCK_VOICE_TRANSCRIPTS[idx],
    mock: true,
  });
}
