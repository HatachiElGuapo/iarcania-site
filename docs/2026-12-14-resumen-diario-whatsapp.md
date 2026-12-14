# Resumen diario del Plan por WhatsApp (n8n)

Dos formas de armar, todos los días, un mensaje de WhatsApp con los
bloques del Plan de hoy (America/Bogota) para una persona. **Recomendada:
el endpoint** `GET /api/plan/hoy-texto` (`app/api/plan/hoy-texto/route.ts`)
— ver "Por qué el endpoint, no el SQL" al final.

## Opción A (recomendada) — endpoint + nodo HTTP Request

1. Nodo **HTTP Request** en n8n:
   - Method: `GET`
   - URL: `https://<tu-dominio>/api/plan/hoy-texto` (agregá `?personId=...`
     si no configuraste `PLAN_SUMMARY_PERSON_ID` en el servidor)
   - Header: `Authorization: Bearer <PLAN_SUMMARY_TOKEN>`
2. Nodo **Code** (JS) — igual al de la Opción B, más abajo: el endpoint
   devuelve exactamente el mismo shape `{ dateLabel, blocks, secondaries }`
   que arma la consulta SQL, así que el mismo código de formateo sirve
   para las dos opciones sin cambiar nada.

Variables de entorno nuevas (`.env.example`):

```
PLAN_SUMMARY_TOKEN=          # generar con: openssl rand -hex 32
PLAN_SUMMARY_PERSON_ID=      # opcional — evita pasar ?personId= en cada llamada
```

## Opción B — nodo Postgres + nodo Code

### Nodo Postgres (query)

```sql
-- Bloques de HOY (America/Bogota) de una persona del Plan, en orden, con
-- sus hábitos principales — versión en SQL puro de lo que hace
-- lib/plan/resolve.ts, con los límites explicados abajo.
WITH hoy AS (
  SELECT (now() AT TIME ZONE 'America/Bogota')::date AS fecha
),
dia AS (
  -- EXTRACT(ISODOW) de Postgres: 1=lunes…7=domingo. plan_blocks.weekday
  -- usa el índice de weekdayMon0() (lib/date/bogota.ts): 0=lunes…6=domingo
  -- — de ahí el -1.
  SELECT fecha, (EXTRACT(ISODOW FROM fecha)::int - 1) AS weekday FROM hoy
)
SELECT
  pb.id AS block_id,
  COALESCE(ov.start_time, pb.start_time) AS start_time,
  pb.end_time,
  COALESCE(ov.text, pb.text) AS text,
  pb.kind,
  COALESCE(
    array_agg(a.name ORDER BY a.sort_order, a.name)
      FILTER (WHERE a.id IS NOT NULL AND a.is_optional = false),
    '{}'
  ) AS habitos
FROM plan_blocks pb
CROSS JOIN dia d
LEFT JOIN plan_overrides ov ON ov.block_id = pb.id AND ov.date = d.fecha
LEFT JOIN plan_block_activities pba ON pba.block_id = pb.id
LEFT JOIN activities a ON a.id = pba.activity_id AND a.is_active = true
WHERE pb.person_id = $1          -- dd91dd88-61fc-4c40-8c9f-282142bae387
  AND pb.weekday = d.weekday
  AND pb.created_at::date <= d.fecha
  AND COALESCE(ov.removed, false) IS NOT TRUE
GROUP BY pb.id, ov.start_time, pb.start_time, ov.text, pb.text, pb.end_time, pb.kind
ORDER BY COALESCE(ov.start_time, pb.start_time);
```

Secundarios del día (para el pie del mensaje) — misma persona, mismos
hábitos que hoy cuelgan de bloques como secundarios (`is_optional = true`,
de cualquier bloque, no solo "Secundarios pendientes"):

```sql
SELECT DISTINCT a.name
FROM plan_block_activities pba
JOIN plan_blocks pb ON pb.id = pba.block_id
JOIN activities a ON a.id = pba.activity_id AND a.is_active = true
WHERE pb.person_id = $1
  AND a.is_optional = true
  AND pb.weekday = (EXTRACT(ISODOW FROM (now() AT TIME ZONE 'America/Bogota')::date)::int - 1)
ORDER BY 1;
```

**Límites de esta consulta** (por qué NO es 100% equivalente a
`resolvePlan()`):

- No resuelve bloques con `queue_id` (colas con cursor — el texto real
  depende de `plan_queue_cursors`/`plan_queue_items`, no de
  `plan_blocks.text`): les va a mostrar el texto de la plantilla, no el
  item de cola que toca hoy.
