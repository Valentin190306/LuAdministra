package com.luadministra.producto;

import org.eclipse.jdt.annotation.Nullable;

/**
 * stockEnDeposito: unidades fisicas disponibles en deposito.
 * stockConsignado: unidades pendientes en consignaciones activas.
 * stockTotal: suma informativa de ambas.
 */
public record ProductoResponse(
        Long id,
        String nombre,
        Double precioVenta,
        Double stockEnDeposito,
        Double stockConsignado,
        Double stockTotal,
        @Nullable Double stockMinimo,
        @Nullable Long categoriaId,
        @Nullable String categoriaNombre
) {
    public static ProductoResponse fromEntity(Producto p) {
        return fromEntity(p, 0.0);
    }

    public static ProductoResponse fromEntity(Producto p, Double stockConsignado) {
        var cat = p.getCategoria();
        double enDeposito = p.getStockActual() != null ? p.getStockActual() : 0.0;
        double consignado = stockConsignado != null ? stockConsignado : 0.0;
        return new ProductoResponse(
                p.getId(), p.getNombre(), p.getPrecioVenta(),
                enDeposito, consignado, enDeposito + consignado,
                p.getStockMinimo(),
                cat != null ? cat.getId() : null,
                cat != null ? cat.getNombre() : null
        );
    }
}
