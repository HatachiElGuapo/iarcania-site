-- Seed manual (NO es una migración numerada de drizzle-kit, no la corra
-- db:migrate). Re-ejecutable: el INSERT de activities está guardado con
-- NOT EXISTS; el de plan_block_activities con ON CONFLICT DO NOTHING.
--
-- "Ropa de mañana y cuarto" (20:20, todos los días) ya tiene "Organizar
-- pieza" y "Ropa de mañana" como hábitos de primer nivel — NO se tocan.
-- Se agregan 6 subhábitos nuevos, también de primer nivel (enlazados
-- directo al bloque, mismo patrón plano que "Baño matutino"), en el
-- orden pedido vía sort_order.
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
  RETURNING id
)
INSERT INTO plan_block_activities (block_id, activity_id)
SELECT pb.id, a.id
FROM plan_blocks pb
JOIN activities a ON a.user_id = 'b09061d4-5687-4f8d-b04d-0e324103c152' AND a.parent_id IS NULL
JOIN nuevos n ON n.nombre = a.name
WHERE pb.text = 'Ropa de mañana y cuarto' AND pb.person_id = 'dd91dd88-61fc-4c40-8c9f-282142bae387'
ON CONFLICT DO NOTHING;
