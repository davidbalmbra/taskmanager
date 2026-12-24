"use client";

import { memo } from "react";
import type { WallConfig } from "@/lib/wallboards-shared";

/** A repeatable scatter, so the sky doesn't reshuffle each time the board redraws. */
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const auroraColor = (n: number, pct: number) => `color-mix(in oklab, var(--tm-aurora-${n}) ${pct}%, transparent)`;

function Aurora() {
  return (
    <>
      {["a", "b", "c"].map((k, i) => (
        <div
          key={k}
          className="wall-loop absolute left-0 top-0 h-[70%] w-[55%] rounded-full"
          style={{ background: `radial-gradient(closest-side, ${auroraColor(i + 1, 50)}, transparent)`, animation: `wall-drift-${k} ${26 + i * 7}s ease-in-out infinite` }}
        />
      ))}
    </>
  );
}

function Stars() {
  return (
    <>
      <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 70% 0%, ${auroraColor(1, 28)}, transparent 60%), radial-gradient(ellipse at 10% 100%, ${auroraColor(3, 20)}, transparent 55%)` }} />
      {Array.from({ length: 90 }, (_, i) => {
        const size = 2 + rnd(i, 3) * 4;
        return (
          <span
            key={i}
            className="wall-loop absolute rounded-full bg-white"
            style={{ left: `${rnd(i, 1) * 100}%`, top: `${rnd(i, 2) * 100}%`, width: size, height: size, opacity: 0.4, animation: `wall-twinkle ${3 + rnd(i, 4) * 6}s ease-in-out ${-rnd(i, 5) * 9}s infinite` }}
          />
        );
      })}
      {[0, 1, 2].map((i) => (
        <span
          key={`s${i}`}
          className="wall-loop absolute h-[3px] w-48 rounded-full opacity-0"
          style={{ left: `${8 + i * 26}%`, top: `${6 + i * 12}%`, background: "linear-gradient(90deg, transparent, var(--color-white))", animation: `wall-shoot ${13 + i * 5}s linear ${3 + i * 6}s infinite` }}
        />
      ))}
    </>
  );
}

function Waves() {
  return (
    <>
      {[0, 1, 2].map((i) => {
        const a = 60 + i * 24;
        // Two identical periods side by side, so sliding by half loops without a seam.
        const d = `M0 200 Q 300 ${200 - a} 600 200 T 1200 200 T 1800 200 T 2400 200 V 600 H 0 Z`;
        return (
          <svg
            key={i}
            viewBox="0 0 2400 600"
            preserveAspectRatio="none"
            className="wall-loop absolute left-0 w-[200%]"
            style={{ bottom: `${-12 + (2 - i) * 9}%`, height: "55%", animation: `wall-slide-half ${22 + i * 11}s linear infinite ${i % 2 ? "reverse" : ""}` }}
            aria-hidden
          >
            <path d={d} fill={auroraColor(i + 1, 26)} />
          </svg>
        );
      })}
    </>
  );
}

function Grid() {
  return (
    <>
      <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 0%, ${auroraColor(1, 35)}, transparent 65%)` }} />
      <div className="absolute inset-x-[-30%] bottom-0 h-[75%] overflow-hidden" style={{ transform: "perspective(700px) rotateX(58deg)", transformOrigin: "bottom", maskImage: "linear-gradient(transparent, black 70%)" }}>
        <div
          className="wall-loop absolute inset-x-0 -top-20 bottom-0"
          style={{
            backgroundImage: `linear-gradient(${auroraColor(2, 60)} 2px, transparent 2px), linear-gradient(90deg, ${auroraColor(1, 60)} 2px, transparent 2px)`,
            backgroundSize: "80px 80px",
            animation: "wall-grid 3.5s linear infinite",
          }}
        />
      </div>
    </>
  );
}

function Bubbles() {
  return (
    <>
      <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 110%, ${auroraColor(1, 40)}, transparent 65%)` }} />
      {Array.from({ length: 26 }, (_, i) => {
        const size = 24 + rnd(i, 1) * 110;
        const t = 16 + rnd(i, 4) * 22;
        return (
          <span
            key={i}
            className="wall-loop absolute rounded-full"
            style={{
              left: `${rnd(i, 2) * 100}%`, bottom: -160, width: size, height: size,
              background: `radial-gradient(circle at 32% 28%, color-mix(in oklab, var(--color-white) 35%, transparent), ${auroraColor((i % 3) + 1, 30)} 45%, transparent 72%)`,
              animation: `wall-rise ${t}s linear ${-rnd(i, 5) * t}s infinite`,
            }}
          />
        );
      })}
    </>
  );
}

export const WallBackground = memo(function WallBackground({ kind }: { kind: WallConfig["background"] }) {
  const Kind = { aurora: Aurora, stars: Stars, waves: Waves, grid: Grid, bubbles: Bubbles, none: null }[kind];
  return <div className="pointer-events-none absolute inset-0 overflow-hidden bg-zinc-950" aria-hidden>{Kind && <Kind />}</div>;
});
