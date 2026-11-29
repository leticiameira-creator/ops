import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#0A0A0B",
        card: "#111113",
        elevated: "#18181B",
        subtle: "rgba(255, 255, 255, 0.08)",
        shopee: "#F97316",
        emerald: {
          ops: "#10B981",
        },
        danger: "#EF4444",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains)", "monospace"],
      },
      boxShadow: {
        cockpit: "0 0 0 1px rgba(255, 255, 255, 0.08), 0 12px 32px -12px rgba(0, 0, 0, 0.8)",
      },
    },
  },
  plugins: [],
};

export default config;
