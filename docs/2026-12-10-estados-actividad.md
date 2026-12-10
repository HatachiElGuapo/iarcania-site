# Estados de actividad (✓ / ✗[/⏭ solo tareas]) — 10 dic 2026

Rama: `feat/estados-habitos`. Permite marcar una actividad del dashboard
principal como **no lo hice** (✗), además de **hecho** (✓) — para poder,
a media mañana, quedarse solo con lo que todavía falta hacer.

**Cambio de decisión (11 dic):** ⏭ ("la salté") se sacó de hábitos,
vicios y bloques de Plan — solo quedan ✓/✗ ahí. El ❄️ gratis y los
protectores (ver más abajo) ya cubren los días malos sin necesitar un
tercer estado activo; agregar ⏭ encima era redundante. **Tareas**
mantienen su "Hoy no" (⏭) tal cual, porque no tienen ❄️/🛡️ ni racha —
es su única forma de sacar algo del día sin tocar `tasks.status`.

## Estados

Por ocurrencia (día), no por actividad:

- **Pendiente** — default, sin fila en la tabla de registro.
- **Hecho (✓)** — como ya existía.
- **No lo hice (✗)** — cuenta como fallo: baja el % de cumplimiento del
  día y rompe la racha (salvo ❄️/🛡️, ver abajo). Hábitos, vicios y
  bloques de Plan.
- **Saltado / "Hoy no" (⏭)** — **solo tareas**. Neutral: sale del
  denominador del día, como si no hubiera estado planeada. No existe
  como botón para hábitos/vicios/bloques de Plan (ver arriba), aunque
  `plan_checks` y la función de racha siguen soportando `'skipped'`
  internamente para el historial viejo que ya lo tenía.

Tocar el botón del estado activo de nuevo vuelve a "pendiente" (sin pedir
motivo ni confirmación). Guardado optimista: estado local primero,
Server Action después, revertido si falla.

**Dónde aparecen los botones** (todos reusan `occurrence-controls.tsx` —
mismo hook, misma Server Action, mismo toast con Deshacer; marcar en uno
se ve reflejado en los demás al recargar, porque todos leen la misma fila
de `activity_logs`/`plan_checks`):
- "Tu día" (`DayEventRow`/`MobileDayRow`) — hábito, tarea (✓/✗/⏭), bloque
  de Plan (✓/✗).
- Tarjeta "Hábitos" del dashboard (`habits-card.tsx`) — ✓/✗.
- `/dashboard/habitos` — las 6 pestañas de frecuencia (`habit-row.tsx`,
  componente cliente nuevo porque la página es un Server Component) —
  ✓/✗.
- Árbol de sub-hábitos dentro de un bloque/padre, y los secundarios
  (`habit-tree-dnd.tsx`/`secondary-section.tsx`) — ✓/✗, marcar ✗ en un
  hijo es independiente de su padre/hermanos, igual que no cascada en
  ningún otro lugar.

`OccurrenceButtons` (el componente de botones compartido) recibe
`canSkipped`/`onSkipped` como props **opcionales** — solo "Tu día" los
pasa, y solo surten efecto para tareas (`skippedActionFor` en
`lib/plan/primary-action.ts` devuelve `null` para hábitos/Plan).
`useHabitOccurrenceControls` (el hook por `activityId` directo) ni
siquiera tiene `tapSkipped`/`canSkipped` — no existe la opción a ese
nivel para ningún llamador de hábitos.

## Dónde vive cada estado

No hay una tabla nueva genérica — se extendió cada tabla de registro que
ya existía:

| Fuente | Tabla | Estado | Botón ⏭ |
|---|---|---|---|
| Hábitos (incl. vicios) | `activity_logs.status` | `done` \| `missed` (`skipped` ya no se escribe desde la UI, pero la columna lo sigue permitiendo) | No |
| Bloques de Plan | `plan_checks.status` | `done` \| `missed` \| `skipped` | No (ver nota abajo) |
| Tareas | `task_today_skips` (tabla nueva) | solo "Hoy no" — nunca toca `tasks.status` | Sí |

