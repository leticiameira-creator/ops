"use client";

import React from "react";

interface StarPoint {
  cx: number;
  cy: number;
  r: number;
  o: number;
  warm?: boolean;
}

// ~50 static discrete stars concentrated in the upper/mid sky
const STATIC_STARS: StarPoint[] = [
  { cx: 52, cy: 48, r: 0.85, o: 0.34 },
  { cx: 118, cy: 132, r: 0.7, o: 0.24 },
  { cx: 176, cy: 66, r: 1.0, o: 0.42 },
  { cx: 244, cy: 184, r: 0.75, o: 0.25 },
  { cx: 298, cy: 42, r: 0.85, o: 0.32 },
  { cx: 362, cy: 118, r: 0.9, o: 0.35, warm: true },
  { cx: 418, cy: 238, r: 0.7, o: 0.22 },
  { cx: 486, cy: 78, r: 1.05, o: 0.44 },
  { cx: 544, cy: 162, r: 0.8, o: 0.28 },
  { cx: 612, cy: 36, r: 0.85, o: 0.34 },
  { cx: 678, cy: 204, r: 0.75, o: 0.24 },
  { cx: 742, cy: 96, r: 1.0, o: 0.4 },
  { cx: 806, cy: 52, r: 0.7, o: 0.26, warm: true },
  { cx: 868, cy: 158, r: 0.9, o: 0.36 },
  { cx: 932, cy: 84, r: 1.1, o: 0.45 },
  { cx: 998, cy: 218, r: 0.75, o: 0.22 },
  { cx: 1058, cy: 44, r: 0.85, o: 0.36 },
  { cx: 1126, cy: 138, r: 1.0, o: 0.42, warm: true },
  { cx: 1192, cy: 74, r: 0.8, o: 0.3 },
  { cx: 1254, cy: 196, r: 0.95, o: 0.34 },
  { cx: 1318, cy: 58, r: 1.1, o: 0.46 },
  { cx: 1384, cy: 146, r: 0.8, o: 0.28 },
  { cx: 84, cy: 286, r: 0.75, o: 0.22 },
  { cx: 148, cy: 356, r: 0.8, o: 0.25 },
  { cx: 214, cy: 312, r: 0.9, o: 0.28, warm: true },
  { cx: 332, cy: 294, r: 0.7, o: 0.2 },
  { cx: 452, cy: 342, r: 0.85, o: 0.24 },
  { cx: 572, cy: 288, r: 0.95, o: 0.3 },
  { cx: 646, cy: 368, r: 0.75, o: 0.21 },
  { cx: 718, cy: 316, r: 0.85, o: 0.26 },
  { cx: 784, cy: 266, r: 0.7, o: 0.23 },
  { cx: 842, cy: 382, r: 0.9, o: 0.24, warm: true },
  { cx: 904, cy: 304, r: 0.8, o: 0.28 },
  { cx: 974, cy: 354, r: 0.75, o: 0.22 },
  { cx: 1036, cy: 282, r: 0.95, o: 0.3 },
  { cx: 1102, cy: 338, r: 0.8, o: 0.25 },
  { cx: 1168, cy: 264, r: 0.75, o: 0.24 },
  { cx: 1228, cy: 326, r: 0.9, o: 0.29 },
  { cx: 1296, cy: 274, r: 0.8, o: 0.26, warm: true },
  { cx: 1362, cy: 348, r: 0.75, o: 0.22 },
  { cx: 1412, cy: 228, r: 0.85, o: 0.3 },
  { cx: 38, cy: 194, r: 0.7, o: 0.22 },
  { cx: 274, cy: 112, r: 0.75, o: 0.28 },
  { cx: 518, cy: 122, r: 0.8, o: 0.32 },
  { cx: 696, cy: 54, r: 0.9, o: 0.36 },
  { cx: 888, cy: 118, r: 0.75, o: 0.27 },
  { cx: 1084, cy: 192, r: 0.85, o: 0.31 },
  { cx: 1272, cy: 116, r: 0.9, o: 0.38 },
  { cx: 1344, cy: 198, r: 0.7, o: 0.24 },
  { cx: 196, cy: 236, r: 0.75, o: 0.23 },
];

const TWINKLE_FAST: Array<Pick<StarPoint, "cx" | "cy" | "r" | "warm">> = [
  { cx: 162, cy: 114, r: 1.2 },
  { cx: 438, cy: 148, r: 1.15, warm: true },
  { cx: 762, cy: 174, r: 1.25 },
  { cx: 1018, cy: 104, r: 1.2 },
  { cx: 1284, cy: 88, r: 1.3, warm: true },
  { cx: 1396, cy: 294, r: 1.1 },
];

const TWINKLE_SLOW: Array<Pick<StarPoint, "cx" | "cy" | "r" | "warm">> = [
  { cx: 94, cy: 76, r: 1.15 },
  { cx: 318, cy: 196, r: 1.2, warm: true },
  { cx: 598, cy: 86, r: 1.25 },
  { cx: 856, cy: 224, r: 1.15 },
  { cx: 1146, cy: 168, r: 1.3 },
  { cx: 1336, cy: 118, r: 1.2, warm: true },
];

// Ridge paths (viewBox 0 0 1440 420 / 380 / 320)
const BACK_RIDGE =
  "M0 248 L74 202 L148 228 L236 146 L318 192 L404 128 L492 184 L578 106 L674 176 L758 122 L848 164 L934 78 L1026 154 L1116 94 L1204 162 L1292 86 L1378 148 L1440 124";
