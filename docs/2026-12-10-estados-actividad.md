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
`drizzle/0050_vicio_eventos.sql` (tabla de detalle de recaídas, no
depende del dedupe — viaja CON 0049 en la primera pasada) +
`scripts/migrations/estados_actividad_vicios.sql` (conversión de
vicios, corre DESPUÉS de 0049+0050 y ANTES de 0051) +
`drizzle/0051_activity_logs_unique_index.sql` (índice único, separado a
propósito — ver comentario en el archivo).

**Numeración corregida el 11 dic** (ver "Bugs encontrados" más abajo):
`vicio_eventos` es 0050 y el índice único es 0051 — al revés de como
quedaron la primera vez que se generaron. El contenido de cada archivo
no cambió, solo el nombre/tag/`when` en el journal.

**Validado de punta a punta contra una copia FRESCA restaurada de
`~/backups/iarcania/prod_20261210_pre_estados.dump`** (Postgres 16, vía
Docker, siguiendo LITERALMENTE los comandos del checklist de abajo:
mismo `mv`, mismo `python3 -c`, mismo `npm run db:migrate`). Salidas
completas en la sección "Bugs encontrados" — resumen: pasada 1 aplica
0049+0050 (columna `status` + `vicio_eventos`, sin el índice todavía),
el script de vicios corre sin error (9 clicks → 4 eventos, 0 duplicados
después), pasada 2 aplica solo 0051 (el índice único aparece, y
`drizzle.__drizzle_migrations` queda con los `created_at` en orden
estrictamente creciente). Checklist completo de producción (con el
riesgo de n8n, que escribe directo en la misma base) más abajo.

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

## Checklist de producción — comandos exactos (pendiente de aprobación)

Servidor real: repo en `~/servidor/iarcania`, Postgres en el contenedor
`postgres_personal` (usuario `admin`, base `iarcania`), app como
servicio **iarcania** manejado por **docker compose** en
`~/servidor/family-os` (confirmado por el paso i — no systemd).

Todos los comandos corren **en el servidor** (una sola sesión SSH),
salvo el de `scp` en el paso b, marcado explícitamente "en tu PC".
`FECHA` = el timestamp real que generó el `date` del paso b (ej.
`20261211_0930`) — sustituilo en los pasos siguientes que lo usan.

### a0) Desactivar el workflow de n8n
**Manual, en la UI de n8n** (sin comando): Workflows → **"MCP iarcania
Familia Aguilar"** → pasar a Inactive.
- **Salida esperada:** el toggle del workflow queda en gris/"Inactive".
- **Si falla:** no hay comando que reintentar — si no ves el toggle,
  confirmá que estás en el workspace correcto de n8n antes de seguir.
  No continuar a b) sin esto desactivado.

### a) Detener el servicio iarcania
```bash
cd ~/servidor/family-os
docker compose stop iarcania
```
- **Salida esperada:** `Stopping iarcania ... done` (o similar) y el
  contenedor pasa a `Exited` en `docker compose ps`.
- **Si falla:** `docker compose ps` para confirmar el nombre real del
  servicio (puede no ser exactamente `iarcania` en el yml); si el
  nombre es otro, usar ese en este paso y en i).

### b) Backup fresco + verificación
```bash
# En el servidor — genera el dump dentro del contenedor:
mkdir -p ~/backups/iarcania
docker exec postgres_personal pg_dump -U admin -d iarcania -F c -v \
  > ~/backups/iarcania/prod_$(date +%Y%m%d_%H%M).dump

# Verificación ANTES de seguir — copiar AL contenedor, pg_restore
# necesita un archivo seekable, no puede leer el formato custom de un pipe:
docker cp ~/backups/iarcania/prod_FECHA.dump postgres_personal:/tmp/check.dump
docker exec postgres_personal pg_restore --list /tmp/check.dump | head -30
```
```bash
# En tu PC — bajar el dump, con tu alias de SSH ya configurado:
scp servidor:~/backups/iarcania/prod_FECHA.dump ~/backups/iarcania/
```
- **Salida esperada:** `pg_dump -v` imprime una línea por tabla
  volcada (termina sin error); `pg_restore --list` imprime ~560
  entradas de TOC empezando con el encabezado `; Archive created at...`;
  el `scp` termina mostrando el tamaño transferido (cientos de KB, no 0).
