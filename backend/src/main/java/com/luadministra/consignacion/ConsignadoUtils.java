package com.luadministra.consignacion;

import com.luadministra.rendicion.LineaRendicion;
import com.luadministra.rendicion.Rendicion;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Reglas unicas para calcular cuanto de una consignacion sigue pendiente.
 * En el modelo DEPOSITO las unidades consignadas ya salieron del stock del
 * producto; el pendiente es solo informativo y se calcula por linea.
 */
public final class ConsignadoUtils {

    private ConsignadoUtils() {
    }

    public static Map<Long, Double> rendidoPorLinea(List<Rendicion> rendiciones) {
        Map<Long, Double> resultado = new HashMap<>();
        if (rendiciones == null) {
            return resultado;
        }
        for (Rendicion rendicion : rendiciones) {
            if (rendicion == null || rendicion.getLineas() == null) {
                continue;
            }
            for (LineaRendicion lr : rendicion.getLineas()) {
                if (lr == null || lr.getLineaConsignacion() == null
                        || lr.getLineaConsignacion().getId() == null) {
                    continue;
                }
                double vendida = lr.getCantidadVendida() != null ? lr.getCantidadVendida() : 0.0;
                double devuelta = lr.getCantidadDevuelta() != null ? lr.getCantidadDevuelta() : 0.0;
                resultado.merge(lr.getLineaConsignacion().getId(), vendida + devuelta, Double::sum);
            }
        }
        return resultado;
    }

    public static double pendiente(LineaConsignacion linea, Map<Long, Double> rendidoPorLinea) {
        if (linea == null || linea.getCantidad() == null) {
            return 0.0;
        }
        double rendido = linea.getId() != null
                ? rendidoPorLinea.getOrDefault(linea.getId(), 0.0)
                : 0.0;
        return Math.max(0.0, linea.getCantidad() - rendido);
    }
}
