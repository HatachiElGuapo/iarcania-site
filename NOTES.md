# Notas de migración — Next.js

## Rutinas v2 — piloto de fluidez/densidad (antes de escalar al resto)

- **El feedback no era solo de estilo**: "se ve estático" resultó ser 3
  problemas concretos — controles del original que no se migraron,
  densidad de información más baja que el original, y Server Actions sin
  feedback optimista (se sentían como recarga de página aunque
  `revalidatePath` no recarga de verdad).
- **Controles restaurados** (comparando contra `os.js` sección por
  sección, sin revivir el sistema hardcodeado de 20/20/20/modo emergencia
  que ya se descartó): navegador de día (‹ Hoy ›, basado en `navegarDia`
  del original — no puede ir al futuro, solo al pasado, vía
  `?date=YYYY-MM-DD`), quick-add inline de tarea y de hábito directo en
  cada card (reutilizando `createTask`/`createActivity`), fila completa
  clickeable para togglear (no solo el checkbox, como `onclick` en
  `.task-item` del original), color por categoría en el borde izquierdo de
  cada tarea (`CATS`, como `taskRow()` en `os.js`).
- **Densidad**: se agregó una tercera sección real "Próximos 7 días"
  (tareas con `dueDate` entre mañana y +7, excluyendo completadas/
  archivadas) — usa datos reales que ya existían pero no se mostraban en
  ningún lado del home.
