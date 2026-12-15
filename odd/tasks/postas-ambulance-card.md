Objective: redesign the public health post cards around a prepared SIES 107 ambulance photo, mobile first.
Branch: feat/postas-sanitarias worktree (uncommitted; the fix/postas-sanitarias branch from main is still pending). Delivery: ask-on-risk.
Test runner: vitest; visual checks with Playwright screenshots.

## Specs

- S1 Image prep, Python with OpenCV and Pillow, rembg for the background, scripts in /scripts and re-runnable: "Sacale el fondo gris de estudio y dejá la ambulancia con transparencia."
- S2 "Borrá el "107" grande del lateral. No lo difumines: rehacé el degradé de rojo a naranja y amarillo muestreando los colores del panel a lo ancho y rellenando la zona de los números. Mantené las líneas de puertas y paneles si se puede. El resto (logo SIES, "Sistema Integrado de Emergencias Sanitarias", logo de la Provincia, barra de luces verde) queda como está."
- S3 "Recortá la imagen para la tarjeta. Tiene que entrar el lateral con el panel naranja y el frente, con proporción de alrededor de 3:2."
- S4 "Exportá en WebP (1x de 360 px de ancho y 2x de 720 px), con PNG como respaldo. Que la de 1x pese menos de 60 KB."
- S5 "Medí en la imagen final las 4 esquinas de la zona donde estaba el "107". Con esas esquinas calculá la transformación CSS (matrix3d, o skew más rotate si alcanza) para que el número siga la perspectiva del panel. Guardá los valores en una constante con un comentario que explique cómo los sacaste."
- S6 PostaCard: image on top; the post number over the panel "como TEXTO REAL (no pegado en la imagen)" with the S5 transform; type "condensada, muy gruesa, en itálica y blanca" (e.g. Barlow Condensed 800 italic); "Que el tamaño se ajuste para que entren 1, 2 o 3 dígitos sin salirse del panel."
- S7 Below the image: title "Posta N", the address, and a "Cómo llegar" button that opens the existing Maps link in a new tab, "al menos 48 px de alto y ocupar todo el ancho de la tarjeta."
- S8 One shared image with fixed width and height, loading="lazy" from the third card on.
- S9 Layout: "Una columna en 360 a 599 px, dos desde 600 y tres desde 1024." "Fondo neutro claro. El color de acento sale de la foto (degradé de rojo a naranja). Nada de sombras exageradas, degradés de fondo ni emojis."
- S10 Accessibility: image alt=""; overlaid number aria-hidden; button aria-label "Cómo llegar a la Posta 12" style with visible focus; white number on the yellow end reaches 3:1 or gets "un text-shadow sutil u oscurecé esa zona".
- S11 Verification: Playwright captures at 360, 390 and 768 px with posts of 1, 2 and 3 digits (1, 12, 107); number aligned to the panel; Maps links unchanged; report files, image weights and captures.
- Constraint: "No toques los datos, la carga ni la lógica del link a Maps. Cambia solo la presentación." Follow existing repo conventions.

## Tasks

- T1 S1-S5 image pipeline script and assets, inline: done, uncommitted
- T2 S6-S10 PostaCard and layout, inline: done (RED 4 tests observed, then GREEN), uncommitted
- T3 S11 captures and link check, inline: done

## Log

- L1 (2026-12-14) User request, verbatim:

