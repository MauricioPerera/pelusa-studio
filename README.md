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

## Windows x64 sin instalación

1. Descarga **Pelusa-Studio-Windows-x64.zip** desde el enlace de arriba.
2. Haz clic derecho en el ZIP, elige **Extraer todo** y guarda la carpeta en un lugar donde puedas escribir.
3. Abre **Pelusa Studio.cmd** con doble clic. Mantén la carpeta `app` junto al archivo de inicio.

La versión portátil incluye Node.js y los modelos de seguimiento. Usa Microsoft Edge o Google Chrome del equipo. Si la ventana no aparece, abre [el panel local](http://127.0.0.1:17843/) en uno de esos navegadores.

Para probarlo sin cámara ni micrófono, ve a **Estudio → Cámara → Gestos y movimiento → Demo**. Mantén pulsada una vocal del teclado para probar la boca.

## Ejecutar desde el código fuente

Para trabajar con el repositorio o los archivos **Source code** de GitHub, usa [Node.js](https://nodejs.org/) 22 o superior y Chrome o Edge.

```sh
git clone https://github.com/MauricioPerera/pelusa-studio.git
cd pelusa-studio
node server.cjs
```

Abre [Pelusa Studio](http://127.0.0.1:17843/) en el navegador. Las bibliotecas necesarias están incluidas.

## Dale vida al personaje

1. Activa **Micrófono**, concede permiso y elige la entrada. En **Voz** puedes grabar una calibración, ajustar la sensibilidad y repetir el análisis con el mismo audio.
2. Activa **Cámara** y pulsa **Centrar** mirando al frente con ambos ojos abiertos. El personaje puede girar la cabeza con el torso fijo, seguir tu mirada, guiñar cada ojo y mover ambas manos.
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
