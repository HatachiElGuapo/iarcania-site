-- Seed manual (NO es una migración numerada de drizzle-kit, no la corra
-- db:migrate). Re-ejecutable (INSERT guardado con NOT EXISTS).
--
-- "Dormir" (e2cbb5a9-ff09-4d90-89a7-19e2cd6c2ffb) ya tiene a Micropore
-- (secundario) y "Dejar el celular lejos de la cama" (principal) como
-- hijos. Agrega "Dormir antes de las 12" — también principal: junto con
-- "Dejar el celular..." son los DOS subhábitos que, marcados, completan
-- a "Dormir" (Micropore sigue sin ser requisito — ver el fix de
-- isActivityDoneOnDateTx en este mismo lote de cambios).
INSERT INTO activities (user_id, name, frequency, parent_id, is_optional)
SELECT 'b09061d4-5687-4f8d-b04d-0e324103c152', 'Dormir antes de las 12', 'diaria',
       'e2cbb5a9-ff09-4d90-89a7-19e2cd6c2ffb', false
WHERE NOT EXISTS (
  SELECT 1 FROM activities
  WHERE parent_id = 'e2cbb5a9-ff09-4d90-89a7-19e2cd6c2ffb' AND name = 'Dormir antes de las 12'
);
