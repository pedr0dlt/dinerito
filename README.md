# Dinerico
App personal de gastos e inversiones para el móvil (Android), adaptada a BBVA. Los datos se guardan solo en el dispositivo; en este repositorio no hay ninguno.

Basada en [gastos, de sergiocustodiom](https://github.com/sergiocustodiom/gastos). Usa [SheetJS](https://sheetjs.com) 0.18.5 (licencia Apache 2.0) para leer Excel.

## Instalarla en Android
1. Sube estos archivos a un repositorio tuyo de GitHub. No subas nunca tus Excel del banco ni tus copias de seguridad.
2. En el repositorio: Settings → Pages → Deploy from a branch → `main` y `/ (root)`.
3. Abre en Chrome, en el móvil, la dirección que te da GitHub y pulsa **Instalar**.

## Meter los movimientos de BBVA
Descarga los movimientos de tu cuenta en Excel y, en la app, pulsa **Subir fichero**. También puedes compartir el Excel desde otra app y elegir **Dinerico**. Si subes dos veces los mismos días, los repetidos se descartan.

## Varias cuentas
En **Más → Cuentas** están los saldos. Al subir un fichero se elige de qué cuenta es; si hay varias, la app busca los traspasos entre ellas para que no cuenten como gasto ni como ingreso.

## Copias de seguridad
Se pueden guardar con contraseña. Si se olvida, esa copia no se puede recuperar.

## Estructura de un JSON
`herramientas/estructura.html` se abre en el navegador del ordenador y muestra cómo está organizado un JSON sin enseñar su contenido. No hace falta para usar la app.

## Al cambiar el código
Cambia `VER` en `sw.js` y en `app.js` (el mismo valor en los dos). Sin eso, el móvil sigue usando la versión anterior.
