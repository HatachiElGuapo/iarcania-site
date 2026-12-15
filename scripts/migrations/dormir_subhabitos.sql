-- Seed manual (NO es una migración numerada de drizzle-kit, no la corra
-- db:migrate — pura modificación de datos). Re-ejecutable: los pasos 1 y
-- 2 son idempotentes (UPDATE/DELETE); el 3 está guardado con NOT EXISTS.
--
-- "Dormir" (bloque, 21:05, todos los días) tiene un único hábito de
-- primer nivel, también "Dormir" (e2cbb5a9-ff09-4d90-89a7-19e2cd6c2ffb).
-- Le agrega dos sub-hábitos (hijos vía parent_id — un hijo se descubre
-- subiendo esa cadena, nunca se enlaza aparte en plan_block_activities):
--   - "Micropore" (5f90acdd-64a1-4e8c-a32d-6f1e0a291281) — ya existe,
--     hoy cuelga de "Orar" (20:40) como hábito de primer nivel; se
--     reparenta, conserva su is_optional=true (secundario) y todo su
--     historial de activity_logs (no se borra ni se recrea nada).
--   - "Dejar el celular lejos de la cama" — nuevo, principal
--     (is_optional=false, cuenta para marcar "Dormir" hecho).

-- 1. Micropore pasa a ser hijo de Dormir.
UPDATE activities SET parent_id = 'e2cbb5a9-ff09-4d90-89a7-19e2cd6c2ffb'
WHERE id = '5f90acdd-64a1-4e8c-a32d-6f1e0a291281';

-- 2. Ya no hace falta el enlace directo a "Orar" — un hijo se descubre
-- por parent_id, no por plan_block_activities.
DELETE FROM plan_block_activities
WHERE activity_id = '5f90acdd-64a1-4e8c-a32d-6f1e0a291281';

-- 3. Hábito nuevo "Dejar el celular lejos de la cama" — mismo user_id
-- que Micropore/Dormir.
INSERT INTO activities (user_id, name, frequency, parent_id, is_optional)
SELECT user_id, 'Dejar el celular lejos de la cama', 'diaria',
       'e2cbb5a9-ff09-4d90-89a7-19e2cd6c2ffb', false
FROM activities
WHERE id = 'e2cbb5a9-ff09-4d90-89a7-19e2cd6c2ffb'
  AND NOT EXISTS (
    SELECT 1 FROM activities
    WHERE parent_id = 'e2cbb5a9-ff09-4d90-89a7-19e2cd6c2ffb'
      AND name = 'Dejar el celular lejos de la cama'
  );
