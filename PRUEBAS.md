# Pruebas manuales — LuAdministra

Checklist de funciones para probar la app a mano. Cada caso indica qué hacer y qué se espera ver. Marcar con `[x]` cuando pase.

## 1. Dashboard (`/dashboard`)

- [ ] Se ven los indicadores de Materias primas, Productos terminados, Alertas de stock y Lotes vencidos, junto con las tablas de stock.
- [ ] Un ítem con `stockActual < stockMinimo` (materia prima) aparece en "Alertas de inventario" y en la tabla de materias primas con estado "Stock bajo".
- [ ] Un producto con `stockEnDeposito < stockMinimo` aparece en "Alertas de inventario" aunque tenga unidades consignadas.
- [ ] Un producto con todo su stock consignado (0 en depósito) alerta si su mínimo es mayor a 0.
- [ ] Un lote vencido con unidades restantes en depósito aparece en "Alertas de inventario" y en la tabla de vencimientos (nombre, fecha, lote).
- [ ] Un lote vencido sin unidades restantes en depósito (o cuyo producto no tiene stock en depósito) no aparece en "Alertas de inventario".
- [ ] Los accesos rápidos abren el alta correspondiente en Ventas, Compras, Lotes y Consignaciones; el modal se abre una sola vez y la URL queda sin `?nuevo=1`.
- [ ] "Exportar libro completo" descarga el archivo Excel con todas las hojas; si falla, se muestra un toast de error.
- [ ] "Registrar venta" abre el formulario de venta.

## 2. Categorías (`/categorias`)

- [ ] Crear categoría de Materia Prima → aparece en la tab correcta.
- [ ] Crear categoría de Producto → aparece en la tab correcta.
- [ ] Crear categoría con categoría padre → se ve la jerarquía.
- [ ] Crear con padre de otro tipo (MP vs Producto) o con la misma categoría como padre → error.
- [ ] Editar una categoría para que su padre sea una hija/descendiente (ciclo) → error.
- [ ] Cambiar el tipo de una categoría con subcategorías, MP o productos asociados → error.
- [ ] Guardar sin nombre → error de validación.
- [ ] Editar nombre → se refleja.
- [ ] **Eliminar categoría asociada a una MP/producto** → se borra y la MP/producto queda sin categoría (no debe dar error 500).
- [ ] **Eliminar categoría con subcategorías** → se borra y las subcategorías pasan a ser raíz.
- [ ] Eliminar categoría sin referencias → se borra normalmente.
- [ ] Cambiar de tab (MP/Producto) filtra la lista.
- [ ] Exportar CSV.

## 3. Materias Primas (`/materias-primas`)

- [ ] Crear con nombre, unidad, stock, mínimo y categoría.
- [ ] Crear solo con nombre + unidad → stock queda en 0.
- [ ] Guardar sin nombre / sin unidad → error.
- [ ] Buscar por nombre filtra en tiempo real.
- [ ] Filtrar por categoría.
- [ ] Ordenar por columnas.
- [ ] Editar stock/mínimo/categoría → se actualiza.
- [ ] Stock negativo → error.
- [ ] Eliminar sin referencias → ok.
- [ ] Eliminar MP usada en una receta → error de integridad (o comportamiento definido).
- [ ] Exportar CSV.

## 4. Compras (`/compras`)

- [ ] Crear compra (MP + fecha + cantidad + precio) → stock de la MP aumenta.
- [ ] Crear con URL y precio ML → se guardan.
- [ ] Crear con lugar → se muestra.
- [ ] Cantidad negativa / sin MP → error.
- [ ] Filtrar por MP → muestra historial de precios.
- [ ] Más de 50 registros → scroll infinito carga más.
- [ ] Ordenar por fecha/precio.
- [ ] Eliminar compra sin consumo → revierte su cantidad del stock de la MP.
- [ ] Eliminar compra ya consumida total o parcialmente en producción → error y el stock no cambia.
- [ ] Con dos compras de la misma MP, eliminar la no consumida descuenta solo su cantidad (no todo el stock).
- [ ] Exportar CSV.

## 5. Productos (`/productos`)

