(function () {
  'use strict';
  var db = JC.db(), esc = JC.esc;
  var $ = function (id) { return document.getElementById(id); };
  var state = { tab: 'pendiente', res: [], blk: [] };

  // ---------- Utilidades ----------
  var toastT;
  function toast(t) {
    var el = $('toast'); el.textContent = t; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }
  function hoyISO() { return JC.iso(new Date()); }
  function waLink(r) {
    var num = JC.soloDigitos(r.whatsapp);
    var txt = 'Hola ' + r.nombre.split(' ')[0] + ', te escribo de jchavez.photo por tu sesión de graduación del ' + JC.fechaLarga(r.fecha) + ' (' + r.jornada.toLowerCase() + ').';
    return 'https://wa.me/502' + num + '?text=' + encodeURIComponent(txt);
  }
  function gcal(r) {
    var p = JC.PAQ[r.paquete] || { nombre: r.paquete, precio: '' };
    return JC.gcalLink({
      fecha: r.fecha, hora: (r.hora || '').slice(0, 5),
      titulo: 'Graduación – ' + r.nombre + ' (' + p.nombre + ')',
      lugar: r.universidad,
      detalles: 'Cliente: ' + r.nombre + '\nWhatsApp: ' + r.whatsapp + '\nCorreo: ' + r.correo +
                '\nPaquete: ' + JC.paquete(r.paquete) + '\nAnticipo 50% recibido.'
    });
  }

  // ---------- Sesión ----------
  function showLogin() { $('appView').hidden = true; $('loginView').hidden = false; }
  function showApp() { $('loginView').hidden = true; $('appView').hidden = false; cargar(); }

  function verificar() {
    return db.rpc('is_admin').then(function (res) {
      if (res.error || !res.data) {
        return db.auth.signOut().then(function () {
          showLogin();
          var e = $('loginErr'); e.textContent = 'Esta cuenta no tiene acceso al panel.'; e.hidden = false;
        });
      }
      showApp();
    });
  }

  db.auth.getSession().then(function (r) {
    if (r.data && r.data.session) verificar(); else showLogin();
  });

  $('loginForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var f = ev.target, err = $('loginErr'), btn = $('loginBtn');
    err.hidden = true;
    if (!f.email.value || !f.password.value) { err.textContent = 'Escribe tu correo y contraseña.'; err.hidden = false; return; }
    btn.disabled = true; btn.textContent = 'Entrando…';
    db.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value }).then(function (res) {
      if (res.error) { err.textContent = 'Correo o contraseña incorrectos.'; err.hidden = false; return; }
      f.password.value = '';
      return verificar();
    }).then(function () { btn.disabled = false; btn.textContent = 'Entrar'; });
  });

  $('logout').addEventListener('click', function () { db.auth.signOut().then(showLogin); });

  // ---------- Datos ----------
  function cargar() {
    return Promise.all([
      db.from('reservations').select('*').order('fecha', { ascending: true }).order('created_at', { ascending: true }),
      db.from('blocked_slots').select('*').gte('fecha', hoyISO()).order('fecha', { ascending: true })
    ]).then(function (out) {
      if (out[0].error) { toast('No se pudieron cargar las reservas.'); console.error(out[0].error); }
      if (out[1].error) { console.error(out[1].error); }
      state.res = out[0].data || [];
      state.blk = out[1].data || [];
      render();
    });
  }

  // ---------- Pestañas ----------
  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () {
      state.tab = t.getAttribute('data-tab');
      document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('on', x === t); });
      render();
    });
  });

  function render() {
    var hoy = hoyISO();
    var pend = state.res.filter(function (r) { return r.estado === 'pendiente' && r.fecha >= hoy; });
    var conf = state.res.filter(function (r) { return r.estado === 'confirmada' && r.fecha >= hoy; });
    var hist = state.res.filter(function (r) { return r.estado === 'cancelada' || r.fecha < hoy; }).reverse();
    $('cPend').textContent = pend.length;
    $('cConf').textContent = conf.length;

    var isBlk = state.tab === 'bloqueos';
    $('blkView').hidden = !isBlk;
    $('resView').hidden = isBlk;
    if (isBlk) { renderBloqueos(); return; }

    var list = state.tab === 'pendiente' ? pend : state.tab === 'confirmada' ? conf : hist;
    var view = $('resView');
    if (!list.length) {
      var msg = { pendiente: 'No hay solicitudes pendientes.', confirmada: 'Aún no hay sesiones confirmadas.', historial: 'El historial está vacío.' }[state.tab];
      view.innerHTML = '<p class="empty">' + msg + '</p>';
      return;
    }
    view.innerHTML = list.map(card).join('');
    list.forEach(bind);
  }

  function card(r) {
    var hoy = hoyISO();
    var acciones = '';
    if (r.estado === 'pendiente' && r.fecha >= hoy) {
      acciones =
        '<label>Hora exacta (la que cuadraste por WhatsApp)<input class="fld" type="time" data-hora="' + r.id + '"></label>' +
        '<button class="btn gold" type="button" data-confirm="' + r.id + '">Confirmar anticipo</button>' +
        '<a class="btn ghost" href="' + esc(waLink(r)) + '" target="_blank" rel="noopener">Escribir por WhatsApp</a>' +
        '<button class="btn danger" type="button" data-cancel="' + r.id + '">Cancelar solicitud</button>';
    } else if (r.estado === 'confirmada') {
      acciones =
        '<a class="btn gold" href="' + esc(gcal(r)) + '" target="_blank" rel="noopener">Agregar a mi Google Calendar</a>' +
        '<a class="btn ghost" href="' + esc(waLink(r)) + '" target="_blank" rel="noopener">Escribir por WhatsApp</a>' +
        (r.fecha >= hoy ? '<button class="btn danger" type="button" data-cancel="' + r.id + '">Cancelar sesión</button>' : '');
    }
    var cuando = JC.fechaLarga(r.fecha);
    cuando = cuando.charAt(0).toUpperCase() + cuando.slice(1);
    return '<article class="res ' + r.estado + '" id="r-' + r.id + '">' +
      '<div>' +
        '<span class="pill ' + r.estado + '">' + r.estado + '</span>' +
        '<h3 class="sf" style="margin-top:12px">' + esc(r.nombre) + '</h3>' +
        '<p class="when">' + esc(cuando) + ' · ' + esc(r.jornada) + (r.hora ? ' · ' + esc(JC.hora12(r.hora.slice(0, 5))) : '') + '</p>' +
        '<div class="meta">' +
          '<p><b>Paquete</b>' + esc(JC.paquete(r.paquete)) + '</p>' +
          '<p><b>Universidad</b>' + esc(r.universidad) + '</p>' +
          '<p><b>WhatsApp</b><a href="' + esc(waLink(r)) + '" target="_blank" rel="noopener">' + esc(r.whatsapp) + '</a></p>' +
          '<p><b>Correo</b><a href="mailto:' + esc(r.correo) + '">' + esc(r.correo) + '</a></p>' +
        '</div>' +
      '</div>' +
      (acciones ? '<div class="actions">' + acciones + '</div>' : '') +
    '</article>';
  }

  function bind(r) {
    var el = $('r-' + r.id); if (!el) return;
    var c = el.querySelector('[data-confirm]');
    if (c) c.addEventListener('click', function () { confirmar(r, el, c); });
    var x = el.querySelector('[data-cancel]');
    if (x) x.addEventListener('click', function () { cancelar(r, x); });
  }

  // ---------- Confirmar ----------
  function confirmar(r, el, btn) {
    var inp = el.querySelector('[data-hora]');
    if (!inp.value) { inp.classList.add('err'); inp.focus(); toast('Escribe la hora exacta antes de confirmar.'); setTimeout(function () { inp.classList.remove('err'); }, 1800); return; }
    btn.disabled = true; btn.textContent = 'Confirmando…';
    db.rpc('confirm_reservation', { p_id: r.id, p_hora: inp.value }).then(function (res) {
      if (res.error) {
        var m = String(res.error.message || '');
        toast(m.indexOf('NO_DISPONIBLE') > -1 ? 'Esa jornada ya está ocupada o el día ya tiene 2 sesiones.' : 'No se pudo confirmar. Intenta de nuevo.');
        btn.disabled = false; btn.textContent = 'Confirmar anticipo';
        return;
      }
      var rc = Object.assign({}, r, { estado: 'confirmada', hora: inp.value });
      var link = JC.gcalLink({ fecha: rc.fecha, hora: rc.hora, titulo: 'Sesión de graduación – jchavez.photo', lugar: rc.universidad,
                               detalles: 'Paquete: ' + JC.paquete(rc.paquete) + '\nWhatsApp jchavez.photo: 3520 5023' });
      return JC.enviar(JC.CFG.tplCliente, {
        correo: rc.correo,
        asunto: '¡Tu fecha está confirmada! – jchavez.photo',
        contenido: JC.correoConfirmada(rc, link)
      }).then(function () { toast('Confirmada. Le enviamos el correo al cliente.'); },
              function (e) { console.warn(e); toast('Confirmada, pero el correo no se pudo enviar.'); })
        .then(function () {
          // Abrir directo la confirmada para agregarla al calendario
          state.tab = 'confirmada';
          document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-tab') === 'confirmada'); });
          return cargar();
        }).then(function () {
          var card = $('r-' + r.id);
          if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            var a = card.querySelector('.actions');
            if (a) a.insertAdjacentHTML('afterbegin', '<p class="ok-msg">✓ Jornada bloqueada en la página</p>');
          }
        });
    });
  }

  // ---------- Cancelar (doble toque para evitar errores) ----------
  function cancelar(r, btn) {
    if (!btn.classList.contains('sure')) {
      var txt = btn.textContent;
      btn.classList.add('sure'); btn.textContent = '¿Seguro? Toca otra vez';
      setTimeout(function () { btn.classList.remove('sure'); btn.textContent = txt; }, 3500);
      return;
    }
    btn.disabled = true;
    db.from('reservations').update({ estado: 'cancelada' }).eq('id', r.id).then(function (res) {
      if (res.error) { toast('No se pudo cancelar.'); btn.disabled = false; return; }
      toast(r.estado === 'confirmada' ? 'Sesión cancelada. La jornada quedó libre.' : 'Solicitud cancelada.');
      cargar();
    });
  }

  // ---------- Bloqueos ----------
  function renderBloqueos() {
    var box = $('blkList');
    if (!state.blk.length) { box.innerHTML = '<p class="empty">No tienes días bloqueados.</p>'; return; }
    box.innerHTML = state.blk.map(function (b) {
      var f = JC.fechaLarga(b.fecha); f = f.charAt(0).toUpperCase() + f.slice(1);
      return '<div class="blk-row"><div><p class="t">' + esc(f) + ' · ' + esc(b.jornada || 'Día completo') + '</p>' +
        (b.nota ? '<p class="n">' + esc(b.nota) + '</p>' : '') + '</div>' +
        '<button class="btn danger" type="button" data-unblock="' + b.id + '" style="min-height:44px;padding:0 18px;font-size:13px">Quitar</button></div>';
    }).join('');
    box.querySelectorAll('[data-unblock]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        btn.disabled = true;
        db.from('blocked_slots').delete().eq('id', btn.getAttribute('data-unblock')).then(function (res) {
          if (res.error) { toast('No se pudo quitar.'); btn.disabled = false; return; }
          toast('Bloqueo quitado.'); cargar();
        });
      });
    });
  }

  var bf = $('blkForm');
  bf.fecha.min = hoyISO();
  bf.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!bf.fecha.value) { bf.fecha.classList.add('err'); setTimeout(function () { bf.fecha.classList.remove('err'); }, 1800); return; }
    db.from('blocked_slots').insert({ fecha: bf.fecha.value, jornada: bf.jornada.value || null, nota: bf.nota.value.trim() || null }).then(function (res) {
      if (res.error) { toast('No se pudo bloquear.'); console.error(res.error); return; }
      toast('Bloqueado.'); bf.reset(); cargar();
    });
  });
})();
