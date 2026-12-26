# Pelusa Studio en OBS para Windows

OBS conecta al personaje elegido con el micrófono y la cámara del equipo al cargar la colección de escenas. No hace falta dejar abierto el panel de Chrome, guardar una contraseña ni habilitar obs-websocket para el seguimiento.

## Panel Personajes

Abre **Paneles → Personajes** en OBS y pulsa la miniatura de Pelusa, Miso o cualquier personaje que hayas importado en esta colección. El borde turquesa y la marca de verificación indican la selección que confirmó OBS. Si usas un atajo, el panel también se actualiza. A partir de siete personajes aparece un buscador.

![Panel Personajes con Nube seleccionada](../examples/Panel-de-personajes.png)

Pulsa **+ Importar ZIP** y elige un personaje exportado desde Pelusa Studio. El panel crea su miniatura y lo muestra en la escena. Si el paquete falla, conserva la selección anterior. Puedes mover el ZIP después de importarlo. Los personajes que ya estaban en tu biblioteca generan su miniatura al mostrarse por primera vez.

Si cierras el panel, vuelve a marcar **Paneles → Personajes**. Para moverlo, arrastra su barra de título hasta el borde del chat o de otro panel. Si todavía no aparece en el menú, sigue la [configuración inicial](#preparar-otra-instalación).

La fuente mantiene el tamaño, la posición y el fondo transparente. El panel pertenece a la interfaz de OBS. Si capturas el monitor donde está abierto OBS, esa captura puede incluir la propia interfaz. Para evitarlo, comparte solo la ventana deseada o usa otro monitor.

## Voz y cámara

En **Paneles → Personajes**, pulsa **Voz y cámara** junto a **Importar ZIP**. Si el panel es estrecho, busca el icono de dos controles deslizantes.

![Voz y cámara con entradas de ejemplo](../examples/Voz-y-camara.png)

1. Elige el **Micrófono** y la **Cámara** en sus listas. Con la fuente visible, comprueba que ambos indiquen **En uso**. Puedes cambiar o desactivar uno sin interrumpir el otro.
2. Pulsa [**Calibrar**](#calibrar-la-sensibilidad) o ajusta **Sensibilidad** a mano. La barra turquesa debe superar la marca blanca al hablar y quedar por debajo durante las pausas. Sube el porcentaje si hablas suave y la boca apenas se abre. Bájalo si se abre con el ruido de fondo.
3. Junto a la cámara, pulsa [**Calibrar cámara**](#calibrar-la-cámara) para centrar la cabeza y ajustar el movimiento y los guiños.
4. Cuando aparezca **Guardado**, pulsa la flecha de regreso o **Esc** para volver. OBS guarda las sensibilidades de cada dispositivo en la colección de escenas y las recupera al cambiar de entrada, de personaje o al volver a abrir OBS.

Este ajuste controla la boca del personaje. El volumen de la transmisión se regula por separado en el mezclador de OBS.

Si acabas de conectar un dispositivo y aún no aparece, pulsa **Actualizar dispositivos** (↻). Si dos entradas tienen el mismo nombre, el panel las numera. Para pausar solo una, elige **Desactivar micrófono** o **Desactivar cámara** al final de su lista. Para reanudarla, vuelve a elegir el dispositivo.

### Sensibilidad por micrófono

Elige una entrada de la lista **Micrófono**. El porcentaje y la marca blanca del medidor cambian automáticamente al último ajuste de esa entrada. La cámara sigue funcionando.

- **Sin calibrar** indica que la entrada es nueva. Empieza al 50 % y puedes calibrarla o mover el deslizador.
- **Calibrado** indica que se aplica la última medición de ese micrófono.
- **Manual** indica que guardaste un porcentaje sin una calibración previa. Al actualizar desde la versión que tenía una sola sensibilidad, OBS conserva el valor anterior para el último micrófono seleccionado.
- Si ajustas el deslizador después de calibrar, OBS recuerda ambos valores. En el ejemplo, el micrófono está al 42 % y **Recuperar 55 %** vuelve a aplicar su última calibración.

![Ajuste manual del 42 % y botón para recuperar la calibración del 55 %](../examples/Recuperar-calibracion.png)

Las entradas se identifican por el nombre que comunica el sistema y su número en la lista de nombres repetidos. Si cambia el nombre de un dispositivo, puede aparecer como una entrada nueva. Si conectas varios micrófonos idénticos y cambia su orden, comprueba el número y el medidor antes del directo.

### Calibrar la sensibilidad

Coloca el micrófono a la distancia que usas en directo. Cuando el micrófono indique **En uso**, pulsa **Calibrar** junto al porcentaje. Mantén el panel visible durante los nueve segundos de la prueba. Puedes dejar la cámara apagada.

1. **Guarda silencio durante 4 segundos.** Deja encendido el ventilador u otros equipos que sueles tener de fondo.
2. **Habla durante 5 segundos.** Cuando cambie el aviso, repite «Hola, así suena mi voz» con tu volumen habitual hasta que termine la cuenta atrás.

![Paso de voz de la calibración con un micrófono de ejemplo](../examples/Calibrar-voz.png)

Si la voz se distingue del fondo, el panel aplica el porcentaje automáticamente. **Fondo** muestra el ruido habitual, **Voz** estima el nivel de las partes suaves de la frase y **Umbral** indica cuándo se abre la boca. Los tres valores se muestran en decibelios. Habla y haz una pausa para probar el resultado antes de pulsar **Listo**.

![Resultado de ejemplo con el ajuste anterior y la opción Deshacer](../examples/Calibrar-resultado.png)

- Pulsa **Deshacer** en el resultado para restaurar el porcentaje y la calibración anteriores de esa entrada. Si el porcentaje ya daba el mismo umbral, se conserva.
- Pulsa **Cancelar** o **Esc** durante la medición para interrumpirla. Si el micrófono se desconecta, se corta la señal o no hay suficiente diferencia entre voz y fondo, se mantiene el ajuste anterior.
- Usa **Repetir** si cambias de posición o cambia el ruido del lugar. Al volver a un micrófono conocido se recupera su ajuste sin tener que repetir la prueba.

El panel mide niveles en memoria con el mismo micrófono que mueve la boca. Al terminar o cancelar descarta las muestras. De cada entrada ajustada, la colección conserva el nombre, su número, el porcentaje activo y la última calibración si existe. Pelusa Studio no guarda una grabación. Si OBS está transmitiendo o grabando, el audio del directo sigue la configuración de tu mezclador.

### Calibrar la cámara

Abre **Personajes → Voz y cámara → Calibrar cámara**. Si el panel es muy estrecho, el botón junto al selector de cámara muestra solo el icono de encuadre. El dibujo muestra la inclinación de la cabeza y el cierre de cada ojo. La cámara sigue trabajando para el personaje y la voz sigue activa.

![Panel de calibración con un guiño izquierdo simulado](../examples/Calibrar-camara.png)

1. Con la fuente del personaje visible y la cámara **En uso**, siéntate en tu posición habitual. Mira al frente, pulsa **Centrar cabeza** y mantén ambos ojos abiertos y la cabeza quieta unos dos segundos. La barra muestra el progreso. Cuando leas **Cabeza centrada**, esa postura será el centro del personaje.
2. Gira e inclina la cabeza. Sube **Movimiento** si el personaje apenas gira o bájalo si exagera tus gestos. El rango va del 0 al 160 %. Al 0 % la cabeza queda fija y siguen funcionando la mirada, los guiños y la boca.
3. Ajusta **Ojo izquierdo** y **Ojo derecho** a mano o pulsa **Calibrar** junto al ojo que quieras medir. Los nombres se refieren a tus propios ojos. La vista previa funciona como un espejo.

Los tres controles cambian en vivo. **Restablecer** devuelve el movimiento y los dos ojos al 100 % para la cámara seleccionada y mantiene el centro. Cada cámara recuerda sus porcentajes. Si dos cámaras tienen el mismo nombre, se distinguen por su posición en la lista. Al actualizar una colección con un único ajuste de guiños, ese porcentaje se copia a los dos ojos.

El centro se calcula en memoria durante la captura. Al volver a abrir la cámara, se toma como referencia el primer rostro con ambos ojos abiertos. Puedes volver a centrarte cuando cambies de postura. Si cancelas o el panel no consigue una referencia estable, se conserva el centro anterior. Con **Cámara en pausa**, vuelve a mostrar la fuente del personaje. Si ves **Buscando rostro…**, mejora la luz frontal y asegúrate de que ambos ojos estén en el encuadre.

### Calibrar cada ojo

En **Personajes → Voz y cámara → Calibrar cámara**, pulsa **Calibrar** en la fila **Ojo izquierdo** u **Ojo derecho**. Siéntate como en un directo y mantén el panel a la vista. Las dos barras muestran el cierre que mide la cámara antes de aplicar la sensibilidad. La barra turquesa corresponde al ojo elegido.

![Medición de un guiño izquierdo con entradas simuladas](../examples/Calibrar-ojo.png)

1. Mira al frente con los dos ojos abiertos hasta que avance la guía.
2. Cierra solo el ojo indicado y mantén el otro abierto aproximadamente un segundo. Espera a que aparezca **Vuelve a abrirlo**.
3. Abre los dos ojos. Compara el porcentaje sugerido con el actual y pulsa **Aplicar** para guardar el del ojo elegido. Usa **Repetir** para medirlo de nuevo o **Cancelar** para conservar el ajuste anterior.

![Confirmación de la sensibilidad del ojo elegido](../examples/Resultado-ojo.png)

Prueba el guiño en la vista previa y repite los pasos para el otro ojo. Cada deslizador va del 60 al 250 % en pasos de cinco. Sube el valor si cuesta cerrar ese ojo. Bájalo si el personaje lo cierra al mirar hacia abajo. El panel indica **Guiño izquierdo**, **Guiño derecho** o **Parpadeo**.

Si cierras los dos ojos, la guía espera un guiño individual. Si se pierde el rostro, cambias de cámara o sales con **Esc**, se conservan tus porcentajes. Cuando el cambio de apertura sea muy pequeño, usa luz frontal, vuelve a **Centrar cabeza** con los ojos abiertos y repite el guiño.

## Expresiones

Abre **Paneles → Personajes → Expresiones**. En un panel estrecho, pulsa el icono de la cara sonriente. La cámara elegida en **Voz y cámara** aparece encima del selector. La cara del panel refleja la señal que recibe el personaje.

![Sonrisa calibrada con la cámara de prueba](../examples/Expresiones.png)

1. Selecciona un gesto y pulsa **Calibrar**. Mira de frente y relaja el rostro hasta que termine la primera barra.
2. Haz el gesto indicado y mantenlo hasta que avance la guía. Si estás calibrando la boca, guarda silencio durante la prueba.
3. Vuelve al reposo. Comprueba la diferencia entre **Reposo** y **Gesto**. Pulsa **Aplicar** para usar ese recorrido como referencia al 100 %. **Repetir**, **Cancelar** y **Esc** conservan el ajuste previo.

La barra muestra la señal de la cámara. La marca blanca indica dónde empieza la animación. Sube **Sensibilidad** si te cuesta activar el gesto o bájala si aparece sin querer. El **0 %** lo desactiva. **Restablecer** recupera los valores originales del gesto elegido. Espera a ver **Guardado** antes de salir. Cada cámara recupera sus propios ajustes para todos los personajes de la colección.

| Gesto | Cómo probarlo |
| --- | --- |
| Sonrisa | Sonríe. Al hablar, la boca conserva la vocal y se ensancha. |
| Abrir la boca | Abre la mandíbula en silencio para controlar la apertura. |
| Beso | Frunce los labios. |
| Fruncir el ceño | Acerca las cejas y bájalas. |
| Ceja izquierda y ceja derecha | Calibra cada una por separado. Para un guiño asistido, marca la casilla de ese lado y levanta solo esa ceja. |
| Inflar las mejillas | Llena de aire las mejillas con la boca cerrada. |
| Boca triste | Baja las comisuras de los labios. |
| Sacar la lengua | Con luz frontal, saca la lengua hacia abajo. Es experimental y empieza al 0 %. El color de los labios y las sombras pueden provocar errores. |

![Guiño izquierdo opcional con la ceja izquierda](../examples/Guino-con-ceja.png)

El guiño asistido es opcional. Puedes seguir guiñando con los ojos y parpadeando normalmente. Si te cuesta guiñar con el ojo izquierdo, selecciona **Ceja izquierda** y activa **Guiñar el ojo izquierdo al levantar esta ceja**.

Al hablar, las vocales del micrófono tienen prioridad sobre la mandíbula y la lengua. La cámara sigue moviendo el resto de la cara. Durante las pausas puedes mover la boca en silencio. Si se pierde el rostro, el micrófono sigue animando las vocales. Si se interrumpe una calibración, comprueba la luz y vuelve a intentarlo.

Los personajes importados aprovechan sus capas actuales de ojos y boca. El visor añade las cejas, el rubor y los detalles de cada gesto sobre la cabeza. La siguiente imagen muestra poses de prueba de [Nube](../examples/Nube.zip).

![Nube con diez combinaciones de gestos y voz](../examples/Expresiones-Nube.png)

## Atajos

| Acción | Atajo inicial |
| --- | --- |
| Mostrar a Pelusa | Ctrl + Mayús + F7 |
| Mostrar a Miso | Ctrl + Mayús + F8 |
| Recorrer Pelusa, Miso y los personajes importados | Ctrl + Mayús + F9 |
| Volver al último personaje personalizado | Ctrl + Mayús + F10 |

Busca **Pelusa Studio** en **Ajustes → Atajos** para reasignarlos o quitarlos. OBS recuerda el último personaje de la colección. Cambiarlo no reinicia el micrófono ni la cámara.

## Importar desde una carpeta

1. Para un ZIP basta con el panel **Personajes**. Si tienes las capas PNG sueltas, localiza el archivo `avatar.json` dentro de su carpeta. Si solo tienes una base y una hoja de gestos, primero [alinea las capas y exporta tu personaje](../docs/CREAR-PERSONAJE.md) en el editor.
2. En **Herramientas → Scripts → pelusa.lua**, marca **Iniciar con OBS**. Pulsa **Examinar** junto a **Archivo de personaje** y elige el archivo.
3. Pulsa **Importar y mostrar**. La validación tarda unos segundos. Conviene hacer la primera importación antes del directo para revisar la posición de los ojos y de la boca.
4. El nuevo personaje aparece en el panel automáticamente. Si quieres elegirlo desde el script, pulsa **Actualizar lista**, búscalo en **Mis personajes** y pulsa **Mostrar selección**.

Para practicar, descarga [Nube.zip](../examples/Nube.zip). La [vista previa con seis expresiones](../examples/Nube-en-OBS.png) muestra el resultado del visor de OBS con poses de prueba. Nube usa once capas para la cara y una capa adicional para el cuerpo.

La biblioteca admite los PNG y las posiciones de la versión 1 de `avatar.json`, incluidas las capas opcionales de cuerpo y manos. Si el archivo falla, conserva el personaje anterior. Pulsa **Actualizar lista** o consulta **Script Log** para revisar la causa. Volver a importar las mismas piezas y coordenadas con el mismo nombre recupera la copia existente.

## Uso diario

Con **Solo mientras se muestre la fuente** activado, los dispositivos se abren al mostrar la fuente en la salida de OBS. El seguimiento se apaga al ocultarla, al salir de esa colección o al cerrar OBS. Si el panel indica **En pausa**, vuelve a una escena donde se vea el personaje.

- Para cambiar las entradas o la sensibilidad, abre [Voz y cámara](#voz-y-cámara). Si se desconecta un dispositivo, el controlador vuelve a buscarlo cada pocos segundos y el otro puede seguir funcionando.
- Para volver a centrar la cabeza, mira al frente y pulsa **Centrar cabeza** en [Calibrar cámara](#calibrar-la-cámara).
- Si otra fuente de OBS usa la misma cámara, abre sus propiedades y activa **Desactivar cuando no se muestre**. Evita usar la cámara física a la vez en dos fuentes si el controlador no lo permite. Cierra el antiguo panel de seguimiento web para que no compita por el dispositivo.
- Para volver al modo manual, desmarca **Iniciar con OBS** o quita el script de la lista. La fuente de navegador se conserva.

## Preparar otra instalación

### Desde la edición portátil de Windows

1. Descarga el [ZIP de Windows x64](https://github.com/MauricioPerera/pelusa-studio/releases/latest/download/Pelusa-Studio-Windows-x64.zip), elige **Extraer todo** y conserva la carpeta en una unidad local con permisos de escritura. Incluye Node.js y Playwright Core. Necesitas Microsoft Edge y OBS Studio para Windows x64 con navegador y scripts Lua.
2. Abre **Configurar OBS.html** junto a **Pelusa Studio.cmd**. Los tres botones de rutas copian valores específicos de esa carpeta. En tu escena, prepara la fuente **Navegador** llamada **Pelusa · Web**, de 1080 × 1080, con **Archivo local** y la ruta de `app/obs/local.html`.
3. En **Herramientas → Scripts**, añade `app/obs/pelusa.lua` y activa **Iniciar con OBS**. En **Paneles → Paneles de navegador personalizados**, añade **Personajes** y usa la URL de `panel.html` que genera la guía. Si ya existe, revisa su URL antes de añadir otro.
4. Con la fuente visible, elige la primera vez el micrófono y la cámara en [Voz y cámara](#voz-y-cámara). Ambos empiezan apagados en una instalación nueva. Las siguientes veces, OBS recuerda las entradas de la colección. El estudio puede permanecer cerrado. Prueba a importar `app/examples/Nube.zip`.

### Actualizar el controlador

Cierra OBS y conserva una copia de la carpeta anterior y de tu colección. Si ya usabas la edición portátil, conserva la ruta de `app/obs/pelusa.lua` y la subcarpeta `app/obs/library`. Si preparaste el controlador por separado, puedes actualizar solo el contenido de su carpeta con los archivos de `app/obs` y mantener tu Node.js instalado. Si quieres usar el motor incluido, conserva también `app/runtime` junto a `app/obs`. El controlador registra la selección y las preferencias en la colección de OBS. Cambiar o quitar el script puede separar esos ajustes del panel. No sobrescribas la biblioteca con datos de otra colección.

### Desde el código fuente

El procedimiento siguiente es para desarrollo. Se ha probado con OBS Studio 32.2.2 para Windows x64, Node.js 24 en `C:\Program Files\nodejs\node.exe` y Microsoft Edge. El navegador se ejecuta sin ventana con un perfil temporal.

1. En la raíz del repositorio, prepara una carpeta nueva. Si ya existe la carpeta de destino, elige otra.

   ```powershell
   npm install --no-save --package-lock=false playwright-core@1.62.1
   node obs/stage.cjs build/pelusa-obs
   ```

2. Copia **la carpeta completa** a una ubicación permanente de tu usuario. Conserva los archivos de `web` y `node_modules` junto a los scripts.
3. Crea o reutiliza una fuente **Navegador** llamada **Pelusa · Web**, de 1080 por 1080, sin archivo local. Usa exactamente esta dirección.

   ```text
   https://mauricioperera.github.io/pelusa-studio/obs.html
   ```

4. En **Herramientas → Scripts**, pulsa **+**, elige `pelusa.lua` en la carpeta permanente y comprueba el nombre de la fuente. Activa **Iniciar con OBS**. Podrás elegir los dispositivos en el panel una vez acoplado.
5. En **Paneles → Paneles de navegador personalizados**, escribe **Personajes** como nombre. En la columna **URL** pega la dirección local del archivo `panel.html` de la carpeta permanente. Puedes obtenerla con esta orden de PowerShell desde esa carpeta.

   ```powershell
   ([uri](Resolve-Path -LiteralPath '.\panel.html').ProviderPath).AbsoluteUri
   ```

6. Pulsa **Aplicar** y **Cerrar**. Arrastra la barra de título del panel para acoplarlo. Un tamaño aproximado de 400 × 260 píxeles permite ver tres personajes en una fila. Mantén `local.html` como visor de la fuente cuando el controlador lo active. Reserva `panel.html` para el menú **Paneles**.
7. Muestra la fuente y abre **Personajes → Voz y cámara**. Elige las entradas y [ajusta la sensibilidad](#voz-y-cámara). Si el panel muestra **Sin conexión**, revisa que la colección activa incluya el controlador actualizado y que el usuario de Windows pueda escribir en su carpeta. En **Ayuda → Archivos de registro → Ver registro actual**, busca **Pelusa** para comprobar el inicio del seguimiento.

Si vienes de la primera versión del controlador, el script también reconoce la dirección anterior terminada en `?avatar=pelusa` y la actualiza al visor incluido. Conserva el nombre de la fuente aunque estés usando a Miso.

## Datos y dependencias

El controlador usa `local.html`, el visor incluido que entiende las expresiones de Pelusa, Miso y los personajes importados. Al reconocer la dirección de Pelusa Studio en la fuente configurada, el script activa esa copia local y conserva el tamaño y la transformación. La biblioteca está en la subcarpeta `library` junto a `pelusa.lua`. El importador valida y vuelve a codificar las capas en el equipo. No sube el ZIP ni las imágenes a la web.

El panel se comunica con `panel.cjs` en `127.0.0.1` por un puerto aleatorio. Usa una clave temporal que se renueva al cargar el script. El proceso se cierra con OBS y no necesita acceso a la cámara, al micrófono ni al servidor WebSocket de OBS. El archivo `panel-session.js` es privado y temporal. El catálogo de la colección se refleja en `panel-state.json`. Excluye ambos archivos y tu biblioteca personal al distribuir el controlador.

El controlador procesa el sonido y las imágenes en el equipo sin grabarlos. El panel recibe los nombres de las entradas y sus estados. Mientras consultas **Voz y cámara** o **Expresiones**, también recibe el nivel del micrófono, el estado del centrado, los ángulos de la cabeza, el cierre de los párpados y la intensidad de cada gesto. La colección guarda los porcentajes que aplicas, incluido el recorrido de cada gesto y la opción de guiño asistido. Las muestras individuales se descartan al salir de la guía. El audio, el vídeo y los puntos del rostro se quedan en el controlador. Con el seguimiento en pausa puedes consultar la lista sin abrir los dispositivos. La fuente configurada recibe los parámetros de animación y el identificador del personaje mediante un evento de OBS Browser.

El controlador no se inicia con Windows. OBS ejecuta el script al cargar la colección en la que se añadió. Para actualizar el controlador, cierra OBS y conserva la subcarpeta `library` al copiar la nueva versión. Mantén una copia de tus ZIP originales. La colección guarda la selección y el catálogo, pero las capas se guardan por separado. Las licencias de MediaPipe, Playwright y JSZip se incluyen junto a sus archivos.

## Prueba sin utilizar dispositivos reales

Con la carpeta `build/pelusa-obs` preparada, ejecuta `node tests/recording.mjs` y después `node tests/obs-start.cjs`. La primera orden necesita FFmpeg. La prueba usa una pista de vocales generada localmente y dispositivos simulados de Edge. Comprueba el reposo de la boca, las vocales, el inicio de la cámara, la espera del micrófono elegido y la liberación de la entrada de audio.

Ejecuta `node tests/obs-inputs.cjs` para probar dos micrófonos y dos cámaras simulados. Verifica el cambio independiente de entradas, la lista con la fuente oculta, la desconexión y la respuesta a una misma voz suave con distintas sensibilidades.

Ejecuta `node --test tests/obs-calibration.test.cjs` para verificar el cálculo de sensibilidad, los límites, las interrupciones y el rechazo de ajustes pendientes de otra entrada. Con el controlador preparado, `node tests/obs-calibration.cjs` prueba en Edge los dos pasos de la guía, dos micrófonos, la cancelación, el reintento, **Deshacer** y **Recuperar** mediante niveles simulados.

Ejecuta `node --test tests/obs-camera.test.mjs` para probar el centrado, el rechazo de muestras inestables, la sensibilidad de ambos ojos y los ajustes de una cámara anterior. Con el controlador preparado, `node tests/obs-camera.cjs` prueba la vista previa, los controles de cámara y los avisos del panel en Edge.

Con Lua 5.1 o LuaJIT, ejecuta `lua tests/obs-microphones.lua` desde la raíz para probar el módulo de preferencias con contenedores de datos simulados. Incluye migración, reinicio, micrófonos y cámaras con nombres idénticos, cambios rápidos y colecciones independientes.

Ejecuta `node tests/obs-characters.cjs` para probar la importación de Nube desde ZIP y carpeta, la detección de duplicados y el rechazo de paquetes dañados. Usa únicamente la carpeta de pruebas.

Ejecuta `node --test tests/obs-expressions.test.mjs` para verificar los nueve gestos, el guiño opcional y la prioridad de la voz. Con el controlador preparado, `node tests/obs-expressions.cjs` recorre el panel y `node tests/obs-expression-render.cjs` dibuja las poses de los tres personajes en el visor transparente.

Ejecuta `node tests/obs-panel.cjs` para comprobar la carga antes y después del controlador, las miniaturas existentes, el cambio con un clic, los atajos, la importación, la búsqueda, los selectores de entrada, el medidor, la sensibilidad, la reconexión y varios tamaños de ventana. La prueba usa una colección simulada en `build`.
