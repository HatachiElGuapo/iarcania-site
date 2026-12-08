# 2026-12-07 — Agente CEO: horarios, recordatorios diarios y agenda; dashboard a futuro

## 1. Tools nuevas en n8n ("MCP iarcania Familia Aguilar")
| Tool | Qué hace |
|---|---|
| `update_activity_schedule` | Cambio permanente: actualiza `activities.hora_sugerida` y los `plan_blocks` ligados (conserva la duración). Devuelve id, nombre, hora y `bloques_plan_actualizados`. |
| `move_activity_for_day` | Cambio de un solo día: upsert en `plan_overrides` por `(date, block_id)`. Solo si el weekday del bloque coincide con la fecha (0 = lunes). |

- Ambas solo mueven bloques que contienen **un único hábito**. Si el bloque es compartido, no lo tocan y el agente debe avisar.
- Parámetros con `$fromAI` en arreglo JS (no texto unido con comas).

## 2. Tools modificadas
- `create_reminder`: nuevo parámetro `repeat_daily` (cast tolerante: `$4::text IN ('true','t','1')`); `remind_at` en ISO con `-05:00`.
- `get_agenda`: los hábitos ahora salen de `plan_blocks` + `plan_overrides` + `plan_holidays` (antes `activities` + `agenda_items`). Tareas, citas, traslados y bloques libres siguen igual. Parámetros pasados a arreglo JS.
  - Limitación: los bloques de cola muestran el nombre del bloque, no el ítem de la cola del día.

## 3. System prompt del Agente CEO
- Línea inicial con la fecha de Bogotá: `$now.setZone('America/Bogota')`.
- Sección nueva **CAMBIOS DE HORARIO DE HÁBITOS**: permanente vs. un día, `get_activities` antes, una llamada por hábito, 0 filas = no se guardó.
- Regla: al mostrar una agenda, solo lo que devuelve `get_agenda` (no agregar cambios recordados).
- CONTEXTO TÉCNICO corregido: el `user_id` del contexto interno se pasa tal cual a las tools.
- Recordatorios: pueden ser diarios (`repeat_daily`).

## 4. Hallazgos
- `get_activities` solo trae hábitos activos.
- Con los hábitos anidados, un bloque del Plan puede agrupar varios hábitos ("Leer 5 hojas" vive en el bloque "Secundarios pendientes", 17:30).
- El agente tiende a responder "Listo ✓" sin citar el ID: vigilarlo.

## 5. Dashboard (iarcania-app) — commit `cadb479`
- Flecha › habilitada: navegar a días futuros sin límite (`?date=`).
- En días futuros, los ✓/✗ principales quedan deshabilitados; mover / cambiar horario sigue funcionando.
- Guards de servidor: no se puede registrar nada con fecha futura (`applyBlockCheck` y las 5 actions de `habitos/actions.ts`).
- Racha de hábitos anclada al hoy real (se corrigió un bug que la ponía en 0 al mirar días futuros).

## 6. Pendientes
- Encabezado del dashboard en días futuros: muestra la fecha vista con la hora actual (cosmético).
- `git: not found` durante el build de Docker: pasar el commit como variable de build si se quiere ver la versión.
- `scripts/seed-nested-habits.ts` modificado sin subir: revisar.
- Opcional: que `get_agenda` muestre el ítem de la cola del día en los bloques de cola.
