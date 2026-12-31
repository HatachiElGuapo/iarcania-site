"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DEFAULT_TILT, cellAtPoint, drawBracelet, type HexByCode, type Spot } from "@/lib/manillas/render";
import { beadsAround, type Pattern } from "@/lib/manillas/pattern";
import { pathBetween, type Point } from "@/lib/manillas/picks";
import { focusRow } from "@/lib/manillas/weave";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// Manilla terminada que se mueve en todas las direcciones: arrastrar a los
// lados la gira y arriba/abajo la inclina. Con `mark`, trae esa fila al
// frente; mientras no se haya empezado a tejer, muestra la figura.
export function Bracelet3D({
  pattern,
  hex,
  wristCm,
  mark = null,
  piece,
  picked,
  onPick,
  picking = false,
  badge,
  children,
  className,
  barClassName,
}: {
  pattern: Pattern;
  hex: HexByCode;
  wristCm: number;
  mark?: number | null;
  /** Con `piece`, la vista solo vuelve al frente al cambiar de pieza, no al pintarla. */
  piece?: string;
  /** Cuentas elegidas, que salen marcadas. */
  picked?: ReadonlySet<number>;
  /** Con `onPick`, tocar elige una cuenta; con `picking` la manilla queda fija y también se elige arrastrando (`first` = donde empezó). */
  onPick?: (cell: number, first: boolean, dragging: boolean) => void;
  picking?: boolean;
  /** Texto sobre la manilla: cuántas van. */
  badge?: ReactNode;
  /** Entre la manilla y sus botones de vista. */
  children?: ReactNode;
  className?: string;
  barClassName?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ angle: 0.35, tilt: DEFAULT_TILT, zoom: 1 });
  const from = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const started = useRef(false);
  const spots = useRef<Spot[] | null>(null); // se calcula al tocar
  const around = beadsAround(pattern, wristCm);
  const focus = useMemo(() => focusRow(pattern), [pattern]);
  const front = pattern.earring ? 0 : mark || focus;
  const flat = pattern.earring ? 0.08 : DEFAULT_TILT; // los aretes cuelgan: se ven de frente

  const home = useRef(0);
  home.current = (-front * 2 * Math.PI) / around;
  const reset = piece ?? `${front}/${around}`;

  useEffect(() => {
    setView((v) => ({ ...v, angle: home.current, tilt: flat }));
  }, [reset, flat]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const draw = () => drawBracelet(cv, pattern, hex, { ...view, wristCm, mark, picked, ringOnly: true });
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [pattern, hex, wristCm, mark, picked, view]);

  // Elegir cuentas no las cambia de sitio: solo se recalculan al mover la manilla.
  useEffect(() => {
    spots.current = null;
  }, [pattern, wristCm, view]);

  function pick({ x, y }: Point, dragging: boolean) {
    const cv = ref.current;
    if (!cv || !onPick) return;
    if (!spots.current) {
      const found: Spot[] = [];
      drawBracelet(cv, pattern, hex, { ...view, wristCm, ringOnly: true, spots: found });
      spots.current = found;
    }
    const box = cv.getBoundingClientRect();
    const cell = cellAtPoint(spots.current, x - box.left, y - box.top);
    if (cell == null) return;
    // Si el dedo empezó por fuera, la primera cuenta que toca es donde empieza.
    onPick(cell, !started.current, dragging);
    started.current = true;
  }

  const turn = (dx: number, dy: number) =>
    setView((v) => ({ ...v, angle: v.angle + dx, tilt: clamp(v.tilt + dy, 0.08, 1.35) }));
  const zoom = (by: number) => setView((v) => ({ ...v, zoom: clamp(v.zoom * by, 0.6, 3) }));

  return (
    <div style={{ position: "relative" }}>
      {badge}
      <canvas
        ref={ref}
        className={className}
        style={{ touchAction: "none", cursor: picking ? "crosshair" : undefined }}
        role="img"
        tabIndex={0}
        aria-label={`${pattern.earring ? "Par de aretes terminado" : "Manilla terminada"} en 3D. Arrastra o usa las flechas para moverla.`}
        onPointerDown={(e) => {
          from.current = { x: e.clientX, y: e.clientY, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
          started.current = false;
        }}
        onPointerMove={(e) => {
          const at = from.current;
          if (!at) return;
          const dx = e.clientX - at.x;
          const dy = e.clientY - at.y;
          // Un dedo nunca toca del todo quieto: hasta 6 px sigue siendo un toque.
          if (onPick && !at.moved && Math.hypot(dx, dy) < 6) return;
          if (picking) {
            const to = { x: e.clientX, y: e.clientY };
            if (!at.moved) pick(at, true);
            for (const point of pathBetween(at, to)) pick(point, true);
            from.current = { ...to, moved: true };
            return;
          }
          turn(dx / 170, dy / 220);
          from.current = { x: e.clientX, y: e.clientY, moved: true };
        }}
        onPointerUp={(e) => {
          if (from.current && !from.current.moved) pick({ x: from.current.x, y: from.current.y }, false);
          from.current = null;
        }}
        onPointerCancel={() => (from.current = null)}
        onKeyDown={(e) => {
          const d = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
          if (!d) return;
          e.preventDefault();
          turn(d[0], d[1]);
        }}
      />
      {children}
      <div className={barClassName}>
        <button type="button" onClick={() => setView((v) => ({ ...v, tilt: 0.08, angle: pattern.earring ? 0 : (-focus * 2 * Math.PI) / around }))}>De frente</button>
        {!pattern.earring && (
          <button type="button" onClick={() => setView((v) => ({ ...v, tilt: 1.35 }))}>Desde arriba</button>
        )}
        <button type="button" onClick={() => turn(Math.PI, 0)}>Media vuelta</button>
        <button type="button" aria-label="Alejar" onClick={() => zoom(1 / 1.25)}>−</button>
        <button type="button" aria-label="Acercar" onClick={() => zoom(1.25)}>+</button>
      </div>
    </div>
  );
}
