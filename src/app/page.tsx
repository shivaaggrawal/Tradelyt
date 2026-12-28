import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AuthHeaderControls from "@/components/AuthHeaderControls";
import FlowDiagram from "@/components/landing/FlowDiagram";
import HeroDeck from "@/components/landing/HeroDeck";
import {
  HeadlineReveal,
  PixelField,
  Reveal,
  ScrollProgressBar,
} from "@/components/landing/MotionPrimitives";

const SAMPLE_INSTRUMENTS = [
  "NIFTY 50",
  "RELIANCE",
  "TCS",
  "HDFCBANK",
  "INFY",
  "ICICIBANK",
  "SBIN",
  "BHARTIARTL",
  "ITC",
  "LT",
  "KOTAKBANK",
  "AXISBANK",
  "HINDUNILVR",
  "BAJFINANCE",
  "MARUTI",
  "SUNPHARMA",
];

const TRADING_MODES = [
  {
    titleLines: ["Delivery", "CNC"],
    pills: ["1× cash", "Long-only", "Multi-day"],
    detail:
      "Full-cash equity simulation using 100% of available funds. Ideal for practicing position sizing and clean swing entries without leverage.",
  },
  {
    titleLines: ["Intraday", "MIS 4×"],
    pills: ["25% margin", "Long & Short", "EOD auto-exit"],
    detail:
      "Go long, short sell, cover, or flip positions during 1m replay with real-time margin tracking and automatic square-off on the final 15:30 IST candle.",
  },
  {
    titleLines: ["Limit / SL", "Triggers"],
    pills: ["Target price", "Session-only", "Candle touch"],
    detail:
      "Queue trigger orders ahead of price. Fills automatically when a replaying candle's high–low range touches your target price, with live % distance vs LTP.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-[#0d0d11] text-[#f4f4f6]">
      <ScrollProgressBar />

      {/* Minimal Sticky Header */}
      <header className="sticky top-0 z-40 h-[72px] border-b border-white/[0.08] bg-[#0d0d11]/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between px-5 sm:px-8">
          <Link
            href="/"
            className="font-display text-[17px] font-bold tracking-[-0.04em] text-[#f4f4f6] transition-opacity hover:opacity-85"
          >
            traydelyt<sup className="ml-0.5 text-[9px] font-normal text-[#8d909c]">™</sup>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
            {[
              ["#overview", "Overview"],
              ["#capabilities", "Replay Engine"],
              ["#modes", "Modes"],
              ["#instruments", "Instruments"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="group relative py-1 text-[13px] font-medium text-[#9a9ba5] transition-colors hover:text-[#f4f4f6]"
              >
                {label}
                <span className="bg-gradient-accent absolute bottom-0 left-0 h-px w-0 transition-all duration-300 group-hover:w-full" />
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <AuthHeaderControls />
            <Link
              href="/trade"
              className="hidden h-8 items-center justify-center rounded-full bg-brand px-4 text-xs font-semibold text-canvas transition-transform duration-200 hover:scale-[1.02] hover:bg-brand-hover sm:inline-flex"
            >
              Terminal
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="overview"
        className="relative overflow-hidden border-b border-white/[0.08] bg-[#0d0d11]"
      >
        <PixelField />
        <div
          aria-hidden="true"
          className="bg-editorial-dots pointer-events-none absolute inset-0 opacity-35 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_80%)]"
        />

        <div className="relative mx-auto max-w-[1400px] px-5 pt-14 pb-20 sm:px-8 sm:pt-20 lg:pt-24 lg:pb-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-8">
            {/* Left Typography Column */}
            <div className="lg:col-span-7">
              <p className="animate-hero-line max-w-xs text-[13px] leading-relaxed text-[#8d909c]">
                24/7 historical NSE market replay &amp; paper trading simulator.
              </p>

              <h1 className="font-display mt-8 text-[clamp(2.4rem,5.4vw,4.7rem)] font-bold leading-[1.02] tracking-[-0.04em]">
                <span className="block overflow-hidden pb-[0.04em]">
                  <span className="animate-hero-line block text-[#f4f4f6]" style={{ animationDelay: "60ms" }}>
                    Markets
                  </span>
                </span>
                <span className="block overflow-hidden pb-[0.04em]">
                  <span className="animate-hero-line block text-[#f4f4f6]" style={{ animationDelay: "150ms" }}>
                    that replay
                  </span>
                </span>
                <span className="block overflow-hidden pb-[0.06em]">
                  <span
                    className="animate-hero-line text-gradient-accent block"
                    style={{ animationDelay: "240ms" }}
                  >
                    on demand.
                  </span>
                </span>
              </h1>

              <p
                className="animate-hero-line mt-8 max-w-lg text-[15px] leading-relaxed text-[#9a9ba5] sm:text-base"
                style={{ animationDelay: "340ms" }}
              >
                <strong className="font-semibold text-[#f4f4f6]">Traydelyt</strong> simulates real
                Indian stock market sessions candle by candle with a{" "}
                <span className="font-mono text-[#f4f4f6]">₹1,00,000</span> guest wallet. Practice
                CNC delivery and <span className="font-mono text-[#c4ff4d]">4×</span> intraday
                shorting anytime — zero signup required.
              </p>

              <div
                className="animate-hero-line mt-9 flex flex-wrap items-center gap-3"
                style={{ animationDelay: "430ms" }}
              >
                <Link
                  href="/trade"
                  className="group inline-flex h-12 items-center gap-2 rounded-full bg-[#f4f4f6] px-6 text-sm font-semibold text-[#0d0d11] transition-all duration-200 hover:bg-white"
                >
                  <span>Start paper trading</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <a
                  href="#capabilities"
                  className="inline-flex h-12 items-center rounded-full border border-white/15 bg-transparent px-6 text-sm font-medium text-[#f4f4f6] transition-colors duration-200 hover:border-white/35 hover:bg-white/[0.04]"
                >
                  Explore replay engine
                </a>
              </div>
            </div>

            {/* Right Stacked Fanned Product Deck */}
            <div className="lg:col-span-5">
              <HeroDeck />
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Capabilities Band ("What you can test" + rounded showcase frame) */}
      <section id="capabilities" className="bg-[#0d0d11] pt-24 pb-20 sm:pt-32">
        <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
          <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <Reveal>
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#8d909c]">
                  Capabilities
                </p>
              </Reveal>
              <HeadlineReveal
                className="font-display mt-4 text-[clamp(2.3rem,5vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.04em] text-[#f4f4f6]"
                lines={[{ text: "What you" }, { text: "can test" }]}
              />
            </div>

            <Reveal delay={160} className="lg:col-span-4 lg:pb-3">
              <p className="max-w-xs text-sm leading-relaxed text-[#9a9ba5]">
                Four focused engines in one terminal. Replay price action, manage margin, and review
                every fill in IST.
              </p>
            </Reveal>
          </div>

          {/* Large Rounded-Top Showcase Panel (matches reference screenshot 2-3) */}
          <Reveal delay={120} className="mt-14">
            <div className="bg-editorial-dots overflow-hidden rounded-[28px] border border-white/10 bg-[#101116] p-7 sm:p-12 lg:p-14">
              <p className="font-mono text-xs text-[#8d909c]">Execute with clarity</p>

              <div className="mt-10 grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <HeadlineReveal
                    as="h3"
                    className="font-display text-[clamp(2.1rem,4.6vw,4rem)] font-bold leading-[1.02] tracking-[-0.04em] text-[#f4f4f6]"
                    lines={[{ text: "Market" }, { text: "Replay" }]}
                  />
                </div>
                <div className="flex justify-start lg:col-span-5 lg:justify-end">
                  <FlowDiagram />
                </div>
              </div>

              <div className="mt-12 flex flex-col justify-between gap-8 border-t border-white/[0.08] pt-8 lg:flex-row lg:items-end">
                <div className="max-w-md space-y-5">
                  <p className="text-[15px] leading-relaxed text-[#cbd5e1]">
                    Load valid 1-minute historical NSE days, scrub across the session timeline, or
                    step bar by bar at your own pace. Every trade plots directly on the TradingView
                    canvas with live realized and unrealized P&amp;L.
                  </p>
                  <Link
                    href="/trade"
                    className="group inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#9a9ba5] transition-colors hover:text-[#f4f4f6]"
                  >
                    <span>Open replay terminal</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-[#c4ff4d] transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </Link>
                </div>

                <div className="flex flex-wrap gap-2">
                  {["1m Candles", "Timeline Scrubber", "1×–10× Speed", "IST Session Clock"].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-white/15 bg-white/[0.02] px-4 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#c4ff4d]/50 hover:text-[#f4f4f6]"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Step Timeline + Verified Spec Strip (matches reference screenshot 4) */}
      <section className="bg-[#0d0d11] py-20 sm:py-24">
        <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
          {/* Gradient horizontal timeline track */}
          <div className="relative">
            <div className="bg-gradient-accent hidden h-[2px] w-full opacity-85 md:block" />
            <div className="grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-8">
              {[
                {
                  step: "STEP 01",
                  time: "Pick a date",
                  title: "Select stock & valid session",
                  body: "Press ⌘K to switch across seeded NSE symbols and open any historical 1-minute trading day.",
                },
                {
                  step: "STEP 02",
                  time: "09:15–15:30 IST",
                  title: "Play, pause, or scrub",
                  body: "Hit Space to replay at 1×–10× speed, press → to step one candle forward, or drag the scrubber.",
                },
                {
                  step: "STEP 03",
                  time: "Instant fills",
                  title: "Trade & review the blotter",
                  body: "Execute CNC or MIS 4× orders and inspect every entry, exit, margin lock, and win-rate stat.",
                },
              ].map((item, idx) => (
                <Reveal key={item.step} delay={idx * 100} className="relative md:pt-8">
                  <span
                    aria-hidden="true"
                    className="absolute -top-[5px] left-0 hidden h-3 w-3 rounded-full bg-[#c4ff4d] shadow-[0_0_12px_rgba(196,255,77,0.6)] md:block"
                  />
                  <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#7f818c]">
                    {item.step}
                  </p>
                  <p className="mt-2 font-mono text-2xl font-medium text-[#f4f4f6]">{item.time}</p>
                  <h3 className="mt-5 text-base font-bold text-[#f4f4f6]">{item.title}</h3>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#9a9ba5]">{item.body}</p>
                </Reveal>
              ))}
            </div>
          </div>

          {/* 4-Column Verified Platform Metrics (Zero fabricated stats) */}
          <div className="mt-24 grid grid-cols-2 border-t border-white/[0.08] lg:grid-cols-4">
            {[
              { value: "1", suffix: "m", label: "intraday candle\nresolution" },
              { value: "4", suffix: "×", label: "intraday MIS\nleverage" },
              { value: "10", suffix: "×", label: "maximum replay\nplayback speed" },
              { value: "₹1", suffix: "L", label: "virtual guest\nstarting balance" },
            ].map((stat, idx) => (
              <Reveal
                key={stat.label}
                delay={idx * 80}
                className={`border-b border-white/[0.08] py-10 lg:border-b-0 ${
                  idx % 2 === 1 ? "border-l border-white/[0.08] pl-6 sm:pl-10" : "pr-4"
                } ${idx >= 2 ? "lg:border-l lg:border-white/[0.08] lg:pl-10" : ""}`}
              >
                <p className="font-display text-[clamp(2.5rem,4.6vw,4.25rem)] font-bold leading-none tracking-[-0.04em] text-[#f4f4f6]">
                  {stat.value}
                  <span className="text-[#c4ff4d]">{stat.suffix}</span>
                </p>
                <p className="mt-4 whitespace-pre-line text-xs leading-relaxed text-[#9a9ba5] sm:text-sm">
                  {stat.label}
                </p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Three Ways to Practice (Hover-Reveal Cards matching screenshot 5) */}
      <section id="modes" className="bg-[#0d0d11] py-20 sm:py-28">
        <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
          <Reveal>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#8d909c]">
              Order Modes
            </p>
          </Reveal>
          <HeadlineReveal
            className="font-display mt-4 text-[clamp(2.1rem,4.6vw,4.25rem)] font-bold leading-[1.03] tracking-[-0.04em] text-[#f4f4f6]"
            lines={[{ text: "Three ways to" }, { text: "practice trades" }]}
          />

          <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-3">
            {TRADING_MODES.map((mode, idx) => (
              <Reveal key={mode.titleLines.join(" ")} delay={idx * 100}>
                <div className="bg-editorial-dots group relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#101116] p-7 transition-all duration-300 hover:border-[#c4ff4d]/40 hover:bg-[#13141b] sm:min-h-[380px] sm:p-8">
                  <div className="font-mono text-[11px] text-[#7f818c]">0{idx + 1}</div>

                  <div className="mt-auto">
                    <h3 className="font-display text-[clamp(1.65rem,2.4vw,2.25rem)] font-bold leading-[1.05] tracking-[-0.03em] text-[#f4f4f6]">
                      {mode.titleLines.map((line) => (
                        <span key={line} className="block">
                          {line}
                        </span>
                      ))}
                    </h3>

                    <div className="mt-5 flex flex-wrap gap-2">
                      {mode.pills.map((pill) => (
                        <span
                          key={pill}
                          className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-medium text-[#9a9ba5] transition-colors duration-200 group-hover:border-white/30 group-hover:text-[#f4f4f6]"
                        >
                          {pill}
                        </span>
                      ))}
                    </div>

                    {/* Hover-reveal detail */}
                    <div className="mt-5 grid transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]">
                      <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#9a9ba5] transition-opacity duration-200 group-hover:hidden">
                        <ArrowRight className="h-3.5 w-3.5 text-[#c4ff4d]" aria-hidden="true" />
                        Hover for detail
                      </p>
                      <p className="hidden text-xs leading-relaxed text-[#cbd5e1] group-hover:block">
                        {mode.detail}
                      </p>
                    </div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Seeded NSE Instruments */}
      <section
        id="instruments"
        className="border-t border-white/[0.08] bg-[#0d0d11] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <Reveal>
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#8d909c]">
                  Watchlist
                </p>
              </Reveal>
              <HeadlineReveal
                className="font-display mt-3 text-[clamp(1.8rem,3.6vw,3rem)] font-bold leading-[1.06] tracking-[-0.03em] text-[#f4f4f6]"
                lines={[{ text: "Seeded NSE symbols" }]}
              />
            </div>

            <Link
              href="/trade"
              className="group inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#9a9ba5] transition-colors hover:text-[#f4f4f6]"
            >
              <span>Open symbol picker</span>
              <ArrowRight
                className="h-3.5 w-3.5 text-[#c4ff4d] transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>

          <Reveal delay={100} className="mt-10 flex flex-wrap gap-2.5">
            {SAMPLE_INSTRUMENTS.map((sym) => (
              <Link
                key={sym}
                href="/trade"
                className="rounded-full border border-white/12 bg-[#111218] px-4 py-2 font-mono text-xs font-medium text-[#cbd5e1] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c4ff4d]/50 hover:text-[#c4ff4d]"
              >
                {sym}
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Final Editorial CTA */}
      <section className="border-t border-white/[0.08] bg-[#0d0d11] py-24 sm:py-32">
        <div className="mx-auto max-w-[1400px] px-5 text-center sm:px-8">
          <HeadlineReveal
            className="font-display mx-auto max-w-4xl text-[clamp(2.1rem,5vw,4.5rem)] font-bold leading-[1.03] tracking-[-0.04em]"
            lines={[
              { text: "Ready to replay", className: "text-[#f4f4f6]" },
              { text: "your next setup?", className: "text-gradient-accent" },
            ]}
          />
          <Reveal delay={160}>
            <p className="mx-auto mt-6 max-w-md text-sm leading-relaxed text-[#9a9ba5]">
              Launch immediately as a guest with ₹1,00,000 in virtual capital. No account or broker
              KYC required.
            </p>
            <Link
              href="/trade"
              className="group mt-9 inline-flex h-12 items-center gap-2 rounded-full bg-[#f4f4f6] px-7 text-sm font-semibold text-[#0d0d11] transition-all duration-200 hover:scale-[1.02] hover:bg-white"
            >
              <span>Launch traydelyt terminal</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-[#0a0a0e] py-10">
        <div className="mx-auto flex max-w-[1400px] flex-col items-start justify-between gap-6 px-5 text-xs text-[#7f818c] sm:flex-row sm:items-center sm:px-8">
          <div className="space-y-1.5">
            <p className="font-display text-sm font-bold tracking-tight text-[#f4f4f6]">
              traydelyt<sup className="ml-0.5 text-[8px] font-normal text-[#7f818c]">™</sup>
            </p>
            <p>
              Disclaimer: All market data is historical/simulated for educational purposes only and
              is not investment advice.
            </p>
          </div>
          <p>
            Charts powered by{" "}
            <a
              href="https://www.tradingview.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#cbd5e1] underline underline-offset-2 transition-colors hover:text-[#c4ff4d]"
            >
              TradingView Lightweight Charts
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
