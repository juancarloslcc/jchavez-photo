(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Menú translúcido al bajar ----------
  var nav = document.getElementById('nav');
  var mcta = document.getElementById('mcta');
  var booking = document.getElementById('agendar');
  var hero = document.getElementById('inicio');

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

  // ---------- Agenda (demostración) ----------
  // Por ahora los días ocupados son de ejemplo. Luego vendrán de Supabase (panel del fotógrafo).
  var MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  var DIAS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
  var OCUPADOS = [5, 12, 13, 19, 26];
  var PAQ = { esencial: 'Esencial (Q700)', signature: 'Signature (Q900)', legacy: 'Legacy (Q1,100)', grupal: 'Graduarse juntos (Q525 por persona)' };

  var state = { m: 0, sel: null, shift: null };
  var $ = function (id) { return document.getElementById(id); };
  var daysEl = $('days'), monthEl = $('month'), shiftEl = $('shift'), selText = $('selText');
  var sendBtn = $('send'), form = $('form'), done = $('done'), pkgSel = $('pkg');
  var shiftBtns = shiftEl.querySelectorAll('[data-shift]');

  function today() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }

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
      var st = (dt < t || dt.getDay() === 0) ? 'off' : (OCUPADOS.indexOf(d) > -1 ? 'blk' : 'ok');
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = d;
      var key = y + '-' + mo + '-' + d;
      b.className = 'cd ' + st + (state.sel && state.sel.key === key ? ' on' : '');
      b.disabled = st !== 'ok';
      b.setAttribute('aria-label', d + ' de ' + MESES[mo] + (st === 'ok' ? ', disponible' : ', no disponible'));
      if (st === 'ok') {
        (function (dt, key) {
          b.addEventListener('click', function () {
            state.sel = { key: key, label: DIAS[dt.getDay()] + ' ' + dt.getDate() + ' de ' + MESES[dt.getMonth()].toLowerCase() };
            renderCal(); renderSel();
          });
        })(dt, key);
      }
      daysEl.appendChild(b);
    }
  }

  function renderSel() {
    if (!state.sel) {
      selText.textContent = 'Elige un día en el calendario';
      shiftEl.hidden = true;
    } else {
      var l = state.sel.label;
      selText.textContent = l.charAt(0).toUpperCase() + l.slice(1) + (state.shift ? ' · ' + state.shift : '');
      shiftEl.hidden = false;
    }
    shiftBtns.forEach(function (b) {
      var on = b.getAttribute('data-shift') === state.shift;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    sendBtn.disabled = !(state.sel && state.shift);
  }

  shiftBtns.forEach(function (b) {
    b.addEventListener('click', function () { state.shift = b.getAttribute('data-shift'); renderSel(); });
  });

  // Botones "Reservar este paquete" → eligen el paquete en el formulario
  document.querySelectorAll('[data-pkg]').forEach(function (a) {
    a.addEventListener('click', function () { pkgSel.value = a.getAttribute('data-pkg'); });
  });

  $('prev').addEventListener('click', function () { if (state.m > 0) { state.m--; renderCal(); } });
  $('next').addEventListener('click', function () { state.m++; renderCal(); });

  function flag(f) { f.classList.add('err'); f.focus(); setTimeout(function () { f.classList.remove('err'); }, 1800); }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!(state.sel && state.shift)) return;
    var req = form.querySelectorAll('[required]');
    for (var i = 0; i < req.length; i++) {
      if (!req[i].value.trim() || !req[i].checkValidity()) { flag(req[i]); return; }
    }
    // Demostración: aquí se guardará la reserva en Supabase y se enviarán los correos (EmailJS).
    $('doneText').textContent = 'Recibí tu solicitud para el ' + state.sel.label + ' (' + state.shift.toLowerCase() + '), paquete ' + PAQ[pkgSel.value] + '. Te escribiré por WhatsApp para confirmar y coordinar el 50% de anticipo.';
    form.hidden = true; done.hidden = false;
  });

  $('again').addEventListener('click', function () {
    state.sel = null; state.shift = null; form.reset();
    done.hidden = true; form.hidden = false;
    renderCal(); renderSel();
  });

  $('year').textContent = new Date().getFullYear();
  renderCal(); renderSel();
})();
