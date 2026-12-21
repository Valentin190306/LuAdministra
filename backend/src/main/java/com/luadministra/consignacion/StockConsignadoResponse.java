package com.luadministra.consignacion;

public record StockConsignadoResponse(
        Long productoId,
        String productoNombre,
        Double cantidadConsignada,
        Double cantidadVendida,
        Double cantidadDevuelta,
        Double cantidadRendida,
        Double cantidadPendiente
) {}
