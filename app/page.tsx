import { GameBoard } from "@/components/game/game-board";

export default function Page() {
  return (
    <main
      className="min-h-dvh w-full flex items-start justify-center bg-background"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="w-full max-w-sm min-h-dvh flex flex-col px-4 py-6">
        <GameBoard />
      </div>
    </main>
  );
}
