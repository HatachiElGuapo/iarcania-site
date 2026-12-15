-- Seed manual (NO es una migración numerada de drizzle-kit, no la corra
-- db:migrate — pura limpieza de datos). Re-ejecutable (DELETE es
-- idempotente por naturaleza).
--
-- El hábito "Gym" (c394d0f5-15c8-4e98-be88-2b123c51afe1, is_optional=true,
-- sin hora propia) estaba enlazado por error al bloque "Trabajo tarde"
-- (14:30–17:00, todos los días) — por eso aparecía en Secundarios con
-- "hora" 17:00 (blockDueTime = end_time del bloque que lo contiene, ver
-- getSecondaryHabitsForPerson) y, al recurrir TODOS los días sin
-- marcarse nunca, bloqueaba para siempre el cierre de "Secundarios de
-- ayer" (countReviewed nunca llegaba a total).
--
-- Se quita el enlace (no se borra la activity ni su historial de
-- activity_logs) — Gym queda sin ningún bloque del Plan, listo para el
-- flag ad_hoc (ver migración de activity_day_adds) que lo deja fuera de
-- "Tu día" salvo que se agregue a mano un día concreto.
DELETE FROM plan_block_activities
WHERE activity_id = 'c394d0f5-15c8-4e98-be88-2b123c51afe1';