- **Feedback optimista sin `useOptimistic`** — el proyecto está en React
  18.3 (`useOptimistic` es de React 19); se implementó el mismo efecto a
  mano: `components/app/optimistic-toggle-row.tsx` (`ToggleRow`) mantiene
  estado local con `useState`, cambia la UI al toque, y corre la Server
  Action en segundo plano vía `useTransition` (revierte si falla).
  **Encontrado en el camino**: RSC no permite pasar funciones de un Server
  Component a un Client Component como prop — ni siquiera como
  `children` (error real: "Functions are not valid as a child of Client
  Components" / "Functions cannot be passed directly to Client
  Components"). El diseño inicial con patrón render-prop
  (`children: (done, toggle) => ReactNode`) y un callback
  `buildFormData: (next) => Record<string,string>` fallaba por esto. Se
  rediseñó para que el componente reciba solo datos serializables:
  `fieldsOn`/`fieldsOff` como objetos planos ya resueltos en el servidor
  (para hábitos, donde el toggle no depende de dirección, son el mismo
  objeto), y `meta` como JSX pre-renderizado (JSX sí es serializable de
  servidor a cliente, a diferencia de funciones planas).
- **Verificado que el feedback es real, no solo maquetado**: capturé con
  Chrome headless el estado 50ms después de un clic real — el checkbox ya
  aparece marcado y tachado, antes de que un roundtrip al servidor
  pudiera completarse — y confirmé contra Postgres que el registro
  (`activity_logs`) sí quedó persistido. Verifiqué también los dos
  quick-add (tarea y hábito) y el navegador de día, todo vía HTTP real
  contra la cuenta real, limpiando los datos de prueba al terminar.
- **`ToggleRow` queda como componente reutilizable** para aplicar el mismo
  patrón de fluidez al resto de las secciones (checkboxes de tareas,
  hábitos, checklists) cuando se escale el estilo `os.css` a las ~19
  páginas restantes.

## Rutinas (home del dashboard) — decisiones tomadas durante la migración

- **No se replicó la vista original tal cual, a propósito** — `os.html`
  combinaba el home con una rutina matutina muy personalizada y
  hardcodeada: bloque "20/20/20" con 3 hábitos por ID fijo (`a35`/`a02`/
  `a14`), ~7 secciones colapsables por momento del día (Despertar, Limpieza,
  Secundarias mañana, Inicio del día, Trabajo, Rutina nocturna, Secundarios
  noche), un sistema de "modo emergencia" (normal/estándar/mínimo/enfermo/
  especial), permisos por completar el 20/20/20, y widgets de cumpleaños
  próximos. Todo esto ya se había descartado deliberadamente al migrar
  Hábitos (ver esa sección: "~30 comportamientos hardcodeados por ID de
  hábito específico... fuera de alcance"). Replicarlo aquí habría
  contradicho esa decisión ya tomada.
- **Se construyó un resumen real en su lugar**: saludo + fecha, stats de
  pendientes/completadas, alerta de tareas vencidas + próxima cita (si
  hay), "Tareas de hoy" (`tasks` con `dueDate=hoy`) y "Hábitos de hoy"
  (`activities` frecuencia diaria + `activityLogs` de hoy) — sobre tablas
  reales ya migradas, no sobre datos hardcodeados.
- **Los toggles reutilizan las acciones de Actividades y Hábitos tal
  cual** (`toggleTaskStatus`, `toggleLogToday`) — mismo criterio de
  siempre (Trabajo reutilizando `createTask` de Actividades, Planner
  reutilizando `toggleChecklist` de Guiones): un solo lugar de verdad por
  dominio, Rutinas no tiene su propia copia.
- **`daily_focus` (listType='hoy'/'extra') no se usó** — está en el schema
  desde antes (reservado para cuando se migre el planeador de "mañana" de
  Rutina nocturna) pero nada la escribe todavía; usarla habría mostrado
  una lista vacía siempre. "Tareas de hoy" usa `tasks.dueDate` directo,
  que sí tiene datos reales.
- **Verificado en caliente con datos reales de la cuenta real** (no un
  usuario de prueba descartable esta vez): sembré 3 tareas, 2 hábitos
  diarios, 1 cita, confirmé que stats/alertas/listas muestran los valores
  correctos, hice clic en un checkbox real vía HTTP y confirmé que el
  conteo pendientes/completadas cambió (2/2 → 1/3) — no fue solo una
  verificación visual. Limpié todos los datos sembrados al terminar; la
  cuenta real queda como estaba (vacía).

## Sistema de diseño — hay DOS sistemas reales, no uno (corrección importante)

- **Primer intento equivocado**: al empezar a pulir el diseño visual, tomé
  `colors_and_type.css` + `preview/*.html` como la fuente de verdad (ya
  estaban portados 1:1 a `tailwind.config.ts`/`globals.css` desde antes de
  esta sesión). Apliqué ese sistema — morado/dorado saturado, Inter, glow al
  hover, blobs decorativos — a layout, login, Clientes y Recursos.
- **El usuario comparó contra el original real (os.html) y no calzaba**:
  `colors_and_type.css` es el sistema del **sitio de marketing público**
  (`frontend/app/globals.css` según su propio comentario de origen), no el
  del dashboard operativo. El dashboard real usa **`os.css`**, un sistema
  distinto: fuente Outfit (no Inter), bordes grises planos `#1e1e1e` (no
  morado translúcido), dorado apagado `#C4A35A` (no `#d4af37`), nav activo
  con texto dorado + borde-izquierdo 2px dorado + fondo `#161616` plano (no
  pastilla morada), cards sin glow ni barra de gradiente ni lift al hover,
  header de página con subtítulo + botones de acción reales a la derecha
  (no un `<details>` colapsado), logo de sidebar en texto dorado sólido sin
  ícono (el ojo arcano es solo del sitio de marketing).
- **Verificación**: levanté `os.html` con un servidor estático local y le
  tomé captura real con Chrome headless, bypasseando el gate de auth
  (`document.getElementById('auth-screen').style.display='none'` +
  `navTo('clientes')` — el login real depende de una sesión de Supabase que
  ya no existe) solo para comparar CSS/layout, sin datos reales. Comparé
  pixel por pixel contra la migración y leí `os.css` completo para sacar
  los valores exactos en vez de estimarlos.
- **Decisión del usuario, confirmada explícitamente**: apuntar a `os.css`
  tal cual — "es una herramienta operativa, no algo para mostrarle a
  clientes". `colors_and_type.css`/`preview/` quedan como referencia para
  si algún día se retoma el sitio de marketing público, no para el
  dashboard.
- **Reconstrucción**: se redefinieron los VALORES de los tokens ya usados
  en ~20 páginas (`bg-bg-card`, `border-border`, `text-gold`,
  `text-text-muted/dim`, `bg-gradient-cta`, `shadow-glow-purple`,
  `font-display`) en vez de tocar cada archivo — mismo nombre de clase,
  significado corregido. Dos matices notados al mapear:
  - `text-muted`/`text-dim`: os.css nombra sus dos grises al revés de lo
    intuitivo (`--text-dim` #8A8070 es MÁS visible que `--text-muted`
    #4A4440). Se mapeó por **peso visual real** en el código ya escrito,
    no por coincidencia de nombre — si no, se habría invertido la
    jerarquía de todo el texto secundario de la app sin que nada fallara
    en el build.
  - `bg-gradient-cta`/`shadow-glow-purple` se redefinieron como
    gradiente/sombra "planos" (mismo color repetido, sombra `none`) en vez
    de eliminarse — evita que las ~20 páginas que ya los usan queden con
    botones sin fondo.
  - El morado sí es real en el sistema, pero acotado: `--purple: #9b72f0`
    es el color de botón primario/foco/modal (`.btn-save`, `.field input`
    en foco, `.modal`), no un acento decorativo — el login (`.auth-card`)
    es el único lugar fuera de botones donde borde y foco son morados.
- **Aplicado y re-verificado en caliente** (Chrome headless real, con y sin
  datos, incluyendo `:hover`) en: layout del dashboard (sidebar 220px,
  grupos colapsables con flecha + línea, nav activo dorado), login
  (`.auth-card` exacto), Clientes, Recursos. Falta aplicar a las ~19
  secciones restantes con el mismo patrón ya validado.

## Dinero → Cobros — decisiones tomadas durante la migración (cierra el dashboard completo)

- **Este sí es el dominio de agencia (SB_I), a diferencia de CRM y
  Planner** — leído directo en `os.js`: `loadClients()`/`saveClient()`/
  `loadPayments()`/`savePayment()` (la sección Cobros de Dinero) usan
  `SB_I.from('clients')`/`SB_I.from('payments')`, el proyecto Supabase de
  agencia, no `SB_P`. Es la primera pieza de toda la migración que
  realmente pertenece a ese dominio — CRM y Planner, pese a lo que sugería
  el nombre, resultaron ser `SB_P` (ver esas dos secciones más abajo). Se
  crearon `crm_clients`/`crm_payments` (`lib/db/schema/agencia.ts`), los
  nombres reservados desde el inicio de la migración en "Dominios de datos
  con nombres duplicados" — ahora sí tienen dueño real.
- **No es lo mismo que la sección Clientes** (`clients`/`payments`/
  `projects`/`invoices`, dominio personal/freelance) — son dos CRMs
  distintos del original con datos distintos (clientes reales de la
  agencia IArcanIA vs. clientes personales/freelance de Miguel), ahora en
  tablas separadas con nombres separados, sin cruzarse.
- **El original solo tenía insertar + leer** (`saveClient`/`savePayment`),
  sin editar ni eliminar ni cambiar estado — se agregó
  `updateAgencyClientStatus`/`deleteAgencyClient`/`markAgencyPaymentPaid`/
  `deleteAgencyPayment`, mismo criterio de siempre.
- **Vive en `/dashboard/dinero/cobros`**, restaurando la posición original
  del tab (Cuentas/Facturas/Gastos/**Cobros**/Metas/Escanear) que se había
  sacado del nav al migrar Dinero por depender de Clientes/CRM.
- **Verificado en caliente end-to-end vía HTTP real**: crear cliente de
  agencia → registrar cobro pendiente (aparece el resumen "$X por
  cobrar") → marcar pagado (el resumen desaparece, ya no hay pendientes)
  → eliminar cobro → eliminar cliente → estado limpio. Con esto se
  completan las 5 secciones de Negocio pendientes (Workspace, CRM,
  Planner, Platform→Recursos, Cobros) — todo el dashboard migrado a
  Next.js/Drizzle/Postgres queda funcionalmente completo.

## Platform — decisión tomada, no migrado como página propia

- **`platform.html` no es una herramienta real** — a diferencia de CRM y
  Planner (mismo hallazgo repetido dos veces con esas dos), `platform.html`
  no toca Supabase para nada (cero `SB_P`/`SB_I`/`createClient` en todo el
  archivo). Es un mockup de un producto "Platform" multi-tenant para
  pitchear a clientes potenciales: landing page de marketing
  (`PageLanding`), login falso con 3 usuarios hardcodeados en texto plano
  (`admin@iarcania.co/admin123`, etc.), y una biblioteca de recursos con
  datos de ejemplo (`SEED_RESOURCES`) que vive solo en `useState` — se
  reinicia en cada carga de página, no hay nada real que preservar.
- **Decisión del usuario, confirmada explícitamente**: no se migra como
  página aparte (ni la landing, ni el login demo, ni un sistema
  multi-tenant — eso sería un proyecto propio con su propia arquitectura
  de auth si algún día se retoma). Se fusionó solo lo rescatable: sus 3
  tipos de recurso (`json`, `video`, `procedimiento`, que no existían en
  Recursos) se agregaron al CHECK constraint y al mapa de tipos de
  `/dashboard/recursos` (que ya migrado tenía `curso/sop/prompt/workflow/
  plantilla/entregable` + control de visibilidad por rol) — sin duplicar
  una segunda biblioteca de recursos con su propia infraestructura.
- **Nav item y stub `/dashboard/platform` eliminados** — no se dejó un
  placeholder "pendiente de migrar" permanente para algo que no se va a
  construir.
- **Verificado en caliente**: los 3 tipos nuevos aparecen en el selector
  de Recursos y un recurso `tipo='json'` se crea sin violar el CHECK
  constraint real de Postgres. `/dashboard/platform` devuelve 404.

## Planner — decisiones tomadas durante la migración

- **Mismo hallazgo que CRM, pero más profundo**: `planner.html` no es un
  dominio separado — conecta al mismo `SB_P` y lee/escribe la misma tabla
  `scripts` que ya migré en Guiones (`itemToRow`/`rowToItem` en el
  original mapean directo a `id/title/canal/status/hook/body/cta`, los
  mismos nombres de columna). El "guion" de 4 bloques que Planner también
  maneja es el mismo que documenté al migrar Guiones (colapsa a
  hook/body/cta). Se extendió `scripts` (formato, plataformaOrigen,
  horaGrab, horaPub) en vez de crear una tabla paralela — mismo criterio
  que projects/income en CRM.
- **Bug real del original que no se replicó**: Planner empaquetaba
  `fechaGrab/horaGrab/horaPub/formato/plataformaOrigen/steps/derivados/guion`
  como `JSON.stringify(...)` dentro de `scripts.notes` — la MISMA columna
  que Guiones usa como texto plano de notas de producción. Un guión editado
  desde una de las dos apps corrompía lo que la otra esperaba ahí. Aquí
  `notes` sigue siendo texto plano (Guiones), y todo lo demás son columnas
  tipadas propias o su propia tabla (`script_derivados`) — no hay JSON
  embebido en columnas de texto en ningún lado de esta migración.
- **`createScript`/`updateScript`/`deleteScript`/`toggleChecklist` se
  reutilizan de Guiones tal cual** (import directo, mismo patrón que
  Trabajo reutilizando `createTask` de Actividades) — Planner no tiene su
  propia copia de estas acciones. Se agregó `updatePlannerFields` como
  acción **separada** para formato/plataformaOrigen/fechaGrab/horaGrab/
  horaPub — a propósito no se fusionó con `updateScript`: el formulario de
  Guiones no envía estos campos, así que si compartieran una acción cada
  guardado desde Guiones los pisaría a vacío. Verificado en caliente que
  ambos paths (crear desde Guiones sin estos campos, crear desde Planner
  con ellos) funcionan sin pisarse.
- **Checklist de producción unificado con Guiones, no duplicado** — el
  original tenía DOS sistemas de pasos de producción distintos sobre la
  misma fila: el `checklist` de Guiones (guion/imagenes/grabado/editado/
  thumbnail/publicado) y los `steps` de Planner (Guión/Grabación/Edición/
  Thumbnail/Programar/Publicar), cada uno con su propio estado/avance
  automático — un desync más del mismo tipo que Citas→Agenda. Aquí la
  pestaña Producción de Planner llama al mismo `toggleChecklist` de
  Guiones sobre las 5 keys compatibles (guion/grabado/editado/thumbnail/
  publicado) — un solo checklist real. **"Programar" no se migró como
  paso** — ya está representado por si `fechaGrabacion`/`horaPub` tienen
  valor, no hace falta un booleano aparte.
- **`status` de Guiones es el único real** — Planner también tenía su
  propio vocabulario de estado (idea/grabando/editando/publicado, 4
  valores) incompatible con el CHECK constraint real de `scripts.status`
  (5 valores: borrador/en_progreso/listo_grabar/grabado/publicado). No se
  intentó replicar ese vocabulario aparte — la UI de Planner muestra el
  status real de Guiones.
- **`script_derivados` es tabla propia, no JSON embebido** — igual
  criterio que Libros (capítulos/personajes/escenarios/notas como filas).
- **Sección "Canal" del original no se migró** — `activePlatforms` nunca
  se persistía en Supabase en el original (solo `useState` en memoria, se
  reseteaba a los 3 valores por defecto en cada carga de página) — no
  había nada real que migrar, era un toggle puramente decorativo.
- **Editar guión (hook/desarrollo/cierre) no se duplicó en Planner** — la
  tarjeta de contenido enlaza a `/dashboard/guiones` para eso, mismo
  criterio que la pestaña Clientes de CRM (un solo lugar por dominio de
  edición de contenido largo).
- **Verificado en caliente end-to-end vía HTTP real, incluyendo la
  interacción entre las dos secciones**: crear desde Planner con
  formato/plataforma/fecha → crear desde Guiones sin esos campos
  (confirmando que no se pisan) → editar campos de Planner → crear
  derivado → cambiar su estado → marcar un paso del checklist desde
  Producción y confirmar que el `status` avanza igual que en Guiones
  (mismo `toggleChecklist`) → vista Semanal muestra el guión bajo el día
  correcto (verificado con la fecha real del sistema, 2026-08-25 =
  martes, cayendo correctamente bajo "Mar" en la semana que empieza el
  lunes 24) → limpieza completa contra Postgres real.

## CRM — decisiones tomadas durante la migración

- **Corrección importante sobre una nota anterior**: al migrar Clientes se
  asumió que `crm.html`/`js/crm.js` era el CRM de *agencia* (proyecto
  Supabase `SB_I`) y se reservaron los nombres `crm_clients`/`crm_payments`
  para ese dominio (ver "Dominios de datos con nombres duplicados"). Leyendo
  el código completo de `js/crm.js` para esta migración: **conecta a
  `SB_P` (personal), el mismo proyecto que Clientes/Dinero**, y reutiliza
  las mismas tablas `clients`/`projects`/`income`. No existe tal separación
  — `crm_clients`/`crm_payments` nunca llegaron a crearse como tablas reales
  en ningún lado. Se corrigió el comentario en `lib/db/schema/clientes.ts`.
- **`projects` extendido, no duplicado**: Pipeline necesita columnas que el
  `projects` migrado con Clientes no tenía (`stage`, `value`, `serviceType`,
  `anticipoPct`, `anticipoPaid`, `closedAt`) — se agregaron como columnas
  nuevas con default, sin tocar las filas ni el flujo ya migrado de
  Clientes. `status` (activo/completado, ciclo de vida en Clientes) y
  `stage` (embudo de ventas: contacted→demo→proposal→negotiation→won/lost,
  Pipeline) son ejes independientes sobre la misma fila — marcar un deal
  "ganado" no cambia `status`, completar un proyecto no mueve el `stage`.
- **`projects.clientId` pasó a nullable** — Pipeline permite crear un deal
  sin cliente todavía ("Sin cliente" en el original), Clientes
  (`createProject`) siempre provee uno igual así que no se ve afectado.
- **`income` extendido con `clientId`/`projectId`/`distributionApplied`** —
  nullable/default false, el flujo normal de Dinero ("+ Ingreso" en Gastos)
  no los toca. Se usan solo cuando el ingreso viene de Presupuesto o de un
  pago de Pipeline.
- **Presupuesto migrado completo, con una simplificación**: el original
  mostraba una vista previa de reparto antes de confirmar (paso intermedio
  client-side). Aquí se aplica directo al guardar — servidor-first, sin
  estado de preview — y el resultado se ve de inmediato en la tabla de
  categorías tras el submit. **Verificado en caliente**: presupuesto con 2
  categorías (prioridad 1 y 2), ingreso que cubre la primera completa y
  parcialmente la segunda — el reparto por prioridad quedó exacto contra
  Postgres real.
- **Sin "eliminar presupuesto"** — se agregó `deactivateBudget` en su lugar
  (marca `isActive=false`) para no perder el historial de
  `budget_distributions` ya repartido contra esa categoría.
- **Deudas**: el original no tenía ningún formulario de alta/pago visible
  en `js/crm.js` (probablemente se cargaban a mano en Supabase) — se
  agregaron `createDebt`/`registerDebtPayment`/`deleteDebt`, mismo criterio
  de "siempre dar una forma de gestionarlo" usado en todo el resto de la
  migración. Al registrar un abono que salda el total, la deuda pasa a
  `status='paid'` y se mueve a una sección colapsable "N deudas saldadas"
  (con opción de eliminar) en vez de desaparecer sin dejar rastro.
- **Pestaña Clientes no se duplicó** — Clientes ya tiene su propia sección
  con CRUD completo (`/dashboard/clientes`); aquí solo un resumen (conteo
  por estado) + link, para no mantener dos UIs sobre el mismo dominio.
- **Verificado en caliente end-to-end vía HTTP real**: Presupuesto (crear 2
  categorías → registrar ingreso con reparto automático → desactivar una
  categoría), Pipeline (crear deal sin cliente → mover de etapa → registrar
  pago marcando "ganado", confirmando `anticipoPct` calculado correctamente
  desde el monto real pagado, `anticipoPaid`/`closedAt` seteados, e ingreso
  vinculado al `projectId`), Deudas (crear → abono parcial → abono que
  salda → aparece en saldadas → eliminar). Todo contra Postgres real,
  terminando en estado limpio.

## Escuela (admin) — decisiones tomadas durante la migración

- **La creación de estudiantes NO vive aquí** — en el original, `students`
  se llena desde el registro público (`escuela.html`, pendiente de
  consolidar). Esta vista admin (`courses`/`lessons`/`students`) solo
  gestiona cursos/clases y cambia el tier de estudiantes ya existentes,
  igual que el original — no se inventó un formulario de alta de
  estudiante que no existía.
- **Segundo caso del mismo bug `onChange` en Server Component** (ya visto
  en Hogar) — el select de "cambiar tier" también lo tenía; mismo fix
  (botón explícito en vez de auto-submit).
- **Verificado el mapeo especial `founder`**: la opción visual "Fundador"
  del select no es un valor real de `tier` — se traduce a `tier='pro'` +
  `is_founder=true`, confirmado en caliente (conteos de tier se
  recalculan correctamente tras el cambio).

## Clientes — decisiones tomadas durante la migración

- **El original era de solo lectura, con un bug real**: `loadClientesDashboard()`
  leía de `SB_P.clients` (personal), pero la única función de guardado que
  existía (`saveClient()`) escribía a `SB_I.clients` (agencia) — un cliente
  creado ahí nunca aparecía en este dashboard. Se construyó CRUD completo
  real sobre el dominio personal/freelance (`clients`, `projects`,
  `payments`, `invoices` — nombres ya reservados para este dominio desde el
  inicio de la migración, ver nota de "Dominios de datos con nombres
  duplicados" más abajo) en vez de replicar el dashboard roto.
- **Verificado en caliente con datos multi-entidad reales**: resumen
  mensual (cobrado/pendiente) recalculando correctamente al marcar pagos e
  invoices como pagados, con dos clientes y montos cruzados entre pagos e
  invoices para confirmar que cada total se calcula de la tabla correcta.

## Recursos — decisiones tomadas durante la migración (abre Negocio)

- **Biblioteca compartida, no datos privados por usuario** — igual que el
  original (`loadRecursos()` nunca filtraba por `user_id`), la consulta trae
  TODOS los recursos sin importar quién los creó. `userId` solo se usa para
  permisos de edición, no para visibilidad.
- **Sistema de roles simplificado**: el original tenía roles
  admin/employee/family/cliente/estudiante para permisos reales de edición
  (`canEdit || (employee && owner)`) — como esos roles no existen como
  cuentas reales todavía (solo `users.role` admin/usuario), edición se
  simplificó a "admin o dueño del recurso". `visible_para` se conserva como
  metadata/filtro, no como control de acceso.
- **Contenido sensible (`recursos_sensibles`) solo visible/editable por
  admin** — verificado en caliente con 2 usuarios reales (uno admin, uno
  no): el no-admin nunca recibe el contenido sensible en el HTML (ni
  siquiera en el payload), confirmando que no hay fuga de datos entre
  roles.

## Libros — decisiones tomadas durante la migración

- **Cuatro sub-entidades por libro** (`book_chapters`, `book_characters`,
  `book_scenarios`, `book_notes`), todas con `bookId` + `userId` propios y
  ownership verificado en cada acción vía `requireBookOwnership` — igual
  criterio que el resto de la migración (nunca confiar solo en el `id` de
  la sub-fila, siempre cruzar contra el libro dueño).
- **Personajes sin edición, solo alta/baja** — a diferencia de capítulos,
  escenarios y notas (que sí tienen `update*`), `bookCharacters` solo tiene
  `createCharacter`/`deleteCharacter`, igual que el resto de acciones que
  no tenían edición en el original; no se agregó `updateCharacter` porque
  no había campo editable de sobra (nombre/rol/descripción se recrean en
  vez de corregirse).
- **Verificado en caliente end-to-end vía HTTP real** (no solo lectura de
  código): crear libro → crear capítulo/personaje/escenario/nota → editar
  notas de capítulo, descripción/notas de escenario, y título/contenido de
  nota → eliminar cada sub-entidad → eliminar el libro. Confirmado contra
  Postgres real en cada paso, incluyendo el estado final limpio
  ("Sin libros todavía").

## Guiones — decisiones tomadas durante la migración (cierra Negocio)

- **Reemplaza el editor original en 3 bloques fijos** (hook/body/cta) en
  vez de bloques dinámicos — ver comentario en `lib/db/schema/guiones.ts`:
  el original modelaba "4 bloques" solo en memoria del cliente, pero al
  guardar siempre colapsaba a esas 3 columnas; se persiste directo así,
  sin el paso intermedio.
- **Flujo de generación con IA migrado a `/api/scripts/ai`, `/copy` y
  `/presentacion`** (reemplazan `/api/generate-script`,
  `/api/generar-copy`, `/api/generar-presentacion` del original) — pendiente
  del módulo Estudio/Director, que sigue pospuesto (ver sección aparte).
- **`status` avanza automáticamente al marcar ciertos ítems del checklist**
  (`guion`→en_progreso, `grabado`→grabado, `publicado`→publicado en
  `toggleChecklist`), pero solo hacia adelante (`CHECKLIST_ORDER`) — nunca
  retrocede el estado si ya estaba más avanzado. Replica el comportamiento
  del original.
- **No se pudo verificar el round-trip real de generación con IA** —
  `ANTHROPIC_API_KEY` vacía en `.env.local`, mismo bloqueo ya documentado en
  Dinero/Escanear. Sí se verificó que `/api/scripts/ai` responde 401 sin
  sesión y falla de forma controlada (500 con mensaje claro, sin tumbar el
  servidor) cuando falta la key — no queda como caja negra sin probar.
- **Verificado en caliente end-to-end vía HTTP real** (crear guión manual →
  editar título/estado/hook/body/cta/notas → marcar ítems del checklist,
  confirmando que el JSON `checklist` persiste correctamente → guardar
  publicación (video_url/plataformas/copy de YouTube e Instagram) →
  eliminar) contra Postgres real, terminando en estado limpio
  ("Sin guiones todavía").
- **Cierra el bloque Negocio** (Recursos, Clientes, Libros, Escuela,
  Guiones) — las 5 secciones tienen schema + acciones + página, typecheck
  limpio (`tsc --noEmit`), y las 5 fueron probadas en caliente contra datos
  reales antes de darlas por cerradas.

## Workspace — decisiones tomadas durante la migración

- **Página 100% estática, sin schema ni acciones** — confirmado en el
  original (`os.html`, sección `#section-workspace`): es literalmente una
  lista fija de links externos (n8n, Supabase ×2, Vercel, GitHub ×2,
  EasyPanel, YouTube, Instagram, YouTube Studio, Canva) agrupada en
  "Técnico" y "Contenido", sin ningún dato en Supabase detrás. Se copiaron
  los mismos links tal cual, sin agregar ni quitar ninguno.
- **Verificado en caliente**: página renderiza 200 con sesión real y
  todos los links del original presentes.

## Zona horaria — hallazgo sistémico y retrofit (afecta a casi toda la app)

**Qué pasó:** todas las páginas que necesitaban "la fecha de hoy" usaban
`new Date().toISOString().slice(0,10)` o construían `Date` locales
(`new Date(now.getFullYear(), now.getMonth(), ...)`, `.getDate()` sobre un
string "YYYY-MM-DD", etc.). Todo eso es sensible a la timezone del *proceso
Node*, no a la del usuario (Bogotá). El dev server corre en `America/Bogota`
así que nunca falló en las pruebas — pero un contenedor Docker por defecto
suele arrancar en UTC, y cerca de la medianoche (Bogotá va 5h detrás de UTC,
entre las 7pm y medianoche hora Bogotá el reloj UTC ya marca el día
siguiente) esto habría calculado "hoy" mal en silencio, en casi cada
sección con fecha.

**Fix:** `lib/date/bogota.ts` — `todayISO()`, `nowHHMM()`, `addDaysISO()`,
`currentMonthRangeISO()`, todos con timezone Bogotá explícita (vía
`Intl`/offset fijo `-05:00`, Colombia no tiene horario de verano) — correctos
sin importar la timezone del proceso. Se hizo retrofit en **13 archivos** ya
construidos: Cuerpo, Nutrición, Trabajo (2), Agenda, Dinero (Facturas,
Gastos, Cuentas, Escanear ×2), Hogar (2), Actividades, Eventos, Brújula,
Personas, y `lib/habitos/streak.ts`.

**Verificado con un instante real simulado** (`2026-08-26T02:30:00Z` con
`TZ=UTC`, que corresponde a `2026-08-25T21:30:00-05:00` en Bogotá): el
helper corregido devuelve `2026-08-25` (correcto), el patrón viejo devolvía
`2026-08-26` (un día adelantado) — reproduce exactamente la falla que se
habría visto en producción dockerizada. También se verificaron
`addDaysISO`/`currentMonthRangeISO` en casos límite (cruce de mes, febrero
no bisiesto).

**Para nuevas secciones**: usar siempre `lib/date/bogota.ts` para "hoy",
sumas/restas de días, y rangos de mes — nunca construir `Date` a mano para
lógica de negocio basada en el calendario de Bogotá.

## Hábitos — decisiones tomadas durante la migración (cierra Vida personal)

- **Núcleo limpio, confirmado explícitamente por el usuario** — se migró
  `activities` + `activity_logs` con CRUD completo (Hábitos/Gestión/Rachas)
  y racha real calculada correctamente. **Deliberadamente fuera de
  alcance** (documentado, no descuidado):
  - `habit_strikes` (sistema de mínimos/penalización) — el propio original
    lo dejó sin terminar (comentario literal: *"Aquí iría el reset de racha
    cuando esté implementado"*, nunca escrito).
  - Modo crisis, el compuesto "20/20/20", y los ~30 comportamientos
    hardcodeados por ID de hábito específico (skincare, limpieza, rutina
    nocturna, despertar, cierre de día, etc.) — viven enteramente en arrays
    de IDs fijos en el JS original, no en el modelo de datos.
  - Las columnas fantasma del original (`color`, `multi`, `min_value`,
    `target_value`, `penalty_days`, `penalty_pct`) — el propio formulario de
    creación/edición del original nunca las escribía.
- **Racha real, a diferencia del original**: el original solo mostraba
  "✓ hoy"/"✓ esta semana" en la tarjeta resumen (sin contar días
  consecutivos) y calculaba la racha real únicamente al abrir el detalle de
  un hábito. Aquí `computeDailyStreak()` (`lib/habitos/streak.ts`) calcula
  la racha real siempre, verificada con un caso de hueco intencional (una
  racha de 4 días + un hábito con hueco que correctamente corta a 1 día en
  vez de sumar el total de logs).
- **`category` es texto libre**, no las ~18 categorías fijas del original —
  como se descartó toda la lógica especial por categoría (crisis, 20/20/20,
  IDs hardcodeados), no tenía sentido mantener un enum cerrado atado a
  comportamiento que ya no existe.

## Reloj — decisiones tomadas durante la migración

- **100% cliente, sin schema ni Server Actions** — cronómetro/temporizador/
  contador son estado efímero por diseño (el original tampoco los
  persistía). Las alarmas siguen en `localStorage` (`os_alarmas`), no en
  Postgres — decisión consciente, no un descuido: una alarma solo puede
  sonar mientras esta pestaña del navegador sigue abierta (no hay
  notificaciones push), así que sincronizarlas entre dispositivos vía DB no
  agregaría funcionalidad real sin construir infraestructura de push
  notifications, que está fuera de alcance.

## Hogar — decisiones tomadas durante la migración

- **`chore_types` gestionable por el usuario** en vez de los 7 quehaceres
  hardcodeados del original (`CHORES_DEF`) — mismo criterio que
  accounts/exercises/bills. Se auto-siembran los mismos 7 por defecto en la
  primera carga (igual patrón que las áreas de Brújula).
- **`doneBy` es texto libre**, no un FK a un segundo usuario real —
  confirmado explícitamente por el usuario, mismo criterio que quedó
  pendiente para `assigned_to` en tasks: sin modelo multiusuario real
  todavía no vale la pena forzar un FK que no se puede probar en caliente
  con una segunda persona de verdad.
- **Separé la tabla `chores` original en `chore_types` (definición) +
  `chore_logs` (cada ocurrencia o nota)** — el original mezclaba ambas
  cosas en una sola tabla donde `name` era el id del quehacer hardcodeado,
  no un nombre real.

## Personas — decisiones tomadas durante la migración (abre Vida personal)

- **Tabla `birthdays` renombrada a `important_dates`** — el original la
  usaba para mucho más que cumpleaños (pagos, aniversarios, eventos). Se
  quitó `relationship_type`, columna duplicada de `type` en el original.
- **Cascada real en vez de borrado manual en dos pasos**: `important_dates.person_id`
  tiene `ON DELETE CASCADE` hacia `people.id` — borrar una persona borra su
  cumpleaños sincronizado automáticamente (el original lo hacía a mano en
  `deletePersona`, sin transacción).
- **No se migró el widget de alertas del dashboard home** (`bd-alert`/
  `bd-pills`, fechas urgentes de los próximos 30 días) ni
  `crearTareaDesdefecha` (crear tarea rápida desde una fecha importante) —
  son widgets del home (Rutinas), no de la página Personas en sí.

## Citas — decisiones tomadas durante la migración (cierra Productividad)

- **⚠️ Offset fijo `-05:00` (Bogotá) al parsear `datetime-local`, no
  `new Date(string)` a secas.** `<input type="datetime-local">` entrega un
  string sin timezone ("2026-08-25T14:30"); parsearlo con `new Date(...)` en
  el servidor lo interpreta en la timezone del *proceso Node*, no la del
  usuario. Hoy el servidor de desarrollo corre en `America/Bogota` así que
  ambas coinciden — pero si se dockeriza con una imagen que por defecto usa
  UTC (muy común), sin este fix las citas se guardarían 5 horas corridas sin
  ningún error visible. Colombia no tiene horario de verano, así que el
  offset fijo es seguro. Ver `slotTimeFrom`/`BOGOTA_OFFSET` en
  `app/dashboard/citas/actions.ts` — replicar el mismo patrón si se agrega
  otro input de fecha/hora en el futuro.
- **Cita → Agenda: sincronización real vía DB, no la del original.** El
  original "sincronizaba" citas a Agenda solo en `localStorage`, nunca en
  Supabase — un side-channel que ni el propio `agenda_items` real leía salvo
  por una migración única. Aquí `createAppointment` inserta un
  `agenda_items` real (`item_type='cita'`) en la misma transacción, y
  completar/cancelar/eliminar la cita borra ese bloque — es una mejora
  deliberada sobre el original, no una réplica.
- **Sin bloques de viaje ida/vuelta en Agenda.** `travel_before_minutes`/
  `travel_after_minutes` se guardan en la cita pero no generan bloques
  separados en `agenda_items` (el original sí lo hacía). Son datos
  informativos por ahora.
- **Sin detección de conflictos de horario.** El modal de "conflicto de
  cita" (mover/eliminar slot ocupado) del original no se migró — coherente
  con la versión simplificada de Agenda (sin drag-and-drop) que ya
  aprobaste. Dos citas o bloques pueden solaparse sin aviso.
- **`people_ids` no existe todavía** — el original vinculaba una cita a
  personas (`allPeople`/Personas, no migrado). Se agrega cuando se migre esa
  sección.

## Agenda — decisiones tomadas durante la migración

- **Versión simplificada, confirmada explícitamente por el usuario.** El
  original tenía una grilla de horario con drag-and-drop entre slots,
  selección múltiple y menú contextual (click derecho) — todo eso NO se
  migró. Lo que hay: lista cronológica de bloques del día (solo los
  ocupados, no las 144 casillas de 10 min vacías) con formularios para
  crear/editar (incluye cambiar la hora — cubre "mover" sin arrastrar) y
  eliminar. Retomar drag-and-drop es una mejora de UI futura, no bloqueante.
- **`agenda_items.item_type` sin CHECK constraint** — a propósito, es un
  campo extensible: hoy solo `'task'` (vincula a `tasks.id`) y `'nota'`
  (texto libre), pero sumará `'cita'`/`'habito'` cuando se migren esas
  secciones, sin necesitar tocar el constraint.
- **`renderAgendaHoy` (vista alterna "Hoy" agregando hábitos+tareas+citas
  en una sola lista) no se migró** — depende de `allActivities` (Hábitos,
  no migrado) y `allCitas` (Citas, no migrado). Retomar cuando esas dos
  secciones existan.
- **La sincronización automática Citas→Agenda** (`syncCitaToAgenda`,
  bloques de "viaje ida/vuelta") tampoco se migró — depende de Citas.

## Eventos — decisiones tomadas durante la migración

- **Agregué `deleteEventType`/`deleteOccurrence`**, que no existían en el
  original (solo tenía crear/editar) — mismo criterio de siempre: si es
  barato de agregar y evita datos huérfanos sin forma de corregirlos, se
  agrega.
- **Pendiente cuando se migre Citas**: `event_occurrences` es la tabla de
  "veces registradas manualmente"; el original también contaba citas
  vinculadas (`appointments.event_type_id`) como otra forma de "vez" del
  mismo tipo de evento (ej. "Restaurante nuevo" contando tanto ocurrencias
  manuales como citas de tipo restaurante). Cuando se migre Citas, sumar ese
  conteo y esa sección "Citas vinculadas" a la tarjeta de tipo de evento.
- **No se migró el colapso de categorías por `localStorage`** — las 4
  categorías (Cultural/Familia/Amigos/Visita) se muestran siempre expandidas
  vía `<details open>`; cada tipo de evento sigue siendo colapsable
  individualmente.

## Brújula — decisiones tomadas durante la migración

- **Árbol siempre con `<details>` nativo, sin estado de cliente.** El
  original guardaba qué nodos estaban expandidos en un `Set` de JS en
  memoria (se perdía al recargar). Aquí cada área/proyecto/sub-proyecto es
  un `<details>` HTML — expandir/colapsar funciona sin JavaScript ni
  componente cliente, a costa de no recordar el estado entre cargas de
  página (tampoco lo hacía el original entre sesiones).
- **No repliqué el bug de `category: 'iarcania'` hardcodeado** en
  `_guardarTareaProyecto()` del original (toda tarea creada desde un
  proyecto de Brújula quedaba taggeada "iarcania" sin importar el área real).
  Las tareas creadas desde Brújula aquí no llevan categoría — se puede
  asignar luego desde Actividades si hace falta.
- **No se migró el modal de "filosofía" con quick-add de tarea
  hoy/mañana** (`openFilosofiaModal`, `mf-tarea-input` etc.) — es UI
  redundante sobre los mismos datos que ya cubre el árbol principal
  (crear tarea en un proyecto + el widget "Mañana"). El enfoque/filosofía
  del área sí se muestra, solo no en un modal aparte.
- **Semilla de las 6 áreas personales** (`_seedBrujulaAreas`) se replica tal
  cual — es contenido real del usuario (IArcanIA, Void Stoic, Memoria
  Vintage, Luna Angelical, Familia & Amigos), no boilerplate genérico.

## Productividad — decisiones tomadas durante la migración

- **`tasks` no tiene `assigned_to`/`created_by`** (el original sí — permitía
  asignar una tarea al otro usuario de la pareja). Decisión explícita del
  usuario: mantener `tasks.userId` como dueño exclusivo por ahora; agregar
  asignación multiusuario más adelante cuando el caso de uso sea real y se
  pueda probar en caliente con ambas personas logueadas. Si se retoma, es un
  cambio de modelo que toca el scoping de Trabajo, Actividades e Ideas
  (`createTaskFromIdea`), no solo agregar una columna.
- **`tasks.color` no existe** — en el original se guardaba redundante
  (derivado de `category` vía el mapa `CATS`). Aquí se deriva en la UI desde
  `lib/constants/cats.ts` en vez de duplicarlo en la base.
- **`allActivities`/tabla `activities`** en el original es el catálogo de
  hábitos/rutinas (skincare, limpieza, rutina nocturna, despertar, vicios,
  trabajo profundo...), usado transversalmente por Rutinas y Hábitos — **no**
  tiene relación con la sección "Actividades" del nav, que en realidad es un
  visor/gestor de `tasks` con filtros. No confundir al migrar Hábitos.
- **CRUD completo de tasks vive en `app/dashboard/actividades/actions.ts`**
  (Actividades es la vista de gestión completa); Trabajo importa `createTask`
  y `toggleTaskStatus` desde ahí en vez de duplicarlos — evitar reintroducir
  una copia en `trabajo/actions.ts`.

## Dinero — decisiones tomadas durante la migración

- **"Cobros" no es parte de Dinero.** En el original, ese tab usaba
  `SB_I.payments` (cobros a clientes de la agencia), no ingreso personal. Se
  sacó del nav de Dinero; se retoma cuando se migre Clientes/CRM. El ingreso
  personal real vive en la tabla `income`, creada desde el botón "+ Ingreso"
  dentro de Gastos — igual que en el original.
- **`accounts` es gestionable por el usuario**, no las 3 cuentas hardcodeadas
  (Bolsillo/Nequi/Bancolombia) del original — mismo criterio de "siempre dar
  un formulario de alta" usado en el resto de la migración. El símbolo
  TypeScript se llama `financialAccounts` (la tabla SQL sigue siendo
  `accounts`) porque `auth.ts` ya exporta un `accounts` para la tabla OAuth de
  NextAuth — ver comentario en `lib/db/schema/dinero.ts`.
- **Metas de compra pasó de `localStorage` a la tabla `purchase_goals`** — es
  una lista de deseos priorizada (no un tracker de ahorro progresivo; no hay
  campo "ahorrado hasta ahora", igual que en el original).
- **Fix consciente en Escanear**: el original, al escanear una
  `factura_recurrente`, creaba la fila en `bills` pero nunca un
  `bill_payments` — quedaba "pendiente este mes" pese a acabar de
  registrarse. Aquí `registerScan()` sí crea el `bill_payments` junto con la
  factura: el recibo escaneado es la evidencia del pago.
- **Escanear requiere `ANTHROPIC_API_KEY`** en `.env.local`/`.env` para
  funcionar de extremo a extremo — no se pudo verificar el round-trip real
  con la API de Anthropic en esta sesión (la key está vacía). Sí se verificó
  que la ruta `/api/scan-receipt` responde 401 sin sesión y 400 con campos
  faltantes, y que el flujo de registro (`registerScan`) hace lo correcto
  simulando la transacción directamente contra la base.
- **Pequeña inconsistencia heredada, no resuelta**: las categorías sugeridas
  en Gastos (`GASTO_CATS`, sin "herramientas") y en Escanear (`CATEGORIAS`,
  con "herramientas") no son idénticas — así estaban en el `os.js` original
  (`GASTO_CATS` vs. el prompt de `scan-receipt.js`). No se unificaron porque
  `category` es texto libre sin CHECK en ninguna de las dos tablas; unificar
  la lista es un cambio de UI de bajo riesgo para cuando se retome Dinero.

## Pendiente: módulo Estudio / Director

**Estado:** pospuesto, fuera del alcance inicial de la migración.

**Qué hacía:** editor de guiones (`js/estudio.js`, 1.794 líneas) con una vista
"director" (`director.html`) que se abría en una segunda pestaña/ventana vía
`window.open('/director.html?scriptId=...')` y se sincronizaba con la vista
de edición mediante `postMessage` — mostraba reloj, controles de timer y qué
bloque del guión está "ahora en pantalla" para grabaciones en vivo.

**Por qué se pospone:** no está conectado a ningún nav activo en el dashboard
actual (`os.html`/`os.js`) — es código construido pero no cableado. El flujo
de generación de guiones cambió desde que se escribió (ver sección "Guiones"
en `os.js`, que hoy pasa por `/api/generate-script`, `/api/generar-copy` y
`/api/generar-presentacion`), así que si se retoma esta feature debe
rediseñarse contra el flujo actual, no portarse tal cual.

**Código original de referencia:** `js/estudio.js`, `director.html` (en la
raíz del repo, versión estática — no se ha tocado ni eliminado).

## Pendiente: widget "proyecto del día" y acoplamiento con Hábitos (sección Trabajo)

**Estado:** pospuesto, fuera del alcance de la migración de Trabajo.

**Qué hacía:** en `os.js`, la sección Trabajo tenía un tercer widget además del
foco del día y las notas — un "proyecto del día" sobre `scripts` (Guiones),
filtrado por canal y estado (`borrador`/`en_progreso`/`listo_grabar`), con un
timer que al usarse insertaba logs en `activity_logs`. Además, marcar/
desmarcar un item de foco de trabajo como completo disparaba lógica cruzada
con Hábitos: si había algún item de trabajo o algún hábito `trabajo_profundo`
completado, se auto-registraba (o revertía) un log del hábito fijo `a_t1h`
("Trabajar 1 hora") en `activity_logs` (`os.js:2504-2517`).

**Por qué se pospone:** ambas piezas dependen de tablas/secciones que todavía
no existen en el schema nuevo (`scripts` de Guiones, `activity_logs` de
Hábitos). Se migró solo la parte autocontenida de Trabajo: `tasks`,
`daily_focus` (list_type='trabajo') y `work_notes`.

**Cómo retomarlo:** cuando se migren Guiones y Hábitos, agregar el widget de
proyecto del día como una consulta a `scripts` filtrada por canal/estado, y
decidir conscientemente si se replica el acoplamiento automático con
`activity_logs` o se deja como una acción manual del usuario — el original no
tiene un dueño claro de esa regla de negocio (no hay comentario ni docs que
la expliquen, solo el código).

## `daily_focus` compartida con Actividades (no migrada) y Rutina nocturna (no migrada)

La tabla `daily_focus` ya soporta `list_type IN ('hoy','extra','trabajo')` y
`task_type` (hoy solo `'task'`), pensada para que Actividades (`hoy`/`extra`)
y el planeador de "mañana en trabajo" de Rutina nocturna la reutilicen tal
cual cuando se migren, sin tocar el schema de nuevo. `task_type='cita'`
(referencia a `appointments`) queda sin implementar hasta que se migre Citas.

## Dominios de datos con nombres duplicados entre los dos Supabase actuales

`clients` y `payments` existen tanto en el proyecto Supabase "Personal"
(`SB_P`, CRM freelance/personal — `projects`/`invoices`) como en el proyecto
"IArcanIA" (`SB_I`, CRM de la agencia). Al consolidar en un solo Postgres vía
Drizzle:

- Dominio personal/freelance → `lib/db/schema/clientes.ts`: `clients`,
  `payments`, `projects`, `invoices` (nombres tal cual).
- Dominio agencia → `lib/db/schema/crm.ts`: `crm_clients`, `crm_payments`
  (renombrados para evitar colisión).

## IDs

Todo el schema nuevo usa `uuid` nativo de Postgres (`gen_random_uuid()` vía
`.defaultRandom()` de Drizzle), no el patrón viejo de IDs generados en el
navegador (`'prefijo_' + Date.now() + '_' + random`) — no hay datos de
producción reales que migrar, así que no hace falta preservar compatibilidad.

## Dinero: "gasto del mes" por categoría pasa a salir de expenses/bill_payments, no de current_month_spent

`budget_categories.current_month_spent` no era gasto real: solo subía cuando
`registerIncome` repartía un ingreso entrante por prioridad (modelo de
"sobres cubiertos por ingreso"), o por el ajuste manual que tenía la UI
(`updateCategorySpent`, retirado). El semáforo de `/dinero/presupuesto` lo
mostraba como "gastado", lo que no reflejaba la plata que realmente salió.

Se cambió la página para calcular el gasto real por categoría en cada
render, agregando `dinero.expenses` (campo `category`) y
`facturas.bill_payments` (vía `bills.category`) del mes seleccionado,
agrupados por nombre de categoría normalizado (`trim().toLowerCase()`) para
emparejar con `budget_categories.name`. `current_month_spent` y
`registerIncome` se dejaron intactos — siguen siendo la lógica interna de
reparto de ingresos, que es un concepto distinto (cuánto de la meta mensual
ya está "cubierto" por dinero entrante) y no se tocó.

**Cómo retomarlo si el match por nombre falla:** hoy no hay ninguna relación
formal entre `budget_categories.name` y las categorías libres de
`expenses`/`bills` (son texto sin FK ni enum compartido) — si el usuario
nombra una categoría de presupuesto distinto a como nombra sus gastos, el
semáforo no va a encontrar coincidencia y mostrará $0 gastado. Se podría
resolver con un selector de categoría compartido en vez de texto libre, pero
no se hizo en este cambio para no tocar el diseño visual existente de los
formularios de gasto/factura.

## Dinero: migración de `debt_payments` + `bill_payments.expense_id` sin runner automático

Confirmado al revisar el `Dockerfile`: no hay entrypoint ni script que corra
`drizzle-kit migrate` al levantar el contenedor (el `CMD` final es
`["node", "server.js"]`, el server standalone de Next sin nada antes). Las
migraciones de este proyecto son 100% manuales (`npm run db:migrate`,
definido solo en `package.json`). Por eso, para la migración
`0048_shocking_sphinx.sql` (tabla `debt_payments` + columna nullable
`bill_payments.expense_id`, ambas aditivas) hay que correr `npm run
db:migrate` a mano contra la base de producción **antes** de reconstruir el
contenedor — el pull + rebuild por sí solo no la aplica.

## Manillas: tienda pública en `/manillas` + taller en `/dashboard/manillas`

Es el primer dominio con una cara pública dentro de esta app. `/manillas`
queda fuera del matcher del middleware a propósito; mientras
`bracelet_shop.is_open` sea `false` solo su dueño la ve (vista previa) y el
resto lee "Muy pronto". La crea la primera cuenta que entra al taller, y esa
cuenta la administra.

Venden varias personas en la misma tienda, cada una con su cuenta. Cada fila
de `bracelet_shop` es un vendedor; la más antigua es la de quien administra y
su `is_open` abre o cierra toda la tienda (el de los demás solo muestra u
oculta sus piezas). Diseños, cuentas, pedidos y costos se filtran por
`user_id`: el pedido y los datos de pago son siempre del dueño de la pieza. No
hay cobro en línea; el dinero no pasa por la app.

- Se entra a vender con un enlace de `/manillas/unirse/<token>` (un uso, 7 días,
  en la base solo queda el hash). Crea una cuenta con `role = "vendedor"`, que
  `authConfig.authorized` encierra en `/dashboard/manillas`. Una ruta privada
  nueva fuera de `/dashboard` hay que sumarla al matcher de `middleware.ts`.
- `0060_manillas_vendedores.sql` también es aditiva y va después de la 0059. Sin
  ella `/manillas` falla, porque el código ya lee sus columnas.

- La migración `0059_manillas.sql` es aditiva (cuatro tablas `bracelet_*`) y
  hay que correrla a mano, como las demás, antes de reconstruir el contenedor.
- `app/manillas/actions.ts` la puede llamar cualquiera: valida el patrón,
  calcula el precio en el servidor y limita los pedidos por IP (en memoria) y
  por hora (en la base). El límite por IP confía en `x-forwarded-for`.
- Las cuentas se descuentan al pasar un pedido a "En producción", y no
  vuelven si el pedido se elimina.
- Precio nulo = "Precio por confirmar"; nunca se inventa.
- `/dashboard/manillas/tejer` es la mesa de tejido: manilla en 3D, guía por filas
  (avance en `localStorage`), medidas y lector de fotos del cuaderno
  (`lib/manillas/photo.ts`, todo en el navegador). Con fotos reales el lector
  acierta entre 70 y 92 % de los cuadros; el resto se corrige a mano.
- **`manillas.iarcania.com`** es la dirección pública de la tienda; el panel sigue
  en `app.iarcania.com`, detrás de Cloudflare Access. Es la misma app: en ese host
  el middleware solo abre la lista de `lib/manillas/host.ts` (tienda, invitación,
  `/manillas/entrar` y el taller) y `lib/auth.ts` solo deja entrar cuentas
  `vendedor` y a quien, con cuenta del panel, ya vende ahí. Esta última sesión lleva
  `braceletUserId` y `user: undefined`, como la de la librería: no abre nada más del panel.
  En el taller usar siempre `workshopUserId(session)`, no `session.user.id`. Una ruta pública nueva hay que agregarla a esa lista. El túnel se
  abre con `scripts/abrir-tunel-manillas.sh`; no ponerle Access.
- Los clientes no tienen cuenta (decisión): cada pedido tiene su enlace privado,
  `/manillas/pedido/<id>`, que va en el mensaje de WhatsApp. No muestra teléfono ni notas.
- Cada encargo le avisa por WhatsApp a quien vende (`lib/manillas/notify.ts`), por dos caminos:
  la cuenta del panel usa `reminders` y el flujo de n8n «Recordatorios en tiempo real», que la envía
  a su `whatsapp_phone` (sin ese teléfono no se crea la fila). Los demás vendedores usan
  `bracelet_notices` y el flujo «Avisos a vendedores de manillas» (`docs/n8n/avisos-manillas.json`),
  que la envía al WhatsApp de sus Ajustes. A un vendedor nunca se le pone `whatsapp_phone`: con ese
  teléfono el Agente CEO reconoce a las personas.
- Cada vendedor tiene su propia tienda: la de quien administra en `/manillas` y las demás en
  `/manillas/<slug>` (`bracelet_shop.slug`, migración `0066`; se asigna al aceptar la invitación).
  No se mezclan piezas; si hay varias abiertas, arriba sale un selector de tienda.
- Una pieza subida solo con foto («Subir una manilla») guarda un `pattern` vacío: `isPhotoOnly()`.
  No tiene tejido que girar, contar ni descontar del inventario. Con `single` es un arete sin pareja:
  se vende por unidad (`unitLabel()`), no por par.
- Cada pieza tiene su enlace, `<tienda>?pieza=<nombre>-<8 del id>` (`lib/manillas/share.ts`), con su foto
  y precio en la vista previa de WhatsApp. Si cambia de nombre, el enlace viejo sigue sirviendo.
- Fotos de piezas: el navegador las achica a JPEG y `/manillas/foto/<id>` las guarda en
  `bracelet_photos` (migración `0065`, aditiva y a mano). Sin `sharp`: no está en la imagen de producción.
- La app no envía correos. Si un vendedor olvida su contraseña, quien administra
  crea un enlace de un solo uso (24 h) en Vendedores → «Nueva contraseña»; solo
  sirve para cuentas `vendedor`.
- Los grupos (Teen Titans, Trío monstruoso…) son una sola manilla y además cada
  personaje sale suelto (`SINGLES`, id `cuaderno-19-5`): los pequeños (hasta 16
  de ancho por 21 de alto) como aretes de $40.000, los más grandes como manilla.
- `lib/manillas/sketches.ts` son diseños del cuaderno transcritos a mano. Se ven
  en la mesa y se guardan en la base solo con el botón "Guardar en mi catálogo".
- `pattern.repeats` también dice cómo va el dibujo: `true` = acostado, a lo largo
  (letras, bandas); `false` = figura de pie. El aro y la cuadrícula de tejer giran
  uno u otro para que nada salga en espejo.
- `pattern.earring` = aretes: se dibujan colgando, sin talla de muñeca, y sus
  cuentas y su precio son por par. Un pedido de aretes guarda `wrist_cm` sin usarlo.

## Librería: página pública en `/libreria` + panel en `/dashboard/libreria`

- `libros.iarcania.com` es la dirección pública. En ese host el middleware solo abre
  lo que dice `lib/libreria/host.ts`: la página, sus fotos, la entrada y el panel de la
  librería. El túnel se abre con `scripts/abrir-tunel-libros.sh`; no ponerle Access.
- Su dueño la maneja también desde ahí (`/entrar`), con el correo y la contraseña del panel.
  Esa sesión lleva `bookstoreUserId` y `user: undefined` (escrito a propósito: si falta la
  clave, `auth()` la rellena con el token), así que no sirve para nada más del panel. No
  ponerle `user`: app.iarcania.com está detrás de Access y esta dirección no.
- Los libros (título, precio, resumen, estado) están en `lib/libreria/books.json` y sus
  fotos en `public/libreria/`. Cambiar un precio es editar el JSON y desplegar. En la base
  (`bookstore`, migración `0062_libreria.sql`, aditiva y a mano) solo va el WhatsApp, el
  texto «Sobre la librería», si está abierta y cuáles se vendieron.
- Pedidos: `POST /api/libreria/pedido` (pública, con frenos) guarda en `book_orders`
  (migración `0064_libreria_pedidos.sql`, aditiva y a mano) y avisa por WhatsApp con el mismo
  mecanismo de las manillas (`lib/manillas/notify.ts`). Los precios salen del JSON, no del
  navegador. Pedir no aparta el libro: se marca vendido a mano en el panel.
- Cada libro tiene su enlace, `/?libro=<id>`, con portada y precio en la vista previa de WhatsApp. Esa
  imagen es `public/libreria/<id>-enlace.jpg`: al agregar un libro o cambiar su portada hay que correr
  `python3 scripts/vista-previa-libros.py`.
- No confundir con `/dashboard/libros` y `lib/db/schema/libros.ts`: es la lista personal de lectura.
- Hay un ejemplar de cada libro: la bolsa no tiene cantidades. `keep` = se muestra, pero no se vende.
- Precio mínimo decidido por quien vende: $25.000. Precio nulo = «Precio por confirmar»; nunca se inventa.
