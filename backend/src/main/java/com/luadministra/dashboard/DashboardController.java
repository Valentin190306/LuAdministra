package com.luadministra.dashboard;

import com.luadministra.lote.Lote;
import com.luadministra.lote.LoteRepository;
import com.luadministra.lote.LoteResponse;
import com.luadministra.materiaprima.MateriaPrimaResponse;
import com.luadministra.materiaprima.MateriaPrimaRepository;
import com.luadministra.producto.Producto;
import com.luadministra.producto.ProductoRepository;
import com.luadministra.producto.ProductoResponse;
import com.luadministra.producto.ProductoService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private final MateriaPrimaRepository materiaPrimaRepository;
    private final ProductoRepository productoRepository;
    private final ProductoService productoService;
    private final LoteRepository loteRepository;

    public DashboardController(MateriaPrimaRepository materiaPrimaRepository,
                               ProductoRepository productoRepository,
                               ProductoService productoService,
                               LoteRepository loteRepository) {
        this.materiaPrimaRepository = materiaPrimaRepository;
        this.productoRepository = productoRepository;
        this.productoService = productoService;
        this.loteRepository = loteRepository;
    }

    @GetMapping("/stock")
    public Map<String, Object> stock() {
        List<MateriaPrimaResponse> materiasPrimas = materiaPrimaRepository.findAll().stream()
                .map(MateriaPrimaResponse::fromEntity)
                .toList();
        List<Producto> productos = productoRepository.findAll();
        List<ProductoResponse> productosResponse = productos.stream()
                .map(p -> ProductoResponse.fromEntity(p,
                        productoService.calcularStockConsignado(p.getId())))
                .toList();

        List<MateriaPrimaResponse> alertasMP = materiasPrimas.stream()
                .filter(mp -> { Double min = mp.stockMinimo(); return min != null && mp.stockActual() < min; })
                .toList();

        // En el modelo DEPOSITO la alerta de stock minimo se evalua contra las
        // unidades fisicas en deposito (stockEnDeposito), no contra el consignado.
        List<ProductoResponse> alertasProductos = productosResponse.stream()
                .filter(p -> { Double min = p.stockMinimo(); return min != null && p.stockEnDeposito() < min; })
                .toList();

        List<Lote> lotesVencidos = loteRepository
                .findByDiasVigenciaIsNotNull().stream()
                .filter(l -> {
                    Integer dv = l.getDiasVigencia();
                    return l.getFecha() != null && dv != null && l.getFecha().plusDays(dv).isBefore(LocalDate.now());
                })
                .toList();

        // Un lote vencido solo alerta si aun conserva unidades en deposito
        // (cantidadRestante > 0) y el producto tiene stock fisico en deposito.
        List<Map<String, Object>> alertasVencimiento = lotesVencidos.stream()
                .filter(lv -> lv.getCantidadRestante() != null && lv.getCantidadRestante() > 0)
                .filter(lv -> {
                    Long prodId = lv.getProducto() != null ? lv.getProducto().getId() : null;
                    if (prodId == null) return false;
                    return productosResponse.stream()
                            .filter(p -> prodId.equals(p.id()))
                            .findFirst()
                            .map(p -> p.stockEnDeposito() != null && p.stockEnDeposito() > 0)
                            .orElse(false);
                })
                .map(lv -> {
                    LoteResponse resp = LoteResponse.fromEntity(lv);
                    var fv = resp.fechaVencimiento();
                    return Map.<String, Object>of(
                            "loteId", resp.id(),
                            "productoId", resp.productoId(),
                            "productoNombre", resp.productoNombre(),
                            "fechaProduccion", resp.fecha().toString(),
                            "fechaVencimiento", fv != null ? fv.toString() : null,
                            "cantidadFabricada", resp.cantidadFabricada(),
                            "cantidadRestante", resp.cantidadRestante()
                    );
                })
                .toList();

        return Map.of(
                "materiasPrimas", materiasPrimas,
                "productos", productosResponse,
                "alertasMP", alertasMP,
                "alertasProductos", alertasProductos,
                "alertasVencimiento", alertasVencimiento
        );
    }
}
