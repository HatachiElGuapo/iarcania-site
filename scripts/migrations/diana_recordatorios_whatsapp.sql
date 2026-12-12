-- Diana (84f73fc5-5c94-4d41-a988-77f18374c2e8) -- recordatorios por WhatsApp
-- pregenerados hasta 2027-06-30. activity_id se resuelve por nombre exacto
-- (si el nombre no existe para esta usuaria, queda NULL -- revisar antes de confirmar).

-- Planear el día siguiente -- diaria, se repite sola (repeat_daily)
INSERT INTO reminders (user_id, message, remind_at, repeat_daily, activity_id) VALUES
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hora de planear tu día de mañana', '2026-12-12 19:30:00-05', true,
 (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Planear el día siguiente'));

-- Uñas de los pies -- 15 filas, domingos alternos desde 2026-12-13, 17:00
INSERT INTO reminders (user_id, message, remind_at, repeat_daily, activity_id) VALUES
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2026-12-13 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2026-12-27 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-01-10 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-01-24 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-02-07 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-02-21 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-03-07 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-03-21 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-04-04 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-04-18 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-05-02 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-05-16 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-05-30 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-06-13 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de pies y manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-06-27 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de los pies'));

-- Uñas de las manos -- 14 filas, domingos que NO son de pies, 17:00
INSERT INTO reminders (user_id, message, remind_at, repeat_daily, activity_id) VALUES
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2026-12-20 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-01-03 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-01-17 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-01-31 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-02-14 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-02-28 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-03-14 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-03-28 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-04-11 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-04-25 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-05-09 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-05-23 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-06-06 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy toca uñas de manos, tuyas y de tu hijo, de 5 a 7 PM', '2027-06-20 17:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Uñas de las manos'));

-- Tintura de canas -- 7 filas, día 20 de cada mes, 7:00 AM
INSERT INTO reminders (user_id, message, remind_at, repeat_daily, activity_id) VALUES
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy es día de tintura de canas, antes de bañarte', '2026-12-20 07:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Tintura de canas')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy es día de tintura de canas, antes de bañarte', '2027-01-20 07:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Tintura de canas')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy es día de tintura de canas, antes de bañarte', '2027-02-20 07:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Tintura de canas')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy es día de tintura de canas, antes de bañarte', '2027-03-20 07:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Tintura de canas')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy es día de tintura de canas, antes de bañarte', '2027-04-20 07:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Tintura de canas')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy es día de tintura de canas, antes de bañarte', '2027-05-20 07:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Tintura de canas')),
('84f73fc5-5c94-4d41-a988-77f18374c2e8', 'Hoy es día de tintura de canas, antes de bañarte', '2027-06-20 07:00:00-05', false, (SELECT id FROM activities WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND name='Tintura de canas'));

-- Verificación: cuántas de las 37 quedaron SIN activity_id (nombre no encontrado)
SELECT message, count(*) FROM reminders
WHERE user_id='84f73fc5-5c94-4d41-a988-77f18374c2e8' AND activity_id IS NULL
  AND created_at > now() - interval '5 minutes'
GROUP BY message;
