/* ============================================================
   Panel de control del catálogo.

   Los cambios se guardan directamente en el repositorio de GitHub
   (carpeta "productos") y GitHub Pages vuelve a publicar la web sola.

   Seguridad:
   - La contraseña no está escrita en ningún archivo. Aquí solo hay un
     "verificador" PBKDF2 que no permite averiguarla.
   - El token de GitHub se guarda cifrado (AES-GCM) con una llave que
     sale de la contraseña, en admin/acceso.json. Sin la contraseña
     no se puede usar.
   ============================================================ */
(function () {
  'use strict';

  const F = window.Formato;
  const C = window.CONFIG || {};

  // Usuario y verificador de la contraseña (PBKDF2-SHA256)
  const USUARIO = 'JavierAdmin';
  const KDF = {
    sal: '7cYS7kfPH1NinLm8defnpw==',
    iteraciones: 600000,
    verificador: 'dfb278e4e52917231e2d1801a3017a203075e5d62bd574ad8adc25399f2d0783'
  };

  const REPO = C.repositorio || repoDesdeUrl();
  const API = 'https://api.github.com/repos/' + REPO;
  const SESION = 'panel-sesion:' + REPO;
  const ACCESO = 'admin/acceso.json';
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const orden = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

  const estado = {
    token: '',
    llave: null,          // llave AES derivada de la contraseña (solo en memoria)
    rama: '',
    commit: '',
    productos: [],
    rutas: new Set(),
    filtro: 'todos',
    texto: '',
    editando: null,
    foto: null,
    descripcionOriginal: '',
    ultimaCategoria: null
  };

  const ICONOS = {
    editar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    basura: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>'
  };

  const $ = s => document.querySelector(s);

  /* ---------- Utilidades ---------- */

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

  function repoDesdeUrl() {
    const m = location.hostname.match(/^([^.]+)\.github\.io$/i);
    const carpeta = location.pathname.split('/').filter(Boolean)[0];
    return m && carpeta ? m[1] + '/' + carpeta : '';
  }

  function normalizar(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function dinero(n) {
    const miles = C.separadorMiles || '.';
    const decimal = C.separadorDecimal || ',';
    const moneda = C.moneda || '$';
    const conDecimales = Math.round(n * 100) % 100 !== 0;
    const [entero, decimales] = Math.abs(n).toFixed(conDecimales ? 2 : 0).split('.');
    let num = entero.replace(/\B(?=(\d{3})+(?!\d))/g, miles);
    if (decimales) num += decimal + decimales;
    return C.monedaAlFinal ? num + ' ' + moneda : moneda + num;
  }

  const esperar = ms => new Promise(r => setTimeout(r, ms));

  function bytesABase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function base64ABytes(texto) {
    const s = atob(String(texto).replace(/\s/g, ''));
    const bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return bytes;
  }
  const textoABase64 = t => bytesABase64(enc.encode(t));
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  const rutaUrl = ruta => ruta.split('/').map(encodeURIComponent).join('/');

  let avisoTimer;
  function avisar(texto) {
    const aviso = $('#aviso');
    aviso.textContent = texto;
    aviso.classList.add('visible');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => aviso.classList.remove('visible'), 2400);
  }

  function mostrar(cual) {
    for (const id of ['login', 'conectar', 'panel']) $('#pantalla-' + id).hidden = id !== cual;
  }

  function mostrarError(selector, texto) {
    const e = $(selector);
    e.textContent = texto || '';
    e.hidden = !texto;
  }

  /* ---------- Sesión ---------- */

  function leerSesion() { try { return sessionStorage.getItem(SESION) || ''; } catch (e) { return ''; } }
  function guardarSesion(t) { try { sessionStorage.setItem(SESION, t); } catch (e) { /* nada */ } }
  function borrarSesion() { try { sessionStorage.removeItem(SESION); } catch (e) { /* nada */ } }

  /* ---------- Cifrado ---------- */

  // De la contraseña salen dos cosas: el verificador (para comprobarla)
  // y la llave AES que abre el token guardado en admin/acceso.json.
  async function derivar(clave) {
    const base = await crypto.subtle.importKey('raw', enc.encode(USUARIO + '\n' + clave), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: base64ABytes(KDF.sal), iterations: KDF.iteraciones, hash: 'SHA-256' }, base, 512));
    const llave = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return { verificador: hex(bits.slice(0, 32)), llave };
  }

  async function cifrarToken(token, llave) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, enc.encode(JSON.stringify({ token })));
    return { version: 1, iv: bytesABase64(iv), datos: bytesABase64(new Uint8Array(datos)) };
  }

  async function descifrarToken(acceso, llave) {
    const plano = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64ABytes(acceso.iv) }, llave, base64ABytes(acceso.datos));
    return JSON.parse(dec.decode(plano)).token;
  }

  async function leerAcceso() {
    // 1) El archivo publicado junto al panel
    try {
      const r = await fetch('acceso.json', { cache: 'no-store' });
      if (r.ok) return await r.json();
    } catch (e) { /* sigue */ }
    // 2) Directo del repositorio (por si aún no se ha publicado)
    try {
      const r = await fetch(`${API}/contents/${ACCESO}`, { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
      if (r.ok) return await r.json();
    } catch (e) { /* sigue */ }
    return null;
  }

  /* ---------- GitHub ---------- */

  async function gh(ruta, opciones = {}) {
    const headers = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + estado.token };
    if (opciones.body) headers['Content-Type'] = 'application/json';
    let r;
    try {
      r = await fetch(API + ruta, {
        method: opciones.method || 'GET',
        headers,
        body: opciones.body ? JSON.stringify(opciones.body) : undefined,
        cache: 'no-store'
      });
    } catch (e) {
      throw new Error('No hay conexión con GitHub. Revisa tu internet e inténtalo de nuevo.');
    }
    if (!r.ok) {
      let detalle = '';
      try { detalle = (await r.json()).message || ''; } catch (e) { /* nada */ }
      const error = new Error(`GitHub respondió ${r.status}${detalle ? ' (' + detalle + ')' : ''}.`);
      error.codigo = r.status;
      throw error;
    }
    return r.status === 204 ? null : r.json();
  }

  async function asegurarRama() {
    if (!estado.rama) estado.rama = (await gh('')).default_branch || 'main';
  }

  // Guarda varios cambios en un solo commit.
  // cambios: [{ ruta, base64 }] crea o reemplaza · [{ ruta, sha }] mueve un archivo existente · [{ ruta, borrar: true }]
  async function guardarCambios(mensaje, cambios) {
    await asegurarRama();
    for (const c of cambios) {
      if (c.base64 != null && !c.sha) {
        c.sha = (await gh('/git/blobs', { method: 'POST', body: { content: c.base64, encoding: 'base64' } })).sha;
      }
    }
    for (let intento = 1; ; intento++) {
      const padre = (await gh(`/git/ref/heads/${estado.rama}`)).object.sha;
      const commitPadre = await gh(`/git/commits/${padre}`);
      const arbol = await gh('/git/trees', {
        method: 'POST',
        body: {
          base_tree: commitPadre.tree.sha,
          tree: cambios.map(c => ({ path: c.ruta, mode: '100644', type: 'blob', sha: c.borrar ? null : c.sha }))
        }
      });
      const nuevo = await gh('/git/commits', { method: 'POST', body: { message: mensaje, tree: arbol.sha, parents: [padre] } });
      try {
        await gh(`/git/refs/heads/${estado.rama}`, { method: 'PATCH', body: { sha: nuevo.sha } });
        return nuevo.sha;
      } catch (e) {
        // Otro cambio llegó al mismo tiempo: se vuelve a intentar sobre el más nuevo
        if (e.codigo !== 422 || intento >= 3) throw e;
      }
    }
  }

  async function leerTexto(sha) {
    const blob = await gh(`/git/blobs/${sha}`);
    return dec.decode(base64ABytes(blob.content)).replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
  }

  function urlFoto(ruta) {
    return `https://raw.githubusercontent.com/${REPO}/${estado.commit}/${rutaUrl(ruta)}`;
  }

  /* ---------- Productos desde los archivos del repositorio ---------- */

  function productosDesdeArchivos(archivos) {
    const PREFIJO = 'productos/';
    const visibles = [];
    for (const a of archivos) {
      if (!a.path.startsWith(PREFIJO)) continue;
      const carpetas = a.path.slice(PREFIJO.length).split('/');
      const archivo = carpetas.pop();
      // Igual que generar.js: se ignoran carpetas ocultas o que empiezan con "_"
      if (archivo.startsWith('.') || carpetas.some(c => c.startsWith('.') || c.startsWith('_'))) continue;
      visibles.push({ path: a.path, sha: a.sha, archivo, carpetas, dir: carpetas.join('/') });
    }

    const txts = new Map();
    for (const a of visibles) {
      if (F.extension(a.archivo) !== '.txt') continue;
      txts.set(a.dir + '|' + F.clave(a.archivo.slice(0, -4).replace(/^_+/, '')), a);
    }

    const productos = [];
    for (const a of visibles) {
      const ext = F.extension(a.archivo);
      if (!F.IMAGENES.includes(ext)) continue;
      const vendido = a.archivo.startsWith('_');
      const base = a.archivo.slice(0, -ext.length).replace(/^_+/, '').normalize('NFC').trim();
      const { nombre, precio } = F.leerNombreYPrecio(base);
      const txt = txts.get(a.dir + '|' + F.clave(nombre)) || txts.get(a.dir + '|' + F.clave(base)) || null;
      productos.push({ foto: a, txt, nombre, precio, ext, vendido, categoria: (a.carpetas[0] || '').normalize('NFC') });
    }
    productos.sort((x, y) => orden.compare(x.categoria, y.categoria) || orden.compare(x.nombre, y.nombre));
    return productos;
  }

  async function cargar(sha) {
    await asegurarRama();
    if (!sha) sha = (await gh(`/git/ref/heads/${estado.rama}`)).object.sha;
    const commit = await gh(`/git/commits/${sha}`);
    const arbol = await gh(`/git/trees/${commit.tree.sha}?recursive=1`);
    const archivos = arbol.tree.filter(e => e.type === 'blob');
    estado.commit = sha;
    estado.rutas = new Set(archivos.map(a => a.path));
    estado.productos = productosDesdeArchivos(archivos);
    pintarLista();
  }

  /* ---------- Vista: lista ---------- */

  function pintarLista() {
    const vendidos = estado.productos.filter(p => p.vendido).length;
    const conteo = { todos: estado.productos.length, disponibles: estado.productos.length - vendidos, vendidos };
    document.querySelectorAll('#filtros .chip').forEach(c => {
      c.setAttribute('aria-pressed', String(c.dataset.filtro === estado.filtro));
      c.querySelector('span').textContent = conteo[c.dataset.filtro];
    });

    const q = normalizar(estado.texto.trim());
    const lista = estado.productos.filter(p =>
      (estado.filtro === 'todos' || (estado.filtro === 'vendidos') === p.vendido) &&
      (!q || normalizar(p.nombre + ' ' + p.categoria).includes(q)));

    $('#lista').replaceChildren(...lista.map(fila));
    const vacia = $('#lista-vacia');
    vacia.hidden = lista.length > 0;
    vacia.textContent = !estado.productos.length
      ? 'Todavía no hay productos. Pulsa "Agregar" para subir el primero.'
      : estado.filtro === 'vendidos' && !q ? 'No hay productos marcados como vendidos.' : 'No hay productos que coincidan.';
  }

  function fila(p) {
    const foto = h('img', { src: urlFoto(p.foto.path), alt: '', loading: 'lazy', decoding: 'async' });
    // Si GitHub aún no la tiene lista, se intenta con la copia publicada en la web
    let reintento = false;
    foto.addEventListener('error', () => {
      if (!reintento) { reintento = true; foto.src = '../' + rutaUrl(p.foto.path); }
      else foto.classList.add('sin-foto');
    });
    const precio = p.precio == null ? 'Consultar precio' : dinero(p.precio);
    return h('li', { class: 'item' + (p.vendido ? ' vendido' : '') },
      foto,
      h('div', { class: 'item-info' },
        h('strong', {}, p.nombre),
        h('span', { class: 'item-meta' }, (p.categoria || 'Sin categoría') + ' · ' + precio),
        p.vendido && h('span', { class: 'pill' }, 'Vendido · oculto')),
      h('div', { class: 'item-actions' },
        h('button', {
          type: 'button', class: 'btn-mini' + (p.vendido ? ' volver' : ''),
          onclick: () => alternarVendido(p)
        }, p.vendido ? 'Volver a mostrar' : 'Marcar vendido'),
        h('button', { type: 'button', class: 'icon-btn', title: 'Editar', 'aria-label': 'Editar ' + p.nombre, onclick: () => abrirFormulario(p) }, icono('editar')),
        h('button', { type: 'button', class: 'icon-btn danger', title: 'Eliminar', 'aria-label': 'Eliminar ' + p.nombre, onclick: () => eliminar(p) }, icono('basura'))));
  }

  /* ---------- Estado de la publicación en GitHub Pages ---------- */

  let vigilancia = 0;

  function pintarEstado(tipo, ...contenido) {
    const caja = $('#estado-publicacion');
    caja.className = 'status ' + tipo;
    caja.replaceChildren(tipo === 'publicando' ? h('span', { class: 'spinner', 'aria-hidden': 'true' }) : '', ...contenido);
    caja.hidden = false;
  }

  async function ultimaEjecucion(sha) {
    const url = `${API}/actions/runs?head_sha=${sha}&per_page=1`;
    for (const conToken of [true, false]) {
      try {
        const headers = { Accept: 'application/vnd.github+json' };
        if (conToken) headers.Authorization = 'Bearer ' + estado.token;
        const r = await fetch(url, { headers, cache: 'no-store' });
        if (r.ok) return (await r.json()).workflow_runs[0] || null;
      } catch (e) { /* sigue */ }
    }
    return null;
  }

  async function vigilarPublicacion(sha) {
    const turno = ++vigilancia;
    pintarEstado('publicando', 'Publicando los cambios… la web se actualiza en 1 o 2 minutos.');
    for (let i = 0; i < 24; i++) {
      await esperar(i === 0 ? 15000 : 10000);
      if (turno !== vigilancia) return;
      const run = await ultimaEjecucion(sha);
      if (turno !== vigilancia) return;
      if (run && run.status === 'completed') {
        if (run.conclusion === 'success') {
          pintarEstado('ok', 'Listo: los cambios ya están en la web. ', h('a', { href: '../', target: '_blank', rel: 'noopener' }, 'Ver catálogo'));
        } else if (run.conclusion !== 'cancelled') {
          pintarEstado('error', 'Los cambios se guardaron, pero GitHub no pudo publicarlos. ',
            h('a', { href: run.html_url, target: '_blank', rel: 'noopener' }, 'Ábrelo y pulsa "Re-run all jobs"'));
        }
        return;
      }
    }
    if (turno === vigilancia) pintarEstado('ok', 'Los cambios se guardaron. La web se actualizará en unos minutos.');
  }

  async function despuesDeGuardar(sha) {
    await cargar(sha);
    vigilarPublicacion(sha);
  }

  /* ---------- Acciones ---------- */

  function sesionVencida() {
    borrarSesion();
    estado.token = '';
    vigilancia++;
    mostrar('login');
    mostrarError('#login-error', 'El acceso a GitHub venció o fue revocado. Entra de nuevo para conectarlo otra vez.');
  }

  async function conOcupado(texto, tarea) {
    const capa = h('div', { class: 'ocupado' }, h('div', { class: 'ocupado-caja' }, h('span', { class: 'spinner' }), texto));
    document.body.append(capa);
    try {
      await tarea();
    } catch (e) {
      if (e.codigo === 401) sesionVencida();
      else alert('No se pudo guardar.\n\n' + e.message);
    } finally {
      capa.remove();
    }
  }

  function moverArchivo(a, prefijo) {
    const destino = 'productos/' + (a.dir ? a.dir + '/' : '') + prefijo + a.archivo.replace(/^_+/, '');
    return destino === a.path ? [] : [{ ruta: destino, sha: a.sha, desde: a.path }, { ruta: a.path, borrar: true }];
  }

  function alternarVendido(p) {
    const prefijo = p.vendido ? '' : '_';
    const cambios = [...moverArchivo(p.foto, prefijo), ...(p.txt ? moverArchivo(p.txt, prefijo) : [])];
    const choque = cambios.find(c => c.desde && estado.rutas.has(c.ruta));
    if (choque) {
      alert('Ya existe otro producto con el mismo nombre y precio. Cámbiale el nombre a uno de los dos primero.');
      return;
    }
    return conOcupado(p.vendido ? 'Volviendo a mostrar…' : 'Marcando como vendido…', async () => {
      const sha = await guardarCambios(`Panel: «${p.nombre}» ${p.vendido ? 'disponible otra vez' : 'vendido'}`, cambios);
      avisar(p.vendido ? 'Se muestra otra vez en el catálogo' : 'Marcado como vendido: ya no se muestra');
      await despuesDeGuardar(sha);
    });
  }

  function eliminar(p) {
    if (!confirm(`¿Eliminar «${p.nombre}» del catálogo?\n\nSe borrarán su foto y su descripción.`)) return;
    const cambios = [{ ruta: p.foto.path, borrar: true }];
    if (p.txt) cambios.push({ ruta: p.txt.path, borrar: true });
    return conOcupado('Eliminando…', async () => {
      const sha = await guardarCambios(`Panel: eliminar «${p.nombre}»`, cambios);
      avisar('Producto eliminado');
      await despuesDeGuardar(sha);
    });
  }

  /* ---------- Formulario agregar / editar ---------- */

  function categorias() {
    return [...new Set(estado.productos.map(p => p.categoria).filter(Boolean))].sort(orden.compare);
  }

  function llenarCategorias(actual) {
    const lista = categorias();
    if (actual && !lista.includes(actual)) lista.push(actual);
    const select = $('#f-categoria');
    select.replaceChildren(
      h('option', { value: '' }, 'Sin categoría'),
      ...lista.map(c => h('option', { value: c }, c)),
      h('option', { value: '__nueva__' }, '+ Nueva categoría…'));
    select.value = actual;
    $('#f-categoria-nueva').value = '';
    $('#campo-categoria-nueva').hidden = true;
  }

  function vistaFoto(url, respaldo) {
    const img = $('#foto-vista');
    img.onerror = respaldo ? () => { img.onerror = null; img.src = respaldo; } : null;
    img.hidden = !url;
    if (url) img.src = url;
    else img.removeAttribute('src');
    $('#foto-vacia').hidden = !!url;
    $('#foto-cambiar').hidden = !url;
  }

  function abrirFormulario(p) {
    estado.editando = p || null;
    estado.foto = null;
    estado.descripcionOriginal = '';
    $('#dialogo-titulo').textContent = p ? 'Editar producto' : 'Agregar producto';
    $('#form-producto').reset();
    mostrarError('#form-error', '');
    $('#f-nombre').value = p ? p.nombre : '';
    $('#f-consultar').checked = !!p && p.precio == null;
    $('#f-precio').value = p && p.precio != null ? String(p.precio).replace('.', C.separadorDecimal || ',') : '';
    $('#f-precio').disabled = $('#f-consultar').checked;
    llenarCategorias(p ? p.categoria : (estado.ultimaCategoria ?? categorias()[0] ?? ''));
    vistaFoto(p ? urlFoto(p.foto.path) : '', p ? '../' + rutaUrl(p.foto.path) : '');

    const descripcion = $('#f-descripcion');
    const guardar = $('#guardar');
    descripcion.value = '';
    descripcion.disabled = false;
    descripcion.placeholder = 'Material, tallas, colores, medidas…';
    guardar.disabled = false;
    guardar.textContent = 'Guardar';

    $('#dialogo').showModal();
    if (!p) $('#f-nombre').focus();

    if (p && p.txt) {
      // Mientras carga la descripción no se puede guardar, para no borrarla sin querer
      descripcion.disabled = true;
      descripcion.placeholder = 'Cargando descripción…';
      guardar.disabled = true;
      leerTexto(p.txt.sha).then(texto => {
        if (estado.editando !== p) return;
        descripcion.value = texto;
        estado.descripcionOriginal = texto;
        descripcion.disabled = false;
        guardar.disabled = false;
      }).catch(e => {
        if (estado.editando !== p) return;
        if (e.codigo === 401) { $('#dialogo').close(); sesionVencida(); return; }
        descripcion.placeholder = '';
        mostrarError('#form-error', 'No se pudo cargar la descripción. Cierra y vuelve a abrir el producto.');
      });
    }
  }

  function cerrarFormulario() {
    estado.editando = null;
    estado.foto = null;
    $('#dialogo').close();
  }

  function limpiarNombre(valor, que) {
    const s = String(valor).normalize('NFC').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
    if (!s) throw new Error(`${que} no puede quedar vacío.`);
    if (F.PROHIBIDOS.test(s)) throw new Error(`${que} no puede tener estos signos: \\ / : * ? " < > |`);
    if (/^[._]/.test(s)) throw new Error(`${que} no puede empezar con punto ni con guion bajo.`);
    return s;
  }

  // Achica la foto a 1200 px como máximo para que la página cargue rápido
  async function prepararFoto(archivo) {
    const ext = F.extension(archivo.name);
    if (archivo.type === 'image/gif' || archivo.type === 'image/svg+xml') {
      return { ext: ext || (archivo.type === 'image/gif' ? '.gif' : '.svg'), bytes: new Uint8Array(await archivo.arrayBuffer()) };
    }
    let imagen, liberar = () => {};
    try {
      imagen = await createImageBitmap(archivo);
      liberar = () => imagen.close && imagen.close();
    } catch (e) {
      const url = URL.createObjectURL(archivo);
      imagen = new Image();
      imagen.src = url;
      liberar = () => URL.revokeObjectURL(url);
      try { await imagen.decode(); } catch (e2) { liberar(); throw new Error('No se pudo abrir esa foto. Usa una foto JPG o PNG.'); }
    }
    const ancho = imagen.width || imagen.naturalWidth;
    const alto = imagen.height || imagen.naturalHeight;
    const escala = Math.min(1, 1200 / Math.max(ancho, alto));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(ancho * escala);
    lienzo.height = Math.round(alto * escala);
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    liberar();
    const jpg = await new Promise(r => lienzo.toBlob(r, 'image/jpeg', 0.85));
    if (!jpg) throw new Error('No se pudo preparar la foto.');
    // Si la original ya era un JPG chico y liviano, se sube tal cual
    if (escala === 1 && /jpe?g/i.test(archivo.type) && archivo.size <= jpg.size) {
      return { ext: '.jpg', bytes: new Uint8Array(await archivo.arrayBuffer()) };
    }
    return { ext: '.jpg', bytes: new Uint8Array(await jpg.arrayBuffer()) };
  }

  async function alElegirFoto() {
    const archivo = $('#foto').files[0];
    if (!archivo) return;
    mostrarError('#form-error', '');
    try {
      estado.foto = await prepararFoto(archivo);
      vistaFoto(URL.createObjectURL(new Blob([estado.foto.bytes], { type: estado.foto.ext === '.jpg' ? 'image/jpeg' : archivo.type })));
    } catch (e) {
      estado.foto = null;
      mostrarError('#form-error', e.message);
    }
  }

  async function alGuardar(ev) {
    ev.preventDefault();
    const boton = $('#guardar');
    if (boton.disabled) return;
    mostrarError('#form-error', '');
    try {
      const original = estado.editando;
      const nombre = limpiarNombre($('#f-nombre').value, 'El nombre');
      const consultar = $('#f-consultar').checked;
      const precio = consultar ? null : F.leerPrecio($('#f-precio').value);
      if (!consultar && precio == null) throw new Error('Escribe el precio con números, o marca "Consultar precio".');
      let categoria = $('#f-categoria').value;
      if (categoria === '__nueva__') categoria = limpiarNombre($('#f-categoria-nueva').value, 'La categoría');
      const descripcion = $('#f-descripcion').value.replace(/\r\n?/g, '\n').trim();
      if (!original && !estado.foto) throw new Error('Elige la foto del producto.');

      const repetido = estado.productos.find(p => p !== original &&
        F.clave(p.categoria) === F.clave(categoria) && F.clave(p.nombre) === F.clave(nombre));
      if (repetido) throw new Error(`Ya hay un producto llamado «${repetido.nombre}»${categoria ? ' en esa categoría' : ''}.`);

      const prefijo = original && original.vendido ? '_' : '';
      const carpeta = 'productos/' + (categoria ? categoria + '/' : '');
      const ext = estado.foto ? estado.foto.ext : original.ext;
      const rutaFoto = carpeta + prefijo + nombre + ' - ' + F.precioParaArchivo(precio) + ext;
      const rutaTxt = carpeta + prefijo + nombre + '.txt';

      const cambios = [];
      if (estado.foto) cambios.push({ ruta: rutaFoto, base64: bytesABase64(estado.foto.bytes) });
      else if (rutaFoto !== original.foto.path) cambios.push({ ruta: rutaFoto, sha: original.foto.sha });
      if (original && original.foto.path !== rutaFoto) cambios.push({ ruta: original.foto.path, borrar: true });

      const txtViejo = original && original.txt;
      if (descripcion && (!txtViejo || txtViejo.path !== rutaTxt || descripcion !== estado.descripcionOriginal)) {
        cambios.push({ ruta: rutaTxt, base64: textoABase64(descripcion + '\n') });
      }
      if (txtViejo && (txtViejo.path !== rutaTxt || !descripcion)) cambios.push({ ruta: txtViejo.path, borrar: true });

      if (!cambios.length) {
        cerrarFormulario();
        avisar('No había cambios que guardar');
        return;
      }

      boton.disabled = true;
      boton.textContent = 'Guardando…';
      const sha = await guardarCambios(`Panel: ${original ? 'editar' : 'agregar'} «${nombre}»`, cambios);
      estado.ultimaCategoria = categoria;
      cerrarFormulario();
      avisar(original ? 'Producto actualizado' : 'Producto agregado');
      await despuesDeGuardar(sha);
    } catch (e) {
      if (e.codigo === 401) { cerrarFormulario(); sesionVencida(); return; }
      mostrarError('#form-error', e.message);
    } finally {
      boton.disabled = false;
      boton.textContent = 'Guardar';
    }
  }

  /* ---------- Entrar, conectar y salir ---------- */

  async function entrarAlPanel() {
    await cargar();
    guardarSesion(estado.token);
    mostrar('panel');
  }

  async function alEntrar(ev) {
    ev.preventDefault();
    const boton = $('#login-entrar');
    mostrarError('#login-error', '');
    boton.disabled = true;
    boton.textContent = 'Comprobando…';
    try {
      const usuario = $('#login-usuario').value.trim();
      const { verificador, llave } = await derivar($('#login-clave').value);
      if (usuario.toLowerCase() !== USUARIO.toLowerCase() || verificador !== KDF.verificador) {
        throw new Error('Usuario o contraseña incorrectos.');
      }
      estado.llave = llave;
      $('#login-clave').value = '';
      boton.textContent = 'Entrando…';

      const acceso = await leerAcceso();
      let token = '';
      if (acceso) { try { token = await descifrarToken(acceso, llave); } catch (e) { token = ''; } }
      if (token) {
        estado.token = token;
        try {
          await entrarAlPanel();
          return;
        } catch (e) {
          estado.token = '';
          if (e.codigo !== 401) throw e;
        }
      }
      mostrarConectar(acceso ? 'El token de GitHub guardado ya no funciona (venció o fue borrado). Crea uno nuevo.' : '');
    } catch (e) {
      mostrarError('#login-error', e.message);
    } finally {
      boton.disabled = false;
      boton.textContent = 'Entrar';
    }
  }

  function mostrarConectar(motivo) {
    $('#conectar-motivo').textContent = motivo;
    $('#conectar-motivo').hidden = !motivo;
    mostrarError('#conectar-error', '');
    mostrar('conectar');
    $('#conectar-token').focus();
  }

  async function alConectar(ev) {
    ev.preventDefault();
    const boton = $('#conectar-boton');
    const token = $('#conectar-token').value.trim();
    mostrarError('#conectar-error', '');
    if (!estado.llave) { salir(); return; }
    boton.disabled = true;
    boton.textContent = 'Conectando…';
    try {
      estado.token = token;
      estado.rama = '';
      const acceso = await cifrarToken(token, estado.llave);
      const sha = await guardarCambios('Panel: conectar con GitHub', [
        { ruta: ACCESO, base64: textoABase64(JSON.stringify(acceso, null, 2) + '\n') }
      ]);
      $('#conectar-token').value = '';
      await cargar(sha);
      guardarSesion(token);
      mostrar('panel');
      avisar('GitHub conectado');
    } catch (e) {
      estado.token = '';
      mostrarError('#conectar-error',
        e.codigo === 401 ? 'GitHub no aceptó ese token. Revisa que lo copiaste completo.'
        : e.codigo === 403 || e.codigo === 404 ? 'Ese token no tiene permiso para guardar en el repositorio. Revisa los pasos 3 y 4.'
        : e.message);
    } finally {
      boton.disabled = false;
      boton.textContent = 'Conectar';
    }
  }

  function salir() {
    borrarSesion();
    estado.token = '';
    estado.llave = null;
    estado.productos = [];
    vigilancia++;
    $('#estado-publicacion').hidden = true;
    mostrarError('#login-error', '');
    mostrar('login');
    $('#login-usuario').focus();
  }

  /* ---------- Inicio ---------- */

  async function iniciar() {
    const tienda = C.nombreTienda || 'Catálogo';
    document.title = 'Panel de control · ' + tienda;
    if (C.colorPrincipal) document.documentElement.style.setProperty('--accent', C.colorPrincipal);
    $('#login-tienda').textContent = tienda;
    $('#panel-tienda').textContent = tienda;
    $('#conectar-repo').textContent = REPO.split('/')[1] || REPO;

    $('#form-login').addEventListener('submit', alEntrar);
    $('#form-conectar').addEventListener('submit', alConectar);
    $('#conectar-salir').addEventListener('click', salir);
    $('#salir').addEventListener('click', salir);
    $('#nuevo').addEventListener('click', () => abrirFormulario(null));
    $('#buscar').addEventListener('input', e => { estado.texto = e.target.value; pintarLista(); });
    $('#filtros').addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (chip) { estado.filtro = chip.dataset.filtro; pintarLista(); }
    });
    $('#form-producto').addEventListener('submit', alGuardar);
    $('#foto').addEventListener('change', alElegirFoto);
    $('#f-consultar').addEventListener('change', e => {
      $('#f-precio').disabled = e.target.checked;
      if (e.target.checked) $('#f-precio').value = '';
    });
    $('#f-categoria').addEventListener('change', e => {
      const nueva = e.target.value === '__nueva__';
      $('#campo-categoria-nueva').hidden = !nueva;
      if (nueva) $('#f-categoria-nueva').focus();
    });
    $('#dialogo-cerrar').addEventListener('click', cerrarFormulario);
    $('#dialogo-cancelar').addEventListener('click', cerrarFormulario);
    $('#dialogo').addEventListener('close', () => { estado.editando = null; estado.foto = null; });

    if (!REPO || !window.crypto || !crypto.subtle || !F) {
      mostrar('login');
      mostrarError('#login-error', 'Abre el panel desde la dirección de tu catálogo (https) para poder usarlo.');
      $('#login-entrar').disabled = true;
      return;
    }

    // Si la pestaña ya tenía la sesión abierta, entra directo
    const guardado = leerSesion();
    if (guardado) {
      estado.token = guardado;
      try {
        await cargar();
        mostrar('panel');
        return;
      } catch (e) {
        estado.token = '';
        borrarSesion();
      }
    }
    mostrar('login');
    $('#login-usuario').focus();
  }

  iniciar();
})();
