package com.luadministra.materiaprima;

import com.luadministra.categoria.CategoriaRepository;
import com.luadministra.compra.Compra;
import com.luadministra.compra.CompraRepository;
import com.luadministra.dto.PaginatedResponse;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.lote.LoteRepository;
import com.luadministra.receta.RecetaDetalleRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MateriaPrimaServiceTest {

    @Mock
    private MateriaPrimaRepository repository;

    @Mock
    private CategoriaRepository categoriaRepository;

    @Mock
    private CompraRepository compraRepository;

    @Mock
    private RecetaDetalleRepository recetaDetalleRepository;

    @Mock
    private LoteRepository loteRepository;

    @InjectMocks
    private MateriaPrimaService service;

    @SuppressWarnings("unchecked")
    private <T> Specification<T> anySpec() {
        return any(Specification.class);
    }

    @Test
    void listar_devuelveTodas() {
        when(repository.findAll(anySpec(), any(Sort.class))).thenReturn(List.of(new MateriaPrima()));
        List<MateriaPrimaResponse> result = service.listar(null, null, null, null);
        assertEquals(1, result.size());
    }

    @Test
    void listar_cuandoVacia_retornaListaVacia() {
        when(repository.findAll(anySpec(), any(Sort.class))).thenReturn(List.of());
        assertTrue(service.listar(null, null, null, null).isEmpty());
    }

    @Test
    void listarPaginado_devuelvePagina() {
        MateriaPrima mp = new MateriaPrima();
        mp.setId(1L);
        mp.setNombre("Aceite");
        mp.setUnidadMedida("ml");
        when(repository.findAll(anySpec(), any(Pageable.class))).thenReturn(
                new org.springframework.data.domain.PageImpl<>(List.of(mp), PageRequest.of(0, 50), 1));

        PaginatedResponse<MateriaPrimaResponse> result = service.listarPaginado(0, 50, null, null, "nombre", "asc");

        assertEquals(1, result.content().size());
        assertEquals("Aceite", result.content().get(0).nombre());
        assertEquals(1, result.totalElements());
        assertEquals(1, result.totalPages());
    }

    @Test
    void listar_filtraPorNombre() {
        MateriaPrima aceite = new MateriaPrima();
        aceite.setNombre("Aceite de Coco");

        when(repository.findAll(anySpec(), any(Sort.class))).thenReturn(List.of(aceite));

        List<MateriaPrimaResponse> result = service.listar("Aceite", null, null, null);
        assertEquals(1, result.size());
        assertEquals("Aceite de Coco", result.get(0).nombre());
        verify(repository).findAll(anySpec(), any(Sort.class));
    }

    @Test
    void listar_porUltimaCompra_conEmpateDeFecha_noFalla() {
        MateriaPrima mp = new MateriaPrima();
        mp.setId(1L);
        mp.setNombre("Aceite");
        mp.setUnidadMedida("ml");
        mp.setStockActual(10.0);

        Compra c1 = new Compra();
        c1.setId(1L);
        c1.setMateriaPrima(mp);
        c1.setFecha(LocalDate.of(2026, 1, 10));
        c1.setPrecio(100.0);
        Compra c2 = new Compra();
        c2.setId(2L);
        c2.setMateriaPrima(mp);
        c2.setFecha(LocalDate.of(2026, 1, 10));
        c2.setPrecio(200.0);

        when(repository.findAll(anySpec())).thenReturn(List.of(mp));
        when(compraRepository.findLatestCompraForEachMateriaPrima()).thenReturn(List.of(c1, c2));

        List<MateriaPrimaResponse> porFecha = service.listar(null, null, "ultimaCompraFecha", "asc");
        List<MateriaPrimaResponse> porPrecio = service.listar(null, null, "ultimaCompraPrecio", "desc");

        assertEquals(1, porFecha.size());
        assertEquals(1, porPrecio.size());
        assertEquals("Aceite", porPrecio.get(0).nombre());
    }

    @Test
    void crear_conStockNull_asignaCero() {
        MateriaPrimaRequest request = new MateriaPrimaRequest("Manteca de Karite", "gramos", null, null, null);
        MateriaPrima saved = new MateriaPrima();
        saved.setId(1L);
        saved.setNombre("Manteca de Karite");
        saved.setUnidadMedida("gramos");
        saved.setStockActual(0.0);
        saved.setStockMinimo(null);

        when(repository.save(any())).thenReturn(saved);

        MateriaPrimaResponse result = service.crear(request);

        assertEquals(0.0, result.stockActual());
        assertEquals("Manteca de Karite", result.nombre());

        ArgumentCaptor<MateriaPrima> captor = ArgumentCaptor.forClass(MateriaPrima.class);
        verify(repository).save(captor.capture());
        assertEquals(0.0, captor.getValue().getStockActual());
    }

    @Test
    void crear_conStock_asignaStockInicial() {
        MateriaPrimaRequest request = new MateriaPrimaRequest("Aceite de Coco", "ml", 100.0, 50.0, null);
        MateriaPrima saved = new MateriaPrima();
        saved.setId(2L);
        saved.setNombre("Aceite de Coco");
        saved.setUnidadMedida("ml");
        saved.setStockActual(100.0);
        saved.setStockMinimo(50.0);

        when(repository.save(any())).thenReturn(saved);

        MateriaPrimaResponse result = service.crear(request);

        assertEquals(100.0, result.stockActual());
        ArgumentCaptor<MateriaPrima> captor = ArgumentCaptor.forClass(MateriaPrima.class);
        verify(repository).save(captor.capture());
        assertEquals(100.0, captor.getValue().getStockActual());
    }

    @Test
    void obtener_cuandoExiste_retorna() {
        MateriaPrima mp = new MateriaPrima();
        mp.setId(1L);
        mp.setNombre("Test");
        mp.setUnidadMedida("unidades");
        mp.setStockActual(5.0);

        when(repository.findById(1L)).thenReturn(Optional.of(mp));

        MateriaPrimaResponse result = service.obtener(1L);
        assertEquals("Test", result.nombre());
        assertEquals(5.0, result.stockActual());
    }

    @Test
    void obtener_cuandoNoExiste_lanzaExcepcion() {
        when(repository.findById(99L)).thenReturn(Optional.empty());
        assertThrows(RecursoNoEncontradoException.class, () -> service.obtener(99L));
    }

    @Test
    void actualizar_modificaDatos() {
        MateriaPrima existente = new MateriaPrima();
        existente.setId(1L);
        existente.setNombre("Original");

        when(repository.findById(1L)).thenReturn(Optional.of(existente));
        when(repository.save(any())).thenAnswer(i -> i.getArgument(0));

        MateriaPrimaResponse result = service.actualizar(1L, new MateriaPrimaRequest("Nuevo", "gramos", null, 50.0, null));

        assertEquals("Nuevo", result.nombre());
        assertEquals("gramos", result.unidadMedida());
        assertEquals(50.0, result.stockMinimo());
    }

    @Test
    void actualizar_cuandoNoExiste_lanzaExcepcion() {
        when(repository.findById(99L)).thenReturn(Optional.empty());
        assertThrows(RecursoNoEncontradoException.class,
                () -> service.actualizar(99L, new MateriaPrimaRequest("Nada", "gramos", null, null, null)));
    }

    @Test
    void eliminar_borraPorId() {
        service.eliminar(1L);
        verify(repository).deleteById(1L);
    }

    @Test
    void eliminar_cuandoEstaEnReceta_lanzaExcepcion() {
        when(recetaDetalleRepository.countRecetasByMateriaPrimaId(1L)).thenReturn(2L);
        when(compraRepository.countByMateriaPrimaId(1L)).thenReturn(0L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(repository, never()).deleteById(any());
    }

    @Test
    void eliminar_cuandoTieneCompras_lanzaExcepcion() {
        when(recetaDetalleRepository.countRecetasByMateriaPrimaId(1L)).thenReturn(0L);
        when(compraRepository.countByMateriaPrimaId(1L)).thenReturn(3L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(repository, never()).deleteById(any());
    }

    @Test
    void eliminar_cuandoFueConsumidaEnLote_lanzaExcepcion() {
        when(recetaDetalleRepository.countRecetasByMateriaPrimaId(1L)).thenReturn(0L);
        when(compraRepository.countByMateriaPrimaId(1L)).thenReturn(0L);
        when(loteRepository.countLotesByMateriaPrimaId(1L)).thenReturn(2L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(repository, never()).deleteById(any());
    }

    @Test
    void actualizar_overrideBajaStock_consumeComprasFIFO() {
        MateriaPrima existente = new MateriaPrima();
        existente.setId(1L);
        existente.setNombre("Original");
        existente.setStockActual(10.0);

        Compra compraVieja = compra(1L, 4.0, 4.0);
        Compra compraNueva = compra(2L, 6.0, 6.0);

        when(repository.findById(1L)).thenReturn(Optional.of(existente));
        when(repository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(compraRepository.findByMateriaPrimaIdOrderByFechaAscIdAsc(1L))
                .thenReturn(List.of(compraVieja, compraNueva));

        service.actualizar(1L, new MateriaPrimaRequest("Nuevo", "gramos", 3.0, null, null));

        assertEquals(3.0, existente.getStockActual());
        assertEquals(0.0, compraVieja.getCantidadRestante(), 0.001);
        assertEquals(3.0, compraNueva.getCantidadRestante(), 0.001);
    }

    @Test
    void actualizar_overrideSubeStock_restauraComprasEnOrdenInverso() {
        MateriaPrima existente = new MateriaPrima();
        existente.setId(1L);
        existente.setNombre("Original");
        existente.setStockActual(3.0);

        Compra compraVieja = compra(1L, 4.0, 0.0);
        Compra compraNueva = compra(2L, 6.0, 3.0);

        when(repository.findById(1L)).thenReturn(Optional.of(existente));
        when(repository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(compraRepository.findByMateriaPrimaIdOrderByFechaAscIdAsc(1L))
                .thenReturn(List.of(compraVieja, compraNueva));

        service.actualizar(1L, new MateriaPrimaRequest("Nuevo", "gramos", 7.0, null, null));

        assertEquals(7.0, existente.getStockActual());
        assertEquals(6.0, compraNueva.getCantidadRestante(), 0.001);
        assertEquals(1.0, compraVieja.getCantidadRestante(), 0.001);
    }

    private Compra compra(Long id, double cantidad, double restante) {
        Compra c = new Compra();
        c.setId(id);
        c.setCantidad(cantidad);
        c.setCantidadRestante(restante);
        return c;
    }
}
