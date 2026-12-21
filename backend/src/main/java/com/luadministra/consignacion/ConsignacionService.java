package com.luadministra.consignacion;

import com.luadministra.consignatario.Consignatario;
import com.luadministra.consignatario.ConsignatarioRepository;
import com.luadministra.dto.PaginatedResponse;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.exception.StockInsuficienteException;
import com.luadministra.lote.LoteStockService;
import com.luadministra.producto.Producto;
import com.luadministra.producto.ProductoRepository;
import com.luadministra.rendicion.LineaRendicion;
import com.luadministra.rendicion.Rendicion;
import com.luadministra.rendicion.RendicionRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
public class ConsignacionService {

    private static final double EPSILON = 1e-9;

    private final ConsignacionRepository repository;
    private final ConsignatarioRepository consignatarioRepository;
    private final ProductoRepository productoRepository;
    private final RendicionRepository rendicionRepository;
    private final LoteStockService loteStockService;

    public ConsignacionService(ConsignacionRepository repository,
                               ConsignatarioRepository consignatarioRepository,
                               ProductoRepository productoRepository,
                               RendicionRepository rendicionRepository,
                               LoteStockService loteStockService) {
        this.repository = repository;
        this.consignatarioRepository = consignatarioRepository;
        this.productoRepository = productoRepository;
        this.rendicionRepository = rendicionRepository;
        this.loteStockService = loteStockService;
    }

    @Transactional(readOnly = true)
    public PaginatedResponse<ConsignacionResponse> listar(int page, int size, String sortBy, String sortDir,
                                                           Long consignatarioId, String estado) {
        Sort sort = Sort.by(sortDir != null && sortDir.equalsIgnoreCase("desc") ? Sort.Direction.DESC : Sort.Direction.ASC,
                sortBy != null ? sortBy : "fecha");
        Pageable pageable = PageRequest.of(page, size, sort);
        EstadoConsignacion estadoEnum = null;
        if (estado != null) {
            try {
                estadoEnum = EstadoConsignacion.valueOf(estado);
            } catch (IllegalArgumentException e) {
                throw new SolicitudInvalidaException("Estado inválido: " + estado);
            }
        }
        Page<Consignacion> consignacionPage;
        if (consignatarioId != null && estadoEnum != null) {
            consignacionPage = repository.findByConsignatarioIdAndEstado(consignatarioId, estadoEnum, pageable);
        } else if (consignatarioId != null) {
            consignacionPage = repository.findByConsignatarioId(consignatarioId, pageable);
        } else if (estadoEnum != null) {
            consignacionPage = repository.findByEstado(estadoEnum, pageable);
        } else {
            consignacionPage = repository.findAll(pageable);
        }
        List<ConsignacionResponse> content = consignacionPage.stream().map(ConsignacionResponse::fromEntity).toList();
        return PaginatedResponse.from(consignacionPage, content);
    }

    @Transactional(readOnly = true)
    public ConsignacionResponse obtener(Long id) {
        return ConsignacionResponse.fromEntity(
                repository.findById(id)
                        .orElseThrow(() -> new RecursoNoEncontradoException("Consignacion no encontrada")));
    }