- [ ] Crear con nombre, precio, categoría → stock en depósito 0.
- [ ] Crear con stock inicial en depósito y mínimo.
- [ ] Sin precio / precio negativo / stock en depósito negativo → error.
- [ ] Buscar y filtrar por categoría.
- [ ] Editar precio/stock en depósito (override manual): fija las unidades en depósito; `0` es válido aunque haya consignado. El cambio se refleja en los lotes del producto (o en el remanente de compras de la materia prima) consumiendo/restaurando en orden FIFO.
- [ ] La columna "En Depósito" muestra `stockEnDeposito` y "Consignado" el pendiente real (no el total consignado).
- [ ] Eliminar sin dependencias → ok.
- [ ] Eliminar con receta, lote, venta o consignación asociada → error (incluida una receta inválida/vacía).
- [ ] "Ver vencimientos" muestra los lotes del producto con sus fechas.
- [ ] Exportar CSV con `stockEnDeposito` y `stockConsignado`.

## 6. Recetas (`/recetas`)

- [ ] Crear receta con 1 ingrediente.
- [ ] Crear con 3+ ingredientes.
- [ ] Sin ingredientes → error.
- [ ] Cantidad de ingrediente 0 o negativa → error.
- [ ] Materia prima repetida en la misma receta → error.
- [ ] Editar (agregar/quitar/modificar).
- [ ] Producto que ya tiene receta → se reemplaza o bloquea.
- [ ] Eliminar receta → el producto queda sin receta (si no tiene lotes).
- [ ] Exportar CSV.

## 7. Lotes (`/lotes`)

- [ ] Crear lote → descuenta MP según receta (consumiendo compras FIFO), suma stock del producto y registra `cantidadRestante`.
- [ ] Con `diasVigencia` → se calcula fecha de vencimiento.
- [ ] Filtrar por período de fechas.
- [ ] Cantidad 0/negativa, o sin producto, o sin receta con insumos → error.
- [ ] Sin stock suficiente de MP → error sin modificar stock ni lotes.
- [ ] Eliminar lote con todas sus unidades aún en depósito → descuenta solo el remanente de ese lote, restaura MP y remanente de compras usadas.
- [ ] Con dos lotes del mismo producto, eliminar uno descuenta solo su remanente (no todo el stock del producto).
- [ ] Eliminar lote con unidades vendidas o consignadas → error.
- [ ] Scroll infinito con +50 registros.
- [ ] Exportar CSV.

## 8. Ventas (`/ventas`)

- [ ] Venta de 1 producto → descuenta solo stock en depósito.
- [ ] Venta con 3+ productos → todos los stocks en depósito bajan.
- [ ] Venta normal con producto totalmente consignado (0 en depósito) → error de stock insuficiente.
- [ ] Precio unitario personalizado.
- [ ] Sin líneas / stock insuficiente / cantidad negativa → error.
- [ ] Filtrar por período.
- [ ] Ver detalle en modal.
- [ ] Eliminar venta normal → stock en depósito y lotes se restauran.
- [ ] Las ventas originadas en una rendición (`deRendicion=true`) no se pueden eliminar.
- [ ] Scroll infinito.
- [ ] Exportar CSV.

## 9. Consignatarios (`/consignatarios`)

- [ ] Crear con nombre y contacto.
- [ ] Crear solo con nombre.
- [ ] Sin nombre → error.
- [ ] Editar.
- [ ] Eliminar sin consignaciones → ok.
- [ ] Eliminar con consignaciones activas (PENDIENTE o RENDIDO_PARCIAL) → error.
- [ ] Eliminar con solo consignaciones históricas `RENDIDO_TOTAL` → ok (se limpia su historial).
- [ ] Exportar CSV.

## 10. Consignaciones (`/consignaciones`)

- [ ] Crear consignación → el stock en depósito del producto baja y el consignado (pendiente) sube.
- [ ] Con múltiples productos.
- [ ] Sin productos / cantidad 0 o negativa / sin stock en depósito suficiente → error.
- [ ] Filtrar por consignatario.
- [ ] Filtrar por estado (PENDIENTE / RENDIDO_PARCIAL / RENDIDO_TOTAL "Finalizada").
- [ ] Eliminar PENDIENTE sin rendiciones → restaura el pendiente al depósito y los lotes.
- [ ] Eliminar RENDIDO_PARCIAL o RENDIDO_TOTAL, o con rendiciones/devoluciones registradas → bloqueado.
- [ ] Modal "Rendiciones" lista las rendiciones de la consignación.
- [ ] Modal "Stock en consignación" muestra Consignado / Rendido / Pendiente, con pendiente real.
- [ ] `RENDIDO_TOTAL` se muestra como "Finalizada" (puede haber terminado por venta o por devolución).
- [ ] Exportar CSV.

## 11. Rendiciones / Devoluciones

