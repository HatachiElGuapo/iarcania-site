-- Seed manual (NO es una migración numerada de drizzle-kit, no la corra
-- db:migrate — aplicar a mano después de 0055_cuddly_arachne.sql): marca
-- "pide motivo" en el bloque "Dormir" de cada persona/día (los 7 weekday ×
-- cada persona del plan). Re-ejecutable sin romper nada.
UPDATE plan_blocks SET pide_motivo = true WHERE text = 'Dormir';
