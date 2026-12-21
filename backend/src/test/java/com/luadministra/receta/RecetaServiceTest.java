package com.luadministra.receta;

import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.lote.LoteRepository;
import com.luadministra.materiaprima.MateriaPrima;
import com.luadministra.materiaprima.MateriaPrimaRepository;
import com.luadministra.producto.Producto;
import com.luadministra.producto.ProductoRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RecetaServiceTest {

    @Mock
    private RecetaRepository repository;

    @Mock
    private ProductoRepository productoRepository;

    @Mock
    private MateriaPrimaRepository materiaPrimaRepository;

    @Mock
    private LoteRepository loteRepository;

    @InjectMocks
    private RecetaService service;

    @Test
    void guardar_creaRecetaConDetalles() {
        Producto pt = new Producto();
        pt.setId(1L);

        MateriaPrima mp = new MateriaPrima();
        mp.setId(10L);
        mp.setNombre("Manteca de Karite");

        when(productoRepository.findById(1L)).thenReturn(Optional.of(pt));
        when(materiaPrimaRepository.findById(10L)).thenReturn(Optional.of(mp));
        when(repository.findByProductoId(1L)).thenReturn(Optional.empty());

        Receta saved = new Receta();
        saved.setId(1L);
        saved.setProducto(pt);
        when(repository.save(any())).thenReturn(saved);

        RecetaRequest request = new RecetaRequest(1L, List.of(new RecetaDetalleRequest(10L, 50.0)), null);
        RecetaResponse result = service.guardar(request);

        assertNotNull(result);
        verify(repository).save(any());
    }

    @Test
    void guardar_cuandoMPNoExiste_lanzaExcepcion() {
        Producto pt = new Producto();
        pt.setId(1L);

        when(productoRepository.findById(1L)).thenReturn(Optional.of(pt));
        when(repository.findByProductoId(1L)).thenReturn(Optional.empty());
        when(materiaPrimaRepository.findById(99L)).thenReturn(Optional.empty());

        RecetaRequest request = new RecetaRequest(1L, List.of(new RecetaDetalleRequest(99L, 50.0)), null);
        assertThrows(RecursoNoEncontradoException.class, () -> service.guardar(request));
    }

    @Test
    void guardar_recetaVacia_lanzaExcepcion() {
        RecetaRequest request = new RecetaRequest(1L, List.of(), null);
        assertThrows(SolicitudInvalidaException.class, () -> service.guardar(request));
        verify(repository, never()).save(any());
    }

    @Test
    void guardar_cantidadCeroONegativa_lanzaExcepcion() {
        assertThrows(SolicitudInvalidaException.class, () -> service.guardar(
                new RecetaRequest(1L, List.of(new RecetaDetalleRequest(10L, 0.0)), null)));
        assertThrows(SolicitudInvalidaException.class, () -> service.guardar(
                new RecetaRequest(1L, List.of(new RecetaDetalleRequest(10L, -2.0)), null)));
        verify(repository, never()).save(any());
    }

    @Test
    void guardar_materiaPrimaDuplicada_lanzaExcepcion() {
        RecetaRequest request = new RecetaRequest(1L,
                List.of(new RecetaDetalleRequest(10L, 50.0), new RecetaDetalleRequest(10L, 20.0)), null);
        assertThrows(SolicitudInvalidaException.class, () -> service.guardar(request));
        verify(repository, never()).save(any());
    }

    @Test
    void obtenerPorProducto_cuandoExiste_retorna() {
        Producto pt = new Producto();
        pt.setId(1L);

        Receta receta = new Receta();
        receta.setId(1L);
        receta.setProducto(pt);
        receta.setNotas("Nota de prueba");

        when(repository.findByProductoId(1L)).thenReturn(Optional.of(receta));

        RecetaResponse result = service.obtenerPorProducto(1L);
        assertNotNull(result);
    }

    @Test
    void obtenerPorProducto_cuandoNoExiste_lanzaExcepcion() {
        when(repository.findByProductoId(99L)).thenReturn(Optional.empty());
        assertThrows(RecursoNoEncontradoException.class, () -> service.obtenerPorProducto(99L));
    }

    @Test
    void actualizar_modificaNotasYDetalles() {
        Producto pt = new Producto();
        pt.setId(1L);

        MateriaPrima mp = new MateriaPrima();
        mp.setId(10L);
        mp.setNombre("Manteca de Karite");

        Receta existente = new Receta();
        existente.setId(1L);
        existente.setProducto(pt);
        existente.setNotas("Vieja nota");

        when(repository.findById(1L)).thenReturn(Optional.of(existente));
        when(materiaPrimaRepository.findById(10L)).thenReturn(Optional.of(mp));
        when(repository.save(any())).thenAnswer(i -> i.getArgument(0));

        RecetaRequest request = new RecetaRequest(1L, List.of(new RecetaDetalleRequest(10L, 50.0)), "Nueva nota");
        RecetaResponse result = service.actualizar(1L, request);

        verify(repository).save(any());
    }

    @Test
    void actualizar_cuandoProductoNoCoincide_lanzaExcepcion() {
        Producto pt = new Producto();
        pt.setId(1L);

        Receta existente = new Receta();
        existente.setId(1L);
        existente.setProducto(pt);

        when(repository.findById(1L)).thenReturn(Optional.of(existente));

        RecetaRequest request = new RecetaRequest(99L, List.of(), null);
        assertThrows(com.luadministra.exception.SolicitudInvalidaException.class,
                () -> service.actualizar(1L, request));
    }

    @Test
    void eliminar_sinLotes_borraPorId() {
        Producto pt = new Producto();
        pt.setId(1L);
        Receta receta = new Receta();
        receta.setProducto(pt);

        when(repository.findById(1L)).thenReturn(Optional.of(receta));
        when(loteRepository.countByProductoId(1L)).thenReturn(0L);

        service.eliminar(1L);

        verify(repository).deleteById(1L);
    }

    @Test
    void eliminar_cuandoProductoTieneLotes_lanzaExcepcion() {
        Producto pt = new Producto();
        pt.setId(1L);
        Receta receta = new Receta();
        receta.setProducto(pt);

        when(repository.findById(1L)).thenReturn(Optional.of(receta));
        when(loteRepository.countByProductoId(1L)).thenReturn(3L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(repository, never()).deleteById(any());
    }
}