- **Si falla:** si `pg_restore --list` da error o sale vacío, el dump
  está corrupto — **no seguir**, repetir el `pg_dump`. Si el `scp` falla
  por red, el dump ya quedó seguro en el servidor (`~/backups/iarcania/`)
  — reintentar el `scp` después no bloquea el resto de la ventana.

### c) Traer la rama
```bash
cd ~/servidor/iarcania
git rev-parse HEAD   # anotar este hash — es al commit al que vuelve k) si algo sale mal
git fetch origin
git checkout feat/estados-habitos
git pull origin feat/estados-habitos
```
- **Salida esperada:** `git pull` termina con un resumen de archivos
  cambiados (`Fast-forward`, lista de commits) o `Already up to date.`
  si ya estaba traída.
- **Si falla:** `git status` — si hay cambios locales sin commitear que
  no esperás, **PARAR y mostrármelos** antes de descartar nada
  (`git checkout --` es destructivo).

### d) Primera pasada de migraciones (0049 + 0050 — 0051 afuera a propósito)

`npm run db:migrate` corre en el HOST (no dentro de un contenedor), pero
el `DATABASE_URL` canónico del `.env` de producción apunta a
`postgres_personal` por su nombre en la red interna de Docker (ej.
`@postgres:5432`) — desde el host ese nombre no resuelve. Se sobrescribe
`DATABASE_URL` SOLO para este comando, sin tocar el `.env`, leyendo el
resto de la URL (usuario/password/db) del archivo real y cambiando
únicamente el host a `127.0.0.1` (mismo patrón que ya usás):
```bash
DATABASE_URL="$(grep -m1 '^DATABASE_URL=' .env | cut -d'=' -f2- | sed 's/@postgres:/@127.0.0.1:/')" npm run db:migrate
```
(si el archivo real se llama `.env.local` en vez de `.env`, cambiá el
nombre en el `grep` — el resto del comando es igual.)

**¿Hace falta `npm ci` después del `pull`?** No — esta rama no agrega
ni cambia ninguna dependencia (`package.json`/`package-lock.json` sin
diferencias contra `main`, confirmado con `git diff main...feat/estados-habitos
--stat -- package.json package-lock.json`, sale vacío). El `node_modules`
que ya está en el servidor sirve tal cual.

