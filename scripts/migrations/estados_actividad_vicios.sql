-- Dedupe/conversión de "vicios" (frequency='recurrente') tras agregar
-- activity_logs.status (migración 0049) y ANTES del índice único
-- (migración 0050) — correr exactamente en este punto, nunca antes ni
-- después. Ver docs/2026-12-10-estados-actividad.md.
BEGIN;

CREATE TEMP TABLE vicio_survivors AS
SELECT DISTINCT ON (al.activity_id, al.date)
  al.id, al.activity_id, al.date
FROM activity_logs al
JOIN activities a ON a.id = al.activity_id
WHERE a.frequency = 'recurrente'
ORDER BY al.activity_id, al.date, al.created_at, al.id;

CREATE TEMP TABLE vicio_counts AS
SELECT al.activity_id, al.date, count(*) AS clicks
FROM activity_logs al
JOIN activities a ON a.id = al.activity_id
WHERE a.frequency = 'recurrente'
GROUP BY al.activity_id, al.date;

-- La fila sobreviviente guarda el total de clicks del día y pasa a
-- representar "recaída" — nunca se infiere que un día sin fila fue limpio.
UPDATE activity_logs al
SET value = vc.clicks,
    status = 'missed'
FROM vicio_survivors vs
JOIN vicio_counts vc
  ON vc.activity_id = vs.activity_id AND vc.date = vs.date
WHERE al.id = vs.id;

DELETE FROM activity_logs al
USING activities a
WHERE a.id = al.activity_id
  AND a.frequency = 'recurrente'
  AND al.id NOT IN (SELECT id FROM vicio_survivors);

DROP TABLE vicio_survivors;
DROP TABLE vicio_counts;

COMMIT;
