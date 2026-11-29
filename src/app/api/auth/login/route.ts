import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  OPS_SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  isHttpsRequest,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().trim().min(1, "Informe o e-mail."),
  password: z.string().min(1, "Informe a senha."),
});

export async function POST(request: NextRequest) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Requisição JSON inválida." },
      { status: 400 },
    );
  }

  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Preencha e-mail e senha." },
      { status: 400 },
    );
  }

  const adminEmail = (process.env.OPS_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const adminPassword = process.env.OPS_ADMIN_PASSWORD ?? "";

  if (!adminEmail || !adminPassword) {
    return NextResponse.json(
      { error: "Credenciais de administrador não configuradas no servidor." },
      { status: 500 },
    );
  }

  const inputEmail = parsed.data.email.trim().toLowerCase();
  const inputPassword = parsed.data.password;

  if (inputEmail !== adminEmail || inputPassword !== adminPassword) {
    return NextResponse.json(
      { error: "E-mail ou senha inválidos." },
      { status: 401 },
    );
  }

  try {
    const token = await createSessionToken(inputEmail);
    const response = NextResponse.json({ ok: true });
    response.cookies.set({
      name: OPS_SESSION_COOKIE,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
      secure: isHttpsRequest(request),
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao gerar sessão autenticada.",
      },
      { status: 500 },
    );
  }
}