El resto de la primera pasada (sacar 0051 de la carpeta antes de migrar):
```bash
mkdir -p /tmp/drizzle_hold
mv drizzle/0051_activity_logs_unique_index.sql /tmp/drizzle_hold/
mv drizzle/meta/0051_snapshot.json /tmp/drizzle_hold/
python3 -c "
import json
j = json.load(open('drizzle/meta/_journal.json'))
j['entries'] = [e for e in j['entries'] if e['tag'] != '0051_activity_logs_unique_index']
json.dump(j, open('drizzle/meta/_journal.json', 'w'), indent=2)
"

DATABASE_URL="$(grep -m1 '^DATABASE_URL=' .env | cut -d'=' -f2- | sed 's/@postgres:/@127.0.0.1:/')" npm run db:migrate
```
- **Salida esperada:** dos `NOTICE` inofensivos ("schema drizzle already
  exists" / "relation __drizzle_migrations already exists") y al final
  `[✓] migrations applied successfully!`.
- **Cómo se garantiza que 0051 NO se aplica acá — por qué mover el
  `.sql` solo no alcanza, y por qué el ORDEN de los números importa
  (los dos bugs que encontraste, ver "Bugs encontrados" más abajo para
  el detalle completo):** `drizzle-kit migrate` NO escanea la carpeta
  `drizzle/` buscando archivos `.sql` — lee exclusivamente el array
  `entries` de `drizzle/meta/_journal.json` (código real en
  `node_modules/drizzle-orm/migrator.js::readMigrationFiles`): por cada
  entrada del journal, abre el archivo `{tag}.sql` que esa entrada
  nombra. Y en `node_modules/drizzle-orm/pg-core/dialect.js::migrate`,
  la aplicación de cada migración depende de comparar su `folderMillis`
  (el `when` del journal) contra el `created_at` MÁXIMO ya registrado
  en `drizzle.__drizzle_migrations` — **no compara por hash**. Tres
  consecuencias:
  1. Si el `.sql` está movido pero su entrada SIGUE en el journal,
     `readMigrationFiles` intenta abrir el archivo, no lo encuentra y
     **tira `Error: No file ... found`** — no se "salta en silencio".
  2. Si la entrada del journal se borra (lo que hace el script de
     Python), el archivo deja de existir *para la herramienta* aunque
     siga en disco — nunca itera el filesystem, solo el array.
  3. **La que de verdad importa:** como la comparación es por `when`,
     no por hash, los números/orden del journal tienen que coincidir
     con el orden real en que se quieren aplicar las cosas. Con
     `vicio_eventos` numerado DESPUÉS del índice único (como quedó la
     primera vez, antes de esta corrección), una pasada 1 que aplicara
     0049+vicio_eventos dejaría el `created_at` máximo en el `when` de
     vicio_eventos (el más alto) — la pasada 2, al pedir aplicar el
     índice único (`when` MENOR), nunca pasaría la comparación
     `lastDbMigration.created_at < migration.folderMillis` y
     `db:migrate` diría `success` **sin crear el índice, en silencio**.
     Por eso ahora `vicio_eventos` es 0050 y el índice único 0051, con
     `when` estrictamente creciente en ese orden — la pasada 2 solo
     puede ser la de mayor `when` de las tres.

  El `python3 -c` filtra la entrada `{'tag':
  '0051_activity_logs_unique_index', ...}` del array `j['entries']`
  antes de reescribir el journal — con la entrada ausente, 0049 y 0050
  (vicio_eventos) son las únicas que `db:migrate` conoce en esta pasada.
- **Si falla:** leer el error completo antes de reintentar — si dice
  algo sobre `0051`/`activity_logs_activity_date_unique`, significa que
  el `mv` no sacó el archivo de verdad (revisar con `ls drizzle/`); si
  es otro error, **PARAR**, no reintentar a ciegas — confirmar que
  `DATABASE_URL` apunta a producción, no a una copia de prueba.

### e) Script de conversión de vicios (clicks → eventos)
```bash
docker cp scripts/migrations/estados_actividad_vicios.sql postgres_personal:/tmp/estados_actividad_vicios.sql
docker exec postgres_personal psql -U admin -d iarcania -v ON_ERROR_STOP=1 -f /tmp/estados_actividad_vicios.sql
```
- **Salida esperada:** `BEGIN`, `SELECT N`, `INSERT 0 N`, `INSERT 0 M`,
  `DELETE N`, `DROP TABLE` (dos veces), `COMMIT`. Los números exactos
  dependen de cuántos clicks reales haya en producción (en la copia de
  prueba fueron 9/9/4/9) — lo que importa es que termine en `COMMIT`
  sin ningún `ERROR`.
- **Si falla:** con `ON_ERROR_STOP=1` todo el script está en una sola
  transacción (`BEGIN`...`COMMIT`) — un error revierte TODO
  automáticamente, no queda nada a medio aplicar. Leer el error,
  corregir si es algo obvio (ej. el archivo no se copió bien con
  `docker cp`), y volver a correr el mismo comando sin miedo a
  duplicar nada.

### f) Verificación de duplicados — si devuelve filas, PARAR
```bash
docker exec postgres_personal psql -U admin -d iarcania -c "
  SELECT activity_id, date, count(*) FROM activity_logs
  GROUP BY activity_id, date HAVING count(*) > 1;
"
```
- **Salida esperada:** `(0 rows)`.
- **Si falla** (devuelve alguna fila): **PARAR ACÁ**, no seguir a g).
  Copiar el resultado completo y mostrármelo antes de tocar nada más —
  significa que el script de e) no dejó todo deduplicado como debería.

