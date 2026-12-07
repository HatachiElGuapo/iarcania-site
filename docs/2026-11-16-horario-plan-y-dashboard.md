# 2026-11-16/17 — Horario, Plan, recordatorios diarios y dashboard

## 1. Síntoma inicial
El Agente CEO confirmó con ✅ cambios de horario, la creación de "Orar" y un recordatorio diario, pero la base no cambió. Los IDs que dio (10ca8c6, 9b472fe) eran inventados; solo el recordatorio (d82d8752) existía, y quedó duplicado y de una sola vez.

## 2. Diagnóstico
- El agente no tiene ninguna tool para cambiar `activities.hora_sugerida` ni `plan_blocks`, así que inventó la confirmación.
- "Diario introspectivo" existía con `is_active = false`; por eso el agente dijo que no estaba.
- `reminders` no soportaba repetición (solo `remind_at`).
- El horario vive en dos lugares: `activities.hora_sugerida` (hábitos) y `plan_blocks` (Plan del dashboard, con horas propias).
- **`plan_blocks.weekday`: 0 = lunes … 6 = domingo.**
- `plan_checks.status`: `done` | `skipped`; `resolved_text` es NOT NULL.
- Usuario Miguel: `user_id` b09061d4…; persona en el Plan: `dd91dd88…` (Diana: `edfda421…`).

## 3. Cambios en la base (postgres_personal / iarcania)
- `activities`: 16 horas actualizadas, Diario introspectivo reactivado, Cambiarme desactivado, Orar creado (20:40).
- `plan_blocks` de Miguel: 98 bloques movidos a las horas nuevas (7 días), bloques de Cambiarme borrados (con sus checks/overrides/links), creados Filosofías de vida, Diario introspectivo y Orar en cada día, ligados en `plan_block_activities`.
  - Respaldos: `plan_blocks_backup_20261116`, `plan_block_activities_backup_20261116`.
- `reminders`: columna nueva `repeat_daily boolean NOT NULL DEFAULT false`. Recordatorio d82d8752 diario a las 06:30 ("Recuerda mirar la base de datos y los cambios hechos en el horario en IArcanIA"); duplicado 7e591af0 cancelado.
- `plan_checks`: 15 y 16 nov marcados `skipped` (23 + 23) para arrancar limpio. El primer intento usó un weekday mal mapeado (domingo = 0); se borró y se rehizo con `extract(isodow) - 1`.
- `plan_overrides`: borrado un override corrupto del 2026-10-20 (bloque Dormir del lunes, 7d7b867d, start 00:00) que tumbaba el dashboard con "El bloque no aplica ese día".

## 4. n8n — "Recordatorios en tiempo real"
Nodo "Marcar Recordatorio Enviado":

```sql
UPDATE reminders
SET status = CASE WHEN repeat_daily THEN status ELSE 'enviado' END,
    remind_at = CASE
      WHEN repeat_daily THEN remind_at
        + (floor(extract(epoch from (now() - remind_at)) / 86400) + 1) * interval '1 day'
      ELSE remind_at
    END
WHERE id = $1::uuid;
```
Probado con un recordatorio real: llegó y pasó al día siguiente.

## 5. Dashboard (iarcania-app, repo iarcania-site)
| Commit | Cambio |
|---|---|
| fdc0785 | Paneles clicables de Pendientes y Vencidas (completar, hoy, mañana, elegir fecha, archivar) y sección "Por revisar" (hábitos sin bloque, bloques con actividad inactiva) |
| 46529e5 | "Por revisar" colapsable, estado en localStorage |
| 56175a6 | Logo en el sidebar y marca clicable que vuelve a /dashboard |
| (verificar) | `plan/actions.ts`: el render ya no se cae por checks desalineados (warn + return) y se valida el weekday al guardar overrides (`assertDateMatchesWeekday`) |

Despliegue: commit/push en el PC → `git pull` en `~/servidor/iarcania` → `docker compose up -d --build iarcania` en `~/servidor/family-os`.
El build a veces falla por `next/font` (descarga de Google Fonts); reintentar funciona.

## 6. Horario vigente
- Mañana: 04:40 Despertar · 05:00 Saltos · 05:20 Meditar · 05:40 Filosofías · 06:00 Baño · 06:20 Vestirme · 06:30 Hacer desayuno · 06:45 Desayunar · 07:00 Leer
- Noche: 18:00 Hacer cena · 18:20 Cenar · 18:40 Limpieza · 19:20 Diario introspectivo · 19:40 Agenda de hábitos · 20:20 Pieza, ropa y skincare · 20:40 Orar · 21:00 Dormir

## 7. Pendiente
1. Agente CEO: tool para cambiar horario de hábitos y bloques del Plan.
2. `create_reminder`: aceptar `repeat_daily`.
3. Prompt: leer la base después de cada escritura antes de responder ✅; nunca devolver IDs que no vengan de una tool.
4. `get_activities`: incluir inactivas antes de decir que algo no existe.
5. Pasar las fuentes a `next/font/local` para que el build no dependa de Google.
6. Bloque "Video" de 06:00–08:00 choca con la rutina (decidir si pasa a 07:20).
7. Tareas: 53 pendientes; decidir si se archivan las 24 en pausa (Void Stoic, canal nuevo, podcast).