const BACK_FILL = `${BACK_RIDGE} L1440 420 L0 420 Z`;

const MID_RIDGE =
  "M0 232 L92 184 L182 214 L274 156 L368 206 L466 138 L562 198 L658 146 L748 188 L842 122 L944 186 L1042 134 L1138 192 L1238 128 L1342 182 L1440 148";
const MID_FILL = `${MID_RIDGE} L1440 380 L0 380 Z`;

const FRONT_FILL =
  "M0 206 L112 178 L218 208 L334 164 L446 202 L564 172 L688 214 L806 168 L924 204 L1046 162 L1172 198 L1296 158 L1440 192 L1440 320 L0 320 Z";

function CosmicBackgroundInner() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-[#060608]"
    >
      {/* 1. Light Starfield (static + 2 CSS-only twinkling groups + 1 shooting star) */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <g>
          {STATIC_STARS.map((star, idx) => (
            <circle
              key={`st-${idx}`}
              cx={star.cx}
              cy={star.cy}
              r={star.r}
              fill={star.warm ? "#fdba74" : "#f4f4f5"}
              fillOpacity={star.o}
            />
          ))}
        </g>

        <g className="animate-cosmic-twinkle-fast">
          {TWINKLE_FAST.map((star, idx) => (
            <circle
              key={`tf-${idx}`}
              cx={star.cx}
              cy={star.cy}
              r={star.r}
              fill={star.warm ? "#f9a8d4" : "#e9d5ff"}
            />
          ))}
        </g>

        <g className="animate-cosmic-twinkle-slow">
          {TWINKLE_SLOW.map((star, idx) => (
            <circle
              key={`ts-${idx}`}
              cx={star.cx}
              cy={star.cy}
              r={star.r}
              fill={star.warm ? "#fdba74" : "#f4f4f5"}
            />
          ))}
        </g>
      </svg>

      {/* Discrete CSS shooting star (upper right) */}
      <span
        className="animate-cosmic-shoot absolute top-[14%] right-[14%] h-[1.5px] w-[76px] rounded-full"
        style={{
          background:
            "linear-gradient(90deg, rgba(244,244,245,0) 0%, rgba(236,72,153,0.45) 55%, rgba(255,255,255,0.95) 100%)",
        }}
      />

      {/* 2. Horizon Aurora Glow behind mountain peaks (radial-gradient only, zero blur filter) */}
      <div
        className="animate-cosmic-aurora-a absolute bottom-[12%] right-[4%] h-[420px] w-[760px]"
        style={{
          background:
            "radial-gradient(ellipse at 55% 65%, rgba(124, 58, 237, 0.18) 0%, rgba(168, 85, 247, 0.08) 38%, transparent 72%)",
        }}
      />
      <div
        className="animate-cosmic-aurora-b absolute bottom-[8%] left-[12%] h-[360px] w-[720px]"
        style={{
          background:
            "radial-gradient(ellipse at 45% 70%, rgba(236, 72, 153, 0.12) 0%, rgba(249, 115, 22, 0.06) 42%, transparent 72%)",
        }}
      />

      {/* 3. Layered Synth-Cosmic Mountain Silhouettes (~32% to 42% lower viewport) */}
      {/* Back Layer: tallest peaks, violet edge highlight */}
      <svg
        className="animate-cosmic-mtn-back absolute bottom-0 left-[-6%] h-[42vh] min-h-[270px] w-[112%]"
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="opsMtnBackGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#18132c" />
            <stop offset="100%" stopColor="#0c0a18" />
          </linearGradient>
        </defs>
        <path d={BACK_FILL} fill="url(#opsMtnBackGrad)" />
        <path
          d={BACK_RIDGE}
          fill="none"
          stroke="#a855f7"
          strokeOpacity="0.22"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {/* Subtle Mist Band between back and middle mountain layers */}
      <div
        className="animate-cosmic-mist absolute bottom-[8vh] left-[-8%] h-[22vh] min-h-[140px] w-[116%]"
        style={{
          background:
            "linear-gradient(to top, rgba(168, 85, 247, 0.07) 0%, rgba(236, 72, 153, 0.04) 45%, transparent 100%)",
        }}
      />

      {/* Middle Layer: opposite drift, magenta/violet rim light */}
      <svg
        className="animate-cosmic-mtn-mid absolute bottom-0 left-[-6%] h-[36vh] min-h-[225px] w-[112%]"
        viewBox="0 0 1440 380"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="opsMtnMidGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#110e20" />
            <stop offset="100%" stopColor="#090812" />
          </linearGradient>
        </defs>
        <path d={MID_FILL} fill="url(#opsMtnMidGrad)" />
        <path
          d={MID_RIDGE}
          fill="none"
          stroke="#ec4899"
          strokeOpacity="0.16"
          strokeWidth="1.4"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {/* Front Layer: grounded dark silhouette integrating seamlessly behind bottom chat bar */}
      <svg
        className="animate-cosmic-mtn-front absolute bottom-0 left-[-6%] h-[31vh] min-h-[185px] w-[112%]"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
      >
        <path d={FRONT_FILL} fill="#07070c" />
      </svg>
    </div>
  );
}

export const CosmicBackground = React.memo(CosmicBackgroundInner);