`activity_logs` suma además un índice único `(activity_id, date)` — una
sola fila por hábito/día (antes los "vicios" podían tener varias, una
por click).

**Nota sobre `plan_checks` y 'skipped' (actualizada 11 dic):** ya no
queda NINGÚN botón en la app que escriba `status='skipped'` en
`plan_checks`. Había un segundo botón, `PlanSkipButton` — pre-existente,
sin relación con el feature de "Tu día" — usado en el panel "Pendientes
de ayer" (`app/dashboard/page.tsx`) y en `household-section.tsx` (Plan
de la casa, otras personas) para descartar un recordatorio de Plan
vencido. Se cambió a `PlanMissedButton` (`status='missed'`, mismo botón
✗ que usa "Tu día") — descartar un pendiente de ayer ahora cuenta como
fallo real de racha en vez de quedar neutral. `PlanSkipButton` se borró
del código (`app/dashboard/plan/block-check.tsx`), ya no tiene
llamadores.

La Server Action `setCheck`/`applyBlockCheck` sigue aceptando
`status='skipped'` como valor válido a nivel de código y la columna
`plan_checks.status`/el `CHECK` de la base lo sigue permitiendo —
**no se tocó nada de eso, ni se migraron las filas viejas**: los
`'skipped'` que ya existen en la base quedan exactamente como están, y
la función de racha sigue leyéndolos como neutrales (ver abajo). Lo
único que cambió es que ya no hay ningún camino en la UI que genere un
`'skipped'` NUEVO.

## Decisiones de alcance

- **Hábitos, vicios y bloques de Plan: solo ✓/✗.** Sin ⏭ — el ❄️ gratis
  y los protectores (ver racha más abajo) ya cubren los días malos sin
  necesitar un tercer estado. `useHabitOccurrenceControls` no expone
  `tapSkipped`/`canSkipped` en absoluto.
