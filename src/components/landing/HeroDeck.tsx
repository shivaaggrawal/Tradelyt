"use client";

import { Play } from "lucide-react";

const MINI_CANDLES = [
  { x: 18, o: 68, h: 60, l: 76, c: 63, up: true },
  { x: 34, o: 63, h: 55, l: 70, c: 66, up: false },
  { x: 50, o: 66, h: 56, l: 72, c: 58, up: true },
  { x: 66, o: 58, h: 48, l: 64, c: 50, up: true },
  { x: 82, o: 50, h: 42, l: 58, c: 55, up: false },
  { x: 98, o: 55, h: 44, l: 62, c: 46, up: true },
  { x: 114, o: 46, h: 36, l: 52, c: 40, up: true },
  { x: 130, o: 40, h: 32, l: 48, c: 43, up: false },
  { x: 146, o: 43, h: 28, l: 48, c: 31, up: true },
  { x: 162, o: 31, h: 22, l: 38, c: 26, up: true },
  { x: 178, o: 26, h: 18, l: 34, c: 29, up: false },
  { x: 194, o: 29, h: 14, l: 32, c: 19, up: true },
  { x: 210, o: 19, h: 11, l: 26, c: 15, up: true },
];

export default function HeroDeck() {
  return (
    <div className="group relative mx-auto h-[320px] w-full max-w-[540px] sm:h-[390px] lg:h-[420px]">
      {/* Back Card 1: Clean light-accent watchlist sheet (subtle echo of reference deck) */}
      <div
        className="animate-deck-enter absolute top-0 right-10 h-[195px] w-[72%] -rotate-6 rounded-2xl border border-white/20 bg-[#f2f3f5] p-3.5 text-[#0d0d11] shadow-2xl transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-3 group-hover:-rotate-[9deg] sm:h-[225px]"
        style={{ animationDelay: "180ms" }}
      >
        <div className="flex items-center justify-between border-b border-black/10 pb-2">
          <span className="font-mono text-[10px] font-semibold tracking-wider text-black/60">
            NSE WATCHLIST · 1D
          </span>
          <span className="rounded-full bg-[#26a69a]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#147d73]">
            SEEDED
          </span>
        </div>
        <div className="mt-2.5 space-y-1.5 font-mono text-[11px]">
          {[
            ["RELIANCE", "₹2,948.60", "+1.42%", true],
            ["TCS", "₹4,112.25", "+0.86%", true],
            ["HDFCBANK", "₹1,684.10", "-0.48%", false],
            ["INFY", "₹1,842.90", "+1.15%", true],
          ].map(([sym, price, chg, up]) => (
            <div
              key={sym as string}
              className="flex items-center justify-between rounded-md bg-black/[0.04] px-2.5 py-1.5"
            >
              <span className="font-semibold">{sym}</span>
              <span className="text-black/70">{price}</span>
              <span className={up ? "font-semibold text-[#147d73]" : "font-semibold text-[#c93431]"}>
                {chg}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Middle Card 2: Acid-lime rim Intraday 4x Margin card */}
      <div
        className="animate-deck-enter absolute top-14 right-4 h-[185px] w-[70%] rotate-[2deg] rounded-2xl border border-[#c4ff4d]/50 bg-[#12131a] p-4 shadow-2xl transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-2 group-hover:-translate-y-1 group-hover:rotate-[5deg] sm:top-16 sm:h-[215px]"
        style={{ animationDelay: "300ms" }}
      >
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] tracking-widest text-[#c4ff4d]">
            INTRADAY · MIS 4×
          </span>
          <span className="rounded bg-[#c4ff4d]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#c4ff4d]">
            25% MARGIN
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-white/10 bg-black/40 p-2.5">
            <p className="text-[10px] text-[#8d909c]">Cash Balance</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#f4f4f6]">₹1,00,000</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/40 p-2.5">
            <p className="text-[10px] text-[#8d909c]">Buying Power</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#c4ff4d]">₹4,00,000</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center font-mono text-[11px] font-semibold">
          <div className="rounded-lg bg-[#26a69a] py-2 text-white">BUY / LONG</div>
          <div className="rounded-lg bg-[#ef5350] py-2 text-white">SHORT SELL</div>
        </div>
      </div>

      {/* Front Hero Card 3: Violet-accented live Replay Chart Preview */}
      <div
        className="animate-deck-enter absolute right-0 bottom-0 h-[210px] w-[86%] -rotate-[1.5deg] rounded-2xl border border-white/15 bg-[#0b0c10] p-3.5 shadow-[0_28px_80px_rgba(0,0,0,0.85)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-2 group-hover:rotate-0 sm:h-[240px]"
        style={{ animationDelay: "420ms" }}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#c4ff4d]" />
            <span className="font-mono text-[11px] font-semibold text-[#f4f4f6]">
              RELIANCE.NS · 1m Replay
            </span>
          </div>
          <span className="font-mono text-[10px] text-[#9a9ba5]">11:42 IST</span>
        </div>

        <svg
          viewBox="0 0 230 92"
          className="mt-2 h-[112px] w-full sm:h-[132px]"
          role="img"
          aria-label="Historical candlestick replay chart preview"
        >
          {[22, 46, 70].map((y) => (
            <line
              key={y}
              x1="0"
              x2="230"
              y1={y}
              y2={y}
              stroke="rgba(255,255,255,0.06)"
              strokeDasharray="3 3"
            />
          ))}
          <line
            x1="0"
            x2="230"
            y1="50"
            y2="50"
            stroke="#26a69a"
            strokeWidth="1"
            strokeDasharray="4 3"
            opacity="0.7"
          />
          {MINI_CANDLES.map((c) => {
            const top = Math.min(c.o, c.c);
            const h = Math.max(3, Math.abs(c.c - c.o));
            const color = c.up ? "#26a69a" : "#ef5350";
            return (
              <g key={c.x}>
                <line x1={c.x} x2={c.x} y1={c.h} y2={c.l} stroke={color} strokeWidth="1.4" />
                <rect x={c.x - 4} y={top} width="8" height={h} rx="1" fill={color} />
              </g>
            );
          })}
          <polygon points="82,66 78,73 86,73" fill="#c4ff4d" />
        </svg>

        <div className="mt-1.5 flex items-center gap-2.5 rounded-lg border border-white/10 bg-[#121318] px-2.5 py-1.5">
          <span className="inline-flex h-5 items-center gap-1 rounded bg-[#c4ff4d] px-1.5 font-mono text-[10px] font-bold text-[#0d0d11]">
            <Play className="h-2.5 w-2.5" aria-hidden="true" />
            5×
          </span>
          <div className="relative h-1 flex-1 rounded-full bg-white/10">
            <div className="bg-gradient-accent h-full w-[58%] rounded-full" />
          </div>
          <span className="font-mono text-[10px] text-[#9a9ba5]">148 / 375</span>
        </div>
      </div>
    </div>
  );
}
