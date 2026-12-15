/* ============================================================
   Lógica del catálogo. No necesitas editar este archivo:
   - Nombre, WhatsApp, moneda y colores: config.js
   - Productos: carpeta "productos"
   ============================================================ */
(function () {
  'use strict';

  const C = Object.assign({
    nombreTienda: 'Mi Tienda',
    eslogan: '',
    logo: '',
    whatsapp: '',
    moneda: '$',
    monedaAlFinal: false,
    separadorMiles: '.',
    separadorDecimal: ',',
    colorPrincipal: '#0f766e',
    mensajePedido: '¡Hola! Quiero hacer este pedido:'
  }, window.CONFIG || {});

  const PRODUCTOS = Array.isArray(window.PRODUCTOS) ? window.PRODUCTOS : [];
  const porId = new Map(PRODUCTOS.map(p => [p.id, p]));
  // Una clave por sitio, para que dos catálogos en el mismo dominio no compartan carrito
  const CLAVE = 'carrito:' + location.pathname.replace(/[^/]*$/, '');
  const MAXIMO = 99;

  const ICONOS = {
    mas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    basura: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>'
  };

  const $ = s => document.querySelector(s);
  const ui = {
    logo: $('#logo'),
    nombre: $('#nombre-tienda'),
    eslogan: $('#eslogan'),
    buscar: $('#buscar'),
    categorias: $('#categorias'),
    grid: $('#productos'),
    vacio: $('#sin-resultados'),
    piePagina: $('#pie-pagina'),
    contador: $('#contador'),
    barra: $('#barra'),
    barraCantidad: $('#barra-cantidad'),
    barraTotal: $('#barra-total'),
    panel: $('#carrito'),
    lineas: $('#lineas'),
    pieCarrito: $('#pie-carrito'),
    total: $('#total'),
    cliente: $('#cliente'),
    nota: $('#nota'),
    detalle: $('#detalle'),
    detalleContenido: $('#detalle-contenido'),
    aviso: $('#aviso')
  };

  let carrito = cargarCarrito(); // { idProducto: cantidad }
  let filtroTexto = '';
  let filtroCategoria = '';
  let unidadesPrevias = null;

  /* ---------- Utilidades ---------- */

  // Crea un elemento: h('div', {class: 'x', onclick: fn}, hijo1, hijo2...)
  function h(tag, attrs, ...hijos) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of hijos.flat()) {
      if (c == null || c === false || c === '') continue;
      e.append(c instanceof Node ? c : String(c));
    }
    return e;
  }

  function icono(nombre) {
    const t = document.createElement('template');
    t.innerHTML = ICONOS[nombre];
    return t.content.firstChild;
  }

  function normalizar(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function dinero(n) {
    const conDecimales = Math.round(n * 100) % 100 !== 0;
    const [entero, decimales] = Math.abs(n).toFixed(conDecimales ? 2 : 0).split('.');
    let num = entero.replace(/\B(?=(\d{3})+(?!\d))/g, C.separadorMiles);
    if (decimales) num += C.separadorDecimal + decimales;
    if (n < 0) num = '-' + num;
    return C.monedaAlFinal ? num + ' ' + C.moneda : C.moneda + num;
  }

  function precio(p) {
    return p.precio == null
      ? h('span', { class: 'price ask' }, 'Consultar precio')
      : h('span', { class: 'price' }, dinero(p.precio));
  }

  let avisoTimer;
  function avisar(texto) {
    ui.aviso.textContent = texto;
    ui.aviso.classList.add('visible');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => ui.aviso.classList.remove('visible'), 1600);
  }

  /* ---------- Carrito: datos ---------- */

  function cargarCarrito() {
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE) || '{}');
      const limpio = {};
      // Descarta productos que ya no existen en el catálogo
      for (const id in guardado) {
        const n = parseInt(guardado[id], 10);
        if (porId.has(id) && n > 0) limpio[id] = Math.min(MAXIMO, n);
      }
      return limpio;
    } catch (e) {
      return {};
    }
  }

  function guardarCarrito() {
    try { localStorage.setItem(CLAVE, JSON.stringify(carrito)); } catch (e) { /* sin almacenamiento */ }
  }

  function cambiarCantidad(id, n) {
    n = Math.max(0, Math.min(MAXIMO, n));
    if (n === 0) delete carrito[id];
    else carrito[id] = n;
    guardarCarrito();
    actualizar();
  }

  function resumen() {
    let unidades = 0, total = 0, sinPrecio = false;
    const items = Object.keys(carrito).map(id => {
      const p = porId.get(id), n = carrito[id];
      unidades += n;
      if (p.precio == null) sinPrecio = true;
      else total += p.precio * n;
      return { p, n };
    });
    return { items, unidades, total, sinPrecio };
  }

  /* ---------- Controles Agregar / cantidad ---------- */

  function control(id) {
    const caja = h('div', { class: 'control', 'data-control': id });
    pintarControl(caja);
    return caja;
  }

  function pintarControl(caja) {
    const id = caja.dataset.control;
    const n = carrito[id] || 0;
    caja.replaceChildren(n === 0
      ? h('button', {
          class: 'btn btn-add', type: 'button',
          onclick: () => { cambiarCantidad(id, 1); avisar('Agregado al pedido'); }
        }, icono('mas'), 'Agregar')
      : selector(id, n));
  }

  function selector(id, n) {
    return h('div', { class: 'stepper' },
      h('button', { type: 'button', 'aria-label': 'Quitar uno', onclick: () => cambiarCantidad(id, n - 1) }, '−'),
      h('span', { 'aria-label': 'Cantidad' }, n),
      h('button', { type: 'button', 'aria-label': 'Agregar uno', onclick: () => cambiarCantidad(id, n + 1) }, '+'));
  }

  /* ---------- Catálogo ---------- */

  function pintarCategorias() {
    const categorias = [...new Set(PRODUCTOS.map(p => p.categoria).filter(Boolean))];
    if (categorias.length < 2) return;
    const chip = (valor, texto) => h('button', {
      type: 'button', class: 'chip', 'data-valor': valor, 'aria-pressed': String(valor === filtroCategoria),
      onclick: () => {
        filtroCategoria = valor;
        ui.categorias.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.valor === valor)));
        pintarCatalogo();
      }
    }, texto);
    ui.categorias.replaceChildren(chip('', 'Todos'), ...categorias.map(c => chip(c, c)));
    ui.categorias.hidden = false;
  }

  function pintarCatalogo() {
    const q = normalizar(filtroTexto.trim());
    const lista = PRODUCTOS.filter(p =>
      (!filtroCategoria || p.categoria === filtroCategoria) &&
      (!q || normalizar([p.nombre, p.descripcion, p.categoria].join(' ')).includes(q)));
    ui.grid.replaceChildren(...lista.map(tarjeta));
    ui.vacio.hidden = lista.length > 0;
    ui.vacio.textContent = PRODUCTOS.length
      ? 'No encontramos productos con esa búsqueda.'
      : 'Todavía no hay productos en el catálogo.';
  }

  function tarjeta(p) {
    return h('article', { class: 'card' },
      h('button', { class: 'card-img', type: 'button', 'aria-label': 'Ver detalles de ' + p.nombre, onclick: () => abrirDetalle(p) },
        h('img', { src: p.imagen, alt: p.nombre, loading: 'lazy', decoding: 'async' })),
      h('div', { class: 'card-body' },
        p.categoria && h('span', { class: 'card-cat' }, p.categoria),
        h('h3', { class: 'card-title' }, p.nombre),
        p.descripcion && h('p', { class: 'card-desc' }, p.descripcion),
        h('div', { class: 'card-foot' }, precio(p), control(p.id))));
  }

  function abrirDetalle(p) {
    ui.detalleContenido.replaceChildren(
      h('img', { class: 'detail-img', src: p.imagen, alt: p.nombre }),
      h('div', { class: 'detail-body' },
        p.categoria && h('span', { class: 'card-cat' }, p.categoria),
        h('h2', {}, p.nombre),
        precio(p),
        p.descripcion && h('p', { class: 'detail-desc' }, p.descripcion),
        control(p.id)));
    ui.detalle.showModal();
  }

  /* ---------- Carrito: vista ---------- */

  function pintarCarrito() {
    const { items, unidades, total, sinPrecio } = resumen();

    ui.contador.textContent = unidades;
    ui.contador.hidden = unidades === 0;

    ui.barra.hidden = unidades === 0;
    ui.barra.setAttribute('aria-label', `Ver pedido: ${unidades} ${unidades === 1 ? 'producto' : 'productos'}, total ${dinero(total)}`);
    ui.barraCantidad.textContent = unidades;
    ui.barraTotal.textContent = dinero(total);
    // Pequeño salto del ícono cuando se agrega algo
    if (unidadesPrevias !== null && unidades > unidadesPrevias) {
      ui.barra.classList.remove('pop');
      void ui.barra.offsetWidth;
      ui.barra.classList.add('pop');
    }
    unidadesPrevias = unidades;

    ui.pieCarrito.hidden = items.length === 0;
    ui.total.replaceChildren(dinero(total), sinPrecio ? h('small', {}, ' + productos a consultar') : '');

    if (!items.length) {
      ui.lineas.replaceChildren(h('li', { class: 'cart-empty' },
        h('p', {}, 'Tu carrito está vacío.'),
        h('button', { class: 'btn', type: 'button', onclick: cerrarCarrito }, 'Ver productos')));
      return;
    }

    ui.lineas.replaceChildren(...items.map(({ p, n }) => h('li', { class: 'line' },
      h('img', { src: p.imagen, alt: '' }),
      h('div', { class: 'line-info' },
        h('strong', {}, p.nombre),
        h('small', {}, p.precio == null ? 'Precio a consultar' : dinero(p.precio) + ' c/u'),
        selector(p.id, n)),
      h('div', { class: 'line-side' },
        p.precio == null
          ? h('small', { class: 'line-ask' }, 'A consultar')
          : h('span', { class: 'line-total' }, dinero(p.precio * n)),
        h('button', { class: 'remove', type: 'button', 'aria-label': 'Quitar ' + p.nombre, onclick: () => cambiarCantidad(p.id, 0) }, icono('basura'))))));
  }

  function actualizar() {
    document.querySelectorAll('[data-control]').forEach(pintarControl);
    pintarCarrito();
  }

  function abrirCarrito() {
    document.body.classList.add('carrito-abierto');
    ui.panel.inert = false;
    $('#cerrar-carrito').focus();
  }

  function cerrarCarrito() {
    document.body.classList.remove('carrito-abierto');
    ui.panel.inert = true;
  }

  /* ---------- Enviar a WhatsApp ---------- */

  function enviarPedido() {
    const numero = String(C.whatsapp || '').replace(/\D/g, '');
    if (!numero) {
      alert('Falta configurar el número de WhatsApp en el archivo config.js');
      return;
    }
    const { items, total, sinPrecio } = resumen();
    if (!items.length) return;

    const lineas = [C.mensajePedido, ''];
    items.forEach(({ p, n }) => {
      lineas.push(p.precio == null
        ? `• ${n} x ${p.nombre} (precio a consultar)`
        : `• ${n} x ${p.nombre} — ${dinero(p.precio * n)}`);
    });
    lineas.push('', `*Total: ${dinero(total)}*` + (sinPrecio ? ' + productos a consultar' : ''));

    const cliente = ui.cliente.value.trim();
    const nota = ui.nota.value.trim();
    if (cliente || nota) lineas.push('');
    if (cliente) lineas.push('Nombre: ' + cliente);
    if (nota) lineas.push('Nota: ' + nota);

    const url = 'https://wa.me/' + numero + '?text=' + encodeURIComponent(lineas.join('\n'));
    const ventana = window.open(url, '_blank');
    if (ventana) ventana.opener = null;
    else location.href = url;
  }

  /* ---------- Inicio ---------- */

  function iniciar() {
    document.title = C.nombreTienda;
    document.documentElement.style.setProperty('--accent', C.colorPrincipal);
    ui.nombre.textContent = C.nombreTienda;
    ui.eslogan.textContent = C.eslogan;
    ui.eslogan.hidden = !C.eslogan;
    ui.piePagina.replaceChildren(
      h('span', {}, '© ' + new Date().getFullYear() + ' ' + C.nombreTienda),
      h('a', { class: 'admin-link', href: 'admin/', rel: 'nofollow' }, 'Administrar'));
    if (C.logo) {
      ui.logo.src = C.logo;
      ui.logo.hidden = false;
      document.head.append(h('link', { rel: 'icon', href: C.logo }));
    }

    pintarCategorias();
    pintarCatalogo();
    pintarCarrito();

    ui.buscar.addEventListener('input', () => { filtroTexto = ui.buscar.value; pintarCatalogo(); });
    $('#abrir-carrito').addEventListener('click', abrirCarrito);
    ui.barra.addEventListener('click', abrirCarrito);
    $('#cerrar-carrito').addEventListener('click', cerrarCarrito);
    $('#fondo').addEventListener('click', cerrarCarrito);
    $('#enviar').addEventListener('click', enviarPedido);
    $('#vaciar').addEventListener('click', () => {
      if (confirm('¿Vaciar el carrito?')) { carrito = {}; guardarCarrito(); actualizar(); }
    });
    $('#cerrar-detalle').addEventListener('click', () => ui.detalle.close());
    ui.detalle.addEventListener('click', e => { if (e.target === ui.detalle) ui.detalle.close(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && document.body.classList.contains('carrito-abierto')) cerrarCarrito();
    });

    // Recordar el nombre del cliente para la próxima vez
    try { ui.cliente.value = localStorage.getItem(CLAVE + ':cliente') || ''; } catch (e) { /* nada */ }
    ui.cliente.addEventListener('change', () => {
      try { localStorage.setItem(CLAVE + ':cliente', ui.cliente.value.trim()); } catch (e) { /* nada */ }
    });

    // Mantener el carrito igual si la tienda está abierta en varias pestañas
    window.addEventListener('storage', e => {
      if (e.key === CLAVE) { carrito = cargarCarrito(); actualizar(); }
    });
  }

  iniciar();
})();
