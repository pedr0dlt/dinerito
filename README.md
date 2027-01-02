# Dinerico

App personal de gastos e inversiones para el móvil (Android), adaptada a BBVA. Los datos se guardan solo en el dispositivo; en este repositorio no hay ninguno.

Basada en [gastos, de sergiocustodiom](https://github.com/sergiocustodiom/gastos). Usa [SheetJS](https://sheetjs.com) 0.18.5 (licencia Apache 2.0) para leer Excel.

## Instalarla en Android

1. Sube estos archivos a un repositorio tuyo de GitHub. No subas nunca tus Excel del banco ni tus copias de seguridad.
2. En el repositorio: Settings → Pages → Deploy from a branch → `main` y `/ (root)`.
3. Abre en Chrome, en el móvil, la dirección que te da GitHub y pulsa **Instalar**.

## Meter los movimientos de BBVA

Descarga los movimientos de tu cuenta en Excel y, en la app, pulsa **Subir fichero**. También puedes compartir el Excel desde otra app y elegir **Dinerico**. Si subes dos veces los mismos días, los repetidos se descartan.

La app reconoce el Excel de la cuenta, el de la tarjeta prepago y el histórico de «Gestor de gastos». Lo mejor es subirlos juntos: las recargas de la tarjeta no cuentan, y lo que está en el histórico y en el banco se guarda una sola vez, con la categoría del histórico.

## Varias cuentas

En **Más → Cuentas** están los saldos. Se pueden subir varios ficheros a la vez y elegir de qué cuenta es cada uno. La app busca los traspasos entre ellas y las recargas de tarjetas prepago: no cuentan como gasto ni como ingreso y no salen en la lista de Gastos.

## Copias de seguridad

Se pueden guardar con contraseña. Si se olvida, esa copia no se puede recuperar.

## Plan de inversión

En **Más → Planes** se decide cuánto invertir y cuánto guardar, por separado, y cómo repartirlo entre inversiones y cuentas remuneradas. En Inicio se ve lo que falta este mes.

## Objetivos

En **Más → Planes → Objetivos** se apunta para qué se ahorra y cuánto hace falta. La app dice cuándo se llega. El dinero no se mueve: solo lleva la cuenta.

## De qué cuenta sale

Al apuntar un gasto o un cobro se elige la cuenta: BBVA, Trade Republic o MyInvestor. Cuenta igual como gasto o ingreso, y el saldo que cambia es el de esa cuenta.

## Transferencias

En **＋ → Transferencia** se elige desde qué cuenta, hacia cuál y cuánto. Salen en **Gastos → Transferencias** y no cuentan como gasto. Al subir después el Excel del banco, se unen a su movimiento.

## Bloqueo con huella

Se activa en **Ajustes**. La huella la comprueba el móvil y la app solo recibe si es correcta. Cierra la pantalla, pero no cifra los datos guardados. Si el móvil deja de reconocerte, hay que borrar los datos de la app y traer una copia.

## Estructura de un fichero

`herramientas/estructura.html` se abre en el navegador del ordenador y muestra cómo está organizado un Excel, CSV o JSON sin enseñar su contenido. Necesita `xlsx.js` en la carpeta de al lado. No hace falta para usar la app.

## Al cambiar el código

Cambia `VER` en `sw.js` y en `app.js` (el mismo valor en los dos). Sin eso, el móvil sigue usando la versión anterior.
