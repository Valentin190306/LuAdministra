package com.luadministra.producto;

import com.luadministra.categoria.CategoriaRepository;
import com.luadministra.consignacion.ConsignacionRepository;
import com.luadministra.consignacion.ConsignadoUtils;
import com.luadministra.consignacion.EstadoConsignacion;
import com.luadministra.consignacion.LineaConsignacion;
import com.luadministra.dto.PaginatedResponse;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.lote.LoteRepository;
import com.luadministra.lote.LoteStockService;
import com.luadministra.receta.RecetaRepository;
import com.luadministra.rendicion.RendicionRepository;
import com.luadministra.venta.VentaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class ProductoService {

    private static final double EPSILON = 1e-9;

    private final ProductoRepository repository;
    private final CategoriaRepository categoriaRepository;
    private final ConsignacionRepository consignacionRepository;
    private final RecetaRepository recetaRepository;
    private final LoteRepository loteRepository;
    private final VentaRepository ventaRepository;
    private final RendicionRepository rendicionRepository;
    private final LoteStockService loteStockService;

    public ProductoService(ProductoRepository repository,
                           CategoriaRepository categoriaRepository,
                           ConsignacionRepository consignacionRepository,
                           RecetaRepository recetaRepository,
                           LoteRepository loteRepository,
                           VentaRepository ventaRepository,
                           RendicionRepository rendicionRepository,
                           LoteStockService loteStockService) {
        this.repository = repository;
        this.categoriaRepository = categoriaRepository;
        this.consignacionRepository = consignacionRepository;
        this.recetaRepository = recetaRepository;
        this.loteRepository = loteRepository;
        this.ventaRepository = ventaRepository;
        this.rendicionRepository = rendicionRepository;
        this.loteStockService = loteStockService;
    }

    private String mapearSortBy(String sortBy) {
        if (sortBy == null || sortBy.isBlank()) {
            return "nombre";
        }
        // El contrato expone stockEnDeposito; la columna persistida sigue siendo stockActual.
        if ("stockEnDeposito".equals(sortBy)) {
            return "stockActual";
        }
        return sortBy;
    }

    public List<ProductoResponse> listar(String nombre, Long categoriaId, String sortBy, String sortDir) {
        Specification<Producto> spec = Specification
                .where(ProductoSpecification.nombreContains(nombre))
                .and(ProductoSpecification.categoriaIdEquals(categoriaId));

        Sort sort = Sort.by(sortDir != null && sortDir.equalsIgnoreCase("desc") ? Sort.Direction.DESC : Sort.Direction.ASC,
                mapearSortBy(sortBy));

        return repository.findAll(spec, sort).stream()
                .map(p -> ProductoResponse.fromEntity(p, calcularStockConsignado(p.getId())))
                .toList();
    }

    public PaginatedResponse<ProductoResponse> listarPaginado(int page, int size, String nombre, Long categoriaId, String sortBy, String sortDir) {
        Specification<Producto> spec = Specification
                .where(ProductoSpecification.nombreContains(nombre))
                .and(ProductoSpecification.categoriaIdEquals(categoriaId));

        Sort sort = Sort.by(sortDir != null && sortDir.equalsIgnoreCase("desc") ? Sort.Direction.DESC : Sort.Direction.ASC,
                mapearSortBy(sortBy));

        Page<Producto> result = repository.findAll(spec, PageRequest.of(page, size, sort));
        List<ProductoResponse> content = result.getContent().stream()
                .map(p -> ProductoResponse.fromEntity(p, calcularStockConsignado(p.getId())))
                .toList();
        return PaginatedResponse.from(result, content);
    }

    public ProductoResponse obtener(Long id) {
        Producto p = repository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado"));
        return ProductoResponse.fromEntity(p, calcularStockConsignado(p.getId()));
    }

    @Transactional
    public ProductoResponse crear(ProductoRequest request) {
        Producto p = new Producto();
        Double stockEnDeposito = request.stockEnDeposito();
        p.setNombre(request.nombre());
        p.setPrecioVenta(request.precioVenta());
        p.setStockMinimo(request.stockMinimo());
        p.setStockActual(stockEnDeposito != null ? stockEnDeposito : 0.0);

        if (request.categoriaId() != null) {
            p.setCategoria(categoriaRepository.findById(request.categoriaId())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Categoria no encontrada")));
        }
        return ProductoResponse.fromEntity(repository.save(p));
    }

    @Transactional
    public ProductoResponse actualizar(Long id, ProductoRequest request) {
        Producto existente = repository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado"));
        existente.setNombre(request.nombre());
        existente.setPrecioVenta(request.precioVenta());
        existente.setStockMinimo(request.stockMinimo());
        // En el modelo DEPOSITO el override manual fija unidades fisicas en deposito.
        // No se compara contra lo consignado porque stockActual ya excluye lo consignado.
        if (request.stockEnDeposito() != null) {
            double stockAnterior = existente.getStockActual() != null ? existente.getStockActual() : 0.0;
            double stockNuevo = request.stockEnDeposito();
            existente.setStockActual(stockNuevo);
            // El recuento fisico debe reflejarse en los lotes para no dejar remanentes
            // desincronizados con el stock en deposito.
            double delta = stockNuevo - stockAnterior;
            if (delta > EPSILON) {
                loteStockService.restaurar(existente, delta);
            } else if (delta < -EPSILON) {
                loteStockService.consumir(existente, -delta);
            }
        }
        if (request.categoriaId() != null) {
            existente.setCategoria(categoriaRepository.findById(request.categoriaId())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Categoria no encontrada")));
        } else {
            existente.setCategoria(null);
        }
        Producto saved = repository.save(existente);
        return ProductoResponse.fromEntity(saved, calcularStockConsignado(saved.getId()));
    }

    @Transactional
    public void eliminar(Long id) {
        long recetas = recetaRepository.countByProductoId(id);
        long lotes = loteRepository.countByProductoId(id);
        long ventas = ventaRepository.countLineasByProductoId(id);
        long consignaciones = consignacionRepository.countLineasByProductoId(id);
        if (recetas > 0 || lotes > 0 || ventas > 0 || consignaciones > 0) {
            throw new SolicitudInvalidaException("No se puede eliminar: está en uso en " + recetas
                    + " receta(s), " + lotes + " lote(s), " + ventas + " venta(s) y "
                    + consignaciones + " consignación(es)");
        }
        repository.deleteById(id);
    }

    /**
     * Stock consignado pendiente del producto, sumando el pendiente real de cada
     * linea activa (cantidad - vendida - devuelta), no la cantidad original.
     */
    public Double calcularStockConsignado(Long productoId) {
        List<LineaConsignacion> lineas = consignacionRepository
                .findLineasByProductoIdAndEstadoNot(productoId, EstadoConsignacion.RENDIDO_TOTAL);
        if (lineas == null || lineas.isEmpty()) {
            return 0.0;
        }
        List<Long> consignacionIds = lineas.stream()
                .map(lc -> lc.getConsignacion() != null ? lc.getConsignacion().getId() : null)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        Map<Long, Double> rendidoPorLinea = consignacionIds.isEmpty()
                ? Map.of()
                : ConsignadoUtils.rendidoPorLinea(rendicionRepository.findByConsignacionIdIn(consignacionIds));
        return lineas.stream()
                .mapToDouble(lc -> ConsignadoUtils.pendiente(lc, rendidoPorLinea))
                .sum();
    }
}
