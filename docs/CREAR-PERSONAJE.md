# Crear un personaje para Pelusa Studio con ayuda de una IA

Puedes empezar con dos imágenes transparentes o importar un ZIP con 11 capas y sus posiciones. Ambos caminos terminan en el mismo personaje editable. No necesitas instalar extensiones de OBS ni escribir código.

## Ruta rápida con dos imágenes

1. En **Personajes → Preparar instrucciones** escribe tu idea. En **1. Base**, copia el encargo y pégalo en una IA que genere imágenes transparentes. Descarga el resultado como `base.png`.
2. En **2. Gestos**, copia el segundo encargo y adjunta la base aprobada en la misma conversación. Descarga el resultado como `gestos.png`. Evita fotos de la pantalla o conversiones a JPG.
3. En **Importar personaje**, selecciona los dos PNG juntos o un ZIP que contenga ambos. Para ensayar, usa [Miso con dos imágenes](Miso-IA.zip).
4. Pulsa **Alinear cara**. Haz clic en el centro del ojo que ves a la izquierda, en el centro del ojo de la derecha y en el sitio donde iría el centro de la boca cerrada. Revisa cada pieza en el selector, mueve las que necesites y pulsa **Guardar y usar**.
5. Exporta el personaje con **ZIP**. La exportación incluye las 11 piezas ya separadas y las posiciones del editor.

La base es un busto cuadrado con los ojos blancos y la zona de la boca vacía. Si tu IA solo recibe texto, usa el encargo «Base» de la ruta detallada y después este segundo encargo.

> Genera gestos.png, una única hoja cuadrada de 1536 × 1536 con fondo transparente real. Conserva el trazo, color, volumen y luz del personaje de la base adjunta. Usa nueve celdas iguales en tres filas de tres columnas, sin dibujar la cuadrícula ni texto. En cada celda centra una única pieza, con un margen de al menos 15 % por los cuatro lados. Fila superior, de izquierda a derecha, boca cerrada, A abierta y E media. Fila central, I estirada, O redonda y U fruncida. Fila inferior, pupila izquierda con iris y brillo, pupila derecha con iris y brillo, un párpado opaco que tape un ojo completo. Sin el resto de la cara, sin fondo pintado.

| Fila de gestos.png | Izquierda | Centro | Derecha |
| --- | --- | --- | --- |
| 1 | Reposo | A | E |
| 2 | I | O | U |
| 3 | Pupila izquierda | Pupila derecha | Párpado cerrado |

La hoja debe medir de 384 a 4096 px por lado. El estudio divide la imagen en tercios y elimina el espacio transparente de cada celda. Si una pieza queda cortada, pide más espacio entre las celdas. Si el fondo se ve a cuadros incluso al importarlo, falta transparencia real. El párpado se duplica para los dos ojos. Para ojos asimétricos puedes sustituir una de las copias con **Cambiar PNG**.

## Ruta detallada con once capas

Usa esta opción si quieres controlar los párpados por separado, trabajar con un ilustrador o pedir a un agente que arme el paquete con código. La entrega incluye 11 PNG y un archivo de posición llamado `avatar.json`.

## Antes de generar

1. Abre **Personajes → Miso · 11 capas** y descomprime el ZIP. Mira `base.png` y las piezas por separado.
2. Elige un diseño original o material que puedas adaptar. Define silueta, paleta, ropa, material, forma de los ojos y dirección de la luz. Un personaje frontal con ojos redondos da más margen para mover las pupilas.
3. En **Preparar instrucciones**, escribe tu concepto y elige **ZIP de 11 capas**. Pulsa **Copiar instrucciones** y pégalas en una IA capaz de generar imágenes y manipular archivos. Adjunta la plantilla como referencia técnica. También puedes usar los pasos de abajo por separado y reunir los PNG en tu equipo.

## 1. Base

Sustituye el texto entre corchetes y utiliza este encargo.

> Genera una ilustración original de [mi concepto]. Quiero una sola vista de busto, centrada, mirando al frente, en PNG RGBA de 1024 × 1024. Deja un margen transparente alrededor de toda la silueta y el cuello centrado abajo. Usa iluminación fija desde arriba a la izquierda. Dibuja los dos ojos abiertos con sus blancos vacíos y el contorno definitivo. Reserva un espacio limpio bajo la nariz. Las pupilas y la boca se añadirán después. Sin manos delante de la cara, sin texto, sin marcas y sin sombras fuera del personaje. Exporta la base sin boca ni pupilas como base.png.

Revisa la transparencia sobre un fondo oscuro y otro claro. Un damero dibujado dentro de la imagen se verá en la transmisión. Tiene que ser transparencia real.

