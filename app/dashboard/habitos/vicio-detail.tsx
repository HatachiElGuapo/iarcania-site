"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import {
  getVicioEventosForDate,
  createVicioEvento,
  updateVicioEvento,
  deleteVicioEvento,
  type VicioEvento,
} from "./vicio-actions";
import { VICIO_EMOCIONES } from "@/lib/habits/vicio-eventos";
import { nowForDatetimeLocal, dateToDatetimeLocalBogota } from "@/lib/date/bogota";
import type { OccurrenceStatus } from "@/lib/agenda/day-events";

function fmtHora(d: Date): string {
  return d.toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit" });
}

function emocionLabel(v: string): string {
  return VICIO_EMOCIONES.find((e) => e.value === v)?.label ?? v;
}

// Tono neutral a propósito en todo este panel — es un registro, no un
// reproche. Nada de rojo fuerte ni mensajes que sonsonen a culpa.
function EventForm({
  activityId,
  initial,
  onCancel,
  onSaved,
}: {
  activityId: string;
  initial: VicioEvento | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const knownEmociones = new Set<string>(VICIO_EMOCIONES.map((e) => e.value));
  const initialKnown = (initial?.emociones ?? []).filter((e) => knownEmociones.has(e));
  const initialOtra = (initial?.emociones ?? []).find((e) => !knownEmociones.has(e)) ?? "";

  async function handleSubmit(formData: FormData) {
    setPending(true);
    try {
      if (initial) {
        formData.set("id", initial.id);
        await updateVicioEvento(formData);
      } else {
        formData.set("activityId", activityId);
        await createVicioEvento(formData);
      }
      onSaved();
    } catch (err) {
      toast.show({ message: err instanceof Error ? err.message : "No se pudo guardar.", tone: "error" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      action={handleSubmit}
      className="flex flex-col gap-2.5 rounded-ui border border-line bg-surface-2 p-2.5 text-[12.5px]"
    >
      <label className="flex items-center gap-2">
        <span className="shrink-0 text-ink-dim">Hora</span>
        <input
          type="datetime-local"
          name="occurredAt"
          defaultValue={initial ? dateToDatetimeLocalBogota(initial.occurredAt) : nowForDatetimeLocal()}
          className="min-h-9 flex-1 rounded-ui border border-line bg-surface px-2 text-ink"
        />
      </label>

      <div className="flex flex-col gap-1">
        <span className="text-ink-dim">Cómo me sentía (opcional)</span>
        <div className="flex flex-wrap gap-1.5">
          {VICIO_EMOCIONES.map((e) => (
            <label key={e.value} className="cursor-pointer">
              <input
                type="checkbox"
                name="emociones"
                value={e.value}
                defaultChecked={initialKnown.includes(e.value)}
                className="peer hidden"
              />
              <span className="inline-block rounded-full border border-line px-2.5 py-1 text-ink-dim peer-checked:border-accent/50 peer-checked:bg-accent-soft peer-checked:text-ink">
                {e.label}
              </span>
            </label>
          ))}
        </div>
        <input
          type="text"
          name="emocionOtra"
          placeholder="otra…"
          defaultValue={initialOtra}
          className="mt-1 min-h-9 rounded-ui border border-line bg-surface px-2.5 text-ink placeholder:text-ink-dim"
        />
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-ink-dim">Qué lo detonó (opcional)</span>
        <input
          type="text"
          name="detonante"
          defaultValue={initial?.detonante ?? ""}
          placeholder="ej. una llamada, aburrimiento…"
          className="min-h-9 rounded-ui border border-line bg-surface px-2.5 text-ink placeholder:text-ink-dim"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-ink-dim">Nota (opcional)</span>
        <textarea
          name="nota"
          defaultValue={initial?.nota ?? ""}
          rows={2}
          className="rounded-ui border border-line bg-surface px-2.5 py-1.5 text-ink placeholder:text-ink-dim"
        />
      </label>

      <div className="flex justify-end gap-3 pt-0.5">
        <button type="button" onClick={onCancel} className="min-h-9 px-2 text-ink-dim hover:text-ink">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="min-h-9 rounded-ui border border-accent/40 bg-accent-soft px-3 text-ink disabled:opacity-50"
        >
          Guardar
        </button>
      </div>
    </form>
  );
}

function EventRow({
  event,
  onEdit,
  onDeleted,
}: {
  event: VicioEvento;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function handleDelete() {
    setPending(true);
    try {
      const fd = new FormData();
      fd.set("id", event.id);
      await deleteVicioEvento(fd);
      onDeleted();
    } catch (err) {
      toast.show({ message: err instanceof Error ? err.message : "No se pudo borrar.", tone: "error" });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex items-start gap-2 rounded-ui border border-line bg-surface px-2.5 py-1.5">
      <span className="shrink-0 tabular-nums text-ink-dim">{fmtHora(event.occurredAt)}</span>
      <div className="min-w-0 flex-1">
        {event.emociones && event.emociones.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {event.emociones.map((e) => (
              <span key={e} className="rounded-full bg-surface-2 px-2 py-0.5 text-[10.5px] text-ink-dim">
                {emocionLabel(e)}
              </span>
            ))}
          </div>
        )}
        {event.detonante && <div className="mt-0.5 text-ink-dim">{event.detonante}</div>}
        {event.nota && <div className="mt-0.5 text-ink-dim">{event.nota}</div>}
        {!event.emociones?.length && !event.detonante && !event.nota && (
          <div className="text-ink-dim">Sin detalle</div>
        )}
      </div>
      <button type="button" onClick={onEdit} disabled={pending} className="shrink-0 px-1 text-ink-dim hover:text-ink">
        editar
      </button>
      <button type="button" onClick={handleDelete} disabled={pending} className="shrink-0 px-1 text-ink-dim hover:text-ink">
        borrar
      </button>
    </div>
  );
}

// Detalle opcional de las recaídas de un vicio ya marcado ✗ hoy —
// completamente aparte del estado diario (que no cambia acá, ni siquiera
// borrando el último evento). `promptSignal` es un contador que el padre
// incrementa cada vez que ✗ ACABA de marcar el día (no en cada render) —
// eso dispara el aviso "¿Quieres agregar detalle?" una sola vez por click.
export function VicioDetailPanel({
  activityId,
  date,
  status,
  promptSignal,
}: {
  activityId: string;
  date: string;
  status: OccurrenceStatus;
  promptSignal: number;
}) {
  const [events, setEvents] = useState<VicioEvento[] | null>(null);
  const [view, setView] = useState<"closed" | "prompt" | "form" | "list">("closed");
  const [editing, setEditing] = useState<VicioEvento | null>(null);
  const lastSignal = useRef(promptSignal);

  useEffect(() => {
    if (promptSignal !== lastSignal.current) {
      lastSignal.current = promptSignal;
      setView("prompt");
    }
  }, [promptSignal]);

  useEffect(() => {
    if (status !== "missed") {
      setEvents(null);
      setView("closed");
    }
  }, [status]);

  async function loadEvents() {
    const rows = await getVicioEventosForDate(activityId, date);
    setEvents(rows);
    return rows;
  }

  useEffect(() => {
    if ((view === "list" || view === "form") && events === null) loadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  if (status !== "missed") return null;

  return (
    <div className="mt-1 flex flex-col gap-1.5">
      {view === "closed" && events && events.length > 0 && (
        <button
          type="button"
          onClick={() => setView("list")}
          className="self-start text-[11px] text-ink-dim underline-offset-2 hover:underline"
        >
          ✗ {events.length} {events.length === 1 ? "vez" : "veces"} hoy
        </button>
      )}
      {view === "closed" && events === null && (
        <button
          type="button"
          onClick={async () => {
            setView("list");
          }}
          className="self-start text-[11px] text-ink-dim underline-offset-2 hover:underline"
        >
          ver detalle
        </button>
      )}
      {view === "prompt" && (
        <div className="flex items-center gap-2 rounded-ui border border-line bg-surface-2 px-2.5 py-1.5 text-[12px]">
          <span className="flex-1 text-ink-dim">¿Quieres agregar detalle?</span>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setView("form");
            }}
            className="min-h-9 px-1.5 text-accent hover:underline"
          >
            Sí
          </button>
          <button type="button" onClick={() => setView("closed")} className="min-h-9 px-1.5 text-ink-dim hover:underline">
            No
          </button>
        </div>
      )}
      {view === "form" && (
        <EventForm
          activityId={activityId}
          initial={editing}
          onCancel={() => {
            setEditing(null);
            setView(events && events.length > 0 ? "list" : "closed");
          }}
          onSaved={async () => {
            setEditing(null);
            await loadEvents();
            setView("list");
          }}
        />
      )}
      {view === "list" && (
        <div className="flex flex-col gap-1.5 rounded-ui border border-line bg-surface-sunken p-2">
          {events === null ? (
            <span className="text-[12px] text-ink-dim">Cargando…</span>
          ) : events.length === 0 ? (
            <span className="text-[12px] text-ink-dim">Sin detalle registrado todavía.</span>
          ) : (
            events.map((e) => (
              <EventRow
                key={e.id}
                event={e}
                onEdit={() => {
                  setEditing(e);
                  setView("form");
                }}
                onDeleted={loadEvents}
              />
            ))
          )}
          <div className="flex items-center justify-between pt-0.5 text-[12px]">
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setView("form");
              }}
              className="min-h-9 px-1 text-accent hover:underline"
            >
              + Registrar otra vez
            </button>
            <button type="button" onClick={() => setView("closed")} className="min-h-9 px-1 text-ink-dim hover:underline">
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