### g) Segunda pasada — restaurar 0051 y migrar el índice único
```bash
mv /tmp/drizzle_hold/0051_activity_logs_unique_index.sql drizzle/
mv /tmp/drizzle_hold/0051_snapshot.json drizzle/meta/
git checkout -- drizzle/meta/_journal.json   # restaura el journal completo tal cual está commiteado, sin reescribirlo a mano

DATABASE_URL="$(grep -m1 '^DATABASE_URL=' .env | cut -d'=' -f2- | sed 's/@postgres:/@127.0.0.1:/')" npm run db:migrate
git status --short drizzle/   # debe salir vacío
```
- **Salida esperada:** mismo patrón de `NOTICE` + `[✓] migrations
  applied successfully!`, y el `git status --short drizzle/` final sin
  salida (carpeta limpia, igual a lo commiteado).
- **Si falla:** si `db:migrate` tira un error de constraint acá,
  significa que aparecieron duplicados nuevos ENTRE e) y este paso —
  no debería pasar con la app detenida desde a), así que **PARAR e
  investigar** en vez de reintentar. Si `git status --short drizzle/`
  muestra algo, algún `mv` no volvió a su lugar — revisar antes de
  seguir a h).

### h) n8n: upsert en `log_activity` y reactivar el workflow

El nodo actual de `log_activity` manda `notes` como `$5` — el SQL de
abajo lo respeta tal cual y agrega `status` como `$6`, un parámetro
NUEVO (agregarlo en Query Parameters del nodo como un elemento más del
array JS, no reemplaza a ninguno de los 5 que ya existen):
```sql
INSERT INTO activity_logs (user_id, activity_id, date, value, notes, status)
VALUES ($1, $2, $3, $4, $5, COALESCE(NULLIF($6, 'null'), 'done'))
ON CONFLICT (activity_id, date) DO UPDATE
SET value  = EXCLUDED.value,
    notes  = COALESCE(EXCLUDED.notes, activity_logs.notes),
    status = EXCLUDED.status
RETURNING *
```
`COALESCE(NULLIF($6, 'null'), 'done')` cubre el caso de que la llamada
llegue sin `status` (el agente manda la palabra `'null'` en vez de
omitir el parámetro, algo común en tool calls de MCP) — default `'done'`,
igual que siempre significó "lo registré" antes de que existiera esta
columna.

**Descripciones de las tools (texto para pegar en la definición del MCP):**

- Parámetro `status` de **`log_activity`**: *"Opcional. 'done' si lo
  hizo (default si se omite o se manda vacío), 'missed' si no lo hizo
  hoy (cuenta como fallo de racha), 'skipped' si decidió saltarlo hoy a
  propósito (neutral, no cuenta ni a favor ni en contra). Una sola fila
  por hábito y día — si ya había un registro de hoy, esto lo actualiza
  en vez de crear uno nuevo."*
- Descripción de **`get_activity_logs`**: *"Devuelve los registros de
  un hábito, incluido su `status` del día ('done'/'missed'/'skipped') —
  no asumas que un registro siempre significa 'lo hizo': revisá
  `status` antes de confirmárselo al usuario."*

Guardar el nodo y reactivar **"MCP iarcania Familia Aguilar"** (mismo
toggle de a0, ahora a Active).
- **Salida esperada:** n8n guarda el nodo sin error de sintaxis; el
  workflow vuelve a aparecer Active.
