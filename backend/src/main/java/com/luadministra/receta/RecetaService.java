package com.luadministra.receta;

import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.lote.LoteRepository;
import com.luadministra.materiaprima.MateriaPrima;
import com.luadministra.materiaprima.MateriaPrimaRepository;
import com.luadministra.producto.Producto;
import com.luadministra.producto.ProductoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class RecetaService {

    private final RecetaRepository repository;
    private final ProductoRepository productoRepository;
    private final MateriaPrimaRepository materiaPrimaRepository;
    private final LoteRepository loteRepository;

    public RecetaService(RecetaRepository repository,
                         ProductoRepository productoRepository,
                         MateriaPrimaRepository materiaPrimaRepository,
                         LoteRepository loteRepository) {
        this.repository = repository;
        this.productoRepository = productoRepository;
        this.materiaPrimaRepository = materiaPrimaRepository;
        this.loteRepository = loteRepository;
    }

    public RecetaResponse obtenerPorProducto(Long productoId) {
        return RecetaResponse.fromEntity(
                repository.findByProductoId(productoId)
                        .orElseThrow(() -> new RecursoNoEncontradoException("Receta no encontrada para el producto")));
    }

    @Transactional
    public RecetaResponse guardar(RecetaRequest request) {
        validarRequest(request);
        Producto producto = productoRepository.findById(request.productoId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado"));

        Receta receta = repository.findByProductoId(producto.getId()).orElse(new Receta());
        receta.setProducto(producto);
        receta.setNotas(request.notas());

        if (receta.getDetalles() != null) receta.getDetalles().clear();
        agregarDetalles(receta, request.detalles());

        return RecetaResponse.fromEntity(repository.save(receta));
    }

    @Transactional
    public RecetaResponse actualizar(Long id, RecetaRequest request) {
        if (request == null || request.productoId() == null) {
            throw new SolicitudInvalidaException("Receta incompleta");
        }
        Receta receta = repository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Receta no encontrada"));

        if (!receta.getProducto().getId().equals(request.productoId())) {
            throw new SolicitudInvalidaException("El producto no coincide con la receta");
        }
        validarRequest(request);
        receta.setNotas(request.notas());

        receta.getDetalles().clear();
        agregarDetalles(receta, request.detalles());

        return RecetaResponse.fromEntity(repository.save(receta));
    }

    private void validarRequest(RecetaRequest request) {
        if (request == null || request.productoId() == null) {
            throw new SolicitudInvalidaException("Receta incompleta");
        }
        if (request.detalles() == null || request.detalles().isEmpty()) {
            throw new SolicitudInvalidaException("La receta debe tener al menos un ingrediente");
        }
        Set<Long> materiasVistas = new HashSet<>();
        for (RecetaDetalleRequest detalle : request.detalles()) {
            if (detalle == null || detalle.materiaPrimaId() == null) {
                throw new SolicitudInvalidaException("Detalle de receta incompleto");
            }
            Double cantidad = detalle.cantidad();
            if (cantidad == null || !Double.isFinite(cantidad) || cantidad <= 0) {
                throw new SolicitudInvalidaException("La cantidad de cada ingrediente debe ser mayor a 0");
            }
            if (!materiasVistas.add(detalle.materiaPrimaId())) {
                throw new SolicitudInvalidaException("La receta contiene una materia prima duplicada");
            }
        }
    }

    private void agregarDetalles(Receta receta, List<RecetaDetalleRequest> detalles) {
        for (RecetaDetalleRequest d : detalles) {
            MateriaPrima mp = materiaPrimaRepository.findById(d.materiaPrimaId())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Materia prima no encontrada"));
            RecetaDetalle detalle = new RecetaDetalle();
            detalle.setReceta(receta);
            detalle.setMateriaPrima(mp);
            detalle.setCantidad(d.cantidad());
            receta.getDetalles().add(detalle);
        }
    }

    public List<RecetaResponse> obtenerTodas() {
        return repository.findAll().stream()
                .map(RecetaResponse::fromEntity)
                .toList();
    }

    @Transactional
    public void eliminar(Long id) {
        Receta receta = repository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Receta no encontrada"));
        long lotes = loteRepository.countByProductoId(receta.getProducto().getId());
        if (lotes > 0) {
            throw new SolicitudInvalidaException("No se puede eliminar: el producto tiene " + lotes
                    + " lote(s) fabricado(s)");
        }
        repository.deleteById(id);
    }
}
