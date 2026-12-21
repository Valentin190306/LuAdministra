package com.luadministra.consignatario;

import com.luadministra.consignacion.Consignacion;
import com.luadministra.consignacion.ConsignacionRepository;
import com.luadministra.consignacion.EstadoConsignacion;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.rendicion.Rendicion;
import com.luadministra.rendicion.RendicionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class ConsignatarioService {

    private final ConsignatarioRepository repository;
    private final ConsignacionRepository consignacionRepository;
    private final RendicionRepository rendicionRepository;

    public ConsignatarioService(ConsignatarioRepository repository,
                                ConsignacionRepository consignacionRepository,
                                RendicionRepository rendicionRepository) {
        this.repository = repository;
        this.consignacionRepository = consignacionRepository;
        this.rendicionRepository = rendicionRepository;
    }

    public List<ConsignatarioResponse> listar() {
        return repository.findAll().stream()
                .map(ConsignatarioResponse::fromEntity)
                .toList();
    }

    public ConsignatarioResponse obtener(Long id) {
        return ConsignatarioResponse.fromEntity(
                repository.findById(id)
                        .orElseThrow(() -> new RecursoNoEncontradoException("Consignatario no encontrado")));
    }

    @Transactional
    public ConsignatarioResponse crear(ConsignatarioRequest request) {
        Consignatario c = new Consignatario();
        c.setNombre(request.nombre());
        c.setContacto(request.contacto());
        return ConsignatarioResponse.fromEntity(repository.save(c));
    }

    @Transactional
    public ConsignatarioResponse actualizar(Long id, ConsignatarioRequest request) {
        Consignatario existente = repository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Consignatario no encontrado"));
        existente.setNombre(request.nombre());
        existente.setContacto(request.contacto());
        return ConsignatarioResponse.fromEntity(repository.save(existente));
    }

    @Transactional
    public void eliminar(Long id) {
        // Solo bloquean las consignaciones activas; el historial finalizado no impide eliminar.
        long consignacionesActivas = consignacionRepository
                .countByConsignatarioIdAndEstadoNot(id, EstadoConsignacion.RENDIDO_TOTAL);
        if (consignacionesActivas > 0) {
            throw new SolicitudInvalidaException("No se puede eliminar: el consignatario tiene " + consignacionesActivas
                    + " consignacion(es) activa(s)");
        }
        // Al eliminar un consignatario con historial finalizado, borramos primero sus
        // rendiciones y consignaciones para no dejar referencias huérfanas por FK.
        List<Consignacion> historicas = consignacionRepository.findByConsignatarioId(id);
        if (historicas != null) {
            for (Consignacion consignacion : historicas) {
                List<Rendicion> rendiciones = rendicionRepository.findByConsignacionId(consignacion.getId());
                if (rendiciones != null && !rendiciones.isEmpty()) {
                    rendicionRepository.deleteAll(rendiciones);
                    rendicionRepository.flush();
                }
                consignacionRepository.delete(consignacion);
                consignacionRepository.flush();
            }
        }
        repository.deleteById(id);
    }
}