- **Vicios** (`frequency='recurrente'`) dejaron de ser contadores de
  clicks: ahora son hábitos sí/no en positivo ("Día sin {nombre}"), con
  la misma racha/❄️/🛡️ que cualquier hábito diario. El valor
  `frequency='recurrente'` se mantiene como identificador (sigue
  excluido del chequeo de huérfanos de Plan), solo cambió el
  comportamiento. El renombrado de cada actividad ("Fumar" → "Día sin
  fumar") es manual, desde Gestión — no se hizo en la migración de datos.
- **Tareas**: solo tienen "Hoy no" (⏭), neutral, de un solo día — nunca
  "missed". Marcar ✗ no tiene sentido para una tarea no recurrente (ya
  existe "vencida"/overdue para eso), y no tienen ❄️/🛡️/racha que
  vuelva innecesario el ⏭.
- **Marcar ✗ en un hábito NO cascada** a su padre (árbol anidado) ni al
  bloque de Plan que lo enlaza — a diferencia de marcar ✓, que sí
  cascada (comportamiento de siempre). Solo cambia la fila de ESE
  hábito.
- **Recurrentes**: marcar ✗ afecta solo la ocurrencia de HOY. La regla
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
- Saltado (`'skipped'`) es invisible para esta mecánica: no es un
  fallo, no recarga nada, y no corta la secuencia de "consecutivos"
  (fallo → saltado → fallo = 2 fallos seguidos). Ya no hay NINGÚN botón
  en la app que genere un `'skipped'` nuevo (ni para hábitos/Plan en
  "Tu día", ni en "Pendientes de ayer"/Plan de la casa, que ahora usan
  `'missed'` — ver la nota de arriba) — esta regla sigue viva solo para
  leer el historial viejo que ya tenía `'skipped'` antes de este cambio.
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
- Panel "Plan · sin marcar" (Pendientes de ayer, `/dashboard`) y "Plan de
  la casa" (`household-section.tsx`): descartar un pendiente vencido ya
  no es neutral — ahora cuenta como fallo real de racha (`PlanMissedButton`,
  `status='missed'`, antes `PlanSkipButton`/`'skipped'`).

## Migración de esquema

`drizzle/0049_estados_actividad.sql` (columna/constraint/tabla) +
`drizzle/0051_vicio_eventos.sql` (tabla de detalle de recaídas, no
depende del dedupe — viaja CON 0049 en la primera pasada) +
`scripts/migrations/estados_actividad_vicios.sql` (conversión de
vicios, corre DESPUÉS de 0049+0051 y ANTES de 0050) +
`drizzle/0050_activity_logs_unique_index.sql` (índice único, separado a
propósito — ver comentario en el archivo).

**Validado tres veces de punta a punta** contra copias del backup de
producción (`pre_estados_20261210_1042.dump`, Postgres 16, vía Docker):
dos con el flujo oficial en dos pasadas de `npm run db:migrate` (0050
afuera de `drizzle/` → migrate → script de conversión → verificación →
0050 de vuelta → migrate otra vez) — la primera con 0049/0050 solos, la
segunda (sobre una copia FRESCA, no la ya convertida) agregando 0051 a
la primera pasada para probar el script de vicio_eventos. Checklist
completo de producción (con el riesgo de n8n, que escribe directo en la
misma base) más abajo — pendiente de correr en producción hasta que
esto se pruebe en el navegador.

### `vicio_eventos` — detalle opcional de una recaída

```sql
CREATE TABLE "vicio_eventos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"activity_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"emociones" text[],
	"detonante" text,
	"nota" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "vicio_eventos" ADD CONSTRAINT "vicio_eventos_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade;
ALTER TABLE "vicio_eventos" ADD CONSTRAINT "vicio_eventos_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE cascade;
CREATE INDEX "vicio_eventos_activity_occurred_idx" ON "vicio_eventos" USING btree ("activity_id","occurred_at");
CREATE INDEX "vicio_eventos_user_idx" ON "vicio_eventos" USING btree ("user_id");
```

No decide el estado del día — eso sigue siendo la fila de
`activity_logs` (✓/✗, lo único que lee la racha). Borrar todos los
eventos de un día no lo vuelve a pendiente.

### Script de conversión actualizado (ya no borra clicks, los preserva como eventos)

```sql
BEGIN;

CREATE TEMP TABLE vicio_old_logs AS
SELECT al.id, al.user_id, al.activity_id, al.date, al.created_at
FROM activity_logs al
JOIN activities a ON a.id = al.activity_id
WHERE a.frequency = 'recurrente';

-- 1) Cada click viejo → un evento, occurred_at = created_at.
INSERT INTO vicio_eventos (user_id, activity_id, occurred_at, created_at)
SELECT user_id, activity_id, created_at, created_at
FROM vicio_old_logs;

-- 2) Una fila 'missed' por cada (activity_id, date) distinto — la
--    fecha ORIGINAL de los clicks, no una recalculada desde el
--    timestamp (confirmado con datos reales: hay un vicio con clicks a
--    las 22:50-23:xx Bogotá que caerían en el día siguiente si se
--    recalculara desde occurred_at en UTC).
INSERT INTO activity_logs (user_id, activity_id, date, value, status)
SELECT user_id, activity_id, date, 0, 'missed'
FROM vicio_old_logs
GROUP BY user_id, activity_id, date;

-- 3) Borrar los clicks viejos (ya preservados como eventos + el
--    'missed' de arriba).
DELETE FROM activity_logs WHERE id IN (SELECT id FROM vicio_old_logs);

DROP TABLE vicio_old_logs;

COMMIT;
```

Resultado contra los datos reales de prueba: 9 clicks viejos → 9 filas
en `vicio_eventos` (sin emociones/detonante — no existían todavía) + 4
filas `missed` en `activity_logs` (una por cada día distinto con algún
click) — 0 duplicados después.

## Checklist de producción — comandos exactos

Servidor real: repo en `~/servidor/iarcania`, Postgres en el contenedor
`postgres_personal` (usuario `admin`, base `iarcania`), app como
servicio **iarcania** (comandos abajo asumen systemd — `sudo systemctl
{stop,start} iarcania` — cambialos por el equivalente real si en
`~/servidor/family-os` se maneja distinto, ej. `docker compose stop
iarcania`).

### a0) Desactivar el workflow de n8n
Manual, en la UI de n8n: desactivar **"MCP iarcania Familia Aguilar"**
(los 30 tools, incluido `log_activity`, dejan de poder escribir en
`activity_logs`/`plan_checks` mientras dura la ventana).

### a) Detener la app
```bash
sudo systemctl stop iarcania
```

### b) Backup (dentro del contenedor, misma versión de pg_dump que el servidor)
```bash
mkdir -p ~/backups/iarcania
docker exec postgres_personal pg_dump -U admin -d iarcania -F c \
  > ~/backups/iarcania/pre_estados_prod_$(date +%Y%m%d_%H%M).dump

# Verificación antes de seguir — copiar AL contenedor para que pg_restore
# pueda leerlo (formato custom necesita un archivo seekable, no un pipe):
docker cp ~/backups/iarcania/pre_estados_prod_FECHA.dump postgres_personal:/tmp/check.dump
docker exec postgres_personal pg_restore --list /tmp/check.dump | head -30
```
Restaurar si algo sale mal:
```bash
docker cp ~/backups/iarcania/pre_estados_prod_FECHA.dump postgres_personal:/tmp/restore.dump
docker exec postgres_personal pg_restore --clean --if-exists -U admin -d iarcania /tmp/restore.dump
```

### c) Traer la rama y migrar 0049+0051 (0050 afuera a propósito)

`0051` (tabla `vicio_eventos`) no depende del dedupe de vicios —
viaja junto con `0049` en esta primera pasada sin problema, solo `0050`
(el índice único) necesita esperar.
```bash
cd ~/servidor/iarcania
git fetch origin
git checkout feat/estados-habitos
git pull origin feat/estados-habitos

# Sacar 0050 físicamente de la carpeta ANTES de migrar.
mkdir -p /tmp/drizzle_hold
mv drizzle/0050_activity_logs_unique_index.sql /tmp/drizzle_hold/
mv drizzle/meta/0050_snapshot.json /tmp/drizzle_hold/
python3 -c "
import json
j = json.load(open('drizzle/meta/_journal.json'))
j['entries'] = [e for e in j['entries'] if e['tag'] != '0050_activity_logs_unique_index']
json.dump(j, open('drizzle/meta/_journal.json', 'w'), indent=2)
"

npm run db:migrate
```

**Cómo se garantiza que 0050 no se aplica acá:** `drizzle-kit migrate` lee
qué migraciones existen a partir de `drizzle/meta/_journal.json` — cada
entrada ahí apunta a un archivo `.sql` que tiene que estar físicamente en
`drizzle/`. Con el archivo movido a `/tmp` Y su entrada borrada del
journal, 0050 no es que "se salte": **no existe** para la herramienta en
ese momento, no hay ninguna condición que pueda hacer que se cuele. Esto
no es teórico — lo probé en la copia local: con 0050 presente pero sin
haber corrido el script de vicios, `db:migrate` intentó aplicar 0049 y
0050 (y 0051, que sí corresponde a esta pasada) **en la misma
transacción** y, al fallar 0050 por los duplicados,
Postgres revirtió también 0049 (confirmé con `\d activity_logs` que la
columna `status` desaparecía). Por eso la única garantía real es que el
archivo no esté en el disco durante esta pasada, no un chequeo de
código que pueda tener un borde sin cubrir.

### d) Script de vicios
```bash
docker cp scripts/migrations/estados_actividad_vicios.sql postgres_personal:/tmp/estados_actividad_vicios.sql
docker exec postgres_personal psql -U admin -d iarcania -v ON_ERROR_STOP=1 -f /tmp/estados_actividad_vicios.sql
```

### e) Verificación de duplicados — si devuelve filas, PARAR y mostrármelas
```bash
docker exec postgres_personal psql -U admin -d iarcania -c "
  SELECT activity_id, date, count(*) FROM activity_logs
  GROUP BY activity_id, date HAVING count(*) > 1;
"
```

### f) Devolver 0050 a su lugar y segunda pasada de migrate
```bash
cd ~/servidor/iarcania
mv /tmp/drizzle_hold/0050_activity_logs_unique_index.sql drizzle/
mv /tmp/drizzle_hold/0050_snapshot.json drizzle/meta/
git checkout -- drizzle/meta/_journal.json   # restaura el journal completo tal cual está commiteado, sin re-escribirlo a mano

npm run db:migrate
```
`git status` en `drizzle/` debería quedar limpio después de esto — si no,
algo no volvió a su lugar, no seguir a f2) sin revisar.

