package com.luadministra.materiaprima;

import com.luadministra.categoria.CategoriaRepository;
import com.luadministra.compra.Compra;
import com.luadministra.compra.CompraRepository;
import com.luadministra.dto.PaginatedResponse;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.lote.LoteRepository;
import com.luadministra.receta.RecetaDetalleRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class MateriaPrimaService {

    private static final double EPSILON = 1e-9;

    private final MateriaPrimaRepository repository;
    private final CategoriaRepository categoriaRepository;
    private final CompraRepository compraRepository;
    private final RecetaDetalleRepository recetaDetalleRepository;
    private final LoteRepository loteRepository;

    public MateriaPrimaService(MateriaPrimaRepository repository,
                               CategoriaRepository categoriaRepository,
                               CompraRepository compraRepository,
                               RecetaDetalleRepository recetaDetalleRepository,
                               LoteRepository loteRepository) {
        this.repository = repository;
        this.categoriaRepository = categoriaRepository;
        this.compraRepository = compraRepository;
        this.recetaDetalleRepository = recetaDetalleRepository;
        this.loteRepository = loteRepository;
    }

    public List<MateriaPrimaResponse> listar(String nombre, Long categoriaId, String sortBy, String sortDir) {
        boolean desc = sortDir != null && sortDir.equalsIgnoreCase("desc");

        Specification<MateriaPrima> spec = Specification
                .where(MateriaPrimaSpecification.nombreContains(nombre))
                .and(MateriaPrimaSpecification.categoriaIdEquals(categoriaId));

        if ("ultimaCompraFecha".equals(sortBy) || "ultimaCompraPrecio".equals(sortBy)) {
            return ordenarPorUltimaCompra(spec, sortBy, desc).stream()
                    .map(MateriaPrimaResponse::fromEntity)
                    .toList();
        }

        String effectiveSortBy = sortBy != null ? sortBy : "nombre";
        Sort sort = Sort.by(desc ? Sort.Direction.DESC : Sort.Direction.ASC, effectiveSortBy);
        return repository.findAll(spec, sort).stream().map(MateriaPrimaResponse::fromEntity).toList();
    }

    public PaginatedResponse<MateriaPrimaResponse> listarPaginado(int page, int size, String nombre, Long categoriaId, String sortBy, String sortDir) {
        boolean desc = sortDir != null && sortDir.equalsIgnoreCase("desc");

        Specification<MateriaPrima> spec = Specification
                .where(MateriaPrimaSpecification.nombreContains(nombre))
                .and(MateriaPrimaSpecification.categoriaIdEquals(categoriaId));

        if ("ultimaCompraFecha".equals(sortBy) || "ultimaCompraPrecio".equals(sortBy)) {
            List<MateriaPrima> ordenadas = ordenarPorUltimaCompra(spec, sortBy, desc);
            int from = Math.min(page * size, ordenadas.size());
            int to = Math.min(from + size, ordenadas.size());
            List<MateriaPrimaResponse> content = ordenadas.subList(from, to).stream()
                    .map(MateriaPrimaResponse::fromEntity)
                    .toList();
            int totalPages = (int) Math.ceil((double) ordenadas.size() / size);
            return new PaginatedResponse<>(content, page, size, ordenadas.size(), totalPages);
        }

        String effectiveSortBy = sortBy != null ? sortBy : "nombre";
        Sort sort = Sort.by(desc ? Sort.Direction.DESC : Sort.Direction.ASC, effectiveSortBy);
        Page<MateriaPrima> result = repository.findAll(spec, PageRequest.of(page, size, sort));
        List<MateriaPrimaResponse> content = result.getContent().stream().map(MateriaPrimaResponse::fromEntity).toList();
        return PaginatedResponse.from(result, content);
    }

    private List<MateriaPrima> ordenarPorUltimaCompra(Specification<MateriaPrima> spec, String sortBy, boolean desc) {
        List<MateriaPrima> materiasPrimas = repository.findAll(spec);
        List<Compra> latestCompras = compraRepository.findLatestCompraForEachMateriaPrima();
        Map<Long, Compra> latestByMpId = latestCompras.stream()
                .collect(Collectors.toMap(
                        c -> c.getMateriaPrima().getId(),
                        c -> c,
                        (a, b) -> {
                            // Empate de fecha: elegimos la compra de mayor ID de forma determinística.
                            if (a.getId() != null && b.getId() != null && b.getId() > a.getId()) {
                                return b;
                            }
                            return a;
                        }));
        Comparator<MateriaPrima> comparator;
        if ("ultimaCompraFecha".equals(sortBy)) {
            comparator = Comparator.comparing(
                    (MateriaPrima mp) -> {
                        Compra c = latestByMpId.get(mp.getId());
                        return c != null ? c.getFecha() : LocalDate.MIN;
                    },
                    desc ? Comparator.reverseOrder() : Comparator.naturalOrder()
            );
        } else {
            comparator = Comparator.comparing(
                    (MateriaPrima mp) -> {
                        Compra c = latestByMpId.get(mp.getId());
                        return c != null ? c.getPrecio() : Double.MIN_VALUE;
                    },
                    desc ? Comparator.reverseOrder() : Comparator.naturalOrder()
            );
        }
        return materiasPrimas.stream().sorted(comparator).toList();
    }

    public MateriaPrimaResponse obtener(Long id) {
        return MateriaPrimaResponse.fromEntity(
                repository.findById(id)
                        .orElseThrow(() -> new RecursoNoEncontradoException("Materia prima no encontrada")));
    }

    @Transactional
    public MateriaPrimaResponse crear(MateriaPrimaRequest request) {
        MateriaPrima mp = new MateriaPrima();
        Double stockActual = request.stockActual();
        mp.setNombre(request.nombre());
        mp.setUnidadMedida(request.unidadMedida());
        mp.setStockMinimo(request.stockMinimo());
        mp.setStockActual(stockActual != null ? stockActual.doubleValue() : 0.0);
        if (request.categoriaId() != null) {
            mp.setCategoria(categoriaRepository.findById(request.categoriaId())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Categoria no encontrada")));
        }
        return MateriaPrimaResponse.fromEntity(repository.save(mp));
    }

    @Transactional
    public MateriaPrimaResponse actualizar(Long id, MateriaPrimaRequest request) {
        MateriaPrima existente = repository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Materia prima no encontrada"));
        existente.setNombre(request.nombre());
        existente.setUnidadMedida(request.unidadMedida());
        existente.setStockMinimo(request.stockMinimo());
        if (request.stockActual() != null) {
            double stockAnterior = existente.getStockActual() != null ? existente.getStockActual() : 0.0;
            double stockNuevo = request.stockActual();
            existente.setStockActual(stockNuevo);
            ajustarComprasPorOverride(existente, stockAnterior, stockNuevo);
        }
        if (request.categoriaId() != null) {
            existente.setCategoria(categoriaRepository.findById(request.categoriaId())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Categoria no encontrada")));
        } else {
            existente.setCategoria(null);
        }
        return MateriaPrimaResponse.fromEntity(repository.save(existente));
    }

    /**
     * Un override manual de stock es un recuento fisico: si baja el stock por
     * debajo del remanente de las compras, consume compras FIFO; si sube,
     * restaura el remanente en orden inverso hasta agotar la diferencia. Asi se
     * mantiene sum(compra.cantidadRestante) <= mp.stockActual y no quedan
     * compras "no consumidas" que en realidad ya no estan en stock.
     */
    private void ajustarComprasPorOverride(MateriaPrima mp, double stockAnterior, double stockNuevo) {
        double delta = stockNuevo - stockAnterior;
        if (Math.abs(delta) <= EPSILON || mp.getId() == null) {
            return;
        }
        List<Compra> compras = compraRepository.findByMateriaPrimaIdOrderByFechaAscIdAsc(mp.getId());
        if (compras == null || compras.isEmpty()) {
            return;
        }
        if (delta < 0) {
            double restanteTotal = compras.stream()
                    .mapToDouble(this::restanteCompra)
                    .sum();
            double aConsumir = restanteTotal - stockNuevo;
            if (aConsumir <= EPSILON) {
                return;
            }
            for (Compra compra : compras) {
                if (aConsumir <= EPSILON) break;
                double disponible = restanteCompra(compra);
                if (disponible <= EPSILON) continue;
                double tomar = Math.min(disponible, aConsumir);
                compra.setCantidadRestante(Math.max(0.0, disponible - tomar));
                compraRepository.save(compra);
                aConsumir -= tomar;
            }
        } else {
            List<Compra> invertidas = new ArrayList<>(compras);
            Collections.reverse(invertidas);
            double aRestaurar = delta;
            for (Compra compra : invertidas) {
                if (aRestaurar <= EPSILON) break;
                double cantidad = compra.getCantidad() != null ? compra.getCantidad() : 0.0;
                double actual = restanteCompra(compra);
                double espacio = Math.max(0.0, cantidad - actual);
                if (espacio <= EPSILON) continue;
                double poner = Math.min(espacio, aRestaurar);
                compra.setCantidadRestante(Math.min(cantidad, actual + poner));
                compraRepository.save(compra);
                aRestaurar -= poner;
            }
        }
    }

    private double restanteCompra(Compra compra) {
        if (compra == null) {
            return 0.0;
        }
        if (compra.getCantidadRestante() != null) {
            return compra.getCantidadRestante();
        }
        return compra.getCantidad() != null ? compra.getCantidad() : 0.0;
    }

    @Transactional
    public void eliminar(Long id) {
        long recetas = recetaDetalleRepository.countRecetasByMateriaPrimaId(id);
        long compras = compraRepository.countByMateriaPrimaId(id);
        long lotes = loteRepository.countLotesByMateriaPrimaId(id);
        if (recetas > 0 || compras > 0 || lotes > 0) {
            throw new SolicitudInvalidaException("No se puede eliminar: está en uso en " + recetas
                    + " receta(s), " + compras + " compra(s) y " + lotes + " lote(s)");
        }
        repository.deleteById(id);
    }
}
