# Pelusa Studio

## Probar las expresiones en la web

Abre la [galería de expresiones](https://mauricioperera.github.io/pelusa-studio/#expresiones) y pulsa un gesto. La demo lo dibuja en Pelusa y Miso sin abrir la cámara ni el micrófono. Pulsa sobre uno de los personajes para verlo solo. En **Expresiones**, cambia de gesto en la lista o pulsa **Probar** para repetirlo.

### Calibrar el rostro

1. Activa **Cámara** en la [demo](https://mauricioperera.github.io/pelusa-studio/#demo). Mira al frente con los ojos abiertos. Si has cambiado de posición, pulsa **Centrar**.
2. En **Expresiones**, elige un gesto y pulsa **Calibrar**. Relaja el rostro, mantén el gesto cuando lo indique la guía y vuelve al reposo. Haz los gestos de la boca en silencio.
3. Revisa la medición y pulsa **Aplicar** para usar ese recorrido al 100 %. Si te cuesta activar el gesto, aumenta la sensibilidad. Si se activa solo, bájala. El 0 % desactiva ese gesto. La flecha circular recupera su configuración original.

Puedes sonreír, abrir la boca, lanzar un beso, levantar cada ceja, inflar las mejillas, fruncir el ceño, poner la boca triste o sacar la lengua. La lengua es experimental y empieza desactivada. Calíbrala con luz frontal. El color de los labios y las sombras pueden confundir la detección.

Para **guiñar con una ceja**, selecciona **Ceja izquierda** o **Ceja derecha** y marca la casilla del guiño. Levanta solo esa ceja. En **Ajustes** puedes modificar la sensibilidad del giro de cabeza y de cada párpado por separado.

### Adaptar la voz

Activa **Micrófono** y abre **Ajustes** con el botón de los controles deslizantes. Elige tu entrada y pulsa **Calibrar voz**. Guarda silencio cuatro segundos con tu ruido de fondo habitual y habla cinco segundos a volumen normal. La guía usa niveles de sonido. Solo aplica la sugerencia si pulsas **Aplicar**.

Al hablar, el micrófono controla las vocales y la cámara mantiene la expresión. Durante las pausas, prueba a abrir la boca sin decir nada. Los ajustes de cada cámara y micrófono se conservan en esta pestaña hasta que la recargues o cierres. Las mediciones de la demo y las del controlador local de OBS son independientes.

## OBS desde la web

Usa [el panel web](https://mauricioperera.github.io/pelusa-studio/#obs) en Chrome o Edge con OBS en el mismo equipo. No necesitas descargar Pelusa Studio. La fuente muestra solo al personaje o al dúo, con fondo transparente.

1. Abre **Herramientas → Ajustes del servidor WebSocket** en OBS. Activa **Habilitar servidor WebSocket**, conserva la autenticación y aplica los cambios. [OBS incluye WebSocket desde la versión 28](https://github.com/obsproject/obs-websocket#downloads).
2. Antes de compartir la pantalla, abre **Mostrar información de conexión**. Copia la contraseña del servidor al panel web y comprueba el puerto, normalmente `4455`. Cierra esa ventana de OBS antes del directo.
3. Pulsa **Conectar a OBS**. Si el navegador pregunta si la página puede acceder a la red local o a este equipo, permite la conexión. El panel solo se conecta a `127.0.0.1`. No guarda la contraseña ni la incluye en las URL.
4. Selecciona en OBS la escena de programa que quieras usar. Pulsa **Añadir a la escena actual** en la web. La fuente **Pelusa Studio · Web** aparece abajo a la derecha. Puedes arrastrarla y redimensionarla. Si ya existe en la escena, el botón conserva su posición y visibilidad.
5. Elige el personaje y activa **Micrófono**, **Cámara** o ambos. Mira al frente con los ojos abiertos para centrarte. Prueba una sonrisa en **Expresiones**. El visor transparente recibe los gestos de la demo. Para transmitir tu voz, añade el micrófono al mezclador de OBS.

Mantén abierta y conectada una sola pestaña del panel. Puedes cambiar de ventana. Con la conexión activa, los dispositivos continúan funcionando en segundo plano. **Pausa** apaga las entradas y mantiene la conexión. **Desconectar y apagar dispositivos** termina la sesión sin borrar la fuente. Al volver a abrir el panel basta con conectar y activar las entradas.

### Añadir la fuente a mano

En OBS agrega una [fuente Navegador](https://obsproject.com/kb/browser-source), desmarca **Archivo local** y usa 1080 × 1080. Copia la URL que corresponda. Para mostrar los movimientos también hace falta conectar el panel web.

| Salida | URL |
| --- | --- |
| Seguir la selección del panel | `https://mauricioperera.github.io/pelusa-studio/obs.html` |
| Pelusa | `https://mauricioperera.github.io/pelusa-studio/obs.html?avatar=pelusa` |
| Miso | `https://mauricioperera.github.io/pelusa-studio/obs.html?avatar=miso` |
| Los dos | `https://mauricioperera.github.io/pelusa-studio/obs.html?avatar=duo` |

Para colocar a Miso y Pelusa en esquinas distintas, crea dos fuentes con sus respectivos enlaces. Ambas reciben los movimientos de la misma persona. La URL de la fuente no tiene controles ni solicita permisos de cámara o micrófono.

### Si algo falla

- **No conecta**. Revisa que OBS esté abierto, el servidor esté habilitado y el puerto y la contraseña correspondan al equipo actual. Si denegaste el permiso de red local, revisa los permisos del sitio en el navegador y vuelve a conectar.
- **La fuente está vacía**. Espera a que carguen los dibujos, verifica que el ojo esté activado y usa **Actualizar** en las propiedades de la fuente. Comprueba también que la fuente esté encima de la captura de pantalla.
- **Solo ves los personajes en reposo**. Confirma que el panel diga **OBS conectado**. Pulsa **Saludar** para probar la conexión antes de usar los dispositivos. Si falta el movimiento de la boca, revisa el medidor y la sensibilidad del micrófono. El enlace local de la edición de escritorio requiere que esa aplicación esté abierta.

La voz y las imágenes se procesan en el navegador. La página envía a OBS los valores que dibujan el personaje, por ejemplo la forma de la boca y el giro de cabeza. El [evento de obs-browser](https://github.com/obsproject/obs-browser#obs-websocket-vendor) llega a todas las fuentes de navegador de OBS. La web no inicia emisiones ni grabaciones.

## Primera sesión en la edición de escritorio

1. En Windows x64, descarga **Pelusa-Studio-Windows-x64.zip**, elige **Extraer todo** y abre **Pelusa Studio.cmd** desde la carpeta extraída. La edición portátil incluye Node.js. Si usas el código fuente, ejecuta `node server.cjs` con Node.js 22 o superior y abre http://127.0.0.1:17843/ en Chrome o Edge.
2. En **Estudio**, enciende el interruptor de **Micrófono** y concede permiso. Elige la entrada por su nombre. Algunos navegadores muestran los nombres solo tras conceder permiso. Habla y busca movimiento en el medidor.
3. Enciende **Cámara**, selecciona la webcam y mira al frente. Pulsa **Centrar** con ambos ojos abiertos. La cámara controla la cabeza, la mirada, los párpados y las manos. La boca usa el micrófono. Puedes utilizar ambos canales de forma independiente.
4. Usa **Voz** para adaptar el detector y **Personajes** para cambiar de avatar o importar un ZIP.
5. Mantén el panel abierto si usas la salida de este estudio. Si prefieres controlar al personaje directamente desde OBS, sigue la guía **Configurar OBS.html** del ZIP. Para probar sin equipo físico, mantén pulsadas las teclas A, E, I, O, U o usa **Probar audio**.

## Cabeza, guiños y manos

En **Estudio → Cámara → Gestos y movimiento** ves el personaje y el estado del seguimiento. Pulsa **Guiño izq.**, **Guiño der.** o **Demo** para comprobarlo sin cámara. La prueba también se ve en OBS. Pulsa **Parar** o cierra la ventana para recuperar el control en vivo. La boca sigue disponible para hablar durante la prueba.

1. Mira de frente, sin inclinarte, y pulsa **Centrar**. Después inclina la cabeza a un lado y asiente. El cuello y el torso mantienen su posición. Con **Movimiento de cabeza** eliges la amplitud del movimiento. El 0 % anula los giros de cámara y conserva la mirada y los guiños.
2. Pulsa **Calibrar** junto a **Ojo izquierdo** o **Ojo derecho**. Empieza con ambos ojos abiertos, mantén un guiño cuando te lo pida y vuelve a abrirlos. Revisa la propuesta y pulsa **Aplicar**. Si al mirar abajo cierras los párpados del avatar, baja ese porcentaje. Si el guiño apenas se nota, súbelo.
3. Muestra una o dos manos completas a los lados de la cara. Mueve las muñecas despacio y separa los dedos para saludar. Prueba palma abierta, puño cerrado, V de victoria, pulgar arriba e índice levantado. El personaje sigue posición, inclinación y tamaño aproximado y elige entre esas cinco siluetas. El dibujo no reproduce cada articulación de los dedos.
4. Si los lados te resultan invertidos, cambia **Modo espejo**. Afecta a cabeza, mirada, guiños y manos. El modo inicial imita un espejo. Las preferencias se guardan en este navegador. **Restablecer** recupera los ajustes iniciales.

Ilumina la cara y las manos de frente. Si faltan gestos, incluye la muñeca, evita que las manos se crucen y comprueba el contador bajo **Cámara**. La primera activación carga dos modelos locales. Para reducir el uso del equipo puedes apagar **Seguimiento de manos** sin apagar la cámara ni el micrófono. Si las manos desaparecen del encuadre, los brazos regresan al reposo. Al perder la cara se detiene el giro y vuelve el parpadeo automático.

## Expresiones del estudio

En **Estudio → Cámara → Expresiones**, elige sonrisa, apertura de boca, beso, ceño, ceja izquierda o derecha, mejillas, boca triste o lengua. Pulsa **Probar** para ver el gesto sin dispositivos. También se muestra en la salida transparente.

Con la cámara encendida y el rostro visible, pulsa **Calibrar**. Relaja la cara, haz el gesto y vuelve al reposo. Haz las expresiones de la boca sin hablar. Pulsa **Aplicar** tras revisar la medición. Si te cuesta guiñar, selecciona la ceja del mismo lado y activa el guiño asistido. Para desactivar un gesto, baja su sensibilidad a cero. La lengua es experimental, necesita luz frontal y empieza desactivada.

El estudio recuerda los ajustes de cada cámara en el navegador. Al hablar, el micrófono marca las vocales mientras la cámara sigue tu expresión. Si se pierde el rostro, la voz sigue funcionando.

## Calibrar el micrófono

Para ajustar solo el umbral, enciende el micrófono en **Estudio** y pulsa **Calibrar · 9 s → Empezar**. Deja cuatro segundos de ruido de fondo y habla cinco segundos al volumen habitual. Se usan los niveles de sonido en memoria. Revisa la propuesta y pulsa **Aplicar**. El navegador recuerda el umbral de cada combinación de entrada y perfil. Si lo cambias a mano, vuelve a abrir la guía rápida y pulsa **Recuperar** para usar la última medición de esa combinación.

### Entrenar las cinco vocales

Ajusta el nivel del dispositivo a la distancia a la que vas a hablar. Desactiva el retorno de altavoces o usa auriculares. En **Voz** selecciona la entrada correcta y pulsa **Grabar calibración**. Tras la cuenta atrás, sigue el indicador sin decir el nombre de las letras.

| Segundos | Acción |
| --- | --- |
| 0 a 2 | Guarda silencio con el ruido habitual de la habitación |
| 2 a 4 | Sostén A |
| 4 a 6 | Sostén E |
| 6 a 8 | Sostén I |
| 8 a 10 | Sostén O |
| 10 a 12 | Sostén U |

Mantén la intensidad y la distancia. Al finalizar, revisa los niveles. **Aplicar a mi voz** guarda un perfil nuevo con el nombre que elijas. La asignación recuerda el micrófono elegido en este navegador. Si usas «Predeterminado» y cambias la entrada de Windows, vuelve a calibrar. Los cambios en los deslizadores se guardan en el perfil activo. Para conservar una referencia, usa el icono de guardar como antes de experimentar.

Con **Grabación libre** prueba una frase normal. Pulsa **Finalizar** y reproduce la misma frase tras cada ajuste. La línea horizontal representa el umbral. El color menta marca los bloques donde la boca está activa. Puedes desplazar el cursor para inspeccionar qué vocal eligió el detector. La reproducción puede sonar en el escritorio y llegar a OBS si capturas el sonido del sistema. El estudio apaga su entrada de micrófono durante la reproducción para evitar realimentación. Actívala otra vez para hablar en vivo.

En **Escuchar con** puedes comparar los ajustes que tenías al cargar la toma, los actuales y la calibración propuesta. El audio es el mismo en las tres pruebas. Observa cómo cambia la franja de vocales bajo la gráfica. Haz clic en un punto para ver la boca correspondiente. La propuesta se puede probar sin guardarla. Los deslizadores modifican el perfil activo y vuelven a mostrar **Ajustes actuales**.

**Mediciones CSV** exporta la variante seleccionada con una fila por cada 20 ms. Incluye tiempo de inicio, duración, nivel original y de análisis en dBFS, umbral, boca y un indicador de picos. Un pico de valor 1 indica que alguna muestra alcanzó al menos el 99,5 % de la escala digital. «Boca activa» mide el porcentaje de bloques con alguna vocal y no indica la precisión del reconocimiento.

## Qué ajustar

| Síntoma | Cambio de prueba |
| --- | --- |
| Reacciona al ventilador | Sube el umbral 3 dB, por ejemplo de −48 a −45 |
| La voz suave no abre la boca | Baja el umbral 3 dB o aumenta la ganancia de análisis |
| La boca vibra entre sílabas | Aumenta el tiempo de cierre en 20 ms o el margen de cierre en 1 dB |
| Mantiene una vocal demasiado tiempo | Reduce el tiempo de cambio en 20 ms o el suavizado en 5 puntos |
| Confunde dos vocales | Repite la guía sosteniendo cada sonido con el mismo micrófono |
| El medidor marca saturación | Reduce el volumen físico o la entrada de Windows y vuelve a grabar |

La ganancia de análisis afecta a la animación. El WAV mantiene el sonido capturado y el volumen del mezclador de OBS se controla allí.

## Repetir una prueba de forma determinista

**WAV** descarga la toma mono de 48 kHz y 16 bits. **Exportar** guarda el perfil JSON con los cinco patrones espectrales, el identificador de algoritmo y los seis ajustes. Son archivos distintos. Guarda ambos si quieres comparar.

- Para repetir la calibración, carga el WAV original de 12 segundos con el botón de carpeta y pulsa **Analizar guía**. No recortes el silencio inicial. Para reproducir una prueba con ajustes manuales, importa el perfil JSON y usa la misma toma.
- La versión `pelusa-48k-v1` usa bloques de 960 muestras, equivalentes a 20 ms, y ventanas espectrales de 40 ms. Las indicaciones de grabación y las decisiones de boca siguen el número de muestras capturadas.
- Por tramo se ignoran los primeros 400 ms y los últimos 300 ms. El nivel de fondo es el percentil 90 del silencio con un mínimo de −96 dBFS. Para cada vocal se conserva la señal por encima del mayor entre el percentil 70 menos 12 dB y el ruido más 6 dB. Se calcula un patrón de 18 bandas mediante medianas.
- Se usa el menor percentil 20 de las cinco vocales válidas como nivel de voz suave. Del nivel de voz se resta el 45 % de la separación respecto al fondo, limitado a 6–18 dB. El resultado queda al menos 4 dB por encima del fondo y entre −76 y −8 dBFS. Se redondea al dB más cercano.
- Una vocal debe tener al menos 500 ms de señal válida. La guía rechaza saturación grave, muestras sin voz, contraste insuficiente o patrones casi idénticos. Solo sustituye el perfil al confirmar el guardado.
- La misma señal PCM, versión y ajustes producen las mismas decisiones por bloque. El navegador, la sala y el propio micrófono pueden cambiar el audio de una toma nueva. La velocidad del dibujo y los parpadeos automáticos también pueden variar. La clasificación de cinco vocales es una aproximación para animar, no una transcripción.

## OBS y privacidad en la edición de escritorio

**Panel integrado en OBS para Windows.** Extrae el ZIP completo y abre **Configurar OBS.html** desde la carpeta extraída. La guía muestra las rutas del visor, del script y del panel. Configura la fuente y el panel una vez. En **Personajes → Voz y cámara**, selecciona las entradas que quieras usar y calíbralas. Puedes cerrar el estudio. La biblioteca y las preferencias del panel de OBS son independientes de las del estudio.

**Salida del estudio abierto.** Si usas este modo, deja desactivado el seguimiento del panel integrado para que no compita por los dispositivos.

Copia la dirección de **Salida OBS**. Añade **Navegador** en la escena, desactiva «Archivo local», pega http://127.0.0.1:17843/obs.html y usa un lienzo de 1080 × 1080. Ponlo sobre la captura de pantalla y escala conservando la proporción. La salida transparente no muestra los botones ni la cámara. Los fondos del estudio solo cambian la vista previa. Si ya tenías configurada la fuente de Pelusa, usa **Actualizar** en sus propiedades tras instalar esta versión.

OBS recibe los movimientos y el personaje activo por el servidor de este equipo. Para escuchar tu voz en la transmisión debes añadir la entrada de audio en el mezclador de OBS. El indicador «OBS conectado» cuenta clientes de la URL transparente, incluida una pestaña normal que la muestre. No confirma que estés emitiendo.

La imagen de la cámara y el audio de calibración se procesan en la página. Las grabaciones permanecen en memoria hasta cerrar, descartar o sustituir la toma. Los perfiles y las preferencias se guardan en el almacenamiento del navegador. Los personajes importados se guardan en `app/.pelusa` en la edición portátil y en `.pelusa` al ejecutar el código fuente. Guarda copias ZIP antes de moverlos. Los perfiles pueden contener rasgos derivados de tu voz. Decide con quién compartirlos.

Si dos paneles envían posturas simultáneas, conserva abierto solo el que vayas a usar. Cada canal da prioridad al panel nuevo que lo haya activado en último lugar. Si no hay señal, elige un dispositivo físico en lugar de un cable virtual. Si la cámara está ocupada, desactiva la captura directa de esa webcam en otras aplicaciones. Si acabas de actualizar, reinicia el servidor local y recarga tanto el panel del estudio como la fuente Navegador en OBS.

## Crear tus propios personajes

Ve a **Personajes → Preparar instrucciones** y usa el archivo **CREAR-PERSONAJE.md**. Empieza con dos imágenes como en **Miso-IA.zip** o usa **Miso.zip**, el ejemplo completo con las once piezas y el manifiesto. Si usas el ejemplo de dos imágenes de Miso, elige **Miso · Traje** en el editor. El editor permite alinear la cara, ajustar el cuello, probar el movimiento y guardar una copia. Para diseños propios puedes separar el torso y añadir una hoja de manos.
