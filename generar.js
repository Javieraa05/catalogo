/* ============================================================
   Lee la carpeta "productos" y crea "productos.js",
   el archivo con la lista de productos que usa la página.

   - En GitHub se ejecuta solo cada vez que subes cambios.
   - En tu PC haz doble clic en "actualizar.bat" (o: node generar.js).

   Cada producto son dos archivos en la carpeta "productos":
       Camisa azul - 25000.jpg   <- la foto: Nombre - Precio
       Camisa azul.txt           <- la descripción (opcional)

   - El precio puede ir como 25000, 25.000 o 25,50.
     Si pones "Consultar" en vez del precio, se muestra "Consultar precio".
   - Opcional: subcarpetas dentro de "productos" = categorías.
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

// "Camisa azul - 25000" -> { nombre: "Camisa azul", precio: 25000 }
function leerNombreYPrecio(base) {
  const partes = base.split(SEPARADOR).map(s => s.trim()).filter(Boolean);
  if (partes.length >= 2) {
    const ultimo = partes[partes.length - 1];
    if (/\d/.test(ultimo) || /^(a\s+)?consultar$/i.test(ultimo)) {
      return { nombre: partes.slice(0, -1).join(' - '), precio: leerPrecio(ultimo) };
    }
  }
  return { nombre: base, precio: null };
}

function leerTexto(ruta) {
  return fs.readFileSync(ruta, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
}

function rutaWeb(ruta) {
  return path.relative(RAIZ, ruta).split(path.sep).map(encodeURIComponent).join('/');
}

const clave = s => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

function recorrer(dir, categoria, lista, avisos) {
  const entradas = fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => !e.name.startsWith('.') && !e.name.startsWith('_'));

  // Descripciones (.txt) de esta carpeta, por nombre
  const txts = new Map(entradas
    .filter(e => e.isFile() && path.extname(e.name).toLowerCase() === '.txt')
    .map(e => [clave(e.name.slice(0, -4)), path.join(dir, e.name)]));
  const txtsUsados = new Set();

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
    const { nombre, precio } = leerNombreYPrecio(base);

    // La descripción sale de "Nombre.txt" (o de un .txt con el mismo nombre que la foto)
    const txt = txts.get(clave(nombre)) || txts.get(clave(base));
    const descripcion = txt ? leerTexto(txt) : '';
    if (txt) txtsUsados.add(txt);

    const id = path.relative(CARPETA, ruta).split(path.sep).join('/');
    if (precio == null) avisos.push(`Sin precio (se mostrará "Consultar precio"): ${id}`);

    lista.push({ id, nombre, precio, descripcion, categoria: categoria || '', imagen: rutaWeb(ruta) });
  }

  for (const txt of txts.values()) {
    if (!txtsUsados.has(txt)) {
      avisos.push(`Esta descripción no coincide con ninguna foto: ${path.relative(CARPETA, txt)}`);
    }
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
    const precio = p.precio != null ? ' · ' + p.precio : '';
    const desc = p.descripcion ? '' : '  (sin descripción)';
    console.log(`  - ${cat}${p.nombre}${precio}${desc}`);
  }
  for (const a of avisos) console.log('Aviso: ' + a);
}

main();
