-- Seed manual (NO es una migración numerada de drizzle-kit, no la corra
-- db:migrate). Re-ejecutable: el INSERT de activities está guardado con
-- NOT EXISTS; los de plan_block_activities con ON CONFLICT DO NOTHING;
-- el DELETE es idempotente por naturaleza.
--
-- "Ropa de mañana y cuarto" (20:20, todos los días) tenía "Organizar
-- pieza" y "Ropa de mañana" como hábitos de primer nivel — se repiten
-- con los nuevos "Sacar la ropa de mañana..." y "Todo a su lugar...", así
-- que se sacan del bloque (decisión del usuario). No se borran las
-- activities ni su historial de activity_logs, solo el enlace.
--
-- Se agregan 6 subhábitos nuevos, también de primer nivel (enlazados
-- directo al bloque, mismo patrón plano que "Baño matutino"), en el
-- orden pedido vía sort_order.
--
-- OJO Postgres: un WITH con INSERT (CTE de escritura) corre con el mismo
-- snapshot que el resto de la sentencia — una lectura de la tabla real
-- (`FROM activities`) en la query principal NO ve las filas que ese INSERT
-- acaba de crear. Por eso el INSERT final sale de `ins` (vía RETURNING)
-- en vez de volver a consultar `activities`; se le suma un UNION con las
-- que ya existieran de una corrida anterior (para que una segunda corrida,
-- con `ins` devolviendo 0 filas porque el NOT EXISTS ya las filtró, igual
-- las enlace si por lo que sea no habían quedado enlazadas).
WITH nuevos (nombre, orden) AS (
  VALUES
    ('Sacar la ropa de mañana: calzoncillos, medias, pantalón, camisa, chaleco, corbata, botas, gabán', 10),
    ('Toalla lista', 11),
    ('Accesorios en la mini repisa: anillos, reloj, gafas y libro del día', 12),
    ('Hoja diaria en la billetera, con llaves y celular juntos', 13),
    ('Todo a su lugar: libros, cuadernos, carpetas y maletas', 14),
    ('Cama despejada', 15)
),
ins AS (
  INSERT INTO activities (user_id, name, frequency, is_optional, sort_order)
  SELECT 'b09061d4-5687-4f8d-b04d-0e324103c152', nombre, 'diaria', false, orden
  FROM nuevos
  WHERE NOT EXISTS (
    SELECT 1 FROM activities a2
    WHERE a2.user_id = 'b09061d4-5687-4f8d-b04d-0e324103c152' AND a2.name = nuevos.nombre AND a2.parent_id IS NULL
  )
  RETURNING id, name
),
objetivo AS (
  SELECT id, name FROM ins
  UNION
  SELECT a.id, a.name
  FROM activities a
  JOIN nuevos n ON n.nombre = a.name
  WHERE a.user_id = 'b09061d4-5687-4f8d-b04d-0e324103c152' AND a.parent_id IS NULL
)
INSERT INTO plan_block_activities (block_id, activity_id)
SELECT pb.id, objetivo.id
FROM plan_blocks pb
CROSS JOIN objetivo
WHERE pb.text = 'Ropa de mañana y cuarto' AND pb.person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387'
ON CONFLICT DO NOTHING;

-- Saca del bloque "Organizar pieza" y "Ropa de mañana" (quedan como
-- activities sueltas, con su historial intacto, sin aparecer en ningún
-- lado — mismo tratamiento que Gym antes de hacerse ad_hoc).
DELETE FROM plan_block_activities
WHERE activity_id IN ('81c52255-a744-481a-86b6-eccaaf808b3b', 'c4e9aaf2-8b54-4aa3-90bb-deabbb1b8c96');
