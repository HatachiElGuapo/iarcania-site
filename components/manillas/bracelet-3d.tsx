"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_TILT, drawBracelet, type HexByCode } from "@/lib/manillas/render";
import { beadsAround, type Pattern } from "@/lib/manillas/pattern";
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
  className,
  barClassName,
}: {
  pattern: Pattern;
  hex: HexByCode;
  wristCm: number;
  mark?: number | null;
  /** Con `piece`, la vista solo vuelve al frente al cambiar de pieza, no al pintarla. */
  piece?: string;
  className?: string;
  barClassName?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ angle: 0.35, tilt: DEFAULT_TILT, zoom: 1 });
  const from = useRef<{ x: number; y: number } | null>(null);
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
    const draw = () => drawBracelet(cv, pattern, hex, { ...view, wristCm, mark, ringOnly: true });
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [pattern, hex, wristCm, mark, view]);

  const turn = (dx: number, dy: number) =>
    setView((v) => ({ ...v, angle: v.angle + dx, tilt: clamp(v.tilt + dy, 0.08, 1.35) }));
  const zoom = (by: number) => setView((v) => ({ ...v, zoom: clamp(v.zoom * by, 0.6, 3) }));

  return (
    <div>
      <canvas
        ref={ref}
        className={className}
        style={{ touchAction: "none" }}
        role="img"
        tabIndex={0}
        aria-label={`${pattern.earring ? "Par de aretes terminado" : "Manilla terminada"} en 3D. Arrastra o usa las flechas para moverla.`}
        onPointerDown={(e) => {
          from.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!from.current) return;
          turn((e.clientX - from.current.x) / 170, (e.clientY - from.current.y) / 220);
          from.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (from.current = null)}
        onPointerCancel={() => (from.current = null)}
        onKeyDown={(e) => {
          const d = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
          if (!d) return;
          e.preventDefault();
          turn(d[0], d[1]);
        }}
      />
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
