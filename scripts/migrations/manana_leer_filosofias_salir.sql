-- Seed manual (NO es una migración numerada de drizzle-kit, no la corra
-- db:migrate — pura modificación de datos, no de esquema). Re-ejecutable
-- sin romper nada: los INSERT están guardados con NOT EXISTS/ON CONFLICT
-- DO NOTHING y los UPDATE son idempotentes por naturaleza.
--
-- Agrega 3 bloques nuevos (persona Miguel, todos los días de la semana) y
-- reengancha ahí dos hábitos que hoy son secundarios ("Leer 5 hojas",
-- "Filosofías de vida"), quitándoles el flag — sin duplicar activities ni
-- tocar activity_logs (nunca se borra ni se recrea ninguna activity, solo
-- se actualiza is_optional y se reenlaza plan_block_activities a los
-- bloques nuevos; el historial de logs cuelga de activity_id, que no
-- cambia).
--
-- Constantes resueltas a mano contra la base (no hay forma fiable de
-- joinear "la persona de Miguel" por nombre sin ambigüedad):
--   plan_id   = a0af9aa8-30fa-4739-874a-8d797cfcd02c
--   person_id = dd91dd88-61fc-4c40-8c9f-282142bae387 (Miguel, dado en el pedido)
--   user_id   = b09061d4-5687-4f8d-b04d-0e324103c152 (dueño de ambas activities)

BEGIN;

-- 1. Bloques nuevos — uno por weekday (0=lunes…6=domingo, weekdayMon0() en
-- lib/date/bogota.ts, el mismo índice que ya usa el resto de plan_blocks).
INSERT INTO plan_blocks (plan_id, person_id, weekday, start_time, end_time, text, kind)
SELECT 'a0af9aa8-30fa-4739-874a-8d797cfcd02c', 'dd91dd88-61fc-4c40-8c9f-282142bae387', wd, '07:00', '07:30', 'Leer', 'rutina'
FROM generate_series(0, 6) AS wd
WHERE NOT EXISTS (
  SELECT 1 FROM plan_blocks
  WHERE person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387' AND weekday = wd AND text = 'Leer'
);

INSERT INTO plan_blocks (plan_id, person_id, weekday, start_time, end_time, text, kind)
SELECT 'a0af9aa8-30fa-4739-874a-8d797cfcd02c', 'dd91dd88-61fc-4c40-8c9f-282142bae387', wd, '07:30', '08:00', 'Filosofías y alistarme', 'rutina'
FROM generate_series(0, 6) AS wd
WHERE NOT EXISTS (
  SELECT 1 FROM plan_blocks
  WHERE person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387' AND weekday = wd AND text = 'Filosofías y alistarme'
);

-- Sin end_time: abierto, como "Dormir" — marca el inicio del bloque de
-- negocios que ya existe por su cuenta, no uno nuevo creado acá.
INSERT INTO plan_blocks (plan_id, person_id, weekday, start_time, end_time, text, kind)
SELECT 'a0af9aa8-30fa-4739-874a-8d797cfcd02c', 'dd91dd88-61fc-4c40-8c9f-282142bae387', wd, '08:00', NULL, 'Salir', 'rutina'
FROM generate_series(0, 6) AS wd
WHERE NOT EXISTS (
  SELECT 1 FROM plan_blocks
  WHERE person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387' AND weekday = wd AND text = 'Salir'
);

-- 2. Hábito nuevo "Alistarme" (principal, no secundario) — mismo user_id
-- que "Leer 5 hojas"/"Filosofías de vida".
INSERT INTO activities (user_id, name, frequency, is_optional)
SELECT 'b09061d4-5687-4f8d-b04d-0e324103c152', 'Alistarme', 'diaria', false
WHERE NOT EXISTS (
  SELECT 1 FROM activities
  WHERE user_id = 'b09061d4-5687-4f8d-b04d-0e324103c152' AND name = 'Alistarme' AND parent_id IS NULL
);

-- 3. "Leer 5 hojas" y "Filosofías de vida" dejan de ser secundarios.
UPDATE activities SET is_optional = false
WHERE user_id = 'b09061d4-5687-4f8d-b04d-0e324103c152' AND name = 'Leer 5 hojas';

UPDATE activities SET is_optional = false
WHERE user_id = 'b09061d4-5687-4f8d-b04d-0e324103c152' AND name = 'Filosofías de vida';

-- 4. Sacarlas de donde colgaban antes (Secundarios pendientes / Diario de
-- sueños) para esta persona — no se toca activities ni activity_logs.
DELETE FROM plan_block_activities pba
USING plan_blocks pb, activities a
WHERE pba.block_id = pb.id
  AND pba.activity_id = a.id
  AND pb.person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387'
  AND a.user_id = 'b09061d4-5687-4f8d-b04d-0e324103c152'
  AND a.name IN ('Leer 5 hojas', 'Filosofías de vida');

-- 5. Enlazarlas a los bloques nuevos, por weekday correspondiente.
INSERT INTO plan_block_activities (block_id, activity_id)
SELECT pb.id, a.id
FROM plan_blocks pb
JOIN activities a ON a.user_id = 'b09061d4-5687-4f8d-b04d-0e324103c152' AND a.name = 'Leer 5 hojas'
WHERE pb.person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387' AND pb.text = 'Leer'
ON CONFLICT DO NOTHING;

INSERT INTO plan_block_activities (block_id, activity_id)
SELECT pb.id, a.id
FROM plan_blocks pb
JOIN activities a ON a.user_id = 'b09061d4-5687-4f8d-b04d-0e324103c152' AND a.name = 'Filosofías de vida'
WHERE pb.person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387' AND pb.text = 'Filosofías y alistarme'
ON CONFLICT DO NOTHING;

INSERT INTO plan_block_activities (block_id, activity_id)
SELECT pb.id, a.id
FROM plan_blocks pb
JOIN activities a ON a.user_id = 'b09061d4-5687-4f8d-b04d-0e324103c152' AND a.name = 'Alistarme' AND a.parent_id IS NULL
WHERE pb.person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387' AND pb.text = 'Filosofías y alistarme'
ON CONFLICT DO NOTHING;

COMMIT;
