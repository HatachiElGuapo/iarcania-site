"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { moveBlock, scheduleHabit, deleteBlock, createBlock } from "./actions";
import { moveBlockForDay } from "../plan/actions";
import { useToast } from "@/components/ui/toast";
import type { AgendaEvent } from "@/lib/agenda/day-events";

export type { AgendaEvent };

// Vista de día: rejilla FIJA de 00:00 a 24:00 con marcas cada 20 min (72),
// eventos posicionados en absoluto (top = minutos, alto = duración) dentro
// de un contenedor `relative` de altura natural. El scroll es el de la
// PÁGINA — este componente no tiene overflow propio. El encabezado es
// sticky para no perderse al bajar.
//
// Sin librería de drag ni de gestos: Pointer Events + setPointerCapture.
// React 18.3, así que el patrón optimista es estado local + startTransition
// (igual que components/app/optimistic-toggle-row.tsx), no useOptimistic.
//
// Prioridad de gestos táctiles (ver docs/2026-12-09-agenda-gestos-tactiles.md):
// 1) 2 dedos = zoom, siempre, cancela cualquier otra cosa en curso.
// 2) 1 dedo deslizando = scroll nativo de la página (no mueve nada).
// 3) tap corto = abrir/cerrar el detalle.
// 4) mantener presionado ~450ms (solo en modo edición) = "levantar" para
//    mover; se cancela si el dedo se mueve >8px antes de tiempo o si
//    aparece un segundo dedo.
// La altura de hora (px por minuto) es una CSS custom property
// (--px-per-min) en vez de un número de React: cambiarla durante el pellizco
// no dispara re-renders, solo recalcula layout vía `calc()` en el navegador.

const SNAP = 10; // mover Y estirar ajustan a 10 min (igual que normalizeDuration en el
// servidor) — así la burbuja de "en vivo" durante el estirado muestra exactamente
// lo que se va a guardar, sin redondeos de último momento.
const GUTTER = 46; // ancho de la columna de horas — también sirve de carril
// libre para hacer scroll vertical sin agarrar un evento.
const RIGHT_MARGIN = 32;
const MIN_DUR = 20; // mínimo de actividad de la app
const MARK_STEP = 20; // una etiqueta cada 20 min
const V_START = 0;
const V_END = 24 * 60;
const LONG_PRESS_MS = 450;
const MOVE_CANCEL_PX = 8;

const ZOOM_PRESETS = { compact: 0.5, normal: 1.6, detailed: 3 } as const;
const ZOOM_ORDER = [ZOOM_PRESETS.compact, ZOOM_PRESETS.normal, ZOOM_PRESETS.detailed];
const MIN_SCALE = ZOOM_PRESETS.compact;
const MAX_SCALE = ZOOM_PRESETS.detailed;
const EDIT_KEY = "iarcania.agenda.editMode";
const ZOOM_KEY = "iarcania.agenda.pxPerMin";

function nearestPreset(scale: number) {
  return ZOOM_ORDER.reduce((best, p) => (Math.abs(p - scale) < Math.abs(best - scale) ? p : best));
}

function loadEditMode(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(EDIT_KEY) === "1";
  } catch {
    return false;
  }
}

function saveEditMode(v: boolean) {
  try {
    window.localStorage.setItem(EDIT_KEY, v ? "1" : "0");
  } catch {
    // localStorage no disponible — se pierde el recuerdo, no rompe nada.
  }
}

function loadZoom(): number {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(ZOOM_KEY) : null;
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? clamp(n, MIN_SCALE, MAX_SCALE) : ZOOM_PRESETS.normal;
  } catch {
    return ZOOM_PRESETS.normal;
  }
}

function saveZoom(v: number) {
  try {
    window.localStorage.setItem(ZOOM_KEY, String(v));
  } catch {
    // ídem — sin memoria de sesión, pero no rompe nada.
  }
}