## 2. Ojos y párpados

Adjunta la base aprobada. Conserva esa misma imagen en todo el proceso.

> Usando la base adjunta como referencia de color y trazo, entrega en PNG transparentes individuales dos pupilas, cada una con iris y reflejos, y dos párpados cerrados. La dirección del brillo debe ser idéntica en las dos pupilas. Cada párpado debe cubrir todo el blanco del ojo correspondiente y tener una curva de cierre. Mantén opaco el interior del párpado. No incluyas el resto de la cara. Recorta solo el espacio vacío de cada pieza y deja un pequeño margen.

| Archivo | Contenido |
| --- | --- |
| `pupila-izq.png` | Iris y pupila del ojo que ves a tu izquierda |
| `pupila-der.png` | Iris y pupila del ojo que ves a tu derecha |
| `parpado-izq.png` | Ojo izquierdo cerrado |
| `parpado-der.png` | Ojo derecho cerrado |

Izquierda y derecha siempre se leen desde la pantalla. Si ambos lados usan la misma pieza, guarda dos copias con los nombres correspondientes. Evita invertir los reflejos. La aplicación mueve las pupilas y anima la aparición de los párpados.

## 3. Bocas

> Genera seis bocas del mismo personaje como recortes PNG transparentes independientes. Conserva el color del interior, la lengua, la dentadura, el grosor del contorno y el estilo de la base. Sin nariz ni cabeza. Todas deben apoyarse sobre el mismo centro debajo de la nariz. Varía la forma de los labios según la tabla adjunta. Si generas una hoja de expresiones, separa las celdas en archivos independientes y conserva el canal alfa.

| Archivo | Forma |
| --- | --- |
| `reposo.png` | Boca cerrada y relajada |
| `a.png` | Apertura amplia y vertical |
| `e.png` | Apertura media con comisuras separadas |
| `i.png` | Boca ancha, casi cerrada |
| `o.png` | Abertura redonda, alta |
| `u.png` | Labios fruncidos, pequeña abertura |

Para que la mandíbula parezca bajar, mantén el borde superior a una altura parecida y deja que el borde inferior se desplace más.

## 4. Posiciones y formato

Entra en **Importar personaje** y selecciona los 11 PNG a la vez. Si faltan coordenadas, el editor usa las de Miso como punto de partida. Elige una pieza, arrástrala o ajusta sus valores. Con el lienzo enfocado, las flechas mueven una unidad y Mayús + flecha mueve diez. La cruz rosa muestra el centro de giro. Prueba las vocales y el parpadeo. Guarda una copia y pulsa **ZIP** para obtener los archivos con las posiciones corregidas.

También puedes pedir a la IA que prepare el JSON. Este ejemplo corresponde a Miso.

```json
{
  "version": 1,
  "name": "Miso",
  "art": "miso",
  "pivot": [500, 784],
  "travel": [27, 22],
  "layers": {
    "base": [0, 0, 1000, 1000],
    "pupila-izq": [273, 382, 114, 117],
    "pupila-der": [607, 382, 114, 117],
    "parpado-izq": [204, 325, 232, 236],
    "parpado-der": [556, 325, 232, 236],
    "reposo": [419, 570, 156, 53],
    "a": [411, 553, 172, 157],
    "e": [399, 555, 196, 115],
    "i": [397, 568, 200, 68],
    "o": [437, 548, 120, 156],
    "u": [459, 563, 76, 100]
  }
}
```

- `layers` describe la caja de cada pieza mediante `[x, y, ancho, alto]` en un lienzo virtual de 1000 × 1000. El origen está arriba a la izquierda. X aumenta hacia la derecha y Y hacia abajo. Para pasar de píxeles a unidades, multiplica cada medida por 1000 y divide por el lado de la base en píxeles.
- `pivot` es el anclaje del cuello `[x, y]`. Ponlo justo bajo la mandíbula. La cruz rosa muestra el anclaje y la línea discontinua indica la separación aproximada entre cabeza y cuerpo. Ajusta **Cuello X** y **Cuello Y** hasta que el corte quede por debajo de la boca más abierta.
- Para un personaje propio cambia `art` a `"auto"`. Equivale a **Personalizada** en el editor. Los valores `"miso"` y `"pelusa"` usan contornos específicos de los personajes incluidos. Para la base del ejemplo Miso-IA selecciona **Miso · Traje** en **Articulación**.
- `travel` son los máximos desplazamientos horizontal y vertical de las pupilas desde su centro, de 0 a 150 unidades. Reduce el recorrido si se salen del ojo. Para una prueba conservadora usa `[12, 10]`.
- La base es cuadrada de 256 a 4096 px. Cada pieza debe medir como máximo 4096 px por lado. La suma de los PNG debe caber en 16 MiB y 24 megapíxeles. Para evitar archivos grandes, exporta las piezas pequeñas con el fondo transparente recortado. La resolución de la base puede ser mayor que la de las bocas.
- Guarda JSON válido en UTF-8. Usa solo los nombres indicados y números finitos. Cada caja debe caber dentro del lienzo. No incluyas ejecutables, enlaces, rutas externas ni datos personales. Comprime los doce archivos en un ZIP sin contraseña.