> Te adjunto una foto de una ambulancia del SIES 107 (Santa Fe). Necesito dos cosas: preparar la imagen y rediseñar la vista de postas sanitarias usando esa imagen. Pensá todo primero para mobile.
>
> ## Contexto
> - La vista de postas ya existe. Cada posta tiene un número (es su nombre), una dirección y un link de Google Maps con el recorrido.
> - No toques los datos, la carga ni la lógica del link a Maps. Cambia solo la presentación.
> - Antes de empezar, revisá el repo: buscá la vista actual, el stack, cómo se manejan los estilos y dónde van los archivos estáticos. Seguí las convenciones que ya hay. Si algo no queda claro, preguntame antes de inventar.
>
> ## Parte 1: preparar la imagen
> Usá Python con OpenCV y Pillow. Para sacar el fondo usá rembg o lo que mejor funcione. Guardá los scripts en /scripts para poder volver a correrlos.
> 1. Sacale el fondo gris de estudio y dejá la ambulancia con transparencia.
> 2. Borrá el "107" grande del lateral. No lo difumines: rehacé el degradé de rojo a naranja y amarillo muestreando los colores del panel a lo ancho y rellenando la zona de los números. Mantené las líneas de puertas y paneles si se puede. El resto (logo SIES, "Sistema Integrado de Emergencias Sanitarias", logo de la Provincia, barra de luces verde) queda como está.
> 3. Recortá la imagen para la tarjeta. Tiene que entrar el lateral con el panel naranja y el frente, con proporción de alrededor de 3:2.
> 4. Exportá en WebP (1x de 360 px de ancho y 2x de 720 px), con PNG como respaldo. Que la de 1x pese menos de 60 KB.
> 5. Medí en la imagen final las 4 esquinas de la zona donde estaba el "107". Con esas esquinas calculá la transformación CSS (matrix3d, o skew más rotate si alcanza) para que el número siga la perspectiva del panel. Guardá los valores en una constante con un comentario que explique cómo los sacaste.
>
> ## Parte 2: componente de tarjeta (PostaCard)
> - Arriba va la imagen preparada. Encima, en la zona del panel, va el número de la posta como TEXTO REAL (no pegado en la imagen), con la transformación del punto 5.
> - Tipografía parecida al 107: condensada, muy gruesa, en itálica y blanca. Por ejemplo Barlow Condensed 800 italic de Google Fonts, o la que se parezca más. Que el tamaño se ajuste para que entren 1, 2 o 3 dígitos sin salirse del panel.
> - Debajo de la imagen: el título "Posta N", la dirección y un botón "Cómo llegar" que abre el link de Maps que ya existe en una pestaña nueva. El botón tiene que medir al menos 48 px de alto y ocupar todo el ancho de la tarjeta.
> - La misma imagen se usa en todas las tarjetas (una sola descarga en caché), con width y height fijos para que no salte el layout y con loading="lazy" desde la tercera tarjeta en adelante.
>
> ## Layout
> - Una columna en 360 a 599 px, dos desde 600 y tres desde 1024.
> - Fondo neutro claro. El color de acento sale de la foto (degradé de rojo a naranja). Nada de sombras exageradas, degradés de fondo ni emojis.
>
> ## Accesibilidad
> - La imagen es decorativa (alt=""). El número también lo dice el título, así que el número superpuesto lleva aria-hidden.
> - El botón tiene un aria-label con el nombre de la posta ("Cómo llegar a la Posta 12") y el foco visible.
> - Revisá el contraste del número blanco sobre la parte más clara del degradé (la amarilla). Si no llega a 3:1, agregale un text-shadow sutil u oscurecé esa zona.
>
> ## Verificación antes de terminar
> - Sacá capturas con Playwright a 360, 390 y 768 px de ancho, con postas de 1, 2 y 3 dígitos (por ejemplo 1, 12 y 107), y revisá que el número quede bien alineado al panel en todas.
> - Confirmá que los links a Maps siguen siendo exactamente los mismos que antes.
> - Al final pasame la lista de archivos creados o modificados, el peso final de las imágenes y las capturas.

- L2 Repo findings: fonts load from Google Fonts in src/routes/__root.tsx; static files live in public/; scripts/ holds Node scripts and probes, no Python yet. Stored names are "Móvil N"; the card title follows the request ("Posta N") using the number from the name.
- L3 (2026-12-14) Pipeline: rembg isnet-general-use; digits refilled with a degree-4 gradient fit plus the wrap's low-frequency shading (normalised convolution, sigma 14) times the white body's high-frequency shading, over the digits plus a 4 px ring. Quad corners at 720x480: 48.1,104.5 / 252.5,71.7 / 252.5,211.6 / 48.1,232.1; affine matrix(1, -0.1405, 0, 0.9846, 0, 0), max residual 4.1 px at 720 (2 px at 360), so no matrix3d. Weights: webp 1x 16,960 B, 2x 40,976 B; png 1x 93,817 B, 2x 293,937 B.
- L4 Contrast: bare white on the panel's yellow end 2.05:1 (centre 2.64:1), so the number has a tight warm text-shadow; button gradient #c92d29 to #b34712 keeps white at 5.40 and 5.49:1.
- L5 Verification: Playwright at 360, 390, 768 and 1280 px with posts 1, 12 and 107: numbers inside the measured quad, 1/2/3 columns, buttons 48 px full width, lazy only from the third image, no horizontal overflow. Maps hrefs identical to HEAD for list and every detail (7 cases). Postas tests 7/7; full suite 1369/1370, the failure is the pre-existing compensatory-email-template test. Next: commits on the fix branch once the user decides how to bring postas back to main.
