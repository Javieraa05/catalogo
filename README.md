# Catálogo con pedido por WhatsApp

Una web sencilla: los clientes ven tus productos, los agregan al carrito y envían el pedido a tu WhatsApp con un solo botón.

## 1. Configura tu tienda

Abre **`config.js`** con el Bloc de notas y cambia:

- `nombreTienda`: el nombre de tu tienda.
- `whatsapp`: tu número **con código de país**, sin `+`, espacios ni guiones. Ejemplo: `+58 412-123-4567` se escribe `"584121234567"`.
- `moneda`, `separadorMiles`, `separadorDecimal`: cómo se muestran los precios.
- `colorPrincipal`: el color de los botones.
- `logo` (opcional): copia tu logo en esta carpeta y escribe su nombre, por ejemplo `"logo.png"`.

## 2. Agrega tus productos

Cada producto son **dos archivos** dentro de la carpeta **`productos`**:

```
productos/
  Camisa azul - 25000.jpg    <- la foto, con el nombre y el precio
  Camisa azul.txt            <- la descripción
  Gorra negra - 12.500.jpg
  Gorra negra.txt
```

- **La foto** se llama `Nombre - Precio` (separados por **espacio, guion, espacio**). El precio puede ir como `25000`, `25.000` o `25,50`.
- **El .txt** se llama igual que el producto, sin el precio (`Camisa azul.txt`), y adentro escribes la descripción. Puede tener varias líneas. Así, si cambias el precio, solo renombras la foto.
- Sin `.txt`, el producto aparece sin descripción.
- Si en vez del precio escribes `Consultar` (`Vela grande - Consultar.jpg`), se muestra "Consultar precio".
- **Ocultar un producto** sin borrarlo: pon un guion bajo al inicio del nombre de la foto (`_Gorra negra - 12500.jpg`).
- Formatos de foto: `.jpg`, `.png`, `.webp`, `.gif`, `.avif`, `.svg`.
- Usa fotos livianas (idealmente menos de 500 KB y unos 1000 px de ancho) para que la página cargue rápido en el celular.
- Opcional: si creas subcarpetas dentro de `productos` (por ejemplo `productos/Ropa`), aparecen como categorías para filtrar.

Al ejecutar `actualizar.bat` verás la lista de productos encontrados y un aviso si a alguno le falta el precio o si un `.txt` no coincide con ninguna foto (por ejemplo, por un error de escritura en el nombre).

Los productos de ejemplo que vienen en la carpeta son solo de muestra: bórralos cuando pongas los tuyos.

## 3. Ver el catálogo en tu PC

Haz doble clic en **`actualizar.bat`**. Lee la carpeta `productos` y abre la página en tu navegador.
(Necesita [Node.js](https://nodejs.org) instalado. Solo hace falta para probar en tu PC: en GitHub se actualiza solo).

## 4. Publicar en GitHub Pages

1. Crea un repositorio en GitHub y sube **todo el contenido de esta carpeta** (incluida la carpeta oculta `.github`).
2. En el repositorio entra a **Settings → Pages**.
3. En **Build and deployment → Source** elige **GitHub Actions**.
4. Espera un minuto. Tu catálogo queda en `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.

Puedes ver el progreso en la pestaña **Actions** del repositorio.

## 5. Actualizar productos después

Agrega, cambia o borra fotos en la carpeta `productos` y súbelas a GitHub (desde la web de GitHub con **Add file → Upload files** también funciona). La página se vuelve a publicar sola en uno o dos minutos.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `config.js` | Tus datos: nombre, WhatsApp, moneda, color. **Este sí lo editas.** |
| `productos/` | Las fotos de tus productos. **Aquí agregas productos.** |
| `index.html`, `styles.css`, `app.js` | La página. No necesitas tocarlos. |
| `generar.js` | Lee la carpeta `productos` y crea `productos.js`. |
| `productos.js` | Lista de productos generada automáticamente. No la edites. |
| `actualizar.bat` | Genera la lista y abre la página en tu PC. |
| `.github/workflows/publicar.yml` | Publica la página en GitHub Pages cada vez que subes cambios. |