## 5. Cuerpo y manos opcionales

El formato básico ya permite inclinar la cabeza, guiñar cada ojo y mover dos manos. El estudio hace un corte curvo sobre la base a la altura del cuello y proporciona guantes de ejemplo. Una cabeza con barba, pelo largo o cuello oculto funciona mejor en capas separadas. Evita dibujar manos en reposo en la imagen de un personaje personalizado, porque se verían también al levantar los brazos.

### Torso fijo

En **Preparar instrucciones → Cuerpo aparte**, usa la base aprobada como referencia. Este paso reemplaza la base anterior por dos imágenes superpuestas. Ambas mantienen el tamaño cuadrado y la posición originales. No recortes los márgenes de estas capas.

> Entrega dos PNG transparentes alineados. En base.png deja solo la cabeza completa, el pelo y los ojos abiertos sin pupilas, sin boca ni cuello. En cuerpo.png dibuja solo el cuello y el torso fijos, sin brazos ni manos. Extiende el cuello por detrás de la mandíbula al menos un 10 % de la altura del lienzo. Conserva el encuadre y el tamaño. Al colocar base.png sobre cuerpo.png el personaje debe recuperar su silueta original.

La presencia de `cuerpo.png` desactiva el corte automático. El anclaje del cuello sigue controlando el giro de la cabeza. Si al girar aparece un hueco, prolonga el cuello hacia arriba en la capa del torso.

### Hoja de manos

Añade **3. Manos** a la conversación con la IA. Guarda la hoja completa como `manos.png`. Debe ser de proporciones 3 × 2, con celdas cuadradas y al menos 384 × 256 px en total. Se recomienda 1536 × 1024 px.

| Fila | Izquierda | Centro | Derecha |
| --- | --- | --- | --- |
| Superior | Palma abierta | Puño cerrado | V de victoria |
| Inferior | Pulgar arriba | Índice hacia arriba | Manga recta sin mano |

> Genera manos.png de 1536 × 1024. Usa seis celdas de 512 × 512 sin líneas ni texto. Sigue el orden de la tabla. Mantén el estilo, la luz y las proporciones de la referencia. Muestra la palma al espectador, el pulgar a la derecha y los dedos hacia arriba. En cada celda ubica el centro de la muñeca en (256, 410) y deja un margen de 24 px. En la última celda centra una manga vertical de 150 × 440 px con extremos redondos. Entrega transparencia real.

El motor refleja las poses para el lado opuesto y conecta la manga en el codo y la muñeca. La hoja se conserva entera. No recortes las celdas ni incluyas márgenes exteriores adicionales.

### Importación y prueba

Selecciona las imágenes opcionales junto con `base.png` y `gestos.png`, o añádelas al paquete de once capas. Puedes usar solo una de las dos. El estudio las reconoce por el nombre exacto y al exportar añade `"extras": ["cuerpo", "manos"]` al JSON si están ambas. El límite de tamaño incluye todas las imágenes. Comprueba **Movimiento** antes de guardar. Esta prueba del editor no cambia la salida de OBS hasta que guardes y uses el personaje.

## 6. Comprobación final

- El personaje en reposo tiene una sola boca y una pupila por ojo.
- En A, E, I, O y U no saltan el cuello, los ojos, el color ni la cámara.
- Al cerrar los ojos no quedan fragmentos blancos visibles. Cada párpado cubre solo su propio ojo.
- Al inclinar la cabeza el torso queda quieto, sin agujeros en el cuello.
- Al levantar una mano no se duplica la que estaba en reposo. Las cinco poses se conectan a la misma muñeca.
- La mirada extrema en horizontal y vertical mantiene las pupilas dentro de su silueta.
- Al importar el ZIP en una biblioteca nueva se ve igual. En OBS cambia el personaje sin necesidad de cambiar la URL.

Si la IA modifica la cabeza entre expresiones, vuelve a la base aprobada y pídele solamente las bocas. En el editor puedes cambiar un único PNG sin repetir las demás piezas.
