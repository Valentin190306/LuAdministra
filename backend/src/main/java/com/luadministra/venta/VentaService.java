package com.luadministra.venta;

import com.luadministra.dto.PaginatedResponse;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.exception.StockInsuficienteException;
import com.luadministra.lote.LoteStockService;
import com.luadministra.producto.Producto;
import com.luadministra.producto.ProductoRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Service
public class VentaService {

    private final VentaRepository ventaRepository;
    private final ProductoRepository productoRepository;
    private final LoteStockService loteStockService;

    public VentaService(VentaRepository ventaRepository,
                        ProductoRepository productoRepository,
                        LoteStockService loteStockService) {
        this.ventaRepository = ventaRepository;
        this.productoRepository = productoRepository;
        this.loteStockService = loteStockService;
    }

    @Transactional(readOnly = true)
    public PaginatedResponse<VentaResponse> listar(int page, int size, String sortBy, String sortDir) {
        boolean desc = sortDir != null && sortDir.equalsIgnoreCase("desc");

        if ("cantidadDeProductos".equals(sortBy) || "total".equals(sortBy)) {
            List<VentaResponse> ordenados = ventaRepository.findAll().stream()
                    .map(VentaResponse::fromEntity)
                    .sorted(comparadorCalculado(sortBy, desc))
                    .toList();
            int from = Math.min(page * size, ordenados.size());
            int to = Math.min(from + size, ordenados.size());
            List<VentaResponse> content = ordenados.subList(from, to);
            int totalPages = (int) Math.ceil((double) ordenados.size() / size);
            return new PaginatedResponse<>(content, page, size, ordenados.size(), totalPages);
        }

        Sort sort = Sort.by(desc ? Sort.Direction.DESC : Sort.Direction.ASC,
                sortBy != null ? sortBy : "fecha");
        Pageable pageable = PageRequest.of(page, size, sort);
        Page<Venta> ventaPage = ventaRepository.findAll(pageable);
        List<VentaResponse> content = ventaPage.stream().map(VentaResponse::fromEntity).toList();
        return PaginatedResponse.from(ventaPage, content);
    }

    private Comparator<VentaResponse> comparadorCalculado(String sortBy, boolean desc) {
        Comparator<VentaResponse> comparator;
        if ("cantidadDeProductos".equals(sortBy)) {
            comparator = Comparator.comparingInt((VentaResponse r) -> r.lineas().size());
        } else {
            comparator = Comparator.comparingDouble((VentaResponse r) -> r.total());
        }
        return desc ? comparator.reversed() : comparator;
    }

    @Transactional(readOnly = true)
    public PaginatedResponse<VentaResponse> listarPorPeriodo(LocalDate desde, LocalDate hasta, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "fecha"));
        Page<Venta> ventaPage = ventaRepository.findByFechaBetween(desde, hasta, pageable);
        List<VentaResponse> content = ventaPage.stream().map(VentaResponse::fromEntity).toList();
        return PaginatedResponse.from(ventaPage, content);
    }

    @Transactional(readOnly = true)
    public VentaResponse obtener(Long id) {
        return VentaResponse.fromEntity(
                ventaRepository.findById(id)
                        .orElseThrow(() -> new RecursoNoEncontradoException("Venta no encontrada")));
    }

    @Transactional
    public VentaResponse crear(VentaRequest request) {
        return crear(request, false);
    }

    @Transactional
    public VentaResponse crearDesdeRendicion(VentaRequest request) {
        return crear(request, true);
    }

    private VentaResponse crear(VentaRequest request, boolean deRendicion) {
        if (request == null || request.fecha() == null || request.lineas() == null || request.lineas().isEmpty()) {
            throw new SolicitudInvalidaException("La venta debe tener fecha y al menos una línea");
        }
        Venta venta = new Venta();
        venta.setFecha(request.fecha());
        venta.setDeRendicion(deRendicion);

        List<LineaVenta> lineas = new ArrayList<>();
        for (LineaVentaRequest lineaReq : request.lineas()) {
            if (lineaReq == null || lineaReq.productoId() == null || lineaReq.cantidad() == null
                    || !Double.isFinite(lineaReq.cantidad()) || lineaReq.cantidad() <= 0) {
                throw new SolicitudInvalidaException("La cantidad debe ser positiva");
            }
            if (lineaReq.precioUnitario() != null && (!Double.isFinite(lineaReq.precioUnitario())
                    || lineaReq.precioUnitario() <= 0)) {
                throw new SolicitudInvalidaException("El precio unitario debe ser positivo");
            }
            Producto producto = productoRepository
                    .findById(lineaReq.productoId())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado"));

            // Una venta normal solo consume stock en deposito. Una venta generada por
            // rendicion ya salio del deposito al consignarse, por lo que no toca stock.
            if (!deRendicion) {
                double stock = producto.getStockActual() != null ? producto.getStockActual() : 0.0;
                if (stock + 1e-9 < lineaReq.cantidad()) {
                    throw new StockInsuficienteException("Stock insuficiente en depósito de " + producto.getNombre()
                            + " (disponible: " + Math.max(stock, 0.0) + ")");
                }
                producto.setStockActual(Math.max(0.0, stock - lineaReq.cantidad()));
                productoRepository.save(producto);
                loteStockService.consumir(producto, lineaReq.cantidad());
            }

            LineaVenta linea = new LineaVenta();
            linea.setVenta(venta);
            linea.setProducto(producto);
            linea.setCantidad(lineaReq.cantidad());
            linea.setPrecioUnitario(lineaReq.precioUnitario() != null ? lineaReq.precioUnitario() : producto.getPrecioVenta());
            lineas.add(linea);
        }

        venta.setLineas(lineas);
        Venta saved = ventaRepository.save(venta);
        return VentaResponse.fromEntity(saved);
    }

    @Transactional
    public void eliminar(Long id) {
        Venta venta = ventaRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Venta no encontrada"));

        if (Boolean.TRUE.equals(venta.getDeRendicion())) {
            throw new SolicitudInvalidaException("Esta venta se originó en una rendición de consignación y no puede eliminarse");
        }

        for (LineaVenta linea : venta.getLineas()) {
            Producto producto = linea.getProducto();
            double stock = producto.getStockActual() != null ? producto.getStockActual() : 0.0;
            producto.setStockActual(stock + linea.getCantidad());
            productoRepository.save(producto);
            loteStockService.restaurar(producto, linea.getCantidad());
        }

        ventaRepository.delete(venta);
    }
}
