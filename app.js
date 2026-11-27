(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Menú translúcido al bajar ----------
  var nav = document.getElementById('nav');
  var mcta = document.getElementById('mcta');
  var booking = document.getElementById('agendar');
  var hero = document.getElementById('inicio');

  // ---------- Empezar siempre desde arriba al cargar o refrescar ----------
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  var hashInicial = location.hash;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  window.scrollTo(0, 0);
  window.addEventListener('pageshow', function (e) { if (e.persisted) window.scrollTo(0, 0); });

  // ---------- Botones del menú: llegar exacto al contenido, sin # en la dirección ----------
  var DESTINOS = {
    '#inicio': null,
    '#portafolio': '#portafolio .story',
    '#paquetes': '#paquetes .rv',
    '#proceso': '#proceso .rv',
    '#agendar': '#agendar .rv'
  };
  function irA(hash) {
    if (!(hash in DESTINOS)) return false;
    var sel = DESTINOS[hash];
    if (!sel) { window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); return true; }
    var target = document.querySelector(sel);
    if (!target) return false;
    // Mostrar ya en su lugar lo que hay en esa sección (sin la animación que lo desplaza)
    var sec = document.querySelector(hash);
    sec.querySelectorAll('.rv').forEach(function (el) { el.classList.add('instant', 'show'); });
    requestAnimationFrame(function () {
      sec.querySelectorAll('.rv.instant').forEach(function (el) { el.classList.remove('instant'); });
    });
    var head = nav.getBoundingClientRect().height;
    var gap = window.innerWidth <= 860 ? 20 : 36;
    var top = target.getBoundingClientRect().top + window.scrollY - head - gap;
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
    // Si algo cambió de tamaño mientras bajaba (fotos cargando), corregir al final
    var fix = function () {
      window.removeEventListener('scrollend', fix);
      var off = target.getBoundingClientRect().top - head - gap;
      if (Math.abs(off) > 4) window.scrollTo({ top: Math.max(0, window.scrollY + off), behavior: 'smooth' });
    };
    if ('onscrollend' in window) window.addEventListener('scrollend', fix);
    else setTimeout(fix, 900);
    return true;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    if (irA(a.getAttribute('href'))) e.preventDefault();
  });

  // ---------- Revelado al hacer scroll ----------
  var rv = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('show'); io.unobserve(e.target); }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    rv.forEach(function (el) { io.observe(el); });
  } else {
    rv.forEach(function (el) { el.classList.add('show'); });
  }

  // ---------- Parallax suave en fotos ----------
  var px = Array.prototype.slice.call(document.querySelectorAll('.px'));
  var ticking = false;
  function onScroll() {
    var vh = window.innerHeight;
    nav.classList.toggle('scrolled', window.scrollY > 20);
    if (!reduce) {
      px.forEach(function (img) {
        var r = img.parentElement.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) return;
        var p = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2); // -1 a 1
        p = Math.max(-1, Math.min(1, p));
        img.style.transform = 'translate3d(0,' + (p * 5).toFixed(2) + '%,0) scale(' + (1.12 - (1 - Math.abs(p)) * 0.06).toFixed(3) + ')';
      });
    }
    // Ocultar botón fijo del teléfono al llegar a la agenda
    var b = booking.getBoundingClientRect();
    var inHero = hero.getBoundingClientRect().bottom > vh * 0.35;
    mcta.classList.toggle('hide', inHero || (b.top < vh * 0.85 && b.bottom > 0));
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  // ---------- Agenda (conectada a Supabase + correos con EmailJS) ----------
  var MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  var DIAS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
  var JORNADAS = ['Mañana', 'Tarde', 'Noche'];

  var state = { m: 0, sel: null, shift: null, ocupado: {}, sending: false };
  var $ = function (id) { return document.getElementById(id); };
  var daysEl = $('days'), monthEl = $('month'), shiftEl = $('shift'), selText = $('selText');
  var sendBtn = $('send'), form = $('form'), modal = $('modal'), pkgSel = $('pkg'), errMsg = $('errMsg');
  var shiftBtns = shiftEl.querySelectorAll('[data-shift]');

  function today() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // Estado de un día: { dia: bool, jornadas: {Mañana:true...}, confirmadas: n }
  function infoDia(key) {
    var o = state.ocupado[key] || { dia: false, jornadas: {}, confirmadas: 0 };
    var libres = JORNADAS.filter(function (j) { return !o.jornadas[j]; });
    var lleno = o.dia || o.confirmadas >= 2 || libres.length === 0;
    return { lleno: lleno, libres: lleno ? [] : libres, parcial: !lleno && libres.length < 3 };
  }

  function cargarMes() {
    var t = today();
    var base = new Date(t.getFullYear(), t.getMonth() + state.m, 1);
    var fin = new Date(base.getFullYear(), base.getMonth() + 1, 0);
    daysEl.classList.add('loading');
    var p;
    try {
      p = JC.db().rpc('get_availability', { p_from: iso(base), p_to: iso(fin) });
    } catch (e) { p = Promise.resolve({ error: e }); }
    return p.then(function (res) {
      if (res.error) { console.warn('Disponibilidad:', res.error); return; }
      var pref = iso(base).slice(0, 7);
      Object.keys(state.ocupado).forEach(function (k) { if (k.indexOf(pref) === 0) delete state.ocupado[k]; });
      (res.data || []).forEach(function (r) {
        var o = state.ocupado[r.fecha] || (state.ocupado[r.fecha] = { dia: false, jornadas: {}, confirmadas: 0 });
        if (r.jornada === 'Día') o.dia = true; else o.jornadas[r.jornada] = true;
        if (r.tipo === 'reserva') o.confirmadas++;
      });
    }).then(function () {
      daysEl.classList.remove('loading');
      renderCal(); renderSel();
    });
  }

  function renderCal() {
    var t = today();
    var base = new Date(t.getFullYear(), t.getMonth() + state.m, 1);
    var y = base.getFullYear(), mo = base.getMonth();
    var lead = (base.getDay() + 6) % 7;
    var dim = new Date(y, mo + 1, 0).getDate();
    monthEl.textContent = MESES[mo] + ' ' + y;
    $('prev').disabled = state.m === 0;
    daysEl.innerHTML = '';
    for (var i = 0; i < lead; i++) {
      var e = document.createElement('span'); e.className = 'cd e'; daysEl.appendChild(e);
    }
    for (var d = 1; d <= dim; d++) {
      var dt = new Date(y, mo, d);
      var key = iso(dt);
      var inf = infoDia(key);
      var st = dt < t ? 'off' : (inf.lleno ? 'blk' : 'ok');
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = d;
      b.className = 'cd ' + st + (st === 'ok' && inf.parcial ? ' part' : '') + (state.sel && state.sel.key === key ? ' on' : '');
      b.disabled = st !== 'ok';
      b.setAttribute('aria-label', d + ' de ' + MESES[mo] + (st === 'ok' ? (inf.parcial ? ', algunas jornadas libres' : ', disponible') : ', no disponible'));
      if (st === 'ok') {
        (function (dt, key) {
          b.addEventListener('click', function () {
            state.sel = { key: key, label: DIAS[dt.getDay()] + ' ' + dt.getDate() + ' de ' + MESES[dt.getMonth()].toLowerCase() };
            if (state.shift && infoDia(key).libres.indexOf(state.shift) < 0) state.shift = null;
            hideErr(); renderCal(); renderSel();
          });
        })(dt, key);
      }
      daysEl.appendChild(b);
    }
  }

  function renderSel() {
    var libres = state.sel ? infoDia(state.sel.key).libres : [];
    if (!state.sel) {
      selText.textContent = 'Elige un día en el calendario';
      shiftEl.hidden = true;
    } else {
      var l = state.sel.label;
      selText.textContent = l.charAt(0).toUpperCase() + l.slice(1) + (state.shift ? ' · ' + state.shift : '');
      shiftEl.hidden = false;
    }
    shiftBtns.forEach(function (b) {
      var j = b.getAttribute('data-shift');
      var on = j === state.shift;
      var ocupada = !!state.sel && libres.indexOf(j) < 0;
      b.disabled = !state.sel || ocupada;
      b.classList.toggle('on', on);
      b.classList.toggle('taken', ocupada);
      b.innerHTML = '<span class="sh">' + j + '</span>';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', j + (ocupada ? ', ocupado' : ''));
    });
    sendBtn.disabled = state.sending || !(state.sel && state.shift);
  }

  shiftBtns.forEach(function (b) {
    b.addEventListener('click', function () { state.shift = b.getAttribute('data-shift'); hideErr(); renderSel(); });
  });

  // Botones "Reservar este paquete" → eligen el paquete en el formulario
  document.querySelectorAll('[data-pkg]').forEach(function (a) {
    a.addEventListener('click', function () { pkgSel.value = a.getAttribute('data-pkg'); });
  });

  $('prev').addEventListener('click', function () { if (state.m > 0) { state.m--; renderCal(); cargarMes(); } });
  $('next').addEventListener('click', function () { state.m++; renderCal(); cargarMes(); });

  function flag(f) { f.classList.add('err'); f.focus(); setTimeout(function () { f.classList.remove('err'); }, 1800); }
  function showErr(t) { errMsg.textContent = t; errMsg.hidden = false; }
  function hideErr() { errMsg.hidden = true; }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (state.sending || !(state.sel && state.shift)) return;
    var req = form.querySelectorAll('[required]');
    for (var i = 0; i < req.length; i++) {
      if (!req[i].value.trim() || !req[i].checkValidity()) { flag(req[i]); return; }
    }
    var wa = JC.soloDigitos(form.whatsapp.value);
    if (wa.length < 8) { flag(form.whatsapp); return; }

    var r = {
      fecha: state.sel.key, jornada: state.shift, paquete: pkgSel.value,
      universidad: form.universidad.value.trim(), nombre: form.nombre.value.trim(),
      whatsapp: form.whatsapp.value.trim(), correo: form.correo.value.trim().toLowerCase()
    };

    state.sending = true; hideErr();
    sendBtn.textContent = 'Enviando…'; renderSel();

    var call;
    try {
      call = JC.db().rpc('create_reservation', {
        p_fecha: r.fecha, p_jornada: r.jornada, p_paquete: r.paquete, p_universidad: r.universidad,
        p_nombre: r.nombre, p_whatsapp: r.whatsapp, p_correo: r.correo
      });
    } catch (e) { call = Promise.resolve({ error: e }); }

    call.then(function (res) {
      if (res.error) {
        var m = String(res.error.message || '');
        if (m.indexOf('NO_DISPONIBLE') > -1) {
          showErr('Esa jornada acaba de ocuparse. Por favor elige otro horario o día.');
          state.shift = null; state.ocupado = {}; cargarMes();
        } else {
          showErr('No se pudo enviar tu solicitud. Intenta de nuevo o escríbeme por WhatsApp al 3520 5023.');
        }
        throw new Error('stop');
      }
      // Correos (si fallan, la reserva igual queda guardada)
      var p1 = JC.enviar(JC.CFG.tplCliente, {
        correo: r.correo,
        asunto: 'Recibí tu solicitud de sesión – jchavez.photo',
        contenido: JC.correoSolicitud(r)
      });
      var p2 = JC.enviar(JC.CFG.tplFotografo, {
        nombre: r.nombre, whatsapp: r.whatsapp, whatsapp_limpio: wa, correo: r.correo,
        fecha: JC.fechaLarga(r.fecha), horario: r.jornada, paquete: JC.paquete(r.paquete), universidad: r.universidad
      });
      return Promise.all([p1.catch(function (e) { console.warn('Correo cliente:', e); }),
                          p2.catch(function (e) { console.warn('Correo fotógrafo:', e); })]);
    }).then(function () {
      var l = state.sel.label;
      $('mFecha').textContent = l.charAt(0).toUpperCase() + l.slice(1);
      $('mJornada').textContent = state.shift;
      $('mPaquete').textContent = (JC.PAQ[r.paquete] && JC.PAQ[r.paquete].corto) || JC.paquete(r.paquete);
      $('mCorreo').textContent = r.correo;
      abrirModal();
    }).catch(function () { /* error ya mostrado */ }).then(function () {
      state.sending = false; sendBtn.textContent = 'Solicitar reserva'; renderSel();
    });
  });

  var lastFocus = null;
  function abrirModal() {
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('lock');
    requestAnimationFrame(function () { requestAnimationFrame(function () { modal.classList.add('open'); }); });
    setTimeout(function () { $('mClose').focus({ preventScroll: true }); }, 400);
  }
  function cerrarModal() {
    modal.classList.remove('open');
    document.body.classList.remove('lock');
    setTimeout(function () { modal.hidden = true; }, 450);
    // Dejar la agenda lista para otra reserva y con la disponibilidad al día
    state.sel = null; state.shift = null; form.reset();
    state.ocupado = {}; renderCal(); renderSel(); cargarMes();
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  $('mClose').addEventListener('click', cerrarModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) cerrarModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) cerrarModal(); });

  $('year').textContent = new Date().getFullYear();
  renderCal(); renderSel(); cargarMes();

  // ---------- Fotos de la página (las que el fotógrafo cambia desde el panel) ----------
  try {
    JC.db().from('site_photos').select('slot,path').then(function (res) {
      (res.data || []).forEach(function (r) {
        var img = document.querySelector('img[data-slot="' + r.slot + '"]');
        if (!img) return;
        var url = JC.fotoUrl(r.path);
        var pre = new Image();
        pre.onload = function () {
          img.classList.add('swap');
          setTimeout(function () { img.src = url; img.classList.remove('swap'); }, 250);
        };
        pre.src = url;
      });
    });
  } catch (e) { /* sin conexión: quedan las fotos de ejemplo */ }

  // Si llegó desde otra página con #agendar o #paquetes, bajar ahí
  if (hashInicial && hashInicial in DESTINOS) setTimeout(function () { irA(hashInicial); }, 450);
})();
