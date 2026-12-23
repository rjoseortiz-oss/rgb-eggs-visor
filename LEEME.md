# RGB Eggs para Safari

Visor de iPhone con reloj del siguiente ciclo, contador de nidos, orden Mayor ×, Reciente, Raro y Genera, tarjetas de animales y JOIN manual. Se actualiza cada ocho segundos con la app abierta. La demostración es independiente y sus tarjetas no abren partidas. El nombre en la pantalla de inicio es **RGB Eggs** y el icono es el huevo con radar RGB que proporcionó el propietario.

La tarjeta usa los colores del visor verde de escritorio y distingue Silver, Gold y Rainbow. Un Divino de más de $50B/s muestra el sello dorado. Todas las tarjetas con un hallazgo superior a $60B/s muestran un borde animado de colores y zoom del animal. El botón JOIN se vuelve dorado al abrir la tarjeta. Cada fila que supera el límite lleva una línea de color bajo el importe. Respeta el ajuste de movimiento reducido del iPhone. En la demostración hay ejemplos a ambos lados de los umbrales, incluido un resultado de $60B/s exactos.

## Probar en Windows

Requiere Node.js 22 o superior. Abre una terminal en esta carpeta y ejecuta:

```powershell
node preview.mjs
```

Abre `http://127.0.0.1:4173/?demo=1` para ver las tarjetas de demostración. Usa `http://127.0.0.1:4173/` para conectarte en vivo. En la PC de RGB Eggs, el servidor local toma el identificador de su Emisor de `%LOCALAPPDATA%\RadarHuevosCapturas\emitter-id.json`. En otra PC, configura `EMITTER_IDS` con el identificador del Emisor autorizado antes de iniciar Node. Puedes indicar más de un Emisor propio separando sus identificadores con comas.

```powershell
node --test radar.test.mjs
```

## Publicar para iPhone

La carpeta está preparada para Cloudflare Workers con archivos estáticos. Puede publicarse en un subdominio `workers.dev` de tu cuenta sin comprar un dominio. Configura la variable `EMITTER_IDS` con el identificador del Emisor que quieres mostrar. Guarda el resto de valores del canal en el Emisor. El backend resuelve las invitaciones en cada actualización y entrega al navegador los resultados y el contador. El proyecto incluye `wrangler.jsonc` para desplegarlo con Wrangler o conectando un repositorio en el panel de Cloudflare.

Para instalación en iPhone, abre el enlace HTTPS publicado en Safari. Pulsa **Compartir → Añadir a pantalla de inicio**, activa **Abrir como app web** si aparece y pulsa **Añadir**. [Guía de Apple](https://support.apple.com/en-az/guide/iphone/iphea86e5236/26/ios/26) · [Archivos estáticos de Cloudflare Workers](https://developers.cloudflare.com/workers/static-assets/binding/)

Con el sitio publicado, quien tenga su URL puede consultar el visor. Para un grupo cerrado, protege el sitio con acceso por invitación antes de compartirlo. JOIN depende de que Roblox esté instalado y de que acepte el enlace en ese iPhone. La app abre incluso si el radar se desconecta y muestra un aviso hasta que vuelve a responder.
