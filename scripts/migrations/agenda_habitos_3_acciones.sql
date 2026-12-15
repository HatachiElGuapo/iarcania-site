-- Seed manual (NO es una migración numerada de drizzle-kit, no la corra
-- db:migrate). Re-ejecutable (UPDATE/DELETE idempotentes, INSERT con
-- ON CONFLICT DO NOTHING).
--
-- DECISIÓN A CONFIRMAR: en vez de crear un hábito manual nuevo "Escribir
-- las 3 acciones de mañana", se reusa "3 acciones de mañana"
-- (1b78ebbc-3b8f-42cc-943c-32066d5fc16f) — YA EXISTE y se auto-marca
-- solo (syncTomorrowActionsHabit, en acciones/actions.ts) cuando las 3
-- acciones de mañana quedan las 3 definidas. Hoy cuelga de "Diario
-- introspectivo"; se renombra y se muda a "Agenda de hábitos" (el código
-- que lo busca por nombre ya se actualizó a este nombre nuevo en el
-- commit bee4af6). Si preferís un hábito MANUAL nuevo en vez de reusar
-- el automático, avisá antes de correr esto y te paso el script
-- alternativo (y revierto ese commit).
UPDATE activities SET name = 'Escribir las 3 acciones de mañana'
WHERE id = '1b78ebbc-3b8f-42cc-943c-32066d5fc16f';

DELETE FROM plan_block_activities
WHERE activity_id = '1b78ebbc-3b8f-42cc-943c-32066d5fc16f';

INSERT INTO plan_block_activities (block_id, activity_id)
SELECT pb.id, '1b78ebbc-3b8f-42cc-943c-32066d5fc16f'
FROM plan_blocks pb
WHERE pb.text = 'Agenda de hábitos' AND pb.person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387'
ON CONFLICT DO NOTHING;

UPDATE activities SET sort_order = 3 WHERE id = '1b78ebbc-3b8f-42cc-943c-32066d5fc16f';
