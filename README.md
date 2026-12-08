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

Pon las fotos en la carpeta **`productos`**. El nombre del archivo es la información del producto:

```
Nombre - Precio - Descripción.jpg
```

Ejemplos:

| Archivo | Resultado |
|---|---|
| `Camisa azul - 25000 - Algodón, tallas S a XL.jpg` | Camisa azul, $25.000, con descripción |
| `Gorra negra - 12.500.jpg` | Gorra negra, $12.500, sin descripción |
| `Vela grande - Consultar - Aroma a vainilla.png` | Muestra "Consultar precio" |

Reglas:

- Separa las partes con **espacio, guion, espacio** (` - `).
- El precio puede ir como `25000`, `25.000` o `25,50`.
- **Categorías:** crea subcarpetas dentro de `productos` (por ejemplo `productos/Ropa`, `productos/Hogar`). Aparecen como botones de filtro.
- **Descripción larga:** crea un archivo `.txt` con el mismo nombre que la foto, o solo con el nombre del producto (por ejemplo `Gorra negra.txt`). Sirve para textos con varias líneas o con signos que Windows no deja poner en un nombre de archivo (`? : " / * < > |`).
- **Ocultar un producto** sin borrarlo: pon un guion bajo al inicio del nombre (`_Gorra negra - 12500.jpg`).
- Formatos de foto: `.jpg`, `.png`, `.webp`, `.gif`, `.avif`, `.svg`.
- Usa fotos livianas (idealmente menos de 500 KB y unos 1000 px de ancho) para que la página cargue rápido en el celular.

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
