# Prototipos visuales · LuAdministra

Exploración de tres direcciones de diseño para el frontend del inventario de **Casa del Sol**.
Son archivos HTML autocontenidos (CSS y JS inline, sin build ni dependencias) pensados para
comparar alternativas visuales **sin modificar la aplicación productiva**.

## Cómo abrirlos

- Abrí `index.html` directamente en el navegador para ver la galería comparativa con vistas previas en vivo.
- O abrí cualquiera de los prototipos por separado:
  - `01-operaciones.html` — **Propuesta A · Claridad operativa**
  - `02-casa-del-sol.html` — **Propuesta B · Casa del Sol**
  - `03-mesa-de-trabajo.html` — **Propuesta C · Mesa de trabajo**
- Cada prototipo admite deep links por hash: `#productos` y `#ventas` (por ejemplo `03-mesa-de-trabajo.html#productos`).
- La Propuesta B referencia `../public/logo.png` y `../public/bg-lavender-art.jpeg`; el resto de las imágenes son SVG inline.

## Resumen de las propuestas

| | A · Claridad operativa | B · Casa del Sol | C · Mesa de trabajo |
|---|---|---|---|
| Idea | Interfaz clara y neutra | Marca artesanal presente | Panel compacto para uso intensivo |
| Paleta | Pizarra + verde azulado | Crema, lavanda y salvia | Gris neutro, tinta y azul funcional |
| Sidebar | Oscuro fijo, 248 px | Claro con logo y arte, 258 px | Rail de iconos con etiquetas, 76 px |
| Tipografía | Sans geométrica | Serif editorial + sans cálida | Sans de interfaz + mono |
| Densidad | Media | Amplia, radios grandes | Alta, con modo compacta/cómoda |
| Patrón de Dashboard | Tarjetas KPI + alertas + accesos en grilla | Hero personalizado + KPI + alertas | Franja de métricas + cola de atención + accesos descriptivos |

### Referencias de sistemas de diseño

- **Carbon (IBM):** densidad de tablas, franja de métricas, cola de atención, notificaciones con borde de estado → Propuesta C.
- **Polaris (Shopify):** jerarquía, resource lists, badges y estados vacíos → Propuestas A y B.
- **Primer (GitHub):** tokens, controles segmentados, menús por fila → todas.
- **Atlassian Design System:** lozenges de estado, navegación agrupada y ayuda contextual en formularios → Productos.

## Qué se puede probar en cada prototipo

Todas las propuestas comparten el mismo alcance funcional:

1. **Resumen:** KPIs, alertas con acción, accesos rápidos y tablas de stock.
2. **Productos:** búsqueda por nombre/categoría, filtro por categoría, orden (nombre, precio, stock), menú por fila (Editar/Eliminar simulados), estado vacío.
3. **Alta de producto:** botón “Nuevo producto” abre el modal; valida nombre y precio; al guardar agrega la fila con stock 0 y muestra un toast.
4. **Ventas:** métricas, filtro por origen (Todas / Ventas directas / Rendiciones), detalle lateral al hacer clic en una venta; las rendiciones muestran el aviso de que no se pueden eliminar.
5. **Detalles de interacción:**
   - Cierre de modal/panel con `Esc`, clic en overlay o botón cerrar.
   - Toasts de confirmación para acciones simuladas (exportar, comprar, producir, etc.).
   - Responsive: en anchos móviles el sidebar/rail se vuelve un menú deslizable y las tablas hacen scroll horizontal.
6. **Solo en la Propuesta C:** chips de estado con contadores (Todos / Stock bajo / Sin stock) y selector de densidad **Compacta / Cómoda** en la tabla de Productos.

## Datos de ejemplo

Los nombres de productos, materias primas, precios y ventas están tomados de
`backend/src/main/java/com/luadministra/config/DataSeeder.java` para que las pantallas se parezcan
lo más posible al uso real.

## Alcance

- No se agregaron dependencias ni se modificó el código de `frontend/src/`.
- Los prototipos no hablan con el backend: las altas, bajas y exportaciones son simuladas en el navegador.
- Si se elige una dirección, el siguiente paso es definir tokens y llevar el layout/componentes a React.
