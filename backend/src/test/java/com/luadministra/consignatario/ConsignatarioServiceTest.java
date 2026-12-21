package com.luadministra.consignatario;

import com.luadministra.consignacion.Consignacion;
import com.luadministra.consignacion.ConsignacionRepository;
import com.luadministra.consignacion.EstadoConsignacion;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.rendicion.Rendicion;
import com.luadministra.rendicion.RendicionRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ConsignatarioServiceTest {

    @Mock
    private ConsignatarioRepository repository;

    @Mock
    private ConsignacionRepository consignacionRepository;

    @Mock
    private RendicionRepository rendicionRepository;

    @InjectMocks
    private ConsignatarioService service;

    @Test
    void eliminar_sinConsignaciones_elimina() {
        when(consignacionRepository.countByConsignatarioIdAndEstadoNot(1L, EstadoConsignacion.RENDIDO_TOTAL)).thenReturn(0L);
        when(consignacionRepository.findByConsignatarioId(1L)).thenReturn(List.of());

        service.eliminar(1L);

        verify(repository).deleteById(1L);
    }

    @Test
    void eliminar_conHistoricoFinalizado_eliminaConsignacionesYRendiciones() {
        when(consignacionRepository.countByConsignatarioIdAndEstadoNot(1L, EstadoConsignacion.RENDIDO_TOTAL)).thenReturn(0L);
        Consignacion historica = new Consignacion();
        historica.setId(10L);
        historica.setEstado(EstadoConsignacion.RENDIDO_TOTAL);
        Rendicion rendicion = new Rendicion();
        rendicion.setId(20L);
        rendicion.setConsignacion(historica);
        when(consignacionRepository.findByConsignatarioId(1L)).thenReturn(List.of(historica));
        when(rendicionRepository.findByConsignacionId(10L)).thenReturn(List.of(rendicion));

        service.eliminar(1L);

        verify(rendicionRepository).deleteAll(List.of(rendicion));
        verify(consignacionRepository).delete(historica);
        verify(repository).deleteById(1L);
    }

    @Test
    void eliminar_conConsignaciones_lanzaExcepcion() {
        when(consignacionRepository.countByConsignatarioIdAndEstadoNot(1L, EstadoConsignacion.RENDIDO_TOTAL)).thenReturn(3L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(repository, never()).deleteById(anyLong());
    }
}
