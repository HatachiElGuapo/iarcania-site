-- Separada a propósito de 0049: este índice solo se aplica DESPUÉS de correr
-- el script de dedupe/conversión de vicios (docs/2026-12-10-estados-actividad.md)
-- sobre activity_logs — si se aplicara junto con 0049, cualquier vicio con
-- más de un click el mismo día haría fallar la migración completa.
CREATE UNIQUE INDEX "activity_logs_activity_date_unique" ON "activity_logs" USING btree ("activity_id","date");
