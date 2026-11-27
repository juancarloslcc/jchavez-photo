// Genera un evento de calendario (.ics) que iPhone, Android, Mac y Outlook abren directo.
// Uso: /api/evento?t=Titulo&d=2026-12-12&h=10:30&dur=3&loc=Lugar&desc=Detalles
module.exports = function (req, res) {
  var q = req.query || {};
  var d = String(q.d || '');
  var h = String(q.h || '08:00');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{1,2}:\d{2}$/.test(h)) {
    res.statusCode = 400; res.end('Fecha u hora inválida'); return;
  }
  var dur = Math.min(12, Math.max(1, parseFloat(q.dur) || 3));
  var p = d.split('-').map(Number), hm = h.split(':').map(Number);
  // Guatemala es UTC-6 todo el año (sin horario de verano)
  var start = new Date(Date.UTC(p[0], p[1] - 1, p[2], hm[0] + 6, hm[1]));
  var end = new Date(start.getTime() + dur * 3600 * 1000);
  function f(x) { return x.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  function esc(s) { return String(s || '').slice(0, 900).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function fold(line) { var out = [], s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74); } out.push(s); return out.join('\r\n'); }
  var uid = f(start) + '-' + Math.random().toString(36).slice(2) + '@jchavez.photo';
  var lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//jchavez.photo//Agenda//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + f(new Date()),
    'DTSTART:' + f(start), 'DTEND:' + f(end),
    'SUMMARY:' + esc(q.t || 'Sesión de graduación – jchavez.photo'),
    'LOCATION:' + esc(q.loc), 'DESCRIPTION:' + esc(q.desc),
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Recordatorio', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ].map(fold);
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="sesion-jchavez-photo.ics"');
  res.setHeader('Cache-Control', 'no-store');
  res.end(lines.join('\r\n') + '\r\n');
};
