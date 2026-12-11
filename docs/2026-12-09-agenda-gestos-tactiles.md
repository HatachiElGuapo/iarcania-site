# 2026-12-09 — Agenda: rediseño de gestos táctiles (vista de día)

## Por qué

La rejilla de día (`app/dashboard/agenda/day-grid.tsx`) es un componente propio sin
librería de calendario ni de gestos (Pointer Events + `setPointerCapture`). Antes de
este cambio, cada bloque tenía `touchAction: "none"` permanente y capturaba el
puntero en el primer toque, así que un pellizco que cayera sobre una actividad nunca
llegaba a verse como gesto de 2 dedos: React ya estaba moviendo el bloque. Tampoco
existía zoom (altura de hora fija, `PX_PER_MIN = 1.6` constante) ni modo de
solo-lectura.

## Qué cambió

Todo vive en `app/dashboard/agenda/day-grid.tsx`. Sin dependencias nuevas.

### Prioridad de gestos (contenedor, no por-evento)
El tracking de punteros se movió del bloque individual al contenedor de la rejilla
(`Map<pointerId, {x,y}>` en un ref). Esto permite detectar un segundo dedo sin
importar dónde cayó:

1. **2 dedos → zoom, siempre.** Cancela cualquier long-press/drag/resize en curso
   (la actividad nunca llegó a comitearse, así que "vuelve" sola a su posición real).
2. **1 dedo deslizando → scroll nativo.** Los bloques ya no tienen `touchAction:
   "none"` por defecto (ahora heredan `pan-y` del contenedor); solo se pone `"none"`
   una vez confirmado el "levantamiento" (ver abajo).
3. **Tap corto → abre el detalle** (sin cambios, `onCardClick` + flag `didDrag`).
4. **Mantener presionado ~450ms (solo en modo edición) → "levanta" la actividad para
   moverla**: `navigator.vibrate(15)` si existe, escala 1.03 + sombra + opacidad 0.9.
   Se cancela si el dedo se mueve >8px antes de tiempo o si aparece un 2º dedo.

### Candado "Modo edición"
Botón 🔒/🔓 en la barra superior de la rejilla. Persistido en `localStorage`
(`iarcania.agenda.editMode`), **cerrado por defecto**. Con el candado cerrado: no hay
long-press, no se renderiza el tirador de estirar, no aparecen los botones ±10/±30 de
ajuste fino — solo se puede ver y abrir el detalle.

### Zoom de la altura de hora
La altura de hora dejó de ser una constante de React (`PX_PER_MIN`) y pasó a ser una
CSS custom property (`--px-per-min`) en el contenedor; todas las posiciones (marcas,
línea de "ahora", eventos) se calculan con `calc(var(--px-per-min) * minutos)`. Esto
es lo que evita re-renders de React durante el pellizco: el gesto solo llama
`style.setProperty("--px-per-min", ...)` dentro de un `requestAnimationFrame`, y el
navegador recalcula el layout vía CSS puro.

- Rango: 30px/h (compacto) a 180px/h (detallado), anclado al punto medio entre los
  dedos (se ajusta `window.scrollBy` cada frame para que el contenido bajo los dedos
  no "salte").
- Al soltar, salta al preset más cercano: compacto (0.5), normal (1.6, el valor
  original), detallado (3.0). Persistido en `localStorage`
  (`iarcania.agenda.pxPerMin`).
- Botones `−`/`+` siempre visibles en la barra superior (ciclan entre los 3 presets).
- Desktop: `Ctrl` + rueda del mouse zoomea (mismo mecanismo, sin pasar por el mapa de
  punteros táctiles); la rueda sola sigue haciendo scroll normal.

### Estirar actividad (resize)
El tirador del borde inferior solo se renderiza si `editMode && selected` (antes
siempre visible). Zona táctil real de 44px de alto (antes 8px), centrada en el borde
de la tarjeta. Mientras se arrastra, una burbuja flotante sigue al dedo mostrando
`"HH:MM → HH:MM"` en vivo, ajustado a pasos de **10 min** — el mismo `SNAP` que usa
mover, y el mismo múltiplo que `normalizeDuration` redondea en el servidor
(`time.ts`, sin cambios). Así la burbuja muestra exactamente la hora de fin que
queda guardada, sin diferencia entre lo que se ve en vivo y lo que persiste.

### Deshacer
Tras mover o estirar con éxito, toast "Actividad movida/redimensionada · Deshacer"
(`components/ui/toast.tsx`, ya existente en el proyecto) durante 5s. El undo
re-comitea los valores previos (guardados en el mismo cierre de `commit()`). El
guardado en BD sigue ocurriendo solo al soltar (`onPointerUp`/`onPointerCancel`), no
durante el arrastre — eso ya era así antes del cambio.

## Qué NO cambió
- No hay vista de semana en Agenda (solo existe vista de día; la semana vive en
  `app/dashboard/plan/semana/`, módulo aparte, no tocado).
- `app/dashboard/agenda/time.ts` (`normalizeTime`/`normalizeDuration`, snap a 10 min)
  sin cambios.
- El arrastre nativo HTML5 de "Sin agendar" → rejilla (`draggable-task.tsx`) sin
  cambios — es un mecanismo de desktop, no de touch.

## Verificación manual (Chrome DevTools, emulación táctil)
Casos probados: pellizco sobre actividad (zoom, no mueve), pellizco en zona vacía,
un dedo deslizando sobre actividad (scroll, candado abierto y cerrado), long-press +
mover, estirar con snap de 15, deshacer, candado cerrado vs abierto, día con muchas
actividades (el pellizco sigue funcionando porque la detección del 2º dedo es a nivel
contenedor, no depende de encontrar hueco libre), y desktop (Ctrl+rueda zoom, rueda
sola scroll, arrastre con mouse solo en modo edición).

## Corrección 2026-12-10
El snap de estirar se cambió de 15 a **10 min**, igual que mover. Con 15 la burbuja
en vivo podía mostrar una hora distinta a la que el servidor terminaba guardando
(`normalizeDuration` redondea a 10). Ahora ambos usan la misma constante `SNAP = 10`
en `day-grid.tsx`, así que lo que se ve mientras se arrastra es exactamente lo que
queda persistido.