    @Transactional
    public ConsignacionResponse crear(ConsignacionRequest request) {
        if (request == null || request.consignatarioId() == null || request.fecha() == null
                || request.productos() == null || request.productos().isEmpty()) {
            throw new SolicitudInvalidaException("Consignación incompleta");
        }
        Consignatario consignatario = consignatarioRepository.findById(request.consignatarioId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Consignatario no encontrado"));

        Consignacion consignacion = new Consignacion();
        consignacion.setConsignatario(consignatario);
        consignacion.setFecha(request.fecha());

        Map<Long, Producto> productosPorId = new HashMap<>();
        Map<Long, Double> cantidadPorProducto = new LinkedHashMap<>();
        List<LineaConsignacion> lineas = new ArrayList<>();

        for (var prodReq : request.productos()) {
            if (prodReq == null || prodReq.productoId() == null || prodReq.cantidad() == null) {
                throw new SolicitudInvalidaException("Línea de consignación incompleta");
            }
            if (!Double.isFinite(prodReq.cantidad()) || prodReq.cantidad() <= 0) {
                throw new SolicitudInvalidaException("La cantidad debe ser positiva");
            }
            Producto producto = productosPorId.computeIfAbsent(prodReq.productoId(),
                    id -> productoRepository.findById(id)
                            .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado")));
            cantidadPorProducto.merge(prodReq.productoId(), prodReq.cantidad(), Double::sum);

            LineaConsignacion linea = new LineaConsignacion();
            linea.setConsignacion(consignacion);
            linea.setProducto(producto);
            linea.setCantidad(prodReq.cantidad());
            linea.setPrecioUnitario(producto.getPrecioVenta());
            lineas.add(linea);
        }

        // Modelo DEPOSITO: consignar saca unidades del deposito del producto.
        for (var entry : cantidadPorProducto.entrySet()) {
            Producto producto = productosPorId.get(entry.getKey());
            double cantidad = entry.getValue();
            double disponible = producto.getStockActual() != null ? producto.getStockActual() : 0.0;
            if (cantidad > disponible + EPSILON) {
                throw new StockInsuficienteException("Stock insuficiente de " + producto.getNombre()
                        + " (depósito disponible: " + Math.max(disponible, 0.0) + ")");
            }
            producto.setStockActual(Math.max(0.0, disponible - cantidad));
            productoRepository.save(producto);
            loteStockService.consumir(producto, cantidad);
        }

        consignacion.setLineas(lineas);
        return ConsignacionResponse.fromEntity(repository.save(consignacion));
    }

    @Transactional
    public void eliminar(Long id) {
        Consignacion consignacion = repository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Consignacion no encontrada"));
        long rendiciones = rendicionRepository.countByConsignacionId(id);
        if (consignacion.getEstado() != EstadoConsignacion.PENDIENTE || rendiciones > 0) {
            throw new SolicitudInvalidaException("No se puede eliminar: solo se pueden eliminar consignaciones pendientes sin rendiciones ("
                    + rendiciones + " rendicion(es))");
        }

        // Al eliminar una consignacion pendiente, solo vuelve al deposito el pendiente real.
        Map<Long, Producto> productos = new HashMap<>();
        Map<Long, Double> cantidades = new LinkedHashMap<>();
        Map<Long, Double> rendidoVacio = Map.of();
        for (LineaConsignacion linea : consignacion.getLineas()) {
            if (linea.getProducto() == null || linea.getCantidad() == null) {
                continue;
            }
            double pendiente = ConsignadoUtils.pendiente(linea, rendidoVacio);
            if (pendiente <= EPSILON) {
                continue;
            }
            Producto producto = linea.getProducto();
            productos.putIfAbsent(producto.getId(), producto);
            cantidades.merge(producto.getId(), pendiente, Double::sum);
        }
        for (var entry : cantidades.entrySet()) {
            Producto producto = productos.get(entry.getKey());
            double cantidad = entry.getValue();
            double stock = producto.getStockActual() != null ? producto.getStockActual() : 0.0;
            producto.setStockActual(stock + cantidad);
            productoRepository.save(producto);
            loteStockService.restaurar(producto, cantidad);
        }

        repository.delete(consignacion);
    }

    @Transactional(readOnly = true)
    public List<StockConsignadoResponse> stockConsignado(Long consignatarioId) {
        if (!consignatarioRepository.existsById(consignatarioId)) {
            throw new RecursoNoEncontradoException("Consignatario no encontrado");
        }

        List<Consignacion> activos = repository.findActivosByConsignatarioId(consignatarioId);
        Map<Long, Double> consignadoPorProducto = new LinkedHashMap<>();
        Map<Long, String> nombrePorProducto = new HashMap<>();
        List<LineaConsignacion> lineasActivas = new ArrayList<>();
        for (Consignacion c : activos) {
            for (LineaConsignacion lc : c.getLineas()) {
                if (lc.getProducto() == null || lc.getProducto().getId() == null) {
                    continue;
                }
                Long productoId = lc.getProducto().getId();
                double cantidad = lc.getCantidad() != null ? lc.getCantidad() : 0.0;
                consignadoPorProducto.merge(productoId, cantidad, Double::sum);
                nombrePorProducto.putIfAbsent(productoId, lc.getProducto().getNombre());
                lineasActivas.add(lc);
            }
        }

        List<Long> consignacionIds = activos.stream().map(Consignacion::getId).filter(Objects::nonNull).toList();
        List<Rendicion> rendiciones = consignacionIds.isEmpty()
                ? List.of()
                : rendicionRepository.findByConsignacionIdIn(consignacionIds);

        Map<Long, Double> rendidoPorLinea = ConsignadoUtils.rendidoPorLinea(rendiciones);
        Map<Long, Double> vendidaPorProducto = new HashMap<>();
        Map<Long, Double> devueltaPorProducto = new HashMap<>();
        Map<Long, Double> rendidaPorProducto = new HashMap<>();
        for (Rendicion rendicion : rendiciones) {
            if (rendicion == null || rendicion.getLineas() == null) continue;
            for (LineaRendicion lr : rendicion.getLineas()) {
                if (lr == null || lr.getLineaConsignacion() == null
                        || lr.getLineaConsignacion().getProducto() == null
                        || lr.getLineaConsignacion().getProducto().getId() == null) {
                    continue;
                }
                Long productoId = lr.getLineaConsignacion().getProducto().getId();
                double vendida = lr.getCantidadVendida() != null ? lr.getCantidadVendida() : 0.0;
                double devuelta = lr.getCantidadDevuelta() != null ? lr.getCantidadDevuelta() : 0.0;
                vendidaPorProducto.merge(productoId, vendida, Double::sum);
                devueltaPorProducto.merge(productoId, devuelta, Double::sum);
                rendidaPorProducto.merge(productoId, vendida + devuelta, Double::sum);
            }
        }

        Map<Long, Double> pendientePorProducto = new HashMap<>();
        for (LineaConsignacion lc : lineasActivas) {
            Long productoId = lc.getProducto().getId();
            pendientePorProducto.merge(productoId, ConsignadoUtils.pendiente(lc, rendidoPorLinea), Double::sum);
        }

        List<StockConsignadoResponse> result = new ArrayList<>();
        for (var entry : consignadoPorProducto.entrySet()) {
            Long pId = entry.getKey();
            double consignado = entry.getValue();
            double vendida = vendidaPorProducto.getOrDefault(pId, 0.0);
            double devuelta = devueltaPorProducto.getOrDefault(pId, 0.0);
            double rendida = rendidaPorProducto.getOrDefault(pId, 0.0);
            double pendiente = pendientePorProducto.getOrDefault(pId, 0.0);
            result.add(new StockConsignadoResponse(
                    pId,
                    nombrePorProducto.getOrDefault(pId, ""),
                    consignado,
                    vendida,
                    devuelta,
                    rendida,
                    Math.max(0.0, pendiente)
            ));
        }
        return result;
    }
}