function fmt(min: number) {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

type LaneInfo = { lane: number; lanes: number };

// Carriles lado a lado para eventos que se solapan. Agrupa en "clusters"
// conectados y dentro de cada uno reparte carriles de forma voraz.
function computeLanes(evs: { key: string; start: number; duration: number }[]) {
  const sorted = [...evs].sort((a, b) => a.start - b.start || a.duration - b.duration);
  const out = new Map<string, LaneInfo>();
  let cluster: typeof sorted = [];
  let clusterEnd = -1;

  const flush = () => {
    if (!cluster.length) return;
    const laneEnd: number[] = [];
    const laneOf = new Map<string, number>();
    for (const e of cluster) {
      let lane = laneEnd.findIndex((end) => end <= e.start);
      if (lane === -1) {
        lane = laneEnd.length;
        laneEnd.push(0);
      }
      laneEnd[lane] = e.start + e.duration;
      laneOf.set(e.key, lane);
    }
    for (const e of cluster) out.set(e.key, { lane: laneOf.get(e.key) ?? 0, lanes: laneEnd.length });
    cluster = [];
    clusterEnd = -1;
  };

  for (const e of sorted) {
    if (cluster.length && e.start >= clusterEnd) flush();
    cluster.push(e);
    clusterEnd = Math.max(clusterEnd, e.start + e.duration);
  }
  flush();
  return out;
}

type Draft = { key: string; start: number; duration: number } | null;
type DragState = { key: string; pointerId: number; mode: "move" | "resize"; y: number; start: number; dur: number };
type PendingLift = { key: string; pointerId: number; x: number; y: number; start: number; dur: number; el: HTMLElement };

export function DayGrid({
  date,
  isToday,
  nowMinutes,
  events: initial,
}: {
  date: string;
  isToday: boolean;
  nowMinutes: number;
  events: AgendaEvent[];
}) {
  const toast = useToast();
  const sig = initial.map((e) => `${e.key}:${e.start}:${e.duration}`).join("|");
  const [events, setEvents] = useState<AgendaEvent[]>(initial);
  useEffect(() => setEvents(initial), [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(null);
  const [liftedKey, setLiftedKey] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [pxPerMin, setPxPerMin] = useState<number>(ZOOM_PRESETS.normal);
  const [resizePointer, setResizePointer] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEditMode(loadEditMode());
    setPxPerMin(loadZoom());
  }, []);

  const draftRef = useRef<Draft>(null);
  draftRef.current = draft;
  const editModeRef = useRef(editMode);
  editModeRef.current = editMode;

  const drag = useRef<DragState | null>(null);
  const pendingLift = useRef<PendingLift | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didDrag = useRef(false);
  const lastPointer = useRef({ x: 0, y: 0 });
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinch = useRef<{ startDist: number; startScale: number } | null>(null);

  const scaleRef = useRef(pxPerMin);
  if (!pinch.current) scaleRef.current = pxPerMin;

  const display = events.map((e) =>
    draft && draft.key === e.key ? { ...e, start: draft.start, duration: draft.duration } : e,
  );

  // Ventana fija de día completo.
  const vStart = V_START;
  const vEnd = V_END;

  // Ancla de arranque: "ahora" si es hoy, si no el primer evento del día
  // (o media mañana si no hay ninguno). `nowMinutes` viene del render del
  // servidor, así que el ancla es estable durante la sesión.
  const anchorRef = useRef<HTMLDivElement>(null);
  const anchoredRef = useRef(false);
  const anchorMin = isToday
    ? nowMinutes
    : initial.length
      ? Math.min(...initial.map((e) => e.start))
      : 9 * 60;

  // Solo al MONTAR: centra la vista en el ancla, instantáneo (sin animación,
  // aunque el <html> tenga scroll-behavior: smooth). Dep vacía → no se
  // vuelve a disparar en las revalidaciones de Server Action (arrastrar un
  // bloque no salta la vista); una navegación real sí remonta y reposiciona.
  useEffect(() => {
    if (anchoredRef.current) return;
    anchoredRef.current = true;
    anchorRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, []);

  const laneSig = display.map((e) => `${e.key}:${e.start}:${e.duration}`).join("|");
  const lanes = useMemo(() => computeLanes(display), [laneSig]); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleEditMode() {
    setEditMode((v) => {
      const next = !v;
      saveEditMode(next);
      return next;
    });
    setSel(null);
  }

  function setZoom(next: number) {
    const clamped = clamp(next, MIN_SCALE, MAX_SCALE);
    scaleRef.current = clamped;
    setPxPerMin(clamped);
    saveZoom(clamped);
  }

  function stepZoom(dir: 1 | -1) {
    const idx = ZOOM_ORDER.indexOf(nearestPreset(scaleRef.current));
    const next = ZOOM_ORDER[clamp(idx + dir, 0, ZOOM_ORDER.length - 1)];
    setZoom(next);
  }

  function commit(key: string, start: number, duration: number, mode: "move" | "resize" = "move") {
    const ev = events.find((e) => e.key === key);
    if (!ev) return;
    if (start === ev.start && duration === ev.duration) return;
    const prevStart = ev.start;
    const prevDuration = ev.duration;
    setEvents((prev) => prev.map((e) => (e.key === key ? { ...e, start, duration } : e)));
    startTransition(async () => {
      try {
        if (ev.kind === "habit") {
          await scheduleHabit({ activityId: ev.refId, date, blockTime: fmt(start), duration });
        } else if (ev.kind === "plan") {
          await moveBlockForDay({ date, blockId: ev.refId, startTime: fmt(start), duration, mode });
        } else {
          await moveBlock({ id: ev.refId, blockTime: fmt(start), duration });
        }
        toast.show({
          message: mode === "resize" ? "Actividad redimensionada" : "Actividad movida",
          durationMs: 5000,
          undo: { onClick: () => commit(key, prevStart, prevDuration, mode) },
        });
      } catch {
        setEvents((prev) =>
          prev.map((e) => (e.key === key ? { ...e, start: prevStart, duration: prevDuration } : e)),
        );
      }
    });
  }

  // --- Levantar (long-press) para mover, solo en modo edición ---

  function cancelPendingLift() {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    pendingLift.current = null;
  }

  function liftActivity() {
    const p = pendingLift.current;
    longPressTimer.current = null;
    pendingLift.current = null;
    if (!p || pointers.current.size >= 2) return;
    navigator.vibrate?.(15);
    p.el.setPointerCapture(p.pointerId);
    p.el.style.touchAction = "none";
    drag.current = { key: p.key, pointerId: p.pointerId, mode: "move", y: p.y, start: p.start, dur: p.dur };
    didDrag.current = false;
    setLiftedKey(p.key);
    setDraft({ key: p.key, start: p.start, duration: p.dur });
  }

  function abortDrag() {
    // Cancela un drag/resize en curso sin comitear — la actividad vuelve a
    // su posición real porque nunca se guardó nada hasta soltar.
    const d = drag.current;
    drag.current = null;
    setDraft(null);
    setLiftedKey(null);
    setResizePointer(null);
    if (d) {
      try {
        (document.elementFromPoint(d.y, d.y) as HTMLElement | null)?.releasePointerCapture?.(d.pointerId);
      } catch {
        // no-op — el navegador ya libera la captura si el elemento se desmontó.
      }
    }
  }

  // --- Pellizco (zoom) a nivel contenedor ---

  function beginPinch() {
    cancelPendingLift();
    if (drag.current) abortDrag();
    const pts = [...pointers.current.values()];
    if (pts.length < 2) return;
    pinch.current = { startDist: Math.max(1, dist(pts[0], pts[1])), startScale: scaleRef.current };
  }

  function applyPinch() {
    const p = pinch.current;
    const pts = [...pointers.current.values()].slice(0, 2);
    const el = containerRef.current;
    if (!p || pts.length < 2 || !el) return;
    const d = Math.max(1, dist(pts[0], pts[1]));
    const midY = (pts[0].y + pts[1].y) / 2;
    const newScale = clamp(p.startScale * (d / p.startDist), MIN_SCALE, MAX_SCALE);
    const oldScale = scaleRef.current;
    const rect = el.getBoundingClientRect();
    const offsetOld = midY - rect.top;
    el.style.setProperty("--px-per-min", `${newScale}px`);
    scaleRef.current = newScale;
    const offsetNew = (offsetOld / oldScale) * newScale;
    window.scrollBy(0, offsetNew - offsetOld);
  }

  function endPinch() {
    if (!pinch.current) return;
    pinch.current = null;
    setZoom(nearestPreset(scaleRef.current));
  }

  // --- Handlers a nivel de contenedor: aquí vive la prioridad de gestos ---

  const rafScheduled = useRef(false);

  function onContainerPointerDown(e: React.PointerEvent) {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) beginPinch();
  }

  function onContainerPointerMove(e: React.PointerEvent) {
    lastPointer.current = { x: e.clientX, y: e.clientY };
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size >= 2) {
      if (!pinch.current) beginPinch();
      if (!rafScheduled.current) {
        rafScheduled.current = true;
        requestAnimationFrame(() => {
          rafScheduled.current = false;
          applyPinch();
        });
      }
      return;
    }

    const p = pendingLift.current;
    if (p && p.pointerId === e.pointerId) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_CANCEL_PX) cancelPendingLift();
      return;
    }

    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (Math.abs(e.clientY - d.y) > 3) didDrag.current = true;
    if (d.mode === "move") {
      const delta = Math.round((e.clientY - d.y) / scaleRef.current / SNAP) * SNAP;
      setDraft({ key: d.key, start: clamp(d.start + delta, 0, 1440 - d.dur), duration: d.dur });
    } else {
      const delta = Math.round((e.clientY - d.y) / scaleRef.current / SNAP) * SNAP;
      setDraft({ key: d.key, start: d.start, duration: clamp(d.dur + delta, MIN_DUR, 1440 - d.start) });
      setResizePointer({ x: e.clientX, y: e.clientY });
    }
  }

  function onContainerPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pinch.current && pointers.current.size < 2) endPinch();

    const p = pendingLift.current;
    if (p && p.pointerId === e.pointerId) cancelPendingLift();

    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    setLiftedKey(null);
    setResizePointer(null);
    const df = draftRef.current;
    setDraft(null);
    if (!df) return;

    // Soltado sobre "Sin agendar" (fuera de la grilla, mismo pointer capture
    // — se detecta por posición, no por drop target real) y es una tarea:
    // desagendarla en vez de moverla.
    const ev = events.find((e2) => e2.key === d.key);
    if (ev?.kind === "block" && ev.itemType === "task") {
      const overBacklog = document
        .elementFromPoint(lastPointer.current.x, lastPointer.current.y)
        ?.closest("#agenda-backlog");
      if (overBacklog) {
        remove(ev);
        return;
      }
    }

    commit(d.key, df.start, df.duration, d.mode);
  }

  function onContainerPointerCancel(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const p = pendingLift.current;
    if (p && p.pointerId === e.pointerId) cancelPendingLift();
    const d = drag.current;
    if (d && d.pointerId === e.pointerId) abortDrag();
  }

  function onWheel(e: React.WheelEvent) {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const next = clamp(scaleRef.current * (e.deltaY < 0 ? 1.08 : 1 / 1.08), MIN_SCALE, MAX_SCALE);
    scaleRef.current = next;
    containerRef.current?.style.setProperty("--px-per-min", `${next}px`);
    if (wheelSnapTimer.current) clearTimeout(wheelSnapTimer.current);
    wheelSnapTimer.current = setTimeout(() => setZoom(nearestPreset(scaleRef.current)), 400);
  }
  const wheelSnapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- Iniciar gesto sobre una actividad (reemplaza el antiguo onPointerDown directo) ---

  function onEventPointerDown(e: React.PointerEvent, ev: AgendaEvent, mode: "move" | "resize") {
    if ((e.target as HTMLElement).closest("a,button")) return;
    if (!editModeRef.current) return; // candado cerrado: solo ver/abrir, sin mover ni estirar
    if (mode === "resize") {
      e.stopPropagation();
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      drag.current = { key: ev.key, pointerId: e.pointerId, mode: "resize", y: e.clientY, start: ev.start, dur: ev.duration };
      didDrag.current = false;
      setDraft({ key: ev.key, start: ev.start, duration: ev.duration });
      setResizePointer({ x: e.clientX, y: e.clientY });
      return;
    }
    pendingLift.current = {
      key: ev.key,
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      start: ev.start,
      dur: ev.duration,
      el: e.currentTarget as HTMLElement,
    };
    longPressTimer.current = setTimeout(liftActivity, LONG_PRESS_MS);
  }

  // Soltar una tarea de "Sin agendar" (native HTML5 drag and drop, ver
  // draggable-task.tsx — cruza de ese componente cliente a este sin
  // compartir estado, con dataTransfer).
  function minutesFromClientY(clientY: number) {
    const rect = containerRef.current!.getBoundingClientRect();
    const y = clientY - rect.top;
    return clamp(Math.round(y / scaleRef.current / SNAP) * SNAP, 0, 1440 - MIN_DUR);
  }

  function onDragOver(e: React.DragEvent) {
    if (!e.dataTransfer.types.includes("text/plain")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setDropAt(minutesFromClientY(e.clientY));
  }

  function onDragLeave(e: React.DragEvent) {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDropAt(null);
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    const taskId = e.dataTransfer.getData("text/plain");
    const start = dropAt ?? minutesFromClientY(e.clientY);
    setDropAt(null);
    if (!taskId) return;
    startTransition(async () => {
      const fd = new FormData();
      fd.set("date", date);
      fd.set("blockTime", fmt(start));
      fd.set("itemType", "task");
      fd.set("itemId", taskId);
      fd.set("duration", "20");
      await createBlock(fd);
    });
  }

  function onCardClick(e: React.MouseEvent, key: string) {
    if ((e.target as HTMLElement).closest("a,button")) return;
    if (didDrag.current) {
      didDrag.current = false;
      return;
    }
    setSel((cur) => (cur === key ? null : key));
  }

  function nudge(ev: AgendaEvent, dStart: number, dDur: number) {
    const start = clamp(ev.start + dStart, 0, 1440 - ev.duration);
    const duration = clamp(ev.duration + dDur, MIN_DUR, 1440 - start);
    commit(ev.key, start, duration, dDur !== 0 ? "resize" : "move");
  }

  function remove(ev: AgendaEvent) {
    setEvents((prev) => prev.filter((e) => e.key !== ev.key));
    setSel(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", ev.refId);
      try {
        await deleteBlock(fd);
      } catch {
        setEvents((prev) => [...prev, ev]);
      }
    });
  }

  // 72 marcas: 00:00, 00:20, 00:40 … 23:20, 23:40.
  const marks: number[] = [];
  for (let m = vStart; m < vEnd; m += MARK_STEP) marks.push(m);

  const resizing = drag.current?.mode === "resize" && draft;

  return (
    <div className="rounded-ui-lg border border-line bg-surface">
      <div className="sticky top-0 z-40 flex items-center gap-2 rounded-t-ui-lg border-b border-line bg-surface-2 px-3.5 py-2.5">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Rejilla del día
        </span>
        <span className="hidden text-[10.5px] text-ink-dim md:inline">
          {editMode ? "mantén presionado para mover · tira del borde para durar" : "solo lectura · abre el candado para editar"}
        </span>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepZoom(-1)}
            aria-label="Alejar"
            className="focus-ring rounded-ui border border-line px-1.5 py-1 text-[11px] text-ink-muted transition-colors duration-120 hover:border-line-strong hover:text-ink"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => stepZoom(1)}
            aria-label="Acercar"
            className="focus-ring rounded-ui border border-line px-1.5 py-1 text-[11px] text-ink-muted transition-colors duration-120 hover:border-line-strong hover:text-ink"
          >
            +
          </button>
          <button
            type="button"
            onClick={toggleEditMode}
            aria-pressed={editMode}
            title={editMode ? "Modo edición activo — toca para bloquear" : "Solo lectura — toca para poder mover/estirar"}
            className={`focus-ring rounded-ui border px-2 py-1 text-[10.5px] transition-colors duration-120 ${
              editMode
                ? "border-accent/50 bg-accent/12 text-accent"
                : "border-line text-ink-muted hover:border-line-strong hover:text-ink"
            }`}
          >
            {editMode ? "🔓 Edición" : "🔒 Edición"}
          </button>
          {isToday && (
            <button
              type="button"
              onClick={() =>
                anchorRef.current?.scrollIntoView({ block: "center", behavior: "smooth" })
              }
              className="focus-ring rounded-ui border border-line px-2 py-1 text-[10.5px] text-ink-muted transition-colors duration-120 hover:border-line-strong hover:text-ink"
            >
              Ir a ahora
            </button>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        className={`relative ${drag.current ? "select-none" : ""}`}
        style={{
          "--px-per-min": `${pxPerMin}px`,
          height: `calc(var(--px-per-min) * ${vEnd - vStart} + 16px)`,
          touchAction: "pan-x pan-y",
        } as React.CSSProperties}
        onPointerDown={onContainerPointerDown}
        onPointerMove={onContainerPointerMove}
        onPointerUp={onContainerPointerUp}
        onPointerCancel={onContainerPointerCancel}
        onWheel={onWheel}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <div
          ref={anchorRef}
          aria-hidden
          className="pointer-events-none absolute"
          style={{ top: `calc(var(--px-per-min) * ${anchorMin})`, left: 0, height: 1, width: 1 }}
        />

        {dropAt != null && (
          <div
            className="pointer-events-none absolute z-30 border-t-2 border-dashed border-accent"
            style={{ top: `calc(var(--px-per-min) * ${dropAt})`, left: GUTTER - 4, right: RIGHT_MARGIN }}
          >
            <span className="absolute -top-2.5 -left-1 rounded-[3px] bg-accent px-1 text-[9px] font-semibold text-white">
              {fmt(dropAt)}
            </span>
          </div>
        )}

        {resizing && resizePointer && (
          <div
            className="pointer-events-none fixed z-50 -translate-y-1/2 rounded-ui border border-line-strong bg-surface-2 px-2 py-1 text-[11px] font-semibold tabular-nums text-ink shadow-lg"
            style={{ left: resizePointer.x + 14, top: resizePointer.y }}
          >
            {fmt(draft!.start)} → {fmt(draft!.start + draft!.duration)}
          </div>
        )}

        {/* Regla: marca cada 20 min. La hora en punto pesa más (texto más
            claro y grande, línea sólida); :20 y :40 quedan tenues para no
            competir. */}
        {marks.map((m) => {
          const onHour = m % 60 === 0;
          const top = `calc(var(--px-per-min) * ${m - vStart})`;
          return (
            <div key={`m-${m}`}>
              <div
                className={`absolute text-right tabular-nums leading-none ${
                  onHour ? "text-[10.5px] text-ink-muted" : "text-[9px] text-ink-dim"
                }`}
                style={{ top: `calc(${top} - ${onHour ? 5 : 4}px)`, left: 0, width: GUTTER - 8 }}
              >
                {fmt(m)}
              </div>
              <div
                className={`absolute ${onHour ? "border-t border-line" : "border-t border-dotted"}`}
                style={{ top, left: GUTTER, right: RIGHT_MARGIN, ...(onHour ? null : { borderColor: "#1C1C21" }) }}
              />
            </div>
          );
        })}

        {/* Línea de "ahora" */}
        {isToday && nowMinutes >= vStart && nowMinutes <= vEnd && (
          <div
            className="pointer-events-none absolute z-30"
            style={{ top: `calc(var(--px-per-min) * ${nowMinutes - vStart})`, left: GUTTER - 4, right: RIGHT_MARGIN }}
          >
            <div className="border-t border-accent-warm" />
            <span className="absolute -top-2 -left-1 rounded-[3px] bg-accent-warm px-1 text-[9px] font-semibold text-canvas">
              {fmt(nowMinutes)}
            </span>
          </div>
        )}

        {display.length === 0 && (
          <div className="absolute inset-x-0 top-1/2 text-center text-xs text-ink-muted">
            Nada agendado este día. Usa «+ Bloque» para agendar algo.
          </div>
        )}

        {/* Eventos */}
        <div className="absolute" style={{ left: GUTTER, right: RIGHT_MARGIN, top: 0, bottom: 0 }}>
          {display.map((ev) => {
            const li = lanes.get(ev.key) ?? { lane: 0, lanes: 1 };
            const top = `calc(var(--px-per-min) * ${ev.start - vStart})`;
            const h = `max(15px, calc(var(--px-per-min) * ${ev.duration} - 2px))`;
            const selected = sel === ev.key;
            const lifted = liftedKey === ev.key;
            const a = ev.accent;
            return (
              <div
                key={ev.key}
                onPointerDown={(e) => onEventPointerDown(e, ev, "move")}
                onClick={(e) => onCardClick(e, ev.key)}
                style={{
                  position: "absolute",
                  top,
                  height: selected ? "auto" : h,
                  minHeight: h,
                  left: `${(li.lane / li.lanes) * 100}%`,
                  width: `calc(${100 / li.lanes}% - 3px)`,
                  borderColor: selected ? a : `${a}44`,
                  background: `${a}14`,
                  borderLeftColor: a,
                  borderStyle: ev.autoTime ? "dashed" : "solid",
                  zIndex: selected || lifted ? 25 : 10,
                  cursor: editMode ? "grab" : "default",
                  touchAction: lifted ? "none" : "pan-y",
                  transform: lifted ? "scale(1.03)" : undefined,
                  boxShadow: lifted ? "0 10px 24px -8px rgba(0,0,0,0.45)" : undefined,
                  opacity: lifted ? 0.9 : undefined,
                  transition: lifted ? undefined : "transform 120ms, box-shadow 120ms, opacity 120ms",
                }}
                className={`group overflow-hidden rounded-ui border border-l-[3px] px-2 py-1 ${
                  ev.done ? "opacity-45" : ""
                } ${isPending ? "opacity-70" : ""}`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="shrink-0 text-meta">{ev.icon}</span>
                  <span
                    className={`min-w-0 flex-1 truncate text-[12px] ${
                      ev.done ? "text-ink-dim line-through" : "text-ink"
                    }`}
                  >
                    {ev.title}
                  </span>
                  <span
                    className="shrink-0 rounded-full px-1.5 text-[9px]"
                    style={{ background: `${a}22`, color: a }}
                  >
                    {ev.badge}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] tabular-nums text-ink-muted">
                  {fmt(ev.start)} – {ev.endLabel ?? fmt(ev.start + ev.duration)} · {ev.duration} min
                </div>
                {ev.habitChecks && ev.habitChecks.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {ev.habitChecks.map((h) => (
                      <span
                        key={h.name}
                        className={`inline-flex items-center gap-1 rounded-full border px-1.5 text-[9px] ${
                          h.done
                            ? "border-success/40 bg-success/12 text-success"
                            : "border-line text-ink-dim"
                        }`}
                      >
                        {h.done ? "✓" : "○"} {h.name}
                      </span>
                    ))}
                  </div>
                )}

                {selected && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-line pt-1.5">
                    {ev.kind !== "plan" && (
                      <span className="text-[9.5px] tabular-nums text-ink-dim">
                        {fmt(ev.start)}–{ev.endLabel ?? fmt(ev.start + ev.duration)}
                      </span>
                    )}
                    {editMode && (
                      <>
                        <button type="button" onClick={() => nudge(ev, -30, 0)} className={btn}>
                          −30
                        </button>
                        <button type="button" onClick={() => nudge(ev, -10, 0)} className={btn}>
                          −10
                        </button>
                        <button type="button" onClick={() => nudge(ev, 10, 0)} className={btn}>
                          +10
                        </button>
                        <button type="button" onClick={() => nudge(ev, 30, 0)} className={btn}>
                          +30
                        </button>
                        <span className="ml-1 text-[9.5px] text-ink-dim">dur</span>
                        <button type="button" onClick={() => nudge(ev, 0, -10)} className={btn}>
                          −
                        </button>
                        <button type="button" onClick={() => nudge(ev, 0, 10)} className={btn}>
                          +
                        </button>
                      </>
                    )}
                    {ev.kind === "plan" ? (
                      // Plantilla de Plan: se mueve y redimensiona solo para
                      // hoy (plan_overrides) — no se borra acá.
                      <a href={ev.editHref ?? "/dashboard"} className={`${btn} no-underline`}>
                        Ver en Rutinas →
                      </a>
                    ) : (
                      <>
                        {ev.editHref && (
                          <a href={ev.editHref} className={`${btn} no-underline`}>
                            Editar
                          </a>
                        )}
                        {ev.kind === "habit" ? (
                          <Link href="/dashboard/habitos" className={`${btn} no-underline`}>
                            Hábito
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => remove(ev)}
                            className="rounded border border-line px-1.5 text-[10px] text-ink-dim hover:border-danger/50 hover:text-danger"
                          >
                            ✕
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}

                {editMode && selected && (
                  <div
                    onPointerDown={(e) => onEventPointerDown(e, ev, "resize")}
                    className="absolute inset-x-0 bottom-0 flex items-center justify-center"
                    style={{ touchAction: "none", height: 44, bottom: -22, cursor: "ns-resize" }}
                  >
                    <div className="h-1 w-10 rounded-full bg-ink-dim/70" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const btn =
  "rounded border border-line px-1.5 text-[10px] tabular-nums text-ink-muted hover:border-line-strong hover:text-ink";
