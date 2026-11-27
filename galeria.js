(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var grid = $('grid'), nav = $('nav'), mcta = $('mcta');
  var fotos = [], cols = 0, idx = 0;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('year').textContent = new Date().getFullYear();

  // Menú y botón flotante
  function onScroll() {
    nav.classList.toggle('scrolled', window.scrollY > 20);
    mcta.classList.toggle('hide', window.scrollY < 260);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ---------- Cargar fotos ----------
  var p;
  try { p = JC.db().from('gallery').select('id,path,thumb,w,h,title,position').order('position', { ascending: true }).order('created_at', { ascending: true }); }
  catch (e) { p = Promise.resolve({ error: e }); }
  p.then(function (res) {
    fotos = res.data || [];
    if (res.error || !fotos.length) {
      $('gCount').textContent = '';
      grid.outerHTML = '<div class="g-empty"><p class="sf">Muy pronto más fotos.</p><p>Mientras tanto, mira mi trabajo en Instagram <a href="https://www.instagram.com/jchavez.photo/" target="_blank" rel="noopener">@jchavez.photo</a>.</p></div>';
      return;
    }
    $('gCount').textContent = fotos.length + (fotos.length === 1 ? ' fotografía' : ' fotografías');
    layout(true);
  });

  // ---------- Mosaico respetando el orden que eligió el fotógrafo ----------
  function nCols() { var w = window.innerWidth; return w >= 1500 ? 4 : w > 860 ? 3 : 2; }
  var io = ('IntersectionObserver' in window && !reduce) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('show'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 }) : null;

  function layout(force) {
    var n = nCols();
    if (!force && n === cols) return;
    cols = n;
    grid.innerHTML = '';
    var colEls = [], alturas = [];
    for (var i = 0; i < n; i++) {
      var c = document.createElement('div'); c.className = 'mcol'; grid.appendChild(c); colEls.push(c); alturas.push(0);
    }
    fotos.forEach(function (f, i) {
      // siguiente columna más corta → se lee de izquierda a derecha, de arriba abajo
      var k = alturas.indexOf(Math.min.apply(null, alturas));
      alturas[k] += f.h / f.w;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile';
      b.style.aspectRatio = f.w + ' / ' + f.h;
      b.setAttribute('aria-label', (f.title || 'Fotografía ' + (i + 1)) + ', ver en grande');
      var img = document.createElement('img');
      img.loading = i < 6 ? 'eager' : 'lazy';
      img.decoding = 'async';
      img.alt = f.title || 'Sesión de graduación por jchavez.photo';
      img.onload = function () { img.classList.add('ok'); };
      img.src = JC.fotoUrl(f.thumb);
      b.appendChild(img);
      if (f.title) { var cap = document.createElement('span'); cap.className = 'cap'; cap.textContent = f.title; b.appendChild(cap); }
      b.addEventListener('click', function () { abrir(i); });
      colEls[k].appendChild(b);
      if (io) { b.style.transitionDelay = (Math.min(i % n, 3) * 0.08) + 's'; io.observe(b); } else b.classList.add('show');
    });
  }
  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { layout(false); }, 150); });

  // ---------- Visor a pantalla completa ----------
  var lb = $('lb'), lbImg = $('lbImg'), last = null;
  function mostrar(i, dir) {
    idx = (i + fotos.length) % fotos.length;
    var f = fotos[idx];
    $('lbCount').textContent = (idx + 1) + ' / ' + fotos.length;
    $('lbCap').textContent = f.title || '';
    lbImg.classList.add('fade');
    var pre = new Image();
    pre.onload = function () {
      lbImg.src = pre.src; lbImg.alt = f.title || 'Sesión de graduación';
      requestAnimationFrame(function () { lbImg.classList.remove('fade'); });
    };
    pre.src = JC.fotoUrl(f.path);
    // precargar vecinas
    [idx + 1, idx - 1].forEach(function (j) { var g = fotos[(j + fotos.length) % fotos.length]; (new Image()).src = JC.fotoUrl(g.path); });
  }
  function abrir(i) {
    last = document.activeElement;
    lb.hidden = false; document.body.classList.add('lock');
    requestAnimationFrame(function () { lb.classList.add('open'); });
    mostrar(i);
    $('lbClose').focus({ preventScroll: true });
  }
  function cerrar() {
    lb.classList.remove('open'); document.body.classList.remove('lock');
    setTimeout(function () { lb.hidden = true; lbImg.removeAttribute('src'); }, 400);
    if (last) last.focus({ preventScroll: true });
  }
  $('lbClose').addEventListener('click', cerrar);
  $('lbPrev').addEventListener('click', function () { mostrar(idx - 1); });
  $('lbNext').addEventListener('click', function () { mostrar(idx + 1); });
  $('lbStage').addEventListener('click', function (e) { if (e.target === this) cerrar(); });
  document.addEventListener('keydown', function (e) {
    if (lb.hidden) return;
    if (e.key === 'Escape') cerrar();
    else if (e.key === 'ArrowRight') mostrar(idx + 1);
    else if (e.key === 'ArrowLeft') mostrar(idx - 1);
  });
  // Deslizar con el dedo: izquierda/derecha cambia, hacia abajo cierra
  var sx = 0, sy = 0, touching = false;
  $('lbStage').addEventListener('touchstart', function (e) { touching = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  $('lbStage').addEventListener('touchmove', function (e) {
    if (!touching) return;
    var dy = e.touches[0].clientY - sy;
    if (dy > 0 && Math.abs(dy) > Math.abs(e.touches[0].clientX - sx)) lbImg.style.transform = 'translateY(' + dy * 0.5 + 'px)';
  }, { passive: true });
  $('lbStage').addEventListener('touchend', function (e) {
    touching = false;
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    lbImg.style.transform = '';
    if (dy > 110 && Math.abs(dy) > Math.abs(dx)) cerrar();
    else if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) mostrar(idx + (dx < 0 ? 1 : -1));
  });
})();
