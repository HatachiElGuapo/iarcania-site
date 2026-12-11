-- Conversión de "vicios" (frequency='recurrente') tras agregar
-- activity_logs.status Y la tabla vicio_eventos (migraciones 0049/0050)
-- y ANTES del índice único de activity_logs (migración 0051) — correr
-- exactamente en este punto, nunca antes ni después. Ver
-- docs/2026-12-10-estados-actividad.md.
--
-- No se deduplica borrando: cada click viejo pasa a ser un evento de
-- recaída (vicio_eventos, sin emociones/detonante — eso no existía
-- todavía), y queda UNA fila por día en activity_logs con status='missed'
-- (la fecha ORIGINAL de los clicks de ese día, no una recalculada desde
-- el timestamp — evita un off-by-one cerca de medianoche).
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

-- 2) Una fila 'missed' por cada (activity_id, date) distinto que tuvo al
--    menos un click ese día.
INSERT INTO activity_logs (user_id, activity_id, date, value, status)
SELECT user_id, activity_id, date, 0, 'missed'
FROM vicio_old_logs
GROUP BY user_id, activity_id, date;

-- 3) Borrar los clicks viejos (ya preservados como eventos + el 'missed'
--    de arriba) — por id, nunca puede tocar las filas nuevas insertadas
--    en el paso 2 (tienen id generado después de capturar esta lista).
DELETE FROM activity_logs WHERE id IN (SELECT id FROM vicio_old_logs);

DROP TABLE vicio_old_logs;

COMMIT;
