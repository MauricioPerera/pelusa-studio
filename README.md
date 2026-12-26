# Pelusa Studio

Convierte tu voz y tus gestos en la actuación de un personaje 2D para OBS. Pelusa Studio funciona en tu equipo, con el micrófono y la cámara que elijas. Incluye dos personajes, **Pelusa** y **Miso**.

**[Usar en OBS desde la web](https://mauricioperera.github.io/pelusa-studio/#obs)** · [Probar la demo](https://mauricioperera.github.io/pelusa-studio/#demo) · [Descargar para Windows x64 (ZIP portátil)](https://github.com/MauricioPerera/pelusa-studio/releases/latest/download/Pelusa-Studio-Windows-x64.zip) · [Ver versiones](https://github.com/MauricioPerera/pelusa-studio/releases)

![Pelusa y Miso mueven la cabeza, guiñan un ojo y saludan con las manos](docs/demo.webp)

## Probar en el navegador

Abre la [demo](https://mauricioperera.github.io/pelusa-studio/#demo) en Chrome o Edge actualizado. Puedes probar los gestos con los botones o activar **Micrófono** y **Cámara** por separado. Acepta el permiso de cada dispositivo que quieras usar.

- Habla para mover la boca de los dos personajes. En **Ajustes** puedes elegir las entradas y pulsar **Calibrar voz** para adaptar la sensibilidad al ambiente y a tu voz.
- Prueba las [nueve expresiones](https://mauricioperera.github.io/pelusa-studio/#expresiones) sin cámara o [calibra cada gesto](docs/GUIA.md#calibrar-el-rostro) con tu webcam. Puedes sonreír mientras hablas y asociar el guiño de cada ojo a su ceja.
- Mira al frente con los ojos abiertos y pulsa **Centrar**. Prueba a inclinar la cabeza, guiñar un ojo o levantar la mano. La primera vez que actives la cámara, el navegador cargará los modelos de seguimiento.
- Toca a Pelusa o a Miso para verlo solo. Pulsa **Ver a los dos** para volver al dúo.

El audio y el video se procesan en tu navegador. La demo no los graba ni los envía. Si OBS está desconectado, los dispositivos se apagan automáticamente al cambiar de pestaña o dejar la demo fuera de la pantalla.

## Usar en OBS sin descargar Pelusa Studio

1. En OBS 28 o posterior, abre **Herramientas → Ajustes del servidor WebSocket**. Habilita el servidor, mantén activada la autenticación y aplica los cambios.
2. Abre [Usar en OBS](https://mauricioperera.github.io/pelusa-studio/#obs) en Chrome o Edge en el mismo equipo. Antes del directo, copia la contraseña desde **Mostrar información de conexión**. Comprueba el puerto, pulsa **Conectar a OBS** y permite el acceso a la red local si se solicita.
3. Elige **Pelusa**, **Miso** o **Los dos**. Pulsa **Añadir a la escena actual** y activa los dispositivos que quieras usar. Puedes mover la fuente transparente y cambiar de personaje durante el directo.

Para añadirla a mano, usa una fuente **Navegador** con la URL `https://mauricioperera.github.io/pelusa-studio/obs.html` y un tamaño de 1080 × 1080. Mantén la pestaña de control abierta y conectada para enviar los movimientos. Al cambiar de pestaña, las entradas activas siguen funcionando hasta que pauses o desconectes. Si quieres que se oiga tu voz, configura el micrófono en el mezclador de OBS.

La [guía](docs/GUIA.md) incluye enlaces para colocar a los personajes por separado y ayuda para resolver problemas de conexión.

## Iniciar Pelusa con OBS en Windows

El [ZIP de Windows x64](https://github.com/MauricioPerera/pelusa-studio/releases/latest/download/Pelusa-Studio-Windows-x64.zip) incluye el panel **Personajes**, el visor transparente y el controlador. Extrae todo y abre **Configurar OBS.html** para copiar las rutas de tu carpeta. Necesitas OBS Studio con navegador y scripts Lua, y Microsoft Edge. Elige las entradas en el panel la primera vez. Al volver a iniciar OBS, el controlador puede retomar el seguimiento con el estudio cerrado.

Para conectar los dispositivos al abrir OBS, sigue la [guía del controlador local y del panel Personajes](obs/README.md). Una vez instalado, abre **Paneles → Personajes** y pulsa una miniatura para cambiar de personaje. Desde [**Voz y cámara**](obs/README.md#voz-y-cámara) puedes elegir las entradas y ajustar la sensibilidad de la boca con el medidor en vivo. Pulsa [**Calibrar**](obs/README.md#calibrar-la-sensibilidad) para medir cuatro segundos de ambiente y cinco de voz. OBS guarda [la sensibilidad y la calibración de cada micrófono](obs/README.md#sensibilidad-por-micrófono) en la colección de escenas y aplica su último ajuste al seleccionarlo.

En [**Calibrar cámara**](obs/README.md#calibrar-la-cámara), mira al frente y pulsa **Centrar cabeza**. Ajusta **Movimiento** y pulsa **Calibrar** junto a [cada ojo](obs/README.md#calibrar-cada-ojo) para medir los guiños por separado. OBS recuerda los tres porcentajes para cada cámara. Al abrir la cámara de nuevo, el seguimiento toma una referencia nueva.

En [**Expresiones**](obs/README.md#expresiones), elige un gesto y pulsa **Calibrar**. La cámara sigue tu sonrisa, labios, cejas y mejillas mientras el micrófono marca las vocales. También puedes asociar una ceja al guiño de ese lado. La detección de la lengua es experimental y empieza desactivada.

Con **Importar ZIP** puedes añadir tu propio personaje o probar con [Nube](examples/Nube.zip). Usa **Ctrl + Mayús + F9** para recorrer la galería y **Ctrl + Mayús + F10** para volver al último personalizado. El seguimiento funciona con Edge sin ventana y se puede detener al ocultar la fuente.

## Windows x64 sin instalación

1. Descarga **Pelusa-Studio-Windows-x64.zip** desde el enlace de arriba.
2. Haz clic derecho en el ZIP, elige **Extraer todo** y guarda la carpeta en un lugar donde puedas escribir.
3. Abre **Pelusa Studio.cmd** con doble clic. Mantén la carpeta `app` junto al archivo de inicio.

La versión portátil incluye Node.js y los modelos de seguimiento. Usa Microsoft Edge o Google Chrome del equipo. Si la ventana no aparece, abre [el panel local](http://127.0.0.1:17843/) en uno de esos navegadores.

Para probarlo sin cámara ni micrófono, ve a **Estudio → Cámara → Expresiones**, elige un gesto y pulsa **Probar**. En **Gestos y movimiento → Demo** verás también las manos y los guiños. Mantén pulsada una vocal del teclado en la pantalla principal para probar la boca.

Al actualizar, conserva la carpeta anterior, cierra el estudio y extrae el ZIP en una carpeta nueva. Copia `app/.pelusa/` si quieres recuperar tus personajes. [Cómo actualizar el controlador de OBS](obs/README.md#actualizar-el-controlador).

## Ejecutar desde el código fuente

Para trabajar con el repositorio o los archivos **Source code** de GitHub, usa [Node.js](https://nodejs.org/) 22 o superior y Chrome o Edge.

```sh
git clone https://github.com/MauricioPerera/pelusa-studio.git
cd pelusa-studio
node server.cjs
```

Abre [Pelusa Studio](http://127.0.0.1:17843/) en el navegador. Las bibliotecas necesarias están incluidas.

## Dale vida al personaje

1. Activa **Micrófono**, elige la entrada y pulsa **Calibrar · 9 s** para medir el ambiente y tu voz. En **Voz** puedes entrenar las cinco vocales y repetir el análisis con el mismo audio.
2. Activa **Cámara** y pulsa **Centrar** mirando al frente con ambos ojos abiertos. En **Gestos y movimiento** puedes calibrar cada ojo. En **Expresiones** puedes calibrar nueve gestos y usar una ceja para guiñar. La lengua es experimental y comienza desactivada.
3. En **Personajes**, elige un avatar o importa uno propio. Puedes empezar con [dos imágenes de Miso](docs/Miso-IA.zip) o con [sus piezas separadas](docs/Miso.zip).

## Transmitir con OBS desde el estudio de escritorio

Mantén el panel de Pelusa Studio abierto. En OBS, añade una fuente **Navegador** con la URL `http://127.0.0.1:17843/obs.html` y un tamaño de **1080 × 1080**. Colócala encima de la captura de pantalla y ajusta su tamaño y posición. La fuente muestra el personaje con fondo transparente y sin controles.

## Guías y datos locales

- [Dispositivos, calibración de voz, gestos y OBS](docs/GUIA.md)
- [Cómo crear y preparar un personaje con ayuda de IA](docs/CREAR-PERSONAJE.md)
- [Pruebas y creación de paquetes](https://github.com/MauricioPerera/pelusa-studio/blob/main/tests/README.md)

El servidor escucha en `127.0.0.1`. El audio y el video se procesan en tu equipo. Los personajes importados se guardan en `.pelusa/` (`app/.pelusa/` en la edición portátil) y los perfiles y preferencias en el navegador. Para cambiar de equipo, exporta el ZIP del personaje, el JSON del perfil y el WAV de calibración.

## Pruebas rápidas

Desde la raíz del repositorio puedes comprobar la voz, la mezcla de movimientos y el seguimiento sin dispositivos ni paquetes adicionales.

```sh
node --test tests/dsp.test.mjs tests/mixer.test.mjs tests/tracking.test.mjs
```

## Licencia

Pelusa Studio se distribuye bajo la [licencia MIT](LICENSE). Los [componentes de terceros](vendor/AVISOS.md) conservan sus respectivas licencias.
