/* ============================================================
   Lee las fotos de la carpeta "productos" y crea "productos.js",
   el archivo con la lista de productos que usa la página.

   - En GitHub se ejecuta solo cada vez que subes cambios.
   - En tu PC haz doble clic en "actualizar.bat" (o: node generar.js).

   Formato del nombre de cada foto:
       Nombre - Precio - Descripción.jpg
   Ejemplos:
       Camisa azul - 25000 - Algodón, tallas S a XL.jpg
       Gorra negra - 12.500.jpg
       Vela grande - Consultar - Aroma a vainilla.png

   - Subcarpetas = categorías (productos/Ropa/..., productos/Hogar/...)
   - Descripción larga: un .txt con el mismo nombre que la foto,
     o solo con el nombre del producto (ej. "Gorra negra.txt").
   - Lo que empieza con "_" se ignora (sirve para ocultar productos).
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const RAIZ = __dirname;
const CARPETA = path.join(RAIZ, 'productos');
const SALIDA = path.join(RAIZ, 'productos.js');
const IMAGENES = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.svg'];
const SEPARADOR = /\s+[-–—]\s+/; // " - " (con espacios), para no cortar nombres como "T-shirt"

// "25000", "25.000", "25,50", "1.250,50", "$ 25.000" -> número
function leerPrecio(texto) {
  let t = String(texto).replace(/[^\d.,]/g, '');
  if (!/\d/.test(t)) return null;
  const punto = t.lastIndexOf('.');
  const coma = t.lastIndexOf(',');
  if (punto > -1 && coma > -1) {
    // Hay ambos: el último es el separador decimal
    const decimal = punto > coma ? '.' : ',';
    const miles = decimal === '.' ? ',' : '.';
    t = t.split(miles).join('').replace(decimal, '.');
  } else if (punto > -1 || coma > -1) {
    const sep = punto > -1 ? '.' : ',';
    const partes = t.split(sep);
    // "25.000" o "1.000.000" son miles; "25.5" o "25,50" son decimales
    const sonMiles = partes.length > 2 || partes[partes.length - 1].length === 3;
    t = sonMiles ? partes.join('') : partes.join('.');
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function leerTexto(ruta) {
  return fs.readFileSync(ruta, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
}

function rutaWeb(ruta) {
  return path.relative(RAIZ, ruta).split(path.sep).map(encodeURIComponent).join('/');
}

function recorrer(dir, categoria, lista, avisos) {
  const entradas = fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => !e.name.startsWith('.') && !e.name.startsWith('_'));

  const txts = new Map(entradas
    .filter(e => e.isFile() && path.extname(e.name).toLowerCase() === '.txt')
    .map(e => [e.name.slice(0, -4).normalize('NFC').toLowerCase().trim(), path.join(dir, e.name)]));

  for (const e of entradas) {
    const ruta = path.join(dir, e.name);

    if (e.isDirectory()) {
      // La primera subcarpeta define la categoría
      recorrer(ruta, categoria || e.name.normalize('NFC').trim(), lista, avisos);
      continue;
    }

    const ext = path.extname(e.name).toLowerCase();
    if (!e.isFile() || !IMAGENES.includes(ext)) continue;

    const base = e.name.slice(0, -ext.length).normalize('NFC').trim();
    const partes = base.split(SEPARADOR).map(s => s.trim());
    const nombre = partes[0];
    let precio = null;
    let descripcion = '';

    if (partes.length >= 2) {
      if (/\d/.test(partes[1])) {
        precio = leerPrecio(partes[1]);
        descripcion = partes.slice(2).join(' - ');
      } else if (/consult/i.test(partes[1]) || partes.length > 2) {
        descripcion = partes.slice(2).join(' - ');
      } else {
        descripcion = partes[1];
      }
    }

    const txt = txts.get(base.toLowerCase()) || txts.get(nombre.toLowerCase());
    if (txt) descripcion = leerTexto(txt);

    const id = path.relative(CARPETA, ruta).split(path.sep).join('/');
    if (precio == null) avisos.push(`Sin precio (se mostrará "Consultar precio"): ${id}`);

    lista.push({ id, nombre, precio, descripcion, categoria: categoria || '', imagen: rutaWeb(ruta) });
  }
}

function main() {
  const lista = [];
  const avisos = [];

  if (fs.existsSync(CARPETA)) {
    recorrer(CARPETA, '', lista, avisos);
  } else {
    fs.mkdirSync(CARPETA);
    avisos.push('No existía la carpeta "productos": se creó vacía.');
  }

  const orden = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
  lista.sort((a, b) => orden.compare(a.categoria, b.categoria) || orden.compare(a.nombre, b.nombre));

  const contenido =
    '// Archivo generado automáticamente por generar.js a partir de la carpeta "productos".\n' +
    '// No lo edites a mano: se vuelve a crear cada vez.\n' +
    'window.PRODUCTOS = ' + JSON.stringify(lista, null, 2) + ';\n';
  fs.writeFileSync(SALIDA, contenido, 'utf8');

  console.log(`Listo: ${lista.length} producto(s) en el catálogo.`);
  for (const p of lista) {
    const cat = p.categoria ? `[${p.categoria}] ` : '';
    console.log(`  - ${cat}${p.nombre}${p.precio != null ? ' · ' + p.precio : ''}`);
  }
  for (const a of avisos) console.log('Aviso: ' + a);
}

main();
