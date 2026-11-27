(function () {
  'use strict';
  var db = JC.db(), esc = JC.esc;
  var $ = function (id) { return document.getElementById(id); };
  var state = { tab: 'pendiente', res: [], blk: [], slots: {}, gal: [] };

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

  function ics(r) {
    var p = JC.PAQ[r.paquete] || { nombre: r.paquete };
    return JC.icsLink({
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
      db.from('blocked_slots').select('*').gte('fecha', hoyISO()).order('fecha', { ascending: true }),
      db.from('site_photos').select('*'),
      db.from('gallery').select('*').order('position', { ascending: true }).order('created_at', { ascending: true })
    ]).then(function (out) {
      state.slots = {}; (out[2].data || []).forEach(function (s) { state.slots[s.slot] = s.path; });
      state.gal = out[3].data || [];
      $('cGal').textContent = state.gal.length;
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

    var t = state.tab;
    $('blkView').hidden = t !== 'bloqueos';
    $('fotosView').hidden = t !== 'fotos';
    $('galView').hidden = t !== 'galeria';
    $('resView').hidden = ['bloqueos', 'fotos', 'galeria'].indexOf(t) > -1;
    if (t === 'bloqueos') { renderBloqueos(); return; }
    if (t === 'fotos') { renderSlots(); return; }
    if (t === 'galeria') { renderGaleria(); return; }

    var list = state.tab === 'pendiente' ? pend : state.tab === 'confirmada' ? conf : hist;
    var view = $('resView');
    if (!list.length) {
      var msg = { pendiente: 'No hay solicitudes pendientes.', confirmada: 'Aún no hay sesiones confirmadas.', historial: 'El historial está vacío.' }[state.tab];
      view.innerHTML = '<p class="empty">' + msg + '</p>';
      return;
    }
    view.innerHTML = list.map(card).join('');
    list.forEach(bind);
    JC.noViudas(view);
  }

  function card(r) {
    var hoy = hoyISO();
    var acciones = '';
    if (r.estado === 'pendiente' && r.fecha >= hoy) {
      acciones =
        '<label>Hora acordada con el cliente<input class="fld" type="time" data-hora="' + r.id + '"></label>' +
        '<button class="btn gold" type="button" data-confirm="' + r.id + '">Confirmar anticipo</button>' +
        '<a class="btn ghost" href="' + esc(waLink(r)) + '" target="_blank" rel="noopener">Escribir por WhatsApp</a>' +
        '<button class="btn danger" type="button" data-cancel="' + r.id + '">Cancelar solicitud</button>';
    } else if (r.estado === 'confirmada') {
      acciones =
        '<a class="btn gold" href="' + esc(ics(r)) + '">Agregar a mi calendario</a>' +
        '<a class="cal-alt" href="' + esc(gcal(r)) + '" target="_blank" rel="noopener">o abrir en Google Calendar</a>' +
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
      var link = JC.icsLink({ fecha: rc.fecha, hora: rc.hora, titulo: 'Sesión de graduación – jchavez.photo', lugar: rc.universidad,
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

  // =====================================================================
  //  FOTOS DE LA PÁGINA
  // =====================================================================
  var SLOTS = [
    { k: 'portada', n: 'Portada', w: 'La foto grande del inicio de la página.', tip: 'Recomendado: foto vertical, con la persona al centro.', def: 'img/birrete.jpg' },
    { k: 'port1', n: 'Portafolio 1 — El escenario', w: 'Primera foto del portafolio, junto a "Tu campus, en su mejor luz".', def: 'img/pasillo.jpg' },
    { k: 'port2', n: 'Portafolio 2 — La actitud', w: 'Segunda foto del portafolio, junto a "Editorial, nunca rígido".', def: 'img/escaleras.jpg' },
    { k: 'port3', n: 'Portafolio 3 — La emoción', w: 'Tercera foto del portafolio, junto a "Colores reales. Recuerdos reales."', def: 'img/hortensias.jpg' },
    { k: 'gala', n: 'De la ceremonia a la gala', w: 'La foto de la sección "Más que una toga".', def: 'img/vestido.jpg' }
  ];
  var pend = {}; // archivo elegido pero no guardado, por espacio

  function renderSlots() {
    var box = $('slots');
    box.innerHTML = SLOTS.map(function (s) {
      var src = pend[s.k] ? pend[s.k].preview : (state.slots[s.k] ? JC.fotoUrl(state.slots[s.k]) : s.def);
      var botones = pend[s.k]
        ? '<button class="btn gold" type="button" data-save="' + s.k + '">Guardar</button><button class="btn ghost" type="button" data-cancel-slot="' + s.k + '">Cancelar</button>'
        : '<label class="btn ghost" style="cursor:pointer">Cambiar foto<input type="file" accept="image/*" data-pick="' + s.k + '" hidden></label>';
      return '<article class="slot"><div class="ph"><img src="' + esc(src) + '" alt="">' + (pend[s.k] ? '<span class="new">Vista previa</span>' : '') + '</div>' +
        '<div class="bd"><h4>' + esc(s.n) + '</h4><p class="where">' + esc(s.w) + '</p>' + (s.tip ? '<p class="tip">' + esc(s.tip) + '</p>' : '') +
        '<div class="row">' + botones + '</div></div></article>';
    }).join('');
    JC.noViudas(box);
    box.querySelectorAll('[data-pick]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var f = inp.files[0]; if (!f) return;
        var k = inp.getAttribute('data-pick');
        pend[k] = { file: f, preview: URL.createObjectURL(f) };
        renderSlots();
      });
    });
    box.querySelectorAll('[data-cancel-slot]').forEach(function (b) {
      b.addEventListener('click', function () { var k = b.getAttribute('data-cancel-slot'); URL.revokeObjectURL(pend[k].preview); delete pend[k]; renderSlots(); });
    });
    box.querySelectorAll('[data-save]').forEach(function (b) {
      b.addEventListener('click', function () { guardarSlot(b.getAttribute('data-save'), b); });
    });
  }

  function guardarSlot(k, btn) {
    btn.disabled = true; btn.textContent = 'Subiendo…';
    var anterior = state.slots[k];
    JC.comprimir(pend[k].file, 2200, 0.85).then(function (c) {
      var path = 'pagina/' + k + '-' + Date.now() + '.jpg';
      return db.storage.from('fotos').upload(path, c.blob, { contentType: 'image/jpeg', cacheControl: '31536000' }).then(function (up) {
        if (up.error) throw up.error;
        return db.from('site_photos').upsert({ slot: k, path: path, updated_at: new Date().toISOString() });
      }).then(function (res) {
        if (res.error) throw res.error;
        if (anterior) db.storage.from('fotos').remove([anterior]);
        URL.revokeObjectURL(pend[k].preview); delete pend[k];
        state.slots[k] = path;
        toast('Foto actualizada. Ya se ve en la página.');
        renderSlots();
      });
    }).catch(function (e) {
      console.error(e); toast('No se pudo subir la foto. Intenta de nuevo.');
      btn.disabled = false; btn.textContent = 'Guardar';
    });
  }

  // =====================================================================
  //  GALERÍA
  // =====================================================================
  var dragId = null;

  function renderGaleria() {
    var box = $('ggrid'), g = state.gal;
    $('cGal').textContent = g.length;
    if (!g.length) { box.innerHTML = '<p class="empty" style="grid-column:1/-1">Aún no hay fotos. Toca <b>Subir fotos</b> para empezar.</p>'; return; }
    box.innerHTML = g.map(function (f, i) {
      return '<article class="gitem" draggable="true" data-id="' + f.id + '">' +
        '<div class="gph"><img src="' + esc(JC.fotoUrl(f.thumb)) + '" alt="" loading="lazy"><span class="num">' + (i + 1) + '</span></div>' +
        '<div class="gbd">' +
          '<input class="fld" type="text" maxlength="140" placeholder="Título (opcional)" value="' + esc(f.title || '') + '" data-title="' + f.id + '">' +
          '<div class="gtools">' +
            '<button type="button" data-first="' + f.id + '" title="Mover al inicio" aria-label="Mover al inicio"' + (i === 0 ? ' disabled' : '') + '><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 18l-6-6 6-6M19 18l-6-6 6-6"/></svg></button>' +
            '<button type="button" data-mv="-1" data-id="' + f.id + '" title="Mover antes" aria-label="Mover antes"' + (i === 0 ? ' disabled' : '') + '><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></button>' +
            '<button type="button" data-mv="1" data-id="' + f.id + '" title="Mover después" aria-label="Mover después"' + (i === g.length - 1 ? ' disabled' : '') + '><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg></button>' +
            '<button type="button" class="del" data-del="' + f.id + '" title="Borrar" aria-label="Borrar"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>' +
          '</div>' +
        '</div></article>';
    }).join('');

    box.querySelectorAll('[data-title]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var id = inp.getAttribute('data-title'), v = inp.value.trim() || null;
        db.from('gallery').update({ title: v }).eq('id', id).then(function (res) {
          if (res.error) { toast('No se pudo guardar el título.'); return; }
          var f = state.gal.find(function (x) { return x.id === id; }); if (f) f.title = v;
          toast('Título guardado.');
        });
      });
    });
    box.querySelectorAll('[data-mv]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = indice(b.getAttribute('data-id')), j = i + parseInt(b.getAttribute('data-mv'), 10);
        if (j < 0 || j >= state.gal.length) return;
        var t = state.gal[i]; state.gal[i] = state.gal[j]; state.gal[j] = t;
        guardarOrden();
      });
    });
    box.querySelectorAll('[data-first]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = indice(b.getAttribute('data-first'));
        state.gal.unshift(state.gal.splice(i, 1)[0]);
        guardarOrden();
      });
    });
    box.querySelectorAll('[data-del]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!b.classList.contains('sure')) {
          var ic = b.innerHTML; b.classList.add('sure'); b.textContent = '¿Sí?';
          setTimeout(function () { b.classList.remove('sure'); b.innerHTML = ic; }, 3000);
          return;
        }
        var id = b.getAttribute('data-del'), f = state.gal[indice(id)];
        b.disabled = true;
        db.from('gallery').delete().eq('id', id).then(function (res) {
          if (res.error) { toast('No se pudo borrar.'); b.disabled = false; return; }
          db.storage.from('fotos').remove([f.path, f.thumb]);
          state.gal.splice(indice(id), 1);
          toast('Foto borrada.'); renderGaleria();
        });
      });
    });
    // Arrastrar para ordenar (computadora)
    box.querySelectorAll('.gitem').forEach(function (it) {
      it.addEventListener('dragstart', function (e) { dragId = it.getAttribute('data-id'); it.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
      it.addEventListener('dragend', function () { it.classList.remove('dragging'); box.querySelectorAll('.over').forEach(function (x) { x.classList.remove('over'); }); });
      it.addEventListener('dragover', function (e) { e.preventDefault(); if (it.getAttribute('data-id') !== dragId) it.classList.add('over'); });
      it.addEventListener('dragleave', function () { it.classList.remove('over'); });
      it.addEventListener('drop', function (e) {
        e.preventDefault(); it.classList.remove('over');
        var from = indice(dragId), to = indice(it.getAttribute('data-id'));
        if (from < 0 || to < 0 || from === to) return;
        state.gal.splice(to, 0, state.gal.splice(from, 1)[0]);
        guardarOrden();
      });
    });
  }
  function indice(id) { for (var i = 0; i < state.gal.length; i++) if (state.gal[i].id === id) return i; return -1; }

  var ordenT;
  function guardarOrden() {
    renderGaleria();
    clearTimeout(ordenT);
    ordenT = setTimeout(function () {
      db.rpc('reorder_gallery', { p_ids: state.gal.map(function (f) { return f.id; }) }).then(function (res) {
        if (res.error) { toast('No se pudo guardar el orden.'); console.error(res.error); return; }
        toast('Orden guardado.');
      });
    }, 500);
  }

  $('galInput').addEventListener('change', function () {
    var files = Array.prototype.slice.call(this.files || []);
    this.value = '';
    if (!files.length) return;
    var st = $('upStatus'), ok = 0, fail = 0, base = state.gal.length;
    st.hidden = false;
    var cadena = Promise.resolve();
    files.forEach(function (file, n) {
      cadena = cadena.then(function () {
        st.textContent = 'Subiendo ' + (n + 1) + ' de ' + files.length + '…';
        var id = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + n);
        return Promise.all([JC.comprimir(file, 2400, 0.85), JC.comprimir(file, 900, 0.8)]).then(function (v) {
          var big = 'galeria/' + id + '.jpg', small = 'galeria/' + id + '-t.jpg';
          return Promise.all([
            db.storage.from('fotos').upload(big, v[0].blob, { contentType: 'image/jpeg', cacheControl: '31536000' }),
            db.storage.from('fotos').upload(small, v[1].blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
          ]).then(function (ups) {
            if (ups[0].error || ups[1].error) throw (ups[0].error || ups[1].error);
            return db.from('gallery').insert({ path: big, thumb: small, w: v[0].w, h: v[0].h, position: base + n + 1 }).select().single();
          }).then(function (res) {
            if (res.error) throw res.error;
            state.gal.push(res.data); ok++;
            renderGaleria();
          });
        }).catch(function (e) { console.error(e); fail++; });
      });
    });
    cadena.then(function () {
      st.textContent = '✓ ' + ok + (ok === 1 ? ' foto subida' : ' fotos subidas') + (fail ? ' · ' + fail + ' no se pudieron subir' : '') + '. Escribe sus títulos y ordénalas si quieres.';
      setTimeout(function () { st.hidden = true; }, 7000);
    });
  });
})();