- **Si falla:** si n8n marca error de sintaxis SQL, revisar que
  `$1`...`$5` sigan apuntando exactamente a los mismos Query Parameters
  de siempre (no se tocó el orden de los 5 que ya existían) y que `$6`
  quedó agregado al final del array, no insertado en el medio.

### i) Reconstruir y levantar iarcania
```bash
cd ~/servidor/family-os
docker compose up -d --build iarcania
docker compose ps iarcania
docker compose logs --tail=50 iarcania
```
- **Salida esperada:** logs de build de Next.js, después el contenedor
  en estado `Up`/`running` en `docker compose ps`, y en los últimos
  logs algo como `✓ Ready` sin excepciones repitiéndose (crash loop).
- **Si falla:** si el build falla, leer el error (probablemente no
  relacionado a esta rama, ya que no agrega dependencias). Si el
  contenedor arranca y se cae en loop, revisar los logs por errores de
  conexión a la base (`DATABASE_URL`) o de Server Action — **no forzar
  reinicios repetidos**, ir directo a k) si no es evidente en 1-2
  minutos de logs.

### j) Pruebas rápidas en producción
Sin comandos de shell — en el navegador/WhatsApp reales:
1. Marcar ✓ y después ✗ en un hábito cualquiera de "Tu día" — confirmar
   que el toast y el estado visual cambian.
2. Marcar ✗ en un vicio, aceptar "¿Quieres agregar detalle?", completar
   el formulario y guardar — confirmar que aparece en "✗ N veces hoy".
3. "Hoy no" (⏭) en una tarea — confirmar que desaparece de "Tu día" y
   que `tasks.status` no cambió (sigue "pendiente" si se busca en
   `/dashboard/actividades`).
4. Por WhatsApp (workflow ya reactivado en h): registrar el mismo
   hábito dos veces el mismo día → debe actualizar la fila existente,
   no tirar error de constraint ni duplicarla.
- **Si algo falla:** evaluar si es un bug puntual (arreglable en una
  rama nueva sin revertir todo) o algo que afecta el uso normal del
  dashboard — en ese segundo caso, ir a k).

### k) Plan de reversa

Orden obligatorio — PRIMERO n8n, DESPUÉS la base, DESPUÉS el código.
Hacerlo al revés deja una ventana donde el workflow puede escribir con
el upsert de 6 parámetros contra una base que ya no tiene la columna
`status` (reventaría en cada registro).

**1. Desactivar el workflow de n8n** (mismo toggle de a0/h, a Inactive)
— antes de tocar nada de la base.

**2. Restaurar la base** (usa el backup de b, en el servidor):
```bash
docker cp ~/backups/iarcania/prod_FECHA.dump postgres_personal:/tmp/restore.dump
docker exec postgres_personal pg_restore --clean --if-exists -U admin -d iarcania /tmp/restore.dump
```

**3. Limpiar las tablas sobrantes** — `vicio_eventos` y
`task_today_skips` no están en el dump de b) (son de esta rama, el
backup se tomó ANTES de crearlas), así que `pg_restore --clean` no las
toca ni las borra: quedan huérfanas, con datos, sin que el código
revertido las use para nada. Conviene borrarlas para no dejar basura:
```bash
docker exec postgres_personal psql -U admin -d iarcania -c "DROP TABLE IF EXISTS vicio_eventos, task_today_skips;"
```
(Si por algún motivo preferís conservarlas por si se reintenta el
deploy más adelante, podés saltear este paso — no rompen nada quedándose
ahí sin uso, solo ocupan espacio y pueden confundir a quien mire el
esquema después.)

**4. Volver el código a main:**
```bash
cd ~/servidor/iarcania
git checkout main
git pull origin main
```

**5. Revertir `log_activity` en n8n al INSERT original (sin `status`)**
— con la base ya restaurada, la columna `status` no existe más, así
que el upsert de 6 parámetros de h) fallaría en cada llamada:
```sql
INSERT INTO activity_logs (user_id, activity_id, date, value, notes)
VALUES ($1, $2, $3, $4, $5)
```
(ajustar al `INSERT` exacto que tenía el nodo antes de h) — este es el
de 5 parámetros sin `ON CONFLICT`, el que ya existía).

