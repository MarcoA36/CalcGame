"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { TimerRing } from "./timer-ring";

type GameState = "idle" | "playing" | "feedback" | "gameover";

// ─── Difficulty presets ───────────────────────────────────────────────────────
type Difficulty = "facil" | "medio" | "dificil";

interface DifficultyConfig {
  label: string;
  minA: number; maxA: number;
  minB: number; maxB: number;
  ops: ("+" | "-" | "×")[];
  description: string;
}

const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  facil: {
    label: "Fácil",
    minA: 10, maxA: 99, minB: 1, maxB: 50,
    ops: ["+"],
    description: "Sumas de 2 dígitos",
  },
  medio: {
    label: "Medio",
    minA: 100, maxA: 999, minB: 10, maxB: 199,
    ops: ["+", "-"],
    description: "Sumas y restas de 3 dígitos",
  },
  dificil: {
    label: "Difícil",
    minA: 100, maxA: 999, minB: 100, maxB: 999,
    ops: ["+", "-"],
    description: "Operandos grandes, más presión",
  },
};

const TIME_OPTIONS = [4, 6, 8, 10] as const;
type TimeOption = (typeof TIME_OPTIONS)[number];

const FEEDBACK_DURATION = 2000;
const MAX_ROUNDS = 5;

// ─── Types ────────────────────────────────────────────────────────────────────
interface Problem {
  a: number;
  b: number;
  op: "+" | "-" | "×";
  result: number;
}

interface RoundResult {
  points: number;
  diff: number;
  timeUsed: number; // seconds elapsed
  correctAnswer: number;
  userAnswer: number | null;
}

// ─── Scoring ──────────────────────────────────────────────────────────────────
/**
 * Score formula:
 *   base  = accuracy bracket (1000 down to 0)
 *   speed = bonus proportional to how fast the answer was given
 *           max +400 pts when answered instantly, 0 when time ran out
 *   total = base + speed  (no penalties, just varying reward)
 *
 * For wrong/blank answers: 0 points (was negative before — now just no reward)
 */
function calculatePoints(diff: number, timeUsed: number, totalTime: number): number {
  let base: number;
  if (diff === 0) base = 1000;
  else if (diff <= 5) base = 850;
  else if (diff <= 20) base = 600;
  else if (diff <= 50) base = 400;
  else if (diff <= 100) base = 200;
  else if (diff <= 250) base = 80;
  else base = 0;

  if (base === 0) return 0;

  // Speed bonus: 0–400 pts. Linear from full time → no time.
  const ratio = Math.max(0, 1 - timeUsed / totalTime);
  const speed = Math.round(ratio * 400);

  return base + speed;
}

function generateProblem(diff: Difficulty): Problem {
  const cfg = DIFFICULTIES[diff];
  const a = Math.floor(Math.random() * (cfg.maxA - cfg.minA + 1)) + cfg.minA;
  const b = Math.floor(Math.random() * (cfg.maxB - cfg.minB + 1)) + cfg.minB;
  const op = cfg.ops[Math.floor(Math.random() * cfg.ops.length)];
  let result: number;
  if (op === "+") result = a + b;
  else if (op === "-") result = a - b;
  else result = a * b;
  return { a, b, op, result };
}

function pointsLabel(pts: number): { label: string; color: string } {
  if (pts >= 1400) return { label: "PERFECTO", color: "var(--game-neon-green)" };
  if (pts >= 900) return { label: "EXCELENTE", color: "var(--game-neon-green)" };
  if (pts >= 500) return { label: "BIEN", color: "var(--game-neon-orange)" };
  if (pts >= 200) return { label: "REGULAR", color: "var(--game-neon-orange)" };
  if (pts > 0) return { label: "CASI", color: "oklch(0.72 0.18 60)" };
  return { label: "SIN PUNTOS", color: "oklch(0.55 0.15 25)" };
}

