"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";

interface Star {
  x: number;
  y: number;
  radius: number;
  baseAlpha: number;
  speed: number;
  phase: number;
  tint: string;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  alpha: number;
  life: number;
  maxLife: number;
}

export default function LoginPage() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastFrame = 0;
    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    let shootingStar: ShootingStar | null = null;
    let nextShootAt = performance.now() + 2600;

    const tints = [
      "255, 255, 255",
      "226, 232, 240",
      "216, 180, 254",
      "191, 219, 254",
    ];

    const initStars = () => {
      const count = Math.min(90, Math.max(50, Math.floor((width * height) / 16000)));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height * 0.82,
        radius: Math.random() * 1.35 + 0.35,
        baseAlpha: Math.random() * 0.55 + 0.2,
        speed: Math.random() * 0.0018 + 0.0007,
        phase: Math.random() * Math.PI * 2,
        tint: tints[Math.floor(Math.random() * tints.length)],
      }));
    };

    const handleResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initStars();
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    const render = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }

      if (now - lastFrame < 33) {
        rafId = window.requestAnimationFrame(render);
        return;
      }
      lastFrame = now;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        const twinkle = 0.55 + 0.45 * Math.sin(now * s.speed + s.phase);
        const rightBias = Math.min(1, 0.18 + (s.x / Math.max(width, 1)) * 0.95);
        const alpha = s.baseAlpha * twinkle * rightBias;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${s.tint}, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      if (!shootingStar && now >= nextShootAt) {
        const startX = width * (0.45 + Math.random() * 0.45);
        const startY = height * (0.06 + Math.random() * 0.25);
        shootingStar = {
          x: startX,
          y: startY,
          vx: -9 - Math.random() * 3.5,
          vy: 3.4 + Math.random() * 1.6,
          length: 90 + Math.random() * 55,
          alpha: 0,
          life: 0,
          maxLife: 24,
        };
        nextShootAt = now + 5500 + Math.random() * 4500;
      }

      if (shootingStar) {
        shootingStar.life += 1;
        shootingStar.x += shootingStar.vx;
        shootingStar.y += shootingStar.vy;

        const progress = shootingStar.life / shootingStar.maxLife;
        const fade =
          progress < 0.25
            ? progress / 0.25
            : Math.max(0, 1 - (progress - 0.25) / 0.75);

        const norm = Math.hypot(shootingStar.vx, shootingStar.vy) || 1;
        const tailX =
          shootingStar.x - (shootingStar.vx / norm) * shootingStar.length;
        const tailY =
          shootingStar.y - (shootingStar.vy / norm) * shootingStar.length;

        const grad = ctx.createLinearGradient(
          shootingStar.x,
          shootingStar.y,
          tailX,
          tailY,
        );
        grad.addColorStop(0, `rgba(255, 255, 255, ${(0.75 * fade).toFixed(3)})`);
        grad.addColorStop(
          0.4,
          `rgba(236, 72, 153, ${(0.28 * fade).toFixed(3)})`,
        );
        grad.addColorStop(1, "rgba(255, 255, 255, 0)");

        ctx.beginPath();
        ctx.moveTo(shootingStar.x, shootingStar.y);
        ctx.lineTo(tailX, tailY);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        if (shootingStar.life >= shootingStar.maxLife) {
          shootingStar = null;
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastFrame = performance.now();
        rafId = window.requestAnimationFrame(render);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    if (!document.hidden) {
      rafId = window.requestAnimationFrame(render);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const nx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
    const ny = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    setParallax({ x: nx, y: ny });
  };

  const triggerShake = () => {
    setShaking(false);
    window.requestAnimationFrame(() => {
      setShaking(true);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (!res.ok) {
        triggerShake();
        throw new Error(data.error || `Falha ao entrar (HTTP ${res.status})`);
      }

      router.replace("/");
      router.refresh();
    } catch (err) {
      triggerShake();
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Não foi possível autenticar. Tente novamente.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className="relative min-h-screen w-screen overflow-hidden bg-[#060608] text-white flex items-center"
    >
      {/* Camada 1: Céu noturno contínuo com brilho suave à direita */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 80% at 82% 35%, rgba(49, 27, 94, 0.34) 0%, rgba(16, 24, 58, 0.24) 42%, rgba(6, 6, 8, 0) 78%)",
        }}
      />

      {/* Camada 2: Duas nebulosas sutis em movimento lento */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-[8%] h-[420px] w-[420px] rounded-full bg-gradient-to-br from-[#7c3aed]/20 via-[#ec4899]/14 to-transparent blur-3xl animate-login-nebula-a"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[10%] right-[24%] h-[380px] w-[460px] rounded-full bg-gradient-to-tr from-[#1d4ed8]/20 via-[#6366f1]/12 to-transparent blur-3xl animate-login-nebula-b"
      />

      {/* Camada 3: Canvas leve de estrelas cintilantes + estrela cadente */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      />

      {/* Camada 4: Silhueta de montanhas em camadas com parallax suave */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[54vh] overflow-hidden"
      >
        {/* Montanhas distantes */}
        <svg
          viewBox="0 0 1440 420"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 h-full w-full transition-transform duration-500 ease-out"
          style={{
            transform: `translate3d(${(parallax.x * -10).toFixed(1)}px, ${(parallax.y * -4).toFixed(1)}px, 0) scale(1.04)`,
          }}
        >
          <path
            d="M0,420 L0,330 Q180,310 340,340 T690,295 T980,225 L1145,145 L1290,235 L1440,175 L1440,420 Z"
            fill="rgba(24, 24, 42, 0.65)"
          />
        </svg>

        {/* Montanhas intermediárias */}
        <svg
          viewBox="0 0 1440 420"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 h-full w-full transition-transform duration-300 ease-out"
          style={{
            transform: `translate3d(${(parallax.x * -18).toFixed(1)}px, ${(parallax.y * -8).toFixed(1)}px, 0) scale(1.06)`,
          }}
        >
          <path
            d="M0,420 L0,365 Q240,345 480,358 T870,275 L1035,195 L1210,280 L1365,205 L1440,240 L1440,420 Z"
            fill="rgba(14, 14, 24, 0.86)"
          />
        </svg>

        {/* Silhueta de primeiro plano */}
        <svg
          viewBox="0 0 1440 420"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 h-full w-full transition-transform duration-200 ease-out"
          style={{
            transform: `translate3d(${(parallax.x * -26).toFixed(1)}px, ${(parallax.y * -12).toFixed(1)}px, 0) scale(1.08)`,
          }}
        >
          <path
            d="M0,420 L0,388 Q320,378 620,382 T990,315 L1180,255 L1335,320 L1440,285 L1440,420 Z"
            fill="#07070a"
          />
        </svg>
      </div>

      {/* Máscara horizontal contínua fundindo #060608 à esquerda para o céu à direita */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, #060608 0%, #060608 26%, rgba(6, 6, 8, 0.86) 46%, rgba(6, 6, 8, 0.35) 70%, rgba(6, 6, 8, 0.08) 100%)",
        }}
      />

      {/* Conteúdo: Formulário flutuando direto sobre o lado esquerdo */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-12 lg:px-20 py-12">
        <div
          className={
            shaking
              ? "w-full max-w-md animate-login-shake"
              : "w-full max-w-md"
          }
          onAnimationEnd={() => setShaking(false)}
        >
          {/* Logo minimalista 0/ Ops */}
          <div
            className="flex items-center gap-2.5 mb-10 animate-login-fade-up"
            style={{ animationDelay: "40ms" }}
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#141419]/90 text-white font-mono text-xs font-bold tracking-tighter">
              0/
            </div>
            <span className="text-base font-semibold tracking-tight text-white/95">
              Ops
            </span>
          </div>

          {/* Título bold branco puro com ponto gradiente pulsante */}
          <div
            className="mb-9 space-y-2 animate-login-fade-up"
            style={{ animationDelay: "120ms" }}
          >
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Faça o seu login
              <span
                aria-hidden="true"
                className="inline-block ml-1.5 h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-[#7c3aed] via-[#ec4899] to-[#fb923c] animate-pulse align-baseline"
              />
            </h1>
            <p className="text-sm text-[#A1A1AA]">
              Acesso exclusivo ao painel operacional
            </p>
          </div>

          {/* Formulário flutuante (sem card, sem caixa, sem borda) */}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div
              className="space-y-2 animate-login-fade-up"
              style={{ animationDelay: "200ms" }}
            >
              <label
                htmlFor="login-email"
                className="block text-xs font-medium text-[#A1A1AA]"
              >
                E-mail
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@seudominio.com"
                disabled={loading}
                className="h-12 w-full rounded-xl bg-[#141419]/90 px-4 text-sm text-white placeholder:text-[#52525B] outline-none transition-all duration-200 focus:bg-[#181820] focus:ring-2 focus:ring-[#ec4899]/40 focus:shadow-[0_0_24px_rgba(124,58,237,0.28)] disabled:opacity-50"
              />
            </div>

            <div
              className="space-y-2 animate-login-fade-up"
              style={{ animationDelay: "280ms" }}
            >
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-[#A1A1AA]"
              >
                Senha
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  disabled={loading}
                  className="h-12 w-full rounded-xl bg-[#141419]/90 pl-4 pr-12 text-sm text-white placeholder:text-[#52525B] outline-none transition-all duration-200 focus:bg-[#181820] focus:ring-2 focus:ring-[#ec4899]/40 focus:shadow-[0_0_24px_rgba(124,58,237,0.28)] disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  title={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#71717A] hover:text-white transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {errorMsg ? (
              <div
                role="alert"
                className="flex items-center gap-2 pt-0.5 text-xs text-red-400"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            <div
              className="pt-3 animate-login-fade-up"
              style={{ animationDelay: "360ms" }}
            >
              <div className="relative group">
                {/* Glow difuso abaixo do botão */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-2 -bottom-2 top-2 rounded-2xl bg-gradient-to-r from-[#4f46e5]/45 via-[#ec4899]/40 to-[#fb923c]/40 blur-xl opacity-70 transition-opacity duration-300 group-hover:opacity-100"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-[#4f46e5] via-[#ec4899] to-[#fb923c] animate-login-gradient px-6 text-sm font-semibold text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:pointer-events-none disabled:opacity-60"
                >
                  {/* Shimmer suave no hover */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
                  />
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Entrando no Ops...</span>
                    </>
                  ) : (
                    <span>Entrar no Ops</span>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