**6. Reconstruir y levantar con el código viejo:**
```bash
cd ~/servidor/family-os
docker compose up -d --build iarcania
```

**7. Reactivar el workflow de n8n** — recién ahora, con el nodo ya
revertido y la app vieja corriendo.

- **Salida esperada:** `pg_restore` termina sin error fatal (algunos
  `NOTICE` de objetos que ya no existen son normales con
  `--if-exists`); el `DROP TABLE` termina sin error; `git checkout main`
  deja el repo en el commit de producción de siempre; el contenedor
  vuelve a levantar sirviendo el código pre-feature; el workflow de n8n
  vuelve a escribir sin error de columna inexistente.
- **Si falla el `pg_restore`:** no insistir con `--clean` si la base
  queda en un estado raro — considerar restaurar a una base nueva
  (`createdb iarcania_rollback` + restaurar ahí) y cambiar temporalmente
  el `DATABASE_URL` del compose en vez de pisar la base en uso.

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
- **(11 dic, encontrados en la ventana de producción abortada —
  SÍ introducidos por esta rama) Dos bugs en la numeración de
  migraciones 0050/0051:**
  1. `drizzle/0051_vicio_eventos.sql` existía pero su entrada nunca
     llegó a `drizzle/meta/_journal.json` — el commit que agregó la
     tabla (`643305a`) incluyó el `.sql` y el `_snapshot.json` pero no
     el journal, porque hice `git add` con una lista explícita de
     archivos y me olvidé de ese. `drizzle-kit migrate` nunca lo habría
     aplicado (lee solo las entradas del journal, nunca escanea la
     carpeta).
  2. El diseño de dos pasadas (0050/0051 en el orden viejo) no
     funcionaba con cómo migra Drizzle de verdad:
     `node_modules/drizzle-orm/pg-core/dialect.js::migrate` no compara
     por hash — aplica una migración solo si su `folderMillis` (el
     `when` del journal) es MAYOR que el `created_at` máximo ya
     guardado en `drizzle.__drizzle_migrations`. Con `vicio_eventos`
     numerado 0051 (después del índice único, que era 0050) en la
     pasada 1, el `created_at` quedaba en el `when` de 0051 — la
     pasada 2, al pedir 0050 (`when` MENOR), nunca pasaba esa
     comparación: `db:migrate` iba a decir `success` sin crear el
     índice, **en silencio**, sin ningún error que avisara.

  **Cómo pasó esto:** generé `0051_vicio_eventos.sql` con
  `drizzle-kit generate` (que sí escribe el journal en disco) pero
  nunca volví a correr el flujo completo de dos pasadas después de
  agregarlo — las pruebas de dos pasadas que documenté antes eran de
  cuando solo existían 0049/0050, antes de que `vicio_eventos` entrara
  en escena. Asumí que seguían siendo válidas sin volver a correrlas
  con el archivo nuevo en el medio. Eso fue el error — exactamente el
  tipo de cosa que la ventana de producción (con el paso de
  verificación en f) está diseñada para atrapar, y lo atrapó, pero
  tendría que haberlo atrapado yo antes, en una copia local, no en la
  ventana real.

  **Arreglo:** `vicio_eventos` pasa a ser 0050 y el índice único 0051,
  con `when` estrictamente creciente en ese orden (0049 < 0050 < 0051)
  — mismo contenido SQL en cada archivo, solo cambia el número/tag y
  la cadena de snapshots (`id`/`prevId`). Documentado con detalle en el
  paso d) del checklist.

  **Prueba de punta a punta, repetida sobre una copia NUEVA** restaurada
  de `~/backups/iarcania/prod_20261210_pre_estados.dump`, siguiendo
  literalmente los comandos de d)/e)/f)/g) (mismo `mv`, mismo
  `python3 -c`, mismo `npm run db:migrate`):

  ```
  === SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 4; ===
   id |                               hash                               |  created_at
  ----+------------------------------------------------------------------+---------------
   53 | dc488274611af7eaf94f3ed488d09c723fa31a93ae7a8bb7300bbab016ff32e8 | 1796917811604
   52 | e0af86c897df145ed34fd081de14aba98148e3fa622ddd38719f25701efaa151 | 1796917811603
   51 | 4050dc84bfad74d567475beb78a7f82bfe7781ca62250b8a6e90f02989e807db | 1796917811602
   50 | c0167f56b58be4746397656f30e907cfeadf83aa36ca1d98923878585ef1a9a0 | 1796663911596
  (4 rows)
  ```
  `created_at` queda estrictamente creciente: 51→0049 (`...602`),
  52→0050 vicio_eventos (`...603`), 53→0051 índice único (`...604`),
  aplicado recién en la pasada 2 — confirma que la pasada 1 nunca tocó
  el índice y la pasada 2 lo aplicó solo a él.

  ```
  === \d activity_logs ===
                             Table "public.activity_logs"
     Column    |           Type           | Collation | Nullable |      Default
  -------------+--------------------------+-----------+----------+-------------------
   id          | uuid                     |           | not null | gen_random_uuid()
   user_id     | uuid                     |           | not null |
   activity_id | uuid                     |           | not null |
   date        | date                     |           | not null |
   value       | numeric(10,2)            |           | not null | 1
   notes       | text                     |           |          |
   created_at  | timestamp with time zone |           | not null | now()
   status      | text                     |           | not null | 'done'::text
  Indexes:
      "activity_logs_pkey" PRIMARY KEY, btree (id)
      "activity_logs_activity_date_idx" btree (activity_id, date)
      "activity_logs_activity_date_unique" UNIQUE, btree (activity_id, date)
      "activity_logs_user_date_idx" btree (user_id, date)
  Check constraints:
      "activity_logs_status_chk" CHECK (status = ANY (ARRAY['done'::text, 'missed'::text, 'skipped'::text]))
  Foreign-key constraints:
      "activity_logs_activity_id_activities_id_fk" FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE
      "activity_logs_user_id_user_id_fk" FOREIGN KEY (user_id) REFERENCES "user"(id) ON DELETE CASCADE
  ```
  `activity_logs_activity_date_unique` presente — el índice SÍ se creó.

  ```
  === \d vicio_eventos ===
                             Table "public.vicio_eventos"
     Column    |           Type           | Collation | Nullable |      Default
  -------------+--------------------------+-----------+----------+-------------------
   id          | uuid                     |           | not null | gen_random_uuid()
   user_id     | uuid                     |           | not null |
   activity_id | uuid                     |           | not null |
   occurred_at | timestamp with time zone |           | not null |
   emociones   | text[]                   |           |          |
   detonante   | text                     |           |          |
   nota        | text                     |           |          |
   created_at  | timestamp with time zone |           | not null | now()
  Indexes:
      "vicio_eventos_pkey" PRIMARY KEY, btree (id)
      "vicio_eventos_activity_occurred_idx" btree (activity_id, occurred_at)
      "vicio_eventos_user_idx" btree (user_id)
  Foreign-key constraints:
      "vicio_eventos_activity_id_activities_id_fk" FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE
      "vicio_eventos_user_id_user_id_fk" FOREIGN KEY (user_id) REFERENCES "user"(id) ON DELETE CASCADE
  ```

  Entre la pasada 1 y la 2 corrió también el script de vicios, con los
  mismos números de siempre (`BEGIN`, `SELECT 9`, `INSERT 0 9`,
  `INSERT 0 4`, `DELETE 9`, `DROP TABLE` ×2, `COMMIT`) y la verificación
  de duplicados dio `(0 rows)`.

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