### f2) n8n: upsert en log_activity y reactivar
Editar manualmente el nodo SQL de `log_activity` para que sea un upsert,
por ejemplo:
```sql
INSERT INTO activity_logs (user_id, activity_id, date, value, status)
VALUES ($1, $2, $3, $4, $5)
ON CONFLICT (activity_id, date) DO UPDATE
SET value = EXCLUDED.value, status = EXCLUDED.status;
```
Reactivar **"MCP iarcania Familia Aguilar"**. Prueba: registrar el mismo
hábito dos veces el mismo día por WhatsApp → debe actualizar la fila, no
tirar error de constraint.

### g) Desplegar y levantar
```bash
cd ~/servidor/iarcania
npm install   # esta rama no agrega dependencias, pero por si acaso
npm run build
sudo systemctl start iarcania
systemctl status iarcania
```
Abrir el dashboard y confirmar que carga antes de dar por cerrada la
ventana.

## Bugs encontrados en pruebas y corregidos en esta rama

- **Hidratación en `habit-tree-dnd.tsx`**: `DndContext` sin `id` dejaba
  que dnd-kit generara `aria-describedby` con un contador interno — con
  varios árboles montados en la misma página, no coincidía entre
  servidor y cliente. Fix: `id={useId()}`. **No introducido por esta
  rama** (el código es de 2026-11-19, antes de `feat/estados-habitos`).
