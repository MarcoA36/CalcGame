"use client";

interface ScoreFeedbackProps {
  points: number | null;
  diff: number | null;
  correctAnswer: number | null;
  userAnswer: number | null;
}

export function ScoreFeedback({ points, diff, correctAnswer, userAnswer }: ScoreFeedbackProps) {
  if (points === null || diff === null) return null;

  const isExact = diff === 0;
  const isPositive = points > 0;

  const color = isExact
    ? "text-[oklch(0.78_0.25_145)]"
    : isPositive
    ? "text-[oklch(0.72_0.22_40)]"
    : "text-[oklch(0.65_0.25_25)]";

  const label = isExact
    ? "¡PERFECTO!"
    : isPositive
    ? "¡BIEN!"
    : "PENALIZACIÓN";

  return (
    <div className="flex flex-col items-center gap-1 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <span className={`font-mono text-xs font-bold tracking-widest uppercase ${color}`}>
        {label}
      </span>
      <span className={`font-mono text-3xl font-bold ${color}`}>
        {isPositive ? `+${points}` : points}
      </span>
      {!isExact && correctAnswer !== null && userAnswer !== null && (
        <span className="text-muted-foreground text-xs font-mono">
          Tu respuesta: <span className="text-foreground">{userAnswer}</span>
          {" · "}Correcto: <span className="text-foreground">{correctAnswer}</span>
          {" · "}Diferencia: <span className="text-foreground">{diff}</span>
        </span>
      )}
    </div>
  );
}
