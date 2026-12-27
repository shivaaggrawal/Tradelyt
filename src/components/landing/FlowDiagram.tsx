"use client";

export default function FlowDiagram() {
  return (
    <svg
      viewBox="0 0 360 150"
      className="h-36 w-full max-w-[360px]"
      role="img"
      aria-label="Replay pipeline flow diagram from date selection to trade execution and P&L"
    >
      <defs>
        <linearGradient id="replayFlowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#7b61ff" />
          <stop offset="100%" stopColor="#c4ff4d" />
        </linearGradient>
      </defs>

      {/* Left origin node */}
      <circle cx="28" cy="75" r="8" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />

      {/* Curved branches left -> middle */}
      <path
        d="M36 75 C 88 75, 86 28, 134 28"
        fill="none"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.2"
      />
      <path
        d="M36 75 L 134 75"
        fill="none"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.2"
      />
      <path
        d="M36 75 C 88 75, 86 122, 134 122"
        fill="none"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.2"
      />

      {/* Middle rectangles */}
      {[
        { y: 12, label: "1m Candles" },
        { y: 59, label: "Replay Clock" },
        { y: 106, label: "MIS / CNC" },
      ].map((node) => (
        <g key={node.label}>
          <rect
            x="134"
            y={node.y}
            width="86"
            height="32"
            rx="6"
            fill="#14151c"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
          />
          <text
            x="177"
            y={node.y + 20}
            fill="#9a9ba5"
            fontSize="10"
            fontFamily="var(--font-jetbrains-mono), monospace"
            textAnchor="middle"
          >
            {node.label}
          </text>
        </g>
      ))}

      {/* Animated gradient branches middle -> right */}
      <path
        d="M220 28 C 266 28, 268 75, 316 75"
        fill="none"
        stroke="url(#replayFlowGrad)"
        strokeWidth="1.4"
        className="animate-flow-dash"
      />
      <path
        d="M220 75 L 316 75"
        fill="none"
        stroke="url(#replayFlowGrad)"
        strokeWidth="1.4"
        className="animate-flow-dash"
      />
      <path
        d="M220 122 C 266 122, 268 75, 316 75"
        fill="none"
        stroke="url(#replayFlowGrad)"
        strokeWidth="1.4"
        className="animate-flow-dash"
      />

      {/* Right output node */}
      <text
        x="292"
        y="62"
        fill="#c4ff4d"
        fontSize="10"
        fontFamily="var(--font-jetbrains-mono), monospace"
        textAnchor="middle"
      >
        execute
      </text>
      <circle cx="322" cy="75" r="7" fill="#c4ff4d" />
    </svg>
  );
}
