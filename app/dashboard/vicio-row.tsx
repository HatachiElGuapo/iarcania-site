"use client";

import { useState } from "react";
import { ListCard } from "@/components/ui/list-card";
import { useHabitOccurrenceControls } from "./occurrence-controls";
import { VicioDetailPanel } from "./habitos/vicio-detail";
import type { StreakResult } from "@/lib/streak/shared";

type VicioStats = StreakResult & { status: "pending" | "done" | "missed" };

function streakLabel(stats: VicioStats | null): string {
  if (!stats || stats.streak <= 0) return "sin registros todavía";
  const shield = stats.protectors > 0 ? ` · 🛡️ ${stats.protectors}` : "";
  return `🔥 ${stats.streak} día${stats.streak === 1 ? "" : "s"}${shield}`;
}

// Fila de un vicio — ✓/✗ (sin ⏭, nunca cascada) + el panel de detalle de
// recaídas debajo. `promptSignal` solo sube cuando ✗ ACABA de marcar el
// día (no en cada re-render), para que el aviso "¿Quieres agregar
// detalle?" de VicioDetailPanel aparezca una sola vez por click.
export function VicioRow({
  id,
  name,
  date,
  stats,
  variant,
}: {
  id: string;
  name: string;
  date: string;
  stats: VicioStats | null;
  variant: "desktop" | "mobile";
}) {
  const { status, pending, tapPrimary, tapMissed } = useHabitOccurrenceControls(id, date, stats?.status ?? "pending", {
    allowSkip: false,
  });
  const [promptSignal, setPromptSignal] = useState(0);

  function handleMissed() {
    const wasMissed = status === "missed";
    tapMissed();
    if (!wasMissed) setPromptSignal((n) => n + 1);
  }

  const nameClass = `block truncate ${status === "missed" ? "text-ink-dim line-through" : "text-ink"}`;

  if (variant === "mobile") {
    return (
      <div className="flex flex-col gap-1">
        <ListCard>
          <div className="min-w-0 flex-1">
            <span className={`text-[15px] ${nameClass}`}>Día sin {name}</span>
            <span className="block truncate text-[10.5px] text-ink-dim">{streakLabel(stats)}</span>
          </div>
          <button
            type="button"
            onClick={tapPrimary}
            disabled={pending}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-ui border text-[16px] ${
              status === "done" ? "border-success bg-success text-white" : "border-line text-ink-dim"
            }`}
          >
            ✓
          </button>
          <button
            type="button"
            onClick={handleMissed}
            disabled={pending}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-ui border text-[16px] ${
              status === "missed" ? "border-danger/40 bg-danger/12 text-danger" : "border-line text-ink-dim"
            }`}
          >
            ✗
          </button>
        </ListCard>
        <VicioDetailPanel activityId={id} date={date} status={status} promptSignal={promptSignal} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1 px-3.5 py-2">
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <span className={`text-sm ${nameClass}`}>Día sin {name}</span>
          <span className="block truncate text-[10px] text-ink-dim">{streakLabel(stats)}</span>
        </div>
        <button
          type="button"
          onClick={tapPrimary}
          disabled={pending}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
            status === "done" ? "border-success bg-success text-white" : "border-line-strong"
          }`}
        >
          {status === "done" ? "✓" : ""}
        </button>
        <button
          type="button"
          onClick={handleMissed}
          disabled={pending}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
            status === "missed" ? "border-danger/40 bg-danger/12 text-danger" : "border-line-strong"
          }`}
        >
          {status === "missed" ? "✗" : ""}
        </button>
      </div>
      <VicioDetailPanel activityId={id} date={date} status={status} promptSignal={promptSignal} />
    </div>
  );
}
