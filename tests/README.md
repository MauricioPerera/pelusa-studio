# Verificaciones locales

Desde la carpeta raíz con Node, ejecuta `node --test tests/dsp.test.mjs tests/mixer.test.mjs tests/tracking.test.mjs`. Comprueba la identidad tras exportar PCM a WAV, la puerta de voz, el tiempo de estabilización, la validación del perfil, la prioridad por canal y los movimientos de ojos y manos.

Para las pruebas de navegador instala Chrome y asegúrate de que FFmpeg esté en el PATH. Añade Playwright solo para desarrollo con `npm install --no-save --package-lock=false playwright`. Estas pruebas usan dispositivos simulados. Ejecuta los comandos desde la raíz, uno por vez.

1. `node tests/recording.mjs` genera una guía sintética de doce segundos y una secuencia de las cinco vocales en WAV y MP4. Sirve para comprobar la repetibilidad del análisis. La opción adicional `--local` requiere la grabación de referencia original y su perfil privado, excluidos del repositorio.
2. `node scripts/package.mjs --template` genera los dos ejemplos ZIP de Miso.
3. `node tests/visual.cjs` guarda capturas del estudio en escritorio y móvil.
4. `node tests/guided.cjs` usa un micrófono simulado, descarga el WAV, lo vuelve a analizar y comprueba las 600 filas del CSV.
5. `node tests/limits.cjs` prueba errores de permisos, grabaciones silenciosas y archivos inválidos.
6. `node tests/flow.cjs` comprueba entradas, reproducción, perfiles y exportación e importación de personajes en una biblioteca efímera. Para incluir detección real sobre una cámara simulada, define PELUSA_TEST_FACE con la ruta de una imagen frontal de prueba. La prueba sin esa variable comprueba la cámara sin rostro.
7. `node scripts/package.mjs --source` crea un ZIP para equipos con Node.js. Para crear la edición portátil, ejecuta `node scripts/package.mjs` con el binario oficial de Node.js 24.16.0 para Windows x64. El script comprueba su SHA-256. Los dos paquetes incluyen un perfil de voz sintético.
8. En Windows, `node tests/portable.cjs` comprueba el ZIP portátil. También acepta la ruta de un ZIP descargado como argumento. Extrae el paquete en una carpeta con espacios y tildes, arranca `Pelusa Studio.cmd` sin Node.js en el PATH y comprueba que una segunda ejecución reutilice el servidor. Usa el puerto 17865 para aislarlo de tu sesión. Comprueba la cámara, el micrófono, la demo, la salida para OBS y que el estudio solo haga peticiones locales. Para probar con Edge, define `PELUSA_BROWSER=msedge`.
9. `node tests/motion.cjs` compara píxeles del torso y los ojos al girar y guiñar, busca recortes en posturas extremas, comprueba la demo y exporta e importa un personaje de trece piezas.
10. `node tests/hands.cjs` alimenta una cámara simulada con fotos de referencia. Usa las imágenes right_hands.jpg, fist.jpg, victory.jpg, thumb_up.jpg y pointing_up.jpg de las [pruebas de MediaPipe](https://github.com/google-ai-edge/mediapipe/tree/master/mediapipe/tasks/testdata/vision), disponibles en `https://storage.googleapis.com/mediapipe-assets/`. Colócalas en build/ o define PELUSA_HAND_SAMPLES con la carpeta. Con PELUSA_TEST_FACE y build/pa.wav comprueba también la detección simultánea de rostro, voz y manos. Las fotos no se distribuyen.

Las pruebas crean archivos transitorios en `build/`. No compartas ese directorio. Los paquetes se escriben en `dist/` y las plantillas de ejemplo en `docs/`.

## Web de GitHub Pages

El sitio estático se sirve desde `docs/` en la rama `main`. Funciona sin compilar nada en GitHub. Los cambios de diseño y de interacción se hacen en `docs/index.html`, `docs/web/site.css` y `docs/web/site.js`. El enlace de descarga usa el nombre estable `Pelusa-Studio-Windows-x64.zip` del último release.

- Ejecuta `node tests/pages.cjs` con Playwright y Chrome para comprobar la web en local con la misma ruta que en GitHub Pages. Usa `node tests/pages.cjs --public` para probar la versión publicada.
- Tras generar `build/pa.wav` con `node tests/recording.mjs`, ejecuta `node tests/pages-obs.cjs` o `node tests/pages-obs.cjs --public`. La prueba usa un servidor WebSocket simulado y contextos de navegador separados para el panel y la fuente. Verifica la transparencia, la selección fija y dinámica, la autenticación, la posición y el apagado. No abre OBS ni usa credenciales reales.
- Si cambian los personajes o el motor de animación, instala las herramientas de desarrollo con `npm install --no-save --package-lock=false playwright esbuild` y ejecuta `node scripts/build-pages.cjs`. Este comando genera las hojas WebP, las vistas previas y `docs/web/engine.js` con el mismo dibujo de ojos, boca, cabeza y manos que usa el estudio.
- Tras generar el audio sintético con `node tests/recording.mjs`, ejecuta `node tests/pages-live.cjs` en local o `node tests/pages-live.cjs --public` en la web publicada. Chrome usa dispositivos simulados. La prueba comprueba las vocales dibujadas, la carga de los modelos, los permisos y el apagado de las entradas. Para probar también la detección y el centrado, coloca `portrait.jpg` y `victory.jpg` de las pruebas de MediaPipe en `build/fixtures/`. Sin esas fotos se prueba la cámara sin rostro. Puedes elegir Edge con `PELUSA_BROWSER=msedge`.
- Si cambian el análisis de voz, el seguimiento o los modelos, ejecuta `node scripts/build-live.cjs` con esbuild. El comando genera el procesador de audio con un perfil sintético, los filtros y los recursos de MediaPipe a partir de `vision-local.js` y `vendor/`. No lee el perfil personal. Conserva las licencias y el aviso de `docs/web/vision/`.
- Las tipografías Outfit y Caveat se sirven localmente con sus licencias SIL OFL en `docs/web/`. La demo funciona sin servidor de Pelusa Studio. Solo pide acceso al dispositivo que se activa y solo carga el seguimiento al conceder permiso a la cámara.
