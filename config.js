// Configuración compartida de jchavez.photo (página pública y panel)
// Estas llaves son públicas por diseño: pueden ir en la página.
window.JC = (function () {
  var CFG = {
    supabaseUrl: 'https://jklcufrixghuerikcryw.supabase.co',
    supabaseKey: 'sb_publishable_8mOKA-bSc7UW_PGro-JDiA_I8y7jnmC',
    emailjsPublicKey: 'M_jPABNcPEKXfXVaF',
    emailjsService: 'service_9cpyx16',
    tplCliente: 'template_06mtqyb',     // plantilla comodín: {{asunto}} / {{{contenido}}} / {{correo}}
    tplFotografo: 'template_f82u1yq',   // aviso al fotógrafo
    whatsapp: '50235205023',
    tz: 'America/Guatemala'
  };

  var PAQ = {
    esencial:  { nombre: 'Esencial',          precio: 'Q700' },
    signature: { nombre: 'Signature',         precio: 'Q900' },
    legacy:    { nombre: 'Legacy',            precio: 'Q1,100' },
    grupal:    { nombre: 'Graduarse juntos',  precio: 'Q525 por persona', corto: 'Graduarse juntos · Q525 c/u' }
  };
  var MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  var DIAS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fechaLarga(s) {
    var d = typeof s === 'string' ? parseISO(s) : s;
    return DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear();
  }
  function hora12(t) {
    if (!t) return '';
    var p = t.split(':'), h = +p[0], m = p[1];
    var suf = h < 12 ? 'a.m.' : 'p.m.';
    h = h % 12 || 12;
    return h + ':' + m + ' ' + suf;
  }
  function paquete(k) { var p = PAQ[k]; return p ? p.nombre + ' (' + p.precio + ')' : k; }
  function soloDigitos(s) { return String(s || '').replace(/\D/g, '').replace(/^502(?=\d{8}$)/, ''); }

  // Enlace "Agregar a Google Calendar" (evento de 3 horas)
  function gcalLink(o) {
    var d = parseISO(o.fecha), hp = (o.hora || '08:00').split(':');
    var start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), +hp[0], +hp[1]);
    var end = new Date(start.getTime() + 3 * 3600 * 1000);
    function f(x) { return x.getFullYear() + pad(x.getMonth() + 1) + pad(x.getDate()) + 'T' + pad(x.getHours()) + pad(x.getMinutes()) + '00'; }
    var q = new URLSearchParams({
      action: 'TEMPLATE',
      text: o.titulo,
      dates: f(start) + '/' + f(end),
      ctz: CFG.tz,
      details: o.detalles || '',
      location: o.lugar || ''
    });
    return 'https://calendar.google.com/calendar/render?' + q.toString();
  }

  // ---------- Correos al cliente (HTML con el estilo de la página) ----------
  function filas(rows) {
    return rows.map(function (r, i) {
      var bt = i ? 'border-top:1px solid #1e2738;' : '';
      return '<tr><td style="padding:10px 0;color:#A9B1C2;' + bt + '">' + esc(r[0]) + '</td>' +
             '<td style="padding:10px 0;text-align:right;' + bt + (r[2] ? 'color:#C9A86A;' : '') + '">' + esc(r[1]) + '</td></tr>';
    }).join('');
  }
  function marco(inner) {
    return '<div style="background:#070B14;padding:32px 16px;font-family:Arial,sans-serif">' +
      '<div style="max-width:520px;margin:0 auto;background:#0B1220;border:1px solid #3a3424;border-radius:16px;padding:36px 28px;color:#F6F1E7">' +
      '<p style="margin:0;text-align:center;letter-spacing:6px;font-size:18px;font-family:Georgia,serif">JCHAVEZ<span style="color:#C9A86A">.</span>PHOTO</p>' +
      inner +
      '<p style="margin:28px 0 0;text-align:center;font-size:13px;color:#8F98AB">WhatsApp 3520 5023 · Instagram @jchavez.photo</p>' +
      '</div></div>';
  }
  function correoSolicitud(r) {
    return marco(
      '<h1 style="margin:28px 0 8px;font-family:Georgia,serif;font-weight:normal;font-size:28px;text-align:center">¡Hola, ' + esc(r.nombre) + '!</h1>' +
      '<p style="margin:0 0 24px;text-align:center;color:#C7CCD8;line-height:1.6">Recibí tu solicitud para tu sesión de graduación. Estos son los detalles:</p>' +
      '<table style="width:100%;border-collapse:collapse;font-size:15px;color:#F6F1E7">' +
      filas([['Fecha', fechaLarga(r.fecha)], ['Horario', r.jornada], ['Paquete', paquete(r.paquete), 1], ['Universidad', r.universidad]]) +
      '</table>' +
      '<p style="margin:24px 0 0;color:#C7CCD8;line-height:1.6;font-size:14px">Te escribiré por WhatsApp para confirmar la hora exacta. Recuerda que la fecha queda apartada con el <b style="color:#F6F1E7">50% de anticipo</b>, y el otro 50% se cancela el día de la graduación o el día de la entrega de las fotos.</p>'
    );
  }
  function correoConfirmada(r, link) {
    return marco(
      '<div style="text-align:center;margin:28px 0 0;font-size:40px">🎓</div>' +
      '<h1 style="margin:12px 0 8px;font-family:Georgia,serif;font-weight:normal;font-size:28px;text-align:center">¡Tu fecha está confirmada, ' + esc(r.nombre) + '!</h1>' +
      '<p style="margin:0 0 24px;text-align:center;color:#C7CCD8;line-height:1.6">Recibí tu anticipo. Tu sesión quedó apartada:</p>' +
      '<table style="width:100%;border-collapse:collapse;font-size:15px;color:#F6F1E7">' +
      filas([['Fecha', fechaLarga(r.fecha)], ['Hora', hora12(r.hora), 1], ['Paquete', paquete(r.paquete)], ['Lugar', r.universidad]]) +
      '</table>' +
      '<div style="text-align:center;margin-top:28px"><a href="' + esc(link) + '" style="display:inline-block;background:#C9A86A;color:#0B1220;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:999px">Agregar a mi calendario</a></div>' +
      '<p style="margin:24px 0 0;color:#C7CCD8;line-height:1.6;font-size:14px;text-align:center">El otro 50% se cancela el día de la graduación o el día de la entrega de las fotos. ¡Nos vemos pronto!</p>'
    );
  }

  function enviar(tpl, params) {
    if (!window.emailjs) return Promise.reject(new Error('EmailJS no cargó'));
    return window.emailjs.send(CFG.emailjsService, tpl, params, { publicKey: CFG.emailjsPublicKey });
  }

  function db() {
    if (!window.supabase) throw new Error('Supabase no cargó');
    if (!window.__jcdb) window.__jcdb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey);
    return window.__jcdb;
  }


  // ---------- Fotos ----------
  function fotoUrl(path) { return CFG.supabaseUrl + '/storage/v1/object/public/fotos/' + path; }

  // Comprime una foto en el navegador: devuelve { blob, w, h }
  function comprimir(file, maxLado, calidad) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, maxLado / Math.max(w, h));
        var cw = Math.round(w * s), ch = Math.round(h * s);
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
        var ctx = cv.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, cw, ch);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { b ? resolve({ blob: b, w: cw, h: ch }) : reject(new Error('No se pudo comprimir')); }, 'image/jpeg', calidad || 0.84);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Formato no compatible')); };
      img.src = url;
    });
  }

  // ---------- Calendario universal (.ics: iPhone, Android, Mac, Outlook) ----------
  function icsLink(o, origin) {
    var q = new URLSearchParams({
      t: o.titulo, d: o.fecha, h: (o.hora || '08:00').slice(0, 5), dur: String(o.horas || 3),
      loc: o.lugar || '', desc: o.detalles || ''
    });
    return (origin || location.origin) + '/api/evento?' + q.toString();
  }


  // Une las dos últimas palabras de cada párrafo/título para que nunca quede una palabra sola abajo
  var hechos = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
  var NB = ' ';
  function pegar(txt) {
    var prev;
    // el guion largo se queda con la palabra anterior (nunca empieza una línea)
    txt = txt.replace(/[ \u00A0]+([–—])[ \u00A0]+/g, NB + '$1 ');
    // 1) palabras de 1-2 letras se pegan a la siguiente (y, a, de, el, mi, tu…)
    do { prev = txt; txt = txt.replace(/(^|[\s (“"¿¡])([^\s ]{1,2}) (?=\S)/g, '$1$2' + NB); } while (txt !== prev);
    // 2) primera palabra corta de una oración se pega a la siguiente (Mi objetivo, Los grandes…)
    txt = txt.replace(/([.!?:;]["”»]?[\s ]+)([^\s ]{1,3}) (?=\S)/g, '$1$2' + NB);
    // palabra corta al final de un fragmento (antes de una negrita) se pega a lo que sigue
    txt = txt.replace(/(^|[\s\u00A0])([^\s\u00A0]{1,2}) $/, '$1$2' + NB);
    // 3) números con su palabra (2 semanas, 15 minutos)
    txt = txt.replace(/(\d+) (?=[A-Za-zÁÉÍÓÚáéíóúñÑ])/g, '$1' + NB);
    return txt;
  }
  function noViudas(root) {
    (root || document).querySelectorAll('p, li, h1, h2, h3, h4, .when, .cap, label, .note, .shift-note').forEach(function (el) {
      if (el.closest('.btn, input, select, textarea, .ts, .tab, .logo')) return;
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], n;
      while ((n = w.nextNode())) if (n.data.trim() && !n.parentNode.closest('input,select,textarea,option')) nodes.push(n);
      if (!nodes.length) return;
      nodes.forEach(function (t) { if (!(hechos && hechos.has(t))) { var v = pegar(t.data); if (v !== t.data) t.data = v; } });
      // la última palabra nunca queda sola en la última línea
      var last = nodes[nodes.length - 1];
      if (!(hechos && hechos.has(last))) {
        var t = last.data.replace(/\s+$/, ''), i = t.lastIndexOf(' ');
        if (i > 0 && t.length - i < 16) last.data = t.slice(0, i) + NB + t.slice(i + 1) + last.data.slice(t.length);
      }
      if (hechos) nodes.forEach(function (x) { hechos.add(x); });
    });
  }
  if (document.readyState !== 'loading') setTimeout(noViudas, 0);
  else document.addEventListener('DOMContentLoaded', function () { noViudas(); });

  return {
    CFG: CFG, PAQ: PAQ, MESES: MESES, DIAS: DIAS,
    esc: esc, iso: iso, parseISO: parseISO, fechaLarga: fechaLarga, hora12: hora12,
    paquete: paquete, soloDigitos: soloDigitos, gcalLink: gcalLink,
    correoSolicitud: correoSolicitud, correoConfirmada: correoConfirmada,
    enviar: enviar, db: db, fotoUrl: fotoUrl, comprimir: comprimir, icsLink: icsLink, noViudas: noViudas
  };
})();
