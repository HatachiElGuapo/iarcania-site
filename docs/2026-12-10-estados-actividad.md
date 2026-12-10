# Estados de actividad (✓ / ✗ / ⏭) — 10 dic 2026

Rama: `feat/estados-habitos`. Permite marcar cualquier actividad del
dashboard principal como **no lo hice** (✗) o **la salté** (⏭), además de
**hecho** (✓) — para poder, a media mañana, quedarse solo con lo que
todavía falta hacer.

## Estados

Por ocurrencia (día), no por actividad:

- **Pendiente** — default, sin fila en la tabla de registro.
- **Hecho (✓)** — como ya existía.
- **No lo hice (✗)** — cuenta como fallo: baja el % de cumplimiento del
  día y rompe la racha (salvo ❄️/🛡️, ver abajo).
- **Saltado (⏭)** — neutral: sale del denominador del día, como si la
  actividad no hubiera estado planeada. No rompe ni suma racha.

Tocar el botón del estado activo de nuevo vuelve a "pendiente" (sin pedir
motivo ni confirmación). Guardado optimista: estado local primero,
Server Action después, revertido si falla.

## Dónde vive cada estado

No hay una tabla nueva genérica — se extendió cada tabla de registro que
ya existía:

| Fuente | Tabla | Estado |
|---|---|---|
| Hábitos (incl. vicios) | `activity_logs.status` | `done` \| `missed` \| `skipped` |
| Bloques de Plan | `plan_checks.status` | `done` \| `missed` \| `skipped` (ya tenía done/skipped) |
| Tareas | `task_today_skips` (tabla nueva) | solo "Hoy no" — nunca toca `tasks.status` |

`activity_logs` suma además un índice único `(activity_id, date)` — una
sola fila por hábito/día (antes los "vicios" podían tener varias, una
por click).

## Decisiones de alcance

