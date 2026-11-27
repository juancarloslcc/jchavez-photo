# jchavez.photo

Página del fotógrafo jchavez.photo: portafolio de graduaciones, paquetes y agenda en línea.

## Archivos
- `index.html`, `styles.css`, `app.js` — página pública
- `admin.html`, `admin.js` — panel privado (jchavez-photo.vercel.app/admin)
- `config.js` — llaves públicas de Supabase y EmailJS (compartido)
- `supabase.sql` — tablas y seguridad de la agenda (se pega una sola vez en Supabase)
- `supabase-fotos.sql` — fotos de la página y galería (se pega una sola vez en Supabase)
- `galeria.html`, `galeria.js` — página pública /galeria
- `api/evento.js` — genera el evento de calendario (.ics) para iPhone, Android y computadora
- `vercel.json` — permite abrir /admin sin ".html"
- `img/` — fotos optimizadas

## Cómo funciona la agenda
1. El cliente escoge día, jornada (mañana/tarde/noche), paquete y deja sus datos.
2. Se guarda como **pendiente** y llegan dos correos (cliente y fotógrafo) por EmailJS.
3. En el panel, el fotógrafo pone la hora exacta y toca **Confirmar anticipo**:
   se bloquea la jornada, al cliente le llega "¡Tu fecha está confirmada!" y aparece el botón de Google Calendar.
4. Máximo 2 sesiones confirmadas por día; al llegar a 2, el día se bloquea completo.
5. En "Bloquear días" puede apartar un día completo o una jornada.

El público nunca puede ver nombres, teléfonos ni correos: solo qué jornadas están ocupadas.
