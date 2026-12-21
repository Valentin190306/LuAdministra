package com.luadministra.lote;

import com.luadministra.producto.Producto;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Lleva el remanente por lote (unidades de cada lote que siguen en deposito).
 * Las salidas de deposito (venta normal o consignacion) consumen lotes en
 * orden FIFO y las devoluciones/eliminaciones revierten en orden inverso.
 */
@Service
public class LoteStockService {

    private static final double EPSILON = 1e-9;

    private final LoteRepository loteRepository;

    public LoteStockService(LoteRepository loteRepository) {
        this.loteRepository = loteRepository;
    }

    public void consumir(Producto producto, double cantidad) {
        if (producto == null || producto.getId() == null || cantidad <= EPSILON) {
            return;
        }
        List<Lote> lotes = loteRepository.findByProductoIdOrderByFechaAscIdAsc(producto.getId());
        if (lotes == null || lotes.isEmpty()) {
            return;
        }
        double stockActual = producto.getStockActual() != null ? producto.getStockActual() : 0.0;
        double restanteTotal = lotes.stream()
                .mapToDouble(l -> l.getCantidadRestante() != null ? l.getCantidadRestante() : 0.0)
                .sum();
        // El stock no respaldado por lotes (stock inicial, overrides) se consume primero.
        double noRespaldado = Math.max(0.0, stockActual + cantidad - restanteTotal);
        double restante = Math.max(0.0, cantidad - noRespaldado);
        if (restante <= EPSILON) {
            return;
        }
        List<Lote> modificados = new ArrayList<>();
        for (Lote lote : lotes) {
            if (restante <= EPSILON) break;
            double disponible = lote.getCantidadRestante();
            if (disponible <= EPSILON) continue;
            double tomar = Math.min(disponible, restante);
            lote.setCantidadRestante(Math.max(0.0, disponible - tomar));
            restante -= tomar;
            modificados.add(lote);
        }
        if (!modificados.isEmpty()) {
            loteRepository.saveAll(modificados);
        }
    }

    public void restaurar(Producto producto, double cantidad) {
        if (producto == null || producto.getId() == null || cantidad <= EPSILON) {
            return;
        }
        List<Lote> lotes = loteRepository.findByProductoIdOrderByFechaAscIdAsc(producto.getId());
        if (lotes == null || lotes.isEmpty()) {
            return;
        }
        List<Lote> invertidos = new ArrayList<>(lotes);
        Collections.reverse(invertidos);
        double porRestaurar = cantidad;
        List<Lote> modificados = new ArrayList<>();
        for (Lote lote : invertidos) {
            if (porRestaurar <= EPSILON) break;
            double fabricada = lote.getCantidadFabricada() != null ? lote.getCantidadFabricada() : 0.0;
            double actual = lote.getCantidadRestante();
            double espacio = Math.max(0.0, fabricada - actual);
            if (espacio <= EPSILON) continue;
            double poner = Math.min(espacio, porRestaurar);
            lote.setCantidadRestante(Math.min(fabricada, actual + poner));
            porRestaurar -= poner;
            modificados.add(lote);
        }
        if (!modificados.isEmpty()) {
            loteRepository.saveAll(modificados);
        }
    }
}
