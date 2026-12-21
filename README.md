# Brisa Karaoke

Karaoke gratuito para Windows con interfaz en español, letras sincronizadas y controles de voz y música. Incluye **City Lights**, una demo instrumental original de 44 segundos con letra en inglés.

**[Descargar Brisa para Windows en ZIP](https://github.com/YvnPretty/SONDTRACK/archive/refs/heads/main.zip)** · [Guía completa](LEEME.txt)

## Abrir en el navegador

**[Abrir Brisa en GitHub Pages](https://yvnpretty.github.io/SONDTRACK/)**

En **Mis canciones** puedes abrir seis versiones oficiales de YouTube y buscar una letra sincronizada compatible en LRCLIB o importar un LRC. Tus archivos anteriores de Windows no se copian automáticamente al navegador.

En **Buscar video** puedes abrir tus favoritas o pegar un enlace de YouTube para llevarlo al mismo karaoke. La búsqueda directa del catálogo de YouTube se activa con una clave de YouTube Data API v3 restringida a este sitio; la aplicación solo la conserva mientras la página permanezca abierta. Sin clave, puedes buscar en YouTube y pegar el enlace del video. Los videos deben permitir reproducción integrada.

La edición web abre la demo, reproduce tus archivos, sincroniza la letra y mezcla una pista vocal que tú importes. La biblioteca se guarda en el navegador. Las búsquedas en línea dependen de los catálogos externos. La generación de la guía hablada con voz del sistema requiere la edición de Windows.

## Cómo abrirlo en Windows

1. Descarga el ZIP y elige **Extraer todo** en el Explorador de Windows.
2. Abre la carpeta extraída y haz doble clic en **Abrir Karaoke.cmd**.
3. Elige **City Lights** y pulsa reproducir. La letra comienza a los cuatro segundos.

Probado con Python 3.13 y Microsoft Edge en Windows. El lanzador necesita que el comando `python` esté disponible. Solo usa la biblioteca estándar de Python. Para diagnosticar problemas puedes ejecutar `python -B karaoke.py` desde la carpeta del proyecto.

Brisa usa un servidor local de Python y abre el reproductor en el navegador. No abras `index.html` directamente desde el Explorador; usa el lanzador de Windows o el enlace de GitHub Pages.

## Practicar

- **Importar audio** permite seleccionar juntos el audio y un archivo LRC o TXT del mismo nombre. También puedes añadir la letra después desde **Letra**.
- **Buscar y cantar** consulta el catálogo público de Audius y busca letras en LRCLIB. La disponibilidad de audio, versiones y letras varía. Una cuenta verificada no acredita quién canta.
- **Añadir voz** permite vincular una pista vocal aislada con el mismo tempo e inicio que la instrumental. También puedes crear una guía hablada con una voz inglesa instalada en Windows y una letra LRC guardada.
- Usa **Espacio** para pausar, **F** para pantalla completa y las flechas para saltar cinco segundos. Los controles **− / +** ajustan el tiempo de la letra.

## Privacidad

Las canciones importadas y sus letras se guardan en `%LOCALAPPDATA%\BrisaKaraoke`. La reproducción local funciona sin conexión. Las funciones en línea envían la consulta o los datos de título y artista a los servicios indicados en la [guía](LEEME.txt). Usa grabaciones y letras que tengas permiso para utilizar.
