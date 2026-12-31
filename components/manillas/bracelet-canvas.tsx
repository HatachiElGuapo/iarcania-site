"use client";

import { useEffect, useRef } from "react";
import { drawBracelet, type HexByCode } from "@/lib/manillas/render";
import { beadsAround, drawingSpan, type Pattern } from "@/lib/manillas/pattern";
import { focusRow } from "@/lib/manillas/weave";

const SWAY = 0.75; // cuánto se aparta del frente una figura que se mece, en radianes

// Manilla dibujada en canvas. `spin` la deja moverse sola y arrastrarla: empieza
// con el dibujo de frente, y si ocupa solo un lado se mece para no esconderlo.
// En cuanto alguien la arrastra se queda donde la dejó, hasta que `moving` vuelva a encenderse.
export function BraceletCanvas({
  pattern,
  hex,
  wristCm = 16,
  spin = false,
  moving = true,
  onGrab,
  label,
  className,
}: {
  pattern: Pattern;
  hex: HexByCode;
  wristCm?: number;
  spin?: boolean;
  moving?: boolean;
  onGrab?: () => void;
  label?: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const angle = useRef(0.35);
  const shown = useRef<string>(undefined);
  const held = useRef(false);
  const grab = useRef(onGrab);
  grab.current = onGrab;

  useEffect(() => {
    held.current = !moving;
  }, [moving]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const turn = (2 * Math.PI) / beadsAround(pattern, wristCm);
    // Los motivos cortos se repiten: de frente siempre hay dibujo.
    const figure = !pattern.earring && (!pattern.repeats || pattern.length >= 50);
    const front = figure ? -focusRow(pattern) * turn : 0.35;
    // Otra pieza empieza de frente; editar los colores de la misma no la mueve.
    if (shown.current !== (label ?? "")) {
      shown.current = label ?? "";
      angle.current = front;
    }
    const { from: start, to: end } = drawingSpan(pattern);
    const sways = figure && (end - start + 1) * turn < Math.PI * 1.4;
    let way = 1;
    const draw = () => drawBracelet(cv, pattern, hex, { angle: angle.current, wristCm, thumb: !spin });
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    if (!spin) return () => ro.disconnect();

    let from: number | null = null;
    const down = (e: PointerEvent) => {
      from = e.clientX;
      cv.setPointerCapture(e.pointerId);
      cv.style.cursor = "grabbing";
    };
    const move = (e: PointerEvent) => {
      if (from == null || e.clientX === from) return;
      if (!held.current) {
        held.current = true;
        grab.current?.();
      }
      angle.current += (e.clientX - from) / 170;
      from = e.clientX;
      draw();
    };
    const up = () => {
      from = null;
      cv.style.cursor = "";
    };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);

    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(cv);
    let frame = 0;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      let last = 0;
      const tick = (t: number) => {
        if (t - last > 40) {
          if (visible && from == null && !held.current) {
            if (sways && Math.abs(angle.current - front) > SWAY) way = angle.current > front ? -1 : 1;
            angle.current += way * Math.min(t - last, 80) * 0.00014;
            draw();
          }
          last = t;
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointercancel", up);
    };
  }, [pattern, hex, wristCm, spin, label]);

  return (
    <canvas
      ref={ref}
      className={className}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    />
  );
}