// ─── Component ────────────────────────────────────────────────────────────────
export function GameBoard() {
  const [gameState, setGameState] = useState<GameState>("idle");
  const [difficulty, setDifficulty] = useState<Difficulty>("medio");
  const [totalTime, setTotalTime] = useState<TimeOption>(6);
  const [round, setRound] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number>(6);
  const [inputValue, setInputValue] = useState("");
  const [problem, setProblem] = useState<Problem>(() => generateProblem("medio"));
  const [feedback, setFeedback] = useState<RoundResult | null>(null);
  const [history, setHistory] = useState<RoundResult[]>([]);
  const [roundStartTime, setRoundStartTime] = useState<number>(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fresh-value refs (avoid stale closures in intervals)
  const inputValueRef = useRef(inputValue);
  const problemRef = useRef(problem);
  const totalScoreRef = useRef(totalScore);
  const roundRef = useRef(round);
  const historyRef = useRef(history);
  const gameStateRef = useRef(gameState);
  const difficultyRef = useRef(difficulty);
  const totalTimeRef = useRef(totalTime);
  const roundStartTimeRef = useRef(roundStartTime);

  useEffect(() => { inputValueRef.current = inputValue; }, [inputValue]);
  useEffect(() => { problemRef.current = problem; }, [problem]);
  useEffect(() => { totalScoreRef.current = totalScore; }, [totalScore]);
  useEffect(() => { roundRef.current = round; }, [round]);
  useEffect(() => { historyRef.current = history; }, [history]);
  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);
  useEffect(() => { difficultyRef.current = difficulty; }, [difficulty]);
  useEffect(() => { totalTimeRef.current = totalTime; }, [totalTime]);
  useEffect(() => { roundStartTimeRef.current = roundStartTime; }, [roundStartTime]);

  const clearAllTimers = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (feedbackTimerRef.current) { clearTimeout(feedbackTimerRef.current); feedbackTimerRef.current = null; }
  }, []);

  const doSubmit = useCallback((rawInput: string) => {
    clearAllTimers();
    if (gameStateRef.current !== "playing") return;

    const currentProblem = problemRef.current;
    const currentScore = totalScoreRef.current;
    const currentRound = roundRef.current;
    const currentHistory = historyRef.current;
    const tt = totalTimeRef.current;
    const elapsed = (Date.now() - roundStartTimeRef.current) / 1000;
    const timeUsed = Math.min(elapsed, tt);

    const parsed = parseInt(rawInput, 10);
    const isValid = !isNaN(parsed);
    const diff = isValid ? Math.abs(currentProblem.result - parsed) : currentProblem.result;
    const points = calculatePoints(diff, timeUsed, tt);
    const newScore = currentScore + points;

    const result: RoundResult = {
      points,
      diff,
      timeUsed: Math.round(timeUsed * 10) / 10,
      correctAnswer: currentProblem.result,
      userAnswer: isValid ? parsed : null,
    };

    const newHistory = [...currentHistory, result];

    setFeedback(result);
    setTotalScore(newScore);
    setHistory(newHistory);
    setGameState("feedback");

    const nextRound = currentRound + 1;
    feedbackTimerRef.current = setTimeout(() => {
      if (nextRound >= MAX_ROUNDS) {
        setGameState("gameover");
        return;
      }
      const next = generateProblem(difficultyRef.current);
      setProblem(next);
      setInputValue("");
      setFeedback(null);
      setRound(nextRound);
      setTimeLeft(totalTimeRef.current);
      setRoundStartTime(Date.now());
      setGameState("playing");
      setTimeout(() => inputRef.current?.focus(), 50);
    }, FEEDBACK_DURATION);
  }, [clearAllTimers]);

  // Countdown — only while playing
  useEffect(() => {
    if (gameState !== "playing") return;

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          timerRef.current = null;
          setTimeout(() => doSubmit(inputValueRef.current), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && gameStateRef.current === "playing") {
        doSubmit(inputValueRef.current);
      }
    },
    [doSubmit]
  );

  const startGame = useCallback(() => {
    clearAllTimers();
    const first = generateProblem(difficultyRef.current);
    setTotalScore(0);
    setHistory([]);
    setFeedback(null);
    setRound(0);
    setProblem(first);
    setInputValue("");
    setTimeLeft(totalTimeRef.current);
    setRoundStartTime(Date.now());
    setGameState("playing");
    setTimeout(() => inputRef.current?.focus(), 80);
  }, [clearAllTimers]);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  if (gameState === "idle") {
    return (
      <StartScreen
        onStart={startGame}
        difficulty={difficulty}
        setDifficulty={setDifficulty}
        totalTime={totalTime}
        setTotalTime={setTotalTime}
      />
    );
  }

  if (gameState === "gameover") {
    return (
      <GameOverScreen
        score={totalScore}
        history={history}
        onRestart={() => setGameState("idle")}
        totalTime={totalTime}
      />
    );
  }

  const timerPct = timeLeft / totalTime;

  return (
    <div className="flex flex-col items-center gap-5 w-full py-4">
      {/* Header */}
      <div className="w-full flex items-center justify-between">
        <TimerRing timeLeft={timeLeft} totalTime={totalTime} />

        <div className="flex flex-col items-end gap-0.5">
          <span className="text-muted-foreground font-mono text-xs uppercase tracking-widest">
            Ronda {round + 1}/{MAX_ROUNDS}
          </span>
          <span
            className="font-mono text-4xl font-bold tabular-nums"
            style={{ color: "var(--game-neon-green)" }}
          >
            {totalScore.toLocaleString("es")}
          </span>
          <span className="text-muted-foreground font-mono text-xs uppercase tracking-widest">pts</span>
        </div>
      </div>

      {/* Problem card */}
      <div
        className="w-full rounded-2xl border flex flex-col items-center py-8 px-6 gap-4"
        style={{ background: "var(--game-panel)", borderColor: "var(--game-panel-border)" }}
      >
        {/* Numbers row */}
        <div className="flex items-center gap-4">
          <span className="font-mono text-6xl font-bold text-foreground tabular-nums leading-none">
            {problem.a}
          </span>
          <span className="font-mono text-5xl font-bold leading-none" style={{ color: "var(--game-neon-green)" }}>
            {problem.op}
          </span>
          <span className="font-mono text-6xl font-bold text-foreground tabular-nums leading-none">
            {problem.b}
          </span>
        </div>

        <div className="w-full h-px" style={{ background: "var(--game-panel-border)" }} />

        {/* Answer input */}
        <input
          ref={inputRef}
          type="number"
          inputMode="numeric"
          value={inputValue}
          onChange={(e) => {
            if (gameStateRef.current === "playing") setInputValue(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          disabled={gameState !== "playing"}
          placeholder="?"
          aria-label="Tu respuesta"
          className="w-full bg-transparent text-center font-mono text-7xl font-bold outline-none tabular-nums placeholder:text-muted-foreground/30 disabled:opacity-40"
          style={{ color: "var(--game-neon-green)" }}
        />
      </div>

      {/* Feedback panel */}
      {gameState === "feedback" && feedback && (() => {
        const { label, color } = pointsLabel(feedback.points);
        return (
          <div
            className="w-full rounded-2xl border p-5 flex flex-col items-center gap-3"
            style={{ background: "var(--game-panel)", borderColor: "var(--game-panel-border)" }}
          >
            <span className="font-mono text-sm uppercase tracking-widest font-bold" style={{ color }}>
              {label}
            </span>

            {/* Big points */}
            <span className="font-mono text-5xl font-bold tabular-nums" style={{ color }}>
              +{feedback.points}
              <span className="text-2xl ml-1 opacity-70">pts</span>
            </span>

            {/* Correct answer + diff — big */}
            <div className="flex items-center gap-6 mt-1">
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-muted-foreground font-mono text-xs uppercase tracking-wider">Correcto</span>
                <span className="font-mono text-4xl font-bold text-foreground tabular-nums">
                  {feedback.correctAnswer}
                </span>
              </div>
              {feedback.diff > 0 && (
                <>
                  <div className="w-px h-10" style={{ background: "var(--game-panel-border)" }} />
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="text-muted-foreground font-mono text-xs uppercase tracking-wider">Diferencia</span>
                    <span className="font-mono text-4xl font-bold tabular-nums" style={{ color: "oklch(0.65 0.25 25)" }}>
                      {feedback.diff}
                    </span>
                  </div>
                </>
              )}
              <div className="w-px h-10" style={{ background: "var(--game-panel-border)" }} />
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-muted-foreground font-mono text-xs uppercase tracking-wider">Tiempo</span>
                <span className="font-mono text-4xl font-bold text-foreground tabular-nums">
                  {feedback.timeUsed}s
                </span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Hint */}
      {gameState === "playing" && (
        <p className="text-muted-foreground font-mono text-xs text-center">
          Escribe y presiona{" "}
          <kbd className="px-1.5 py-0.5 rounded border border-border font-mono text-foreground text-xs">
            Enter
          </kbd>
        </p>
      )}

      {/* Timer bar */}
      <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: "var(--game-panel-border)" }}>
        <div
          className="h-full rounded-full transition-all duration-1000"
          style={{
            width: `${timerPct * 100}%`,
            background:
              timerPct > 0.5
                ? "var(--game-neon-green)"
                : timerPct > 0.25
                ? "var(--game-neon-orange)"
                : "oklch(0.65 0.25 25)",
          }}
        />
      </div>

      {/* Round dots */}
      <div className="flex gap-2">
        {Array.from({ length: MAX_ROUNDS }).map((_, i) => (
          <div
            key={i}
            className="w-2.5 h-2.5 rounded-full transition-colors duration-300"
            style={{
              background:
                i < round
                  ? history[i]?.points > 0
                    ? "var(--game-neon-green)"
                    : "oklch(0.55 0.15 25)"
                  : i === round
                  ? "var(--game-neon-orange)"
                  : "var(--game-panel-border)",
            }}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Leaderboard data ─────────────────────────────────────────────────────────
const TOP_SCORES = [
  { name: "Valentina R.", score: 6_820 },
  { name: "Matías C.",    score: 6_105 },
  { name: "Sofía L.",     score: 5_490 },
  { name: "Nicolás P.",   score: 4_870 },
  { name: "Camila T.",    score: 4_210 },
];

// ─── Start Screen ─────────────────────────────────────────────────────────────
function StartScreen({
  onStart,
  difficulty,
  setDifficulty,
  totalTime,
  setTotalTime,
}: {
  onStart: () => void;
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  totalTime: TimeOption;
  setTotalTime: (t: TimeOption) => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center min-h-dvh gap-7 text-center px-4 py-8">
      <div className="flex flex-col gap-2">
        <span
          className="font-mono text-xs tracking-[0.3em] uppercase font-bold"
          style={{ color: "var(--game-neon-green)" }}
        >
          Cálculo Mental
        </span>
        <h1 className="font-sans text-5xl font-bold text-foreground text-balance leading-tight">
          CALCGAME
        </h1>
        <p className="text-muted-foreground font-mono text-sm leading-relaxed max-w-xs mx-auto">
          Dos números, un operador. Escribe el resultado. Más rápido y más exacto, más puntos.
        </p>
      </div>

      {/* Play button — first */}
      <button
        onClick={onStart}
        className="w-full py-4 rounded-2xl font-mono font-bold text-lg uppercase tracking-widest transition-all duration-150 active:scale-95"
        style={{ background: "var(--game-neon-green)", color: "oklch(0.1 0.01 260)" }}
      >
        Jugar
      </button>

      {/* Difficulty selector */}
      <div
        className="w-full rounded-2xl border p-4 flex flex-col gap-3 text-left"
        style={{ background: "var(--game-panel)", borderColor: "var(--game-panel-border)" }}
      >
        <p className="text-muted-foreground font-mono text-xs uppercase tracking-widest">Dificultad</p>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
            <button
              key={d}
              onClick={() => setDifficulty(d)}
              className="flex flex-col items-center py-3 px-2 rounded-xl border transition-all duration-150 gap-1"
              style={{
                borderColor: difficulty === d ? "var(--game-neon-green)" : "var(--game-panel-border)",
                background: difficulty === d ? "oklch(0.78 0.25 145 / 0.1)" : "transparent",
              }}
            >
              <span
                className="font-mono text-sm font-bold"
                style={{ color: difficulty === d ? "var(--game-neon-green)" : "var(--foreground)" }}
              >
                {DIFFICULTIES[d].label}
              </span>
              <span className="font-mono text-[10px] text-muted-foreground text-center leading-tight">
                {DIFFICULTIES[d].description}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Time selector */}
      <div
        className="w-full rounded-2xl border p-4 flex flex-col gap-3 text-left"
        style={{ background: "var(--game-panel)", borderColor: "var(--game-panel-border)" }}
      >
        <p className="text-muted-foreground font-mono text-xs uppercase tracking-widest">
          Tiempo por ronda
        </p>
        <div className="grid grid-cols-4 gap-2">
          {TIME_OPTIONS.map((t) => (
            <button
              key={t}
              onClick={() => setTotalTime(t)}
              className="flex flex-col items-center py-3 rounded-xl border transition-all duration-150 gap-0.5"
              style={{
                borderColor: totalTime === t ? "var(--game-neon-green)" : "var(--game-panel-border)",
                background: totalTime === t ? "oklch(0.78 0.25 145 / 0.1)" : "transparent",
              }}
            >
              <span
                className="font-mono text-xl font-bold tabular-nums"
                style={{ color: totalTime === t ? "var(--game-neon-green)" : "var(--foreground)" }}
              >
                {t}s
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Leaderboard */}
      <div
        className="w-full rounded-2xl border p-4 flex flex-col gap-3 text-left"
        style={{ background: "var(--game-panel)", borderColor: "var(--game-panel-border)" }}
      >
        <p className="text-muted-foreground font-mono text-xs uppercase tracking-widest">
          Mejores puntuaciones
        </p>
        {TOP_SCORES.map(({ name, score }, i) => {
          const isTop = i === 0;
          return (
            <div key={name} className="flex items-center gap-3">
              <span
                className="font-mono text-sm font-bold tabular-nums w-5 text-right shrink-0"
                style={{ color: isTop ? "var(--game-neon-orange)" : "var(--muted-foreground)" }}
              >
                {i + 1}
              </span>
              <div
                className="flex-1 h-px"
                style={{
                  background: `linear-gradient(to right, var(--game-panel-border) 0%, transparent 100%)`,
                }}
              />
              <span
                className="font-sans text-sm font-medium text-foreground shrink-0"
                style={{ minWidth: "7rem" }}
              >
                {name}
              </span>
              <span
                className="font-mono text-sm font-bold tabular-nums shrink-0"
                style={{ color: isTop ? "var(--game-neon-green)" : "var(--foreground)" }}
              >
                {score.toLocaleString("es")}
              </span>
            </div>
          );
        })}
      </div>

      {/* Scoring breakdown */}
      <div
        className="w-full rounded-2xl border p-4 flex flex-col gap-2 text-left"
        style={{ background: "var(--game-panel)", borderColor: "var(--game-panel-border)" }}
      >
        <p className="text-muted-foreground font-mono text-xs uppercase tracking-widest mb-1">
          Sistema de puntos
        </p>
        <p className="text-muted-foreground font-mono text-xs mb-2">
          Base (exactitud) + Bono de velocidad (hasta +400 pts)
        </p>
        {[
          { label: "Exacto", base: "1000", color: "var(--game-neon-green)" },
          { label: "Diferencia ≤ 5", base: "850", color: "var(--game-neon-green)" },
          { label: "Diferencia ≤ 20", base: "600", color: "var(--game-neon-green)" },
          { label: "Diferencia ≤ 50", base: "400", color: "var(--game-neon-orange)" },
          { label: "Diferencia ≤ 100", base: "200", color: "var(--game-neon-orange)" },
          { label: "Diferencia ≤ 250", base: "80", color: "oklch(0.72 0.18 60)" },
          { label: "Diferencia > 250", base: "0", color: "oklch(0.55 0.15 25)" },
        ].map(({ label, base, color }) => (
          <div key={label} className="flex justify-between items-center">
            <span className="text-muted-foreground font-mono text-xs">{label}</span>
            <span className="font-mono text-sm font-bold" style={{ color }}>
              {base} pts
            </span>
          </div>
        ))}
      </div>

    </div>
  );
}

// ─── Game Over Screen ─────────────────────────────────────────────────────────
function GameOverScreen({
  score,
  history,
  onRestart,
  totalTime,
}: {
  score: number;
  history: RoundResult[];
  onRestart: () => void;
  totalTime: number;
}) {
  const positiveRounds = history.filter((h) => h.points > 0).length;
  const avgDiff =
    history.length > 0
      ? Math.round(history.reduce((a, b) => a + b.diff, 0) / history.length)
      : 0;
  const avgTime =
    history.length > 0
      ? Math.round((history.reduce((a, b) => a + b.timeUsed, 0) / history.length) * 10) / 10
      : 0;
  const maxScore = MAX_ROUNDS * (1000 + 400);

  return (
    <div className="flex flex-col items-center justify-center min-h-dvh gap-6 text-center px-4 py-8">
      <div className="flex flex-col gap-2">
        <span
          className="font-mono text-xs tracking-[0.3em] uppercase font-bold"
          style={{ color: "var(--game-neon-green)" }}
        >
          Fin del juego
        </span>
        <div className="font-mono text-8xl font-bold tabular-nums" style={{ color: "var(--game-neon-green)" }}>
          {score.toLocaleString("es")}
        </div>
        <span className="text-muted-foreground font-mono text-sm">
          de {maxScore.toLocaleString("es")} posibles
        </span>
      </div>

      <div
        className="w-full rounded-2xl border p-4 grid grid-cols-3 gap-4"
        style={{ background: "var(--game-panel)", borderColor: "var(--game-panel-border)" }}
      >
        <Stat label="Positivas" value={`${positiveRounds}/${history.length}`} />
        <Stat label="Dif. media" value={`${avgDiff}`} />
        <Stat label="t medio" value={`${avgTime}s`} />
      </div>

      {/* Round history */}
      <div
        className="w-full rounded-2xl border p-4 flex flex-col gap-2"
        style={{ background: "var(--game-panel)", borderColor: "var(--game-panel-border)" }}
      >
        <p className="text-muted-foreground font-mono text-xs uppercase tracking-widest text-left mb-1">
          Historial
        </p>
        {history.map((h, i) => {
          const { color } = pointsLabel(h.points);
          return (
            <div key={i} className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground font-mono text-xs w-14 text-left shrink-0">
                Ronda {i + 1}
              </span>

              {/* Correct answer */}
              <span className="font-mono text-sm text-foreground tabular-nums grow text-left">
                = {h.correctAnswer}
                {h.userAnswer !== null && h.diff > 0 && (
                  <span className="text-muted-foreground"> (±{h.diff})</span>
                )}
              </span>

              <span className="font-mono text-xs text-muted-foreground tabular-nums shrink-0">
                {h.timeUsed}s
              </span>

              <span className="font-mono text-sm font-bold tabular-nums shrink-0 w-16 text-right" style={{ color }}>
                +{h.points}
              </span>
            </div>
          );
        })}
      </div>

      <button
        onClick={onRestart}
        className="w-full py-4 rounded-2xl font-mono font-bold text-lg uppercase tracking-widest transition-all duration-150 active:scale-95"
        style={{ background: "var(--game-neon-green)", color: "oklch(0.1 0.01 260)" }}
      >
        Volver al inicio
      </button>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="font-mono text-2xl font-bold text-foreground tabular-nums">{value}</span>
      <span className="text-muted-foreground font-mono text-xs text-center">{label}</span>
    </div>
  );
}
