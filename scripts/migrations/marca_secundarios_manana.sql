-- Seed manual (NO es una migración numerada de drizzle-kit, no la corra
-- db:migrate — aplicar a mano después de 0056_dazzling_expediter.sql):
-- marca plan_blocks.marca_secundarios=true en los bloques "Leer" y
-- "Filosofías y alistarme" de Miguel (person_id dado en el pedido) — al
-- completarlos (✓) también se marcan done "Leer 5 hojas"/"Filosofías de
-- vida" (que siguen siendo secundarios, ver manana_leer_filosofias_salir.sql)
-- sin tener que marcarlos aparte en "Secundarios". Re-ejecutable sin
-- romper nada (UPDATE es idempotente por naturaleza).
UPDATE plan_blocks
SET marca_secundarios = true
WHERE person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387'
  AND text IN ('Leer', 'Filosofías y alistarme');
