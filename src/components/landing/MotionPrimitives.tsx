"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function ScrollProgressBar() {
  const [pct, setPct] = useState(0);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const next = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
      setPct(next);
    };

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const padded = String(Math.round(pct)).padStart(3, "0");

  return (
    <>
      {/* Top hairline violet -> acid-lime scroll progress bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 right-0 z-50 h-[2px] bg-white/[0.04]"
      >
        <div
          className="bg-gradient-accent h-full origin-left transition-[width] duration-75"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Vertical edge progress indicator (desktop) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed right-5 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-center gap-3 xl:flex"
      >
        <span className="h-14 w-px bg-white/10" />
        <span className="[writing-mode:vertical-rl] rotate-180 font-mono text-[10px] tracking-[0.22em] text-[#7f818c]">
          SESSION <span className="text-[#f4f4f6]">{padded}%</span>
        </span>
        <span className="h-14 w-px bg-white/10" />
      </div>
    </>
  );
}

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

export function Reveal({ children, className = "", delay = 0, y = 26 }: RevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.14, rootMargin: "0px 0px -40px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
        visible ? "translate-y-0 opacity-100 blur-0" : "opacity-0 blur-[2px]"
      } ${className}`}
      style={{
        transitionDelay: `${delay}ms`,
        transform: visible ? "translate3d(0,0,0)" : `translate3d(0,${y}px,0)`,
      }}
    >
      {children}
    </div>
  );
}

interface HeadlineRevealProps {
  lines: Array<{ text: string; className?: string }>;
  className?: string;
  as?: "h1" | "h2" | "h3";
  baseDelay?: number;
}

export function HeadlineReveal({
  lines,
  className = "",
  as: Tag = "h2",
  baseDelay = 0,
}: HeadlineRevealProps) {
  const ref = useRef<HTMLHeadingElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -30px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag ref={ref} className={className}>
      {lines.map((line, i) => (
        <span key={line.text} className="block overflow-hidden pb-[0.06em]">
          <span
            className={`block transition-all duration-[850ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
              visible ? "translate-y-0 opacity-100" : "translate-y-[110%] opacity-0"
            } ${line.className ?? ""}`}
            style={{ transitionDelay: `${baseDelay + i * 95}ms` }}
          >
            {line.text}
          </span>
        </span>
      ))}
    </Tag>
  );
}

const SPECKS = [
  { top: "12%", left: "14%", size: 2, color: "rgba(255,255,255,0.45)", delay: "0s" },
  { top: "18%", left: "34%", size: 2, color: "rgba(196,255,77,0.65)", delay: "1.1s" },
  { top: "8%", left: "58%", size: 2, color: "rgba(255,255,255,0.38)", delay: "2.3s" },
  { top: "24%", left: "72%", size: 3, color: "rgba(123,97,255,0.7)", delay: "0.7s" },
  { top: "36%", left: "19%", size: 2, color: "rgba(255,255,255,0.35)", delay: "1.8s" },
  { top: "48%", left: "8%", size: 3, color: "rgba(196,255,77,0.5)", delay: "3.1s" },
  { top: "62%", left: "26%", size: 2, color: "rgba(123,97,255,0.55)", delay: "2.6s" },
  { top: "74%", left: "16%", size: 2, color: "rgba(255,255,255,0.32)", delay: "0.4s" },
  { top: "82%", left: "42%", size: 2, color: "rgba(255,255,255,0.4)", delay: "1.5s" },
  { top: "68%", left: "88%", size: 3, color: "rgba(196,255,77,0.6)", delay: "2.9s" },
  { top: "29%", left: "89%", size: 2, color: "rgba(255,255,255,0.42)", delay: "0.9s" },
  { top: "14%", left: "79%", size: 2, color: "rgba(196,255,77,0.55)", delay: "3.4s" },
  { top: "53%", left: "48%", size: 2, color: "rgba(123,97,255,0.5)", delay: "1.9s" },
  { top: "86%", left: "64%", size: 2, color: "rgba(255,255,255,0.35)", delay: "2.1s" },
];

export function PixelField() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {SPECKS.map((s, idx) => (
        <span
          key={idx}
          className="animate-speck absolute rounded-[1px]"
          style={{
            top: s.top,
            left: s.left,
            width: `${s.size}px`,
            height: `${s.size}px`,
            backgroundColor: s.color,
            animationDelay: s.delay,
          }}
        />
      ))}
    </div>
  );
}
