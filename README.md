# Pelusa Studio

Convierte tu voz y tus gestos en la actuación de un personaje 2D para OBS. Pelusa Studio funciona en tu equipo, con el micrófono y la cámara que elijas. Incluye dos personajes, **Pelusa** y **Miso**.

![Pelusa y Miso mueven la cabeza, guiñan un ojo y saludan con las manos](docs/demo.webp)

## Primeros pasos

Necesitas [Node.js](https://nodejs.org/) 22 o superior y Chrome o Edge. Los modelos de seguimiento y las bibliotecas necesarias para usar el estudio están incluidos.

```sh
git clone https://github.com/MauricioPerera/pelusa-studio.git
cd pelusa-studio
node server.cjs
```

Abre [Pelusa Studio](http://127.0.0.1:17843/) en el navegador. Para probarlo sin cámara ni micrófono, ve a **Estudio → Cámara → Gestos y movimiento → Demo**. Mantén pulsada una vocal del teclado para probar la boca.

También puedes descargar [el ZIP del repositorio](https://github.com/MauricioPerera/pelusa-studio/archive/refs/heads/main.zip) y extraerlo. En Windows, con Node.js instalado, abre **Pelusa Studio.cmd**. Si ya tienes la edición portátil para Windows x64, el ejecutable de Node.js viene incluido.

## Dale vida al personaje

1. Activa **Micrófono**, concede permiso y elige la entrada. En **Voz** puedes grabar una calibración, ajustar la sensibilidad y repetir el análisis con el mismo audio.
2. Activa **Cámara** y pulsa **Centrar** mirando al frente con ambos ojos abiertos. El personaje puede girar la cabeza con el torso fijo, seguir tu mirada, guiñar cada ojo y mover ambas manos.
3. En **Personajes**, elige un avatar o importa uno propio. Puedes empezar con [dos imágenes de Miso](docs/Miso-IA.zip) o con [sus piezas separadas](docs/Miso.zip).

## Transmitir con OBS

Mantén el panel de Pelusa Studio abierto. En OBS, añade una fuente **Navegador** con la URL `http://127.0.0.1:17843/obs.html` y un tamaño de **1080 × 1080**. Colócala encima de la captura de pantalla y ajusta su tamaño y posición. La fuente muestra el personaje con fondo transparente y sin controles.

## Guías y datos locales

- [Dispositivos, calibración de voz, gestos y OBS](docs/GUIA.md)
- [Cómo crear y preparar un personaje con ayuda de IA](docs/CREAR-PERSONAJE.md)
- [Pruebas y creación de paquetes](https://github.com/MauricioPerera/pelusa-studio/blob/main/tests/README.md)

El servidor escucha en `127.0.0.1`. El audio y el video se procesan en tu equipo. Los personajes importados se guardan en `.pelusa/` y los perfiles y preferencias en el navegador. Para cambiar de equipo, exporta el ZIP del personaje, el JSON del perfil y el WAV de calibración.

## Pruebas rápidas

Desde la raíz del repositorio puedes comprobar la voz, la mezcla de movimientos y el seguimiento sin dispositivos ni paquetes adicionales.

```sh
node --test tests/dsp.test.mjs tests/mixer.test.mjs tests/tracking.test.mjs
```

## Licencia

Pelusa Studio se distribuye bajo la [licencia MIT](LICENSE). Los [componentes de terceros](vendor/AVISOS.md) conservan sus respectivas licencias.