- **"sorry, too many clients already"**: `lib/db/client.ts` creaba un
  pool de Postgres nuevo cada vez que `next dev` recargaba el módulo
  (Fast Refresh), sin cerrar el anterior — una sesión larga de
  desarrollo termina agotando `max_connections`. Fix: el cliente se
  guarda en `globalThis` para reusarse entre recargas, más un tope
  explícito (`max: 10`). Tampoco es de esta rama — afecta a cualquier
  sesión larga.

## Pendiente — más adelante, no ahora

Resumen de patrones de recaídas (horas y emociones más frecuentes) en
`/dashboard/habitos/rachas` — pedido explícitamente para después, una
vez que haya datos reales de `vicio_eventos` acumulados.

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
- Marcar/desmarcar ✓/✗ en hábito, vicio y bloque de Plan; ✓/✗/⏭ en
  tarea (confirmar que ⏭ NO aparece para hábitos/vicios/Plan en ninguna
  de las 4 superficies).
- Deshacer desde el toast.
- Un hábito recurrente marcado ✗ hoy aparece normal (pendiente) al
  navegar al día siguiente.
- % de cumplimiento antes/después de un ✗ (baja) y de un ⏭ de tarea (no
  cambia, sale del denominador).
- ❄️/🛡️ visibles en `/dashboard` y `/dashboard/habitos/rachas`.
- Sección "Descartadas" colapsable, en escritorio y móvil.

No se pudo verificar visualmente desde este entorno (sin navegador) —
`tsc`/`eslint`/tests están en verde, pero el diseño final (espaciado,
que los 44px no se sientan apretados en pantallas angostas, etc.)
necesita tu revisión real en el navegador antes de la ventana de
producción.