- **Vicios** (`frequency='recurrente'`) dejaron de ser contadores de
  clicks: ahora son hábitos sí/no en positivo ("Día sin {nombre}"), con
  ✓/✗ (sin ⏭) y la misma racha/❄️/🛡️ que cualquier hábito diario. El
  valor `frequency='recurrente'` se mantiene como identificador (sigue
  excluido del chequeo de huérfanos de Plan), solo cambió el
  comportamiento. El renombrado de cada actividad ("Fumar" → "Día sin
  fumar") es manual, desde Gestión — no se hizo en la migración de datos.
- **Tareas**: solo tienen "Hoy no" (⏭), neutral, de un solo día — nunca
  "missed". Marcar ✗ no tiene sentido para una tarea no recurrente (ya
  existe "vencida"/overdue para eso).
- **Marcar ✗/⏭ en un hábito NO cascada** a su padre (árbol anidado) ni al
  bloque de Plan que lo enlaza — a diferencia de marcar ✓, que sí
  cascada (comportamiento de siempre). Solo cambia la fila de ESE
  hábito.
- **Recurrentes**: marcar ✗/⏭ afecta solo la ocurrencia de HOY. La regla
  de recurrencia (`activities.dias_semana`, plantilla de Plan) nunca se
  toca — mañana la actividad vuelve a aparecer normal.

## Racha: ❄️ gratis + 🛡️ protectores

Mecánica compartida (`lib/streak/shared.ts`) entre hábitos
(`lib/habitos/streak.ts`, con protectores propios por hábito — antes no
los tenía) y Plan (`lib/plan/streak-pure.ts`, que ya los tenía).

- El primer día fallado desde el último día bueno (o desde el arranque)
  es gratis: no rompe, no suma, pero reinicia el contador de días
  buenos consecutivos.
- Cada fallo consecutivo ADICIONAL gasta 1 protector (máx. 2); sin
  protector, la racha se rompe a 0 y el ❄️ gratis vuelve a estar
  disponible.
- Saltado (⏭) es invisible para esta mecánica: no es un fallo, no
  recarga nada, y no corta la secuencia de "consecutivos" (fallo →
  saltado → fallo = 2 fallos seguidos).
- +1 protector cada 3 días buenos consecutivos (tope 2). Un fallo
  (incluso el gratis) reinicia ese contador; uno saltado no.
- El día de hoy nunca cuenta como fallo hasta que termine.

Cada hábito (vicios incluidos) y la racha general de Plan tienen su
propio streak/❄️/🛡️, completamente independientes entre sí.

## Pantallas cuyos números cambiaron

- `/dashboard` — `pctToday`/`doneToday` (skipped fuera del denominador),
  tarjeta "Hábitos" (mismo criterio), header de racha de Plan, tarjeta
  "Vicios" (ahora ✓/✗ con racha en vez de contador).
- `/dashboard/agenda` — pinta missed/skipped en los eventos del día.
- `/dashboard/habitos/rachas` — racha diaria con 🛡️ protectores.
- `app/api/plan/streak-debug` — refleja el nuevo cómputo (deriveDayStates).

## Migración de esquema

`drizzle/0049_estados_actividad.sql` (columna/constraint/tabla) +
`scripts/migrations/estados_actividad_vicios.sql` (dedupe de vicios,
corre ENTRE 0049 y 0050) + `drizzle/0050_activity_logs_unique_index.sql`
(índice único, separado a propósito — ver comentario en el archivo).

**Validado dos veces de punta a punta** contra una copia del backup de
producción (`pre_estados_20261210_1042.dump`, Postgres 16, vía Docker):
una con los comandos SQL a mano, otra con el flujo oficial en dos
pasadas de `npm run db:migrate` (0050 afuera de `drizzle/` → migrate →
script de vicios → verificación → 0050 de vuelta → migrate otra vez).
Checklist completo de producción (con el riesgo de n8n, que escribe
directo en la misma base) en el hilo de la rama — pendiente de correr en
producción hasta que esto se pruebe en el navegador.

## Casos verificados

**Automatizados** (`node --import tsx --test`, 39 tests en todo el repo,
0 fallos):
- `lib/streak/shared.test.ts` (14 casos): 1 fallo aislado, 2 fallos
  seguidos con/sin protector, 3 fallos seguidos con 1/2 protectores,
  fallo-saltado-fallo, fallo-hecho-fallo, todo saltado, hoy pendiente,
  ganancia de protectores (cada 3 días buenos), saltado no
  suma/reinicia el conteo.
- `lib/plan/streak.test.ts`: racha de Plan con mínimos reales + bloque
  `skipped` (neutral, no rompe).
- `lib/habitos/streak.test.ts`: racha diaria con `diasSemana`, hoy
  pendiente no rompe.

**De esquema/migración** (manual, contra la copia local — ver arriba):
marcar/desmarcar cada estado vía SQL directo, dedupe de vicios (9→4
filas, conteo preservado en `value`), verificación de duplicados (0
filas), índice único aplicado sin conflicto, dos pasadas de
`db:migrate`.

**Pendiente de probar en navegador** (dev server corriendo contra la
copia local, `http://localhost:3000`, login con usuario/contraseña reales
de producción — la copia trae el hash real):
- Marcar/desmarcar cada estado (✓/✗/⏭) desde "Tu día", tarea, vicio y
  bloque de Plan.
- Deshacer desde el toast.
- Un hábito recurrente marcado ✗/⏭ hoy aparece normal (pendiente) al
  navegar al día siguiente.
- % de cumplimiento antes/después de un ✗ (baja) y de un ⏭ (no cambia,
  sale del denominador).
- ❄️/🛡️ visibles en `/dashboard` y `/dashboard/habitos/rachas`.
- Sección "Descartadas" colapsable, en escritorio y móvil.

No se pudo verificar visualmente desde este entorno (sin navegador) —
`tsc`/`eslint`/tests están en verde, pero el diseño final (espaciado,
que los 44px no se sientan apretados en pantallas angostas, etc.)
necesita tu revisión real en el navegador antes de la ventana de
producción.