- No aplica `plan_holidays`/`holiday_text` (un día festivo cambia el texto
  de ciertos bloques).
- No respeta `plan.start_date`/`end_date` ni `deferred_queue_item`.
- Sí sirve bien para bloques simples de `kind='rutina'` sin cola — como
  los 3 bloques nuevos de esta tarea ("Leer", "Filosofías y alistarme",
  "Salir") — pero cualquier bloque de negocio/cola del plan puede salir
  mal.

### Nodo Code (JS) — arma el mensaje

Mismo código para la Opción A (el JSON del endpoint) y la Opción B (las
filas de los dos nodos Postgres de arriba, adaptadas al mismo shape antes
de este nodo — ver el bloque "si venís del nodo Postgres" comentado
adentro).

```js
// Nodo Code — "Armar mensaje" (modo: Run Once for All Items)
const WIDTH = 40;

// --- Opción A (HTTP Request a /api/plan/hoy-texto): el JSON ya viene así.
const data = $input.first().json;

// --- Opción B (nodo Postgres): descomentar y adaptar en vez de la línea
// de arriba — "items" son las filas del primer query (bloques), y hay
// que correr el segundo query (secundarios) en un nodo aparte y leerlo
// como $('Secundarios').all().
//
// const rows = $input.all().map(i => i.json);
// const data = {
//   dateLabel: /* armar a mano, Postgres no sabe el nombre del día en es-CO */ "",
//   blocks: rows.map(r => ({ startTime: r.start_time, endTime: r.end_time, text: r.text, habits: r.habitos })),
//   secondaries: $('Secundarios').all().map(i => i.json.name),
// };

function pad2(hhmm) {
  if (!hhmm) return "??:??";
  return hhmm.slice(0, 5);
}

function wrapIndent(text, width, indent) {
  // Corta en espacios para no partir palabras — cada línea extra queda
  // indentada igual que la primera, para que se note que sigue siendo
  // parte del mismo hábito.
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (candidate.length > width && line) {
      lines.push(line);
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.map((l, i) => (i === 0 ? `${indent}${l}` : `${indent}${l}`)).join("\n");
}

const lines = [];
lines.push(`Tu día — ${data.dateLabel}`);
lines.push("");

for (const b of data.blocks) {
  const start = pad2(b.startTime);
  const end = b.endTime ? pad2(b.endTime) : "";
  const hora = end ? `${start}–${end}` : `${start}`;
  lines.push(wrapIndent(`${hora}  ${b.text}`, WIDTH, ""));
  for (const h of b.habits) {
    lines.push(wrapIndent(`• ${h}`, WIDTH, "   "));
  }
}

if (data.secondaries && data.secondaries.length > 0) {
  lines.push("");
  lines.push(wrapIndent(`Secundarios: ${data.secondaries.join(", ")}`, WIDTH, ""));
}

const mensaje = "```\n" + lines.join("\n") + "\n```";

return [{ json: { mensaje } }];
```

Salida de ejemplo (ancho recortado a ~40 columnas para el celular):

```
Tu día — Lunes, 14 de diciembre

04:40–05:00  Despertar, cama y agua
   • Tender cama
   • Tomar agua
   • Cuerpo
05:00–05:20  Diario de sueños
   • Diario de sueños
...
21:05–21:10  Dormir
   • Dormir

Secundarios: Dientes, Micropore
```

## Por qué el endpoint, no el SQL

`lib/plan/resolve.ts` no es solo "bloques por día de la semana": resuelve
colas con cursor persistido (`plan_queue_cursors`, qué item de la cola
toca HOY y cuáles son proyección a futuro), overrides de texto/horario/
remoción por día, festivos (`plan_holidays`/`holiday_text`) y fases
(`plan_phases`, qué lista de cola aplica en qué rango de fechas) — esa
lógica combinada no se puede replicar de forma confiable en una sola
consulta SQL sin, en los hechos, reescribir `resolve.ts` en PL/pgSQL y
mantener las dos versiones sincronizadas para siempre.

El endpoint llama a `resolvePlan()` directo — es la ÚNICA fuente de
verdad, la misma que ve el dashboard — así que el mensaje de WhatsApp
nunca se puede desincronizar de lo que Miguel ve en `/dashboard`. El SQL
de la Opción B queda documentado porque se pidió explícitamente y
funciona bien para los bloques simples de hoy, pero **no se recomienda
como fuente de verdad a futuro**: el día que alguien agregue un bloque
con cola o un festivo, el mensaje de WhatsApp se desalinea en silencio
(sin error, solo un texto distinto al real) y nadie se entera hasta que
alguien lo nota a mano.