- [ ] Rendir parcial (6 de 10) → estado RENDIDO_PARCIAL + montoEntregado; el stock en depósito no cambia por la venta.
- [ ] Rendir total (10 de 10) → RENDIDO_TOTAL ("Finalizada").
- [ ] Devolver (4 unidades) → stock en depósito sube y el pendiente baja; los lotes se restauran.
- [ ] Mixto: 6 vendidas + 2 devueltas de 10 → depósito 2, pendiente 2.
- [ ] Rendir más de lo pendiente (incluyendo líneas repetidas que sumadas superen el pendiente) → error.
- [ ] Línea con vendido=0 y devuelto=0 → error (no deja la consignación bloqueada).
- [ ] Sin líneas / cantidad negativa / monto negativo / fecha nula → error.
- [ ] Rendir una consignación RENDIDO_TOTAL → bloqueado.
- [ ] La rendición genera una venta de rendición con las cantidades vendidas.

## 12. General

- [ ] Recargar (F5) en `/lotes`, `/ventas`, etc. → la página carga sin 404.
- [ ] Acceso desde otro dispositivo por `http://LuAdministra.local:8080`.
- [ ] Modo mobile en DevTools → layout se adapta.
- [ ] En móvil (`<=600px`), todos los modales (altas, ediciones, detalles, confirmaciones y modales de consignaciones) ocupan toda la pantalla.
- [ ] El encabezado y el botón de cierre del modal permanecen visibles al desplazar el contenido; solo se desplaza el cuerpo.
- [ ] En modales con contenido largo o formularios, las acciones son alcanzables al hacer scroll y los botones se apilan a ancho completo.
- [ ] Los modales no generan desbordamiento horizontal; las tablas de detalle, ventas y stock consignado se muestran como tarjetas.
- [ ] En pantallas con notch o barras del sistema, el encabezado y el final del modal respetan los márgenes seguros.
- [ ] Toasts de éxito/error aparecen y desaparecen.
- [ ] Con `--spring.profiles.active=prod` el seeder NO corre.
- [ ] Eliminar compra/lote/venta/consignación y verificar que el stock queda consistente.
- [ ] Dos operaciones concurrentes sobre el mismo producto/MP se resuelven sin lost update: una puede fallar con error de conflicto `409` ("Intente nuevamente.").
- [ ] El sidebar muestra las secciones General, Stock, Operaciones y Configuración, con el arte inferior y el logo centrado.
- [ ] En tablas con más filas que el alto disponible, el encabezado queda fijo y solo se desplaza el cuerpo; el scroll infinito carga más registros al llegar al final.
- [ ] En móvil (`<=600px`) las tablas se muestran como tarjetas y no hay scroll interno.
- [ ] Los filtros integrados en la barra superior de cada tabla se ven alineados al prototipo y conservan su función.
- [ ] Los botones "Exportar CSV" sin registros muestran el aviso "No hay datos para exportar.".
- [ ] Al pulsar el nombre o la clave identificadora en cada tabla se abre el detalle de solo lectura de la fila.
- [ ] En Recetas se visualizan los ingredientes, cantidades y notas sin abrir el formulario de edición; sin receta muestra el aviso correspondiente.
- [ ] En Ventas el detalle se abre desde la fecha y desde la acción "Ver detalle".
- [ ] En Dashboard, los nombres de materias primas y productos abren su detalle.
- [ ] Los modales de detalle se cierran con "Cerrar", la X o Escape y no permiten editar datos.
- [ ] Las acciones de edición, eliminación y las acciones específicas de cada módulo siguen funcionando igual.
- [ ] Todas las tablas muestran la columna identificadora con icono, texto principal y subtítulo; al pulsarla se abre el detalle de solo lectura.
- [ ] En Categorías la categoría padre se ve como subtítulo de la celda principal y en Consignatarios el contacto se ve como subtítulo, sin perder información.
- [ ] En Ventas la celda principal muestra la fecha y `Venta #id`; la columna "Origen" distingue "Venta directa" de "Rendición" en su propia columna.
- [ ] En Recetas se muestra la cantidad de ingredientes cuando existe la receta y el pill "Sin receta" cuando no existe.
- [ ] En Lotes el vencimiento vencido muestra la etiqueta "Vencido" y los lotes sin vencimiento se indican como "Imperecedero".
- [ ] En móvil las celdas enriquecidas se ven dentro de las tarjetas sin desbordamiento horizontal y conservan la apertura del detalle.
- [ ] La columna ID de todas las tablas se muestra en negrita, también en móvil.
