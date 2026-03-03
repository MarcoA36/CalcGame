"use client";

interface TimerRingProps {
  timeLeft: number;
  totalTime: number;
}

export function TimerRing({ timeLeft, totalTime }: TimerRingProps) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const progress = timeLeft / totalTime;
  const offset = circumference * (1 - progress);

  const color =
    progress > 0.5
      ? "oklch(0.78 0.25 145)"
      : progress > 0.25
      ? "oklch(0.72 0.22 40)"
      : "oklch(0.65 0.25 25)";

  return (
    <div className="relative flex items-center justify-center w-28 h-28">
      <svg
        className="absolute inset-0 -rotate-90"
        viewBox="0 0 100 100"
        width="112"
        height="112"
      >
        {/* Track */}
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="oklch(0.25 0.02 260)"
          strokeWidth="6"
        />
        {/* Progress */}
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.1s linear, stroke 0.3s ease" }}
        />
      </svg>
      <span
        className="font-mono text-4xl font-bold tabular-nums leading-none"
        style={{ color }}
      >
        {timeLeft}
      </span>
    </div>
  );
}
