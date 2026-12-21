package com.luadministra.lote;

import com.luadministra.compra.Compra;
import com.luadministra.compra.CompraRepository;
import com.luadministra.dto.PaginatedResponse;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.exception.StockInsuficienteException;
import com.luadministra.materiaprima.MateriaPrima;
import com.luadministra.materiaprima.MateriaPrimaRepository;
import com.luadministra.producto.Producto;
import com.luadministra.producto.ProductoRepository;
import com.luadministra.receta.Receta;
import com.luadministra.receta.RecetaDetalle;
import com.luadministra.receta.RecetaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class LoteService {

    private static final double EPSILON = 1e-9;

    private final LoteRepository loteRepository;
    private final ProductoRepository productoRepository;
    private final RecetaRepository recetaRepository;
    private final MateriaPrimaRepository materiaPrimaRepository;
    private final CompraRepository compraRepository;

    public LoteService(LoteRepository loteRepository,
                       ProductoRepository productoRepository,
                       RecetaRepository recetaRepository,
                       MateriaPrimaRepository materiaPrimaRepository,
                       CompraRepository compraRepository) {
        this.loteRepository = loteRepository;
        this.productoRepository = productoRepository;
        this.recetaRepository = recetaRepository;
        this.materiaPrimaRepository = materiaPrimaRepository;
        this.compraRepository = compraRepository;
    }

    public PaginatedResponse<LoteResponse> listar(int page, int size, String sortBy, String sortDir) {
        boolean desc = sortDir != null && sortDir.equalsIgnoreCase("desc");

        if ("fechaVencimiento".equals(sortBy)) {
            List<LoteResponse> ordenados = loteRepository.findAll().stream()
                    .map(LoteResponse::fromEntity)
                    .sorted(comparadorPorVencimiento(desc))
                    .toList();
            int from = Math.min(page * size, ordenados.size());
            int to = Math.min(from + size, ordenados.size());
            List<LoteResponse> content = ordenados.subList(from, to);
            int totalPages = (int) Math.ceil((double) ordenados.size() / size);
            return new PaginatedResponse<>(content, page, size, ordenados.size(), totalPages);
        }

        Sort sort = Sort.by(desc ? Sort.Direction.DESC : Sort.Direction.ASC,
                sortBy != null ? sortBy : "fecha");
        Pageable pageable = PageRequest.of(page, size, sort);
        Page<Lote> lotePage = loteRepository.findAll(pageable);
        List<LoteResponse> content = lotePage.stream().map(LoteResponse::fromEntity).toList();
        return PaginatedResponse.from(lotePage, content);
    }

    private Comparator<LoteResponse> comparadorPorVencimiento(boolean desc) {
        Comparator<LocalDate> fechas = desc
                ? Comparator.nullsLast(Comparator.reverseOrder())
                : Comparator.nullsLast(Comparator.naturalOrder());
        return (lote1, lote2) -> {
            LocalDate fecha1 = lote1 != null ? lote1.fechaVencimiento() : null;
            LocalDate fecha2 = lote2 != null ? lote2.fechaVencimiento() : null;
            return fechas.compare(fecha1, fecha2);
        };
    }

    public PaginatedResponse<LoteResponse> listarPorPeriodo(LocalDate desde, LocalDate hasta, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "fecha"));
        Page<Lote> lotePage = loteRepository.findByFechaBetween(desde, hasta, pageable);
        List<LoteResponse> content = lotePage.stream().map(LoteResponse::fromEntity).toList();
        return PaginatedResponse.from(lotePage, content);
    }

    public LoteResponse obtener(Long id) {
        return LoteResponse.fromEntity(
                loteRepository.findById(id)
                        .orElseThrow(() -> new RecursoNoEncontradoException("Lote no encontrado")));
    }

    @Transactional
    public LoteResponse crear(LoteRequest request) {
        if (request == null || request.productoId() == null || request.fecha() == null
                || request.cantidadFabricada() == null || !Double.isFinite(request.cantidadFabricada())
                || request.cantidadFabricada() <= 0) {
            throw new SolicitudInvalidaException("Lote incompleto o con cantidad inválida");
        }
        Producto producto = productoRepository
                .findById(request.productoId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado"));

        Receta receta = recetaRepository.findByProductoId(producto.getId())
                .orElseThrow(() -> new SolicitudInvalidaException("El producto no tiene una receta definida"));

        if (receta.getDetalles() == null || receta.getDetalles().isEmpty()) {
            throw new SolicitudInvalidaException("El producto no tiene una receta con insumos definidos");
        }

        double cantidadFabricada = request.cantidadFabricada();

        // Agrupamos por materia prima y validamos todo antes de modificar stock.
        Map<Long, ConsumoMP> consumos = new LinkedHashMap<>();
        for (RecetaDetalle detalle : receta.getDetalles()) {
            if (detalle == null || detalle.getMateriaPrima() == null
                    || detalle.getMateriaPrima().getId() == null) {
                throw new SolicitudInvalidaException("La receta contiene un detalle inválido");
            }
            Double cantidadReceta = detalle.getCantidad();
            if (cantidadReceta == null || !Double.isFinite(cantidadReceta) || cantidadReceta <= 0) {
                throw new SolicitudInvalidaException(
                        "La receta contiene una cantidad de ingrediente inválida (debe ser mayor a 0)");
            }
            double necesaria = cantidadReceta * cantidadFabricada;
            if (!Double.isFinite(necesaria) || necesaria <= 0) {
                throw new SolicitudInvalidaException("Cantidad de insumo inválida para el lote");
            }
            MateriaPrima mp = detalle.getMateriaPrima();
            ConsumoMP consumo = consumos.computeIfAbsent(mp.getId(), id -> new ConsumoMP(mp));
            consumo.cantidad += necesaria;
        }

        for (ConsumoMP consumo : consumos.values()) {
            double stock = consumo.mp.getStockActual() != null ? consumo.mp.getStockActual() : 0.0;
            if (stock + EPSILON < consumo.cantidad) {
                throw new StockInsuficienteException("Stock insuficiente de " + consumo.mp.getNombre());
            }
        }

        Lote lote = new Lote();
        lote.setProducto(producto);
        lote.setFecha(request.fecha());
        lote.setCantidadFabricada(cantidadFabricada);
        lote.setCantidadRestante(cantidadFabricada);
        lote.setDiasVigencia(request.diasVigencia());

        for (ConsumoMP consumo : consumos.values()) {
            MateriaPrima mp = consumo.mp;
            double porConsumir = consumo.cantidad;

            // Consumimos las compras en orden FIFO y guardamos que compra alimento el lote.
            List<Compra> compras = compraRepository
                    .findByMateriaPrimaIdOrderByFechaAscIdAsc(mp.getId());
            if (compras != null) {
                for (Compra compra : compras) {
                    if (porConsumir <= EPSILON) break;
                    if (compra == null) continue;
                    double disponible = compra.getCantidadRestante() != null
                            ? compra.getCantidadRestante()
                            : (compra.getCantidad() != null ? compra.getCantidad() : 0.0);
                    if (disponible <= EPSILON) continue;
                    double tomar = Math.min(disponible, porConsumir);
                    double nuevaRestante = Math.max(0.0, disponible - tomar);
                    compra.setCantidadRestante(nuevaRestante);
                    compraRepository.save(compra);

                    LoteInsumo insumo = new LoteInsumo();
                    insumo.setLote(lote);
                    insumo.setMateriaPrima(mp);
                    insumo.setCompra(compra);
                    insumo.setCantidad(tomar);
                    lote.getInsumos().add(insumo);

                    porConsumir -= tomar;
                }
            }
            // Puede quedar stock inicial no respaldado por compras; tambien se registra
            // para poder restaurarlo al eliminar el lote.
            if (porConsumir > EPSILON) {
                LoteInsumo insumo = new LoteInsumo();
                insumo.setLote(lote);
                insumo.setMateriaPrima(mp);
                insumo.setCompra(null);
                insumo.setCantidad(porConsumir);
                lote.getInsumos().add(insumo);
            }

            double stock = mp.getStockActual() != null ? mp.getStockActual() : 0.0;
            mp.setStockActual(Math.max(0.0, stock - consumo.cantidad));
            materiaPrimaRepository.save(mp);
        }

        double stockProducto = producto.getStockActual() != null ? producto.getStockActual() : 0.0;
        producto.setStockActual(stockProducto + cantidadFabricada);
        productoRepository.save(producto);

        return LoteResponse.fromEntity(loteRepository.save(lote));
    }

    private static final class ConsumoMP {
        private final MateriaPrima mp;
        private double cantidad = 0.0;

        private ConsumoMP(MateriaPrima mp) {
            this.mp = mp;
        }
    }

    public List<LoteResponse> listarLotesPorProducto(Long productoId) {
        return loteRepository.findByProductoIdOrderByFechaDesc(productoId)
                .stream()
                .map(LoteResponse::fromEntity)
                .toList();
    }

    @Transactional
    public void eliminar(Long id) {
        Lote lote = loteRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Lote no encontrado"));

        double fabricada = lote.getCantidadFabricada() != null ? lote.getCantidadFabricada() : 0.0;
        double restante = lote.getCantidadRestante() != null ? lote.getCantidadRestante() : 0.0;
        if (restante + EPSILON < fabricada) {
            throw new SolicitudInvalidaException("No se puede eliminar: el lote ya tiene unidades vendidas o consignadas");
        }

        Producto producto = lote.getProducto();
        double stockProducto = producto.getStockActual() != null ? producto.getStockActual() : 0.0;
        if (stockProducto + EPSILON < restante) {
            throw new SolicitudInvalidaException("No se puede eliminar: el producto '" + producto.getNombre()
                    + "' no tiene en depósito las " + restante + " unidades del lote");
        }

        producto.setStockActual(Math.max(0.0, stockProducto - restante));
        productoRepository.save(producto);

        // Restauramos las materias primas consumidas y el remanente de las compras usadas.
        if (lote.getInsumos() != null) {
            for (LoteInsumo insumo : lote.getInsumos()) {
                if (insumo == null) continue;
                double cantidad = insumo.getCantidad() != null ? insumo.getCantidad() : 0.0;
                if (cantidad <= 0) continue;
                MateriaPrima mp = insumo.getMateriaPrima();
                if (mp != null) {
                    double stockMp = mp.getStockActual() != null ? mp.getStockActual() : 0.0;
                    mp.setStockActual(stockMp + cantidad);
                    materiaPrimaRepository.save(mp);
                }
                Compra compra = insumo.getCompra();
                if (compra != null) {
                    double compraCantidad = compra.getCantidad() != null ? compra.getCantidad() : 0.0;
                    double restanteCompra = compra.getCantidadRestante();
                    compra.setCantidadRestante(Math.min(compraCantidad, restanteCompra + cantidad));
                    compraRepository.save(compra);
                }
            }
        }

        loteRepository.delete(lote);
    }
}
