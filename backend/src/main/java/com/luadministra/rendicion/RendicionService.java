package com.luadministra.rendicion;

import com.luadministra.consignacion.Consignacion;
import com.luadministra.consignacion.ConsignacionRepository;
import com.luadministra.consignacion.ConsignadoUtils;
import com.luadministra.consignacion.EstadoConsignacion;
import com.luadministra.consignacion.LineaConsignacion;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.lote.LoteStockService;
import com.luadministra.producto.Producto;
import com.luadministra.producto.ProductoRepository;
import com.luadministra.venta.LineaVentaRequest;
import com.luadministra.venta.VentaRequest;
import com.luadministra.venta.VentaService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class RendicionService {

    private static final double EPSILON = 1e-9;

    private final RendicionRepository rendicionRepository;
    private final ConsignacionRepository consignacionRepository;
    private final ProductoRepository productoRepository;
    private final VentaService ventaService;
    private final LoteStockService loteStockService;

    public RendicionService(RendicionRepository rendicionRepository,
                            ConsignacionRepository consignacionRepository,
                            ProductoRepository productoRepository,
                            VentaService ventaService,
                            LoteStockService loteStockService) {
        this.rendicionRepository = rendicionRepository;
        this.consignacionRepository = consignacionRepository;
        this.productoRepository = productoRepository;
        this.ventaService = ventaService;
        this.loteStockService = loteStockService;
    }

    @Transactional(readOnly = true)
    public List<RendicionResponse> listarTodas() {
        return rendicionRepository.findAll().stream()
                .map(RendicionResponse::fromEntity)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<RendicionResponse> listarPorConsignacion(Long consignacionId) {
        return rendicionRepository.findByConsignacionId(consignacionId).stream()
                .map(RendicionResponse::fromEntity)
                .toList();
    }

    @Transactional
    public RendicionResponse crear(RendicionRequest request) {
        if (request == null || request.consignacionId() == null) {
            throw new SolicitudInvalidaException("Consignación requerida");
        }
        Consignacion consignacion = consignacionRepository.findById(request.consignacionId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Consignacion no encontrada"));

        if (consignacion.getEstado() == EstadoConsignacion.RENDIDO_TOTAL) {
            throw new SolicitudInvalidaException("La consignacion ya está completamente rendida");
        }
        if (request.fecha() == null) {
            throw new SolicitudInvalidaException("La fecha es obligatoria");
        }
        if (request.montoEntregado() == null || !Double.isFinite(request.montoEntregado())
                || request.montoEntregado() < 0) {
            throw new SolicitudInvalidaException("El monto entregado debe ser mayor o igual a 0");
        }
        if (request.productos() == null || request.productos().isEmpty()) {
            throw new SolicitudInvalidaException("La rendición debe incluir al menos un producto");
        }

        Map<Long, LineaConsignacion> lineasConsignacion = consignacion.getLineas().stream()
                .filter(lc -> lc.getId() != null)
                .collect(Collectors.toMap(LineaConsignacion::getId, lc -> lc, (a, b) -> a));

        // Agrupamos lineas repetidas del request para que la suma se valide contra el pendiente real.
        Map<Long, double[]> agregado = new LinkedHashMap<>();
        for (LineaRendicionRequest prodReq : request.productos()) {
            if (prodReq == null || prodReq.lineaConsignacionId() == null) {
                throw new SolicitudInvalidaException("Línea de rendición incompleta");
            }
            Long lineaId = prodReq.lineaConsignacionId();
            if (!lineasConsignacion.containsKey(lineaId)) {
                throw new SolicitudInvalidaException(
                        "La línea de consignación ID " + lineaId + " no está en la consignacion");
            }
            Double vendidaObj = prodReq.cantidadVendida();
            Double devueltaObj = prodReq.cantidadDevuelta();
            if (vendidaObj == null || !Double.isFinite(vendidaObj) || vendidaObj < 0) {
                throw new SolicitudInvalidaException("La cantidad vendida debe ser mayor o igual a 0");
            }
            double devuelta = devueltaObj != null ? devueltaObj : 0.0;
            if (!Double.isFinite(devuelta) || devuelta < 0) {
                throw new SolicitudInvalidaException("La cantidad devuelta debe ser mayor o igual a 0");
            }
            double[] acumulado = agregado.computeIfAbsent(lineaId, id -> new double[2]);
            acumulado[0] += vendidaObj;
            acumulado[1] += devuelta;
        }

        List<Rendicion> anteriores = rendicionRepository.findByConsignacionId(request.consignacionId());
        if (anteriores == null) anteriores = List.of();
        Map<Long, Double> rendidoAnteriorPorLinea = ConsignadoUtils.rendidoPorLinea(anteriores);

        List<LineaVentaRequest> lineasVenta = new ArrayList<>();
        for (Map.Entry<Long, double[]> entry : agregado.entrySet()) {
            Long lineaId = entry.getKey();
            double vendida = entry.getValue()[0];
            double devuelta = entry.getValue()[1];
            if (vendida + devuelta <= EPSILON) {
                throw new SolicitudInvalidaException(
                        "La rendición debe indicar una cantidad vendida o devuelta mayor a 0");
            }
            LineaConsignacion lineaConsignacion = lineasConsignacion.get(lineaId);
            double disponible = ConsignadoUtils.pendiente(lineaConsignacion, rendidoAnteriorPorLinea);
            if (vendida + devuelta > disponible + EPSILON) {
                throw new SolicitudInvalidaException(
                        "La suma vendido+devuelto del producto " + lineaConsignacion.getProducto().getNombre()
                        + " (" + (vendida + devuelta)
                        + ") supera el disponible (" + disponible + ")");
            }

            if (vendida > EPSILON) {
                lineasVenta.add(new LineaVentaRequest(
                        lineaConsignacion.getProducto().getId(),
                        vendida,
                        lineaConsignacion.getPrecioUnitario()));
            }

            if (devuelta > EPSILON) {
                Producto producto = lineaConsignacion.getProducto();
                double stock = producto.getStockActual() != null ? producto.getStockActual() : 0.0;
                producto.setStockActual(stock + devuelta);
                productoRepository.save(producto);
                loteStockService.restaurar(producto, devuelta);
            }
        }

        if (!lineasVenta.isEmpty()) {
            VentaRequest ventaRequest = new VentaRequest(request.fecha(), lineasVenta);
            ventaService.crearDesdeRendicion(ventaRequest);
        }

        Map<Long, Double> rendidoActualizado = new HashMap<>(rendidoAnteriorPorLinea);
        for (Map.Entry<Long, double[]> entry : agregado.entrySet()) {
            rendidoActualizado.merge(entry.getKey(), entry.getValue()[0] + entry.getValue()[1], Double::sum);
        }
        double pendienteTotal = 0.0;
        for (LineaConsignacion lc : consignacion.getLineas()) {
            double cantidad = lc.getCantidad() != null ? lc.getCantidad() : 0.0;
            double rendido = lc.getId() != null ? rendidoActualizado.getOrDefault(lc.getId(), 0.0) : 0.0;
            pendienteTotal += Math.max(0.0, cantidad - rendido);
        }
        if (pendienteTotal <= EPSILON) {
            consignacion.setEstado(EstadoConsignacion.RENDIDO_TOTAL);
        } else {
            consignacion.setEstado(EstadoConsignacion.RENDIDO_PARCIAL);
        }
        consignacionRepository.save(consignacion);

        Rendicion rendicion = new Rendicion();
        rendicion.setConsignacion(consignacion);
        rendicion.setMontoEntregado(request.montoEntregado());
        rendicion.setFecha(request.fecha());

        for (Map.Entry<Long, double[]> entry : agregado.entrySet()) {
            LineaRendicion lr = new LineaRendicion();
            lr.setRendicion(rendicion);
            lr.setLineaConsignacion(lineasConsignacion.get(entry.getKey()));
            lr.setCantidadVendida(entry.getValue()[0]);
            lr.setCantidadDevuelta(entry.getValue()[1]);
            rendicion.getLineas().add(lr);
        }

        return RendicionResponse.fromEntity(rendicionRepository.save(rendicion));
    }
}
