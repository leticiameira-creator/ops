import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { OpsProvider } from "@/components/layout/OpsContext";
import { ToastProvider } from "@/components/ui/toast";
import { isMockMode } from "@/lib/env";
import { getOpsKpis } from "@/lib/notion-service";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "Ops — Content & Commerce Hub",
  description:
    "Painel de comando de alta precisão para Afiliado Shopee, Distribuição YouTube/Instagram e Copiloto Hermes.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [initialKpis, mockMode] = await Promise.all([
    getOpsKpis(),
    Promise.resolve(isMockMode()),
  ]);

  return (
    <html lang="pt-BR" className="dark">
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans antialiased bg-[#060608] text-[#F4F4F5]`}
      >
        <ToastProvider>
          <OpsProvider initialKpis={initialKpis} initialMockMode={mockMode}>
            <AppShell>{children}</AppShell>
          </OpsProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
