package com.luadministra.categoria;

import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.materiaprima.MateriaPrimaRepository;
import com.luadministra.producto.ProductoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class CategoriaService {

    private final CategoriaRepository repository;
    private final MateriaPrimaRepository materiaPrimaRepository;
    private final ProductoRepository productoRepository;

    public CategoriaService(CategoriaRepository repository,
                            MateriaPrimaRepository materiaPrimaRepository,
                            ProductoRepository productoRepository) {
        this.repository = repository;
        this.materiaPrimaRepository = materiaPrimaRepository;
        this.productoRepository = productoRepository;
    }

    public List<CategoriaResponse> listar(TipoCategoria tipo) {
        if (tipo != null) {
            return repository.findByTipoOrderByNombreAsc(tipo).stream()
                    .map(CategoriaResponse::fromEntity)
                    .toList();
        }
        return repository.findAll().stream()
                .map(CategoriaResponse::fromEntity)
                .toList();
    }

    public CategoriaResponse obtener(Long id) {
        return CategoriaResponse.fromEntity(
                repository.findById(id)
                        .orElseThrow(() -> new RecursoNoEncontradoException("Categoria no encontrada")));
    }

    @Transactional
    public CategoriaResponse crear(CategoriaRequest request) {
        if (request == null || request.tipo() == null) {
            throw new SolicitudInvalidaException("Categoría incompleta");
        }
        Categoria categoria = new Categoria();
        categoria.setNombre(request.nombre());
        categoria.setTipo(request.tipo());
        if (request.categoriaPadreId() != null) {
            Categoria padre = repository.findById(request.categoriaPadreId())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Categoria padre no encontrada"));
            validarPadre(null, padre, request.tipo());
            categoria.setCategoriaPadre(padre);
        }
        return CategoriaResponse.fromEntity(repository.save(categoria));
    }

    @Transactional
    public CategoriaResponse actualizar(Long id, CategoriaRequest request) {
        if (request == null || request.tipo() == null) {
            throw new SolicitudInvalidaException("Categoría incompleta");
        }
        Categoria existente = repository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Categoria no encontrada"));

        if (existente.getTipo() != request.tipo()) {
            validarCambioTipo(id, request.tipo());
        }

        if (request.categoriaPadreId() != null) {
            if (request.categoriaPadreId().equals(id)) {
                throw new SolicitudInvalidaException("Una categoría no puede ser su propia categoría padre");
            }
            Categoria padre = repository.findById(request.categoriaPadreId())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Categoria padre no encontrada"));
            validarPadre(id, padre, request.tipo());
            existente.setCategoriaPadre(padre);
        } else {
            existente.setCategoriaPadre(null);
        }
        existente.setNombre(request.nombre());
        existente.setTipo(request.tipo());
        return CategoriaResponse.fromEntity(repository.save(existente));
    }

    private void validarPadre(Long categoriaId, Categoria padre, TipoCategoria tipoEsperado) {
        if (padre.getTipo() != tipoEsperado) {
            throw new SolicitudInvalidaException(
                    "La categoría padre debe ser del mismo tipo (" + tipoEsperado + ")");
        }
        if (categoriaId == null) {
            return;
        }
        Set<Long> visitados = new HashSet<>();
        Categoria actual = padre;
        while (actual != null) {
            if (categoriaId.equals(actual.getId())) {
                throw new SolicitudInvalidaException(
                        "La categoría padre seleccionada genera un ciclo en la jerarquía");
            }
            Long actualId = actual.getId();
            if (actualId != null && !visitados.add(actualId)) {
                break;
            }
            actual = actual.getCategoriaPadre();
        }
    }

    private void validarCambioTipo(Long id, TipoCategoria nuevoTipo) {
        long hijas = repository.findByCategoriaPadreId(id).size();
        long materiasPrimas = materiaPrimaRepository.findByCategoriaId(id).size();
        long productos = productoRepository.findByCategoriaId(id).size();
        if (hijas > 0 || materiasPrimas > 0 || productos > 0) {
            throw new SolicitudInvalidaException(
                    "No se puede cambiar el tipo de la categoría: tiene " + hijas + " subcategoría(s), "
                            + materiasPrimas + " materia(s) prima(s) y " + productos + " producto(s) asociados");
        }
    }

    @Transactional
    public void eliminar(Long id) {
        materiaPrimaRepository.findByCategoriaId(id).forEach(mp -> mp.setCategoria(null));
        productoRepository.findByCategoriaId(id).forEach(p -> p.setCategoria(null));
        repository.findByCategoriaPadreId(id).forEach(hija -> hija.setCategoriaPadre(null));
        repository.deleteById(id);
    }
}
