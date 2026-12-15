/* ============================================================
   Reglas del formato de los productos.
   Las usan generar.js (al publicar) y el panel de control.

   Foto:        Nombre - Precio.jpg   (el precio es la última parte)
   Descripción: Nombre.txt
   Vendido:     la foto y su .txt empiezan con "_" (no se muestran)
   ============================================================ */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Formato = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SEPARADOR = /\s+[-–—]\s+/; // " - " (con espacios), para no cortar nombres como "T-shirt"
  const IMAGENES = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.svg'];
  const PROHIBIDOS = /[\\/:*?"<>|]/; // signos que Windows no permite en nombres de archivo

  // "25000", "25.000", "25,50", "1.250,50", "$ 25.000" -> número
  function leerPrecio(texto) {
    let t = String(texto == null ? '' : texto).replace(/[^\d.,]/g, '');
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

  // 25000 -> "25000" · 25.5 -> "25,50" · null -> "Consultar"
  function precioParaArchivo(precio) {
    if (precio == null) return 'Consultar';
    return Number.isInteger(precio) ? String(precio) : precio.toFixed(2).replace('.', ',');
  }

  // Para comparar nombres sin importar mayúsculas ni espacios de más
  function clave(s) {
    return String(s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function extension(nombreArchivo) {
    const i = nombreArchivo.lastIndexOf('.');
    return i > 0 ? nombreArchivo.slice(i).toLowerCase() : '';
  }

  return { SEPARADOR, IMAGENES, PROHIBIDOS, leerPrecio, leerNombreYPrecio, precioParaArchivo, clave, extension };
});
