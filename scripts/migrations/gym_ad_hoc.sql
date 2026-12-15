-- Seed manual (NO es una migración numerada de drizzle-kit, no la corra
-- db:migrate — aplicar a mano después de 0057_lucky_norrin_radd.sql):
-- marca "Gym" como ad_hoc (no aparece solo ningún día — se agrega desde
-- "+ Agregar hábito de hoy" en HabitsCard el día que Miguel va).
-- Re-ejecutable sin romper nada (UPDATE es idempotente por naturaleza).
UPDATE activities SET ad_hoc = true
WHERE id = 'c394d0f5-15c8-4e98-be88-2b123c51afe1';
