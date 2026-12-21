package com.luadministra.producto;

import com.luadministra.categoria.CategoriaRepository;
import com.luadministra.consignacion.Consignacion;
import com.luadministra.consignacion.ConsignacionRepository;
import com.luadministra.consignacion.EstadoConsignacion;
import com.luadministra.consignacion.LineaConsignacion;
import com.luadministra.dto.PaginatedResponse;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.lote.LoteRepository;
import com.luadministra.lote.LoteStockService;
import com.luadministra.receta.RecetaRepository;
import com.luadministra.rendicion.LineaRendicion;
import com.luadministra.rendicion.Rendicion;
import com.luadministra.rendicion.RendicionRepository;
import com.luadministra.venta.VentaRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProductoServiceTest {

    @Mock
    private ProductoRepository repository;

    @Mock
    private CategoriaRepository categoriaRepository;

    @Mock
    private ConsignacionRepository consignacionRepository;

    @Mock
    private RecetaRepository recetaRepository;

    @Mock
    private LoteRepository loteRepository;

    @Mock
    private VentaRepository ventaRepository;

    @Mock
    private RendicionRepository rendicionRepository;

    @Mock
    private LoteStockService loteStockService;

    @InjectMocks
    private ProductoService service;

    @SuppressWarnings("unchecked")
    private <T> Specification<T> anySpec() {
        return any(Specification.class);
    }

    @Test
    void listar_devuelveTodos() {
        when(repository.findAll(anySpec(), any(Sort.class))).thenReturn(List.of(new Producto()));
        List<ProductoResponse> result = service.listar(null, null, null, null);
        assertEquals(1, result.size());
    }

    @Test
    void listarPaginado_devuelvePagina() {
        Producto p = new Producto();
        p.setId(1L);
        p.setNombre("Jabon");
        p.setPrecioVenta(50.0);
        p.setStockActual(10.0);
        when(repository.findAll(anySpec(), any(Pageable.class))).thenReturn(
                new PageImpl<>(List.of(p), PageRequest.of(0, 50), 1));

        PaginatedResponse<ProductoResponse> result = service.listarPaginado(0, 50, null, null, "nombre", "asc");

        assertEquals(1, result.content().size());
        assertEquals("Jabon", result.content().get(0).nombre());
        assertEquals(1, result.totalElements());
        assertEquals(1, result.totalPages());
    }

    @Test
    void listar_conSortStockEnDeposito_mapeaAStockActual() {
        Producto p = new Producto();
        p.setId(1L);
        p.setNombre("Jabon");
        when(repository.findAll(anySpec(), any(Sort.class))).thenReturn(List.of(p));

        service.listar(null, null, "stockEnDeposito", "asc");

        verify(repository).findAll(anySpec(), argThat((Sort sort) ->
                sort.getOrderFor("stockActual") != null && sort.getOrderFor("stockEnDeposito") == null));
    }

    @Test
    void crear_conStockNull_asignaCero() {
        ProductoRequest request = new ProductoRequest("Crema", 100.0, null, null, null);
        Producto saved = new Producto();
        saved.setId(1L);
        saved.setNombre("Crema");
        saved.setPrecioVenta(100.0);
        saved.setStockActual(0.0);

        when(repository.save(any())).thenReturn(saved);

        ProductoResponse result = service.crear(request);
        assertEquals(0.0, result.stockEnDeposito());
        assertEquals(0.0, result.stockTotal());
        assertEquals("Crema", result.nombre());
    }

    @Test
    void crear_conStock_asignaStockInicial() {
        ProductoRequest request = new ProductoRequest("Jabon", 50.0, 25.0, 10.0, null);
        Producto saved = new Producto();
        saved.setId(2L);
        saved.setNombre("Jabon");
        saved.setPrecioVenta(50.0);
        saved.setStockActual(25.0);
        saved.setStockMinimo(10.0);

        when(repository.save(any())).thenReturn(saved);

        ProductoResponse result = service.crear(request);
        assertEquals(25.0, result.stockEnDeposito());
        assertEquals(25.0, result.stockTotal());
        assertEquals(10.0, result.stockMinimo());
    }

    @Test
    void obtener_cuandoNoExiste_lanzaExcepcion() {
        when(repository.findById(99L)).thenReturn(Optional.empty());
        assertThrows(RecursoNoEncontradoException.class, () -> service.obtener(99L));
    }

    @Test
    void actualizar_overrideStockDepositoPermitidoAunqueHayaConsignado() {
        Producto existente = new Producto();
        existente.setId(1L);
        existente.setNombre("Jabon");
        existente.setStockActual(7.0);

        Consignacion c = new Consignacion();
        c.setId(10L);
        LineaConsignacion lc = new LineaConsignacion();
        lc.setId(1L);
        lc.setConsignacion(c);
        lc.setCantidad(10.0);

        when(repository.findById(1L)).thenReturn(Optional.of(existente));
        when(repository.save(any())).thenReturn(existente);
        when(consignacionRepository.findLineasByProductoIdAndEstadoNot(1L, EstadoConsignacion.RENDIDO_TOTAL))
                .thenReturn(List.of(lc));
        when(rendicionRepository.findByConsignacionIdIn(anyList())).thenReturn(List.of());

        ProductoRequest request = new ProductoRequest("Jabon", 50.0, 0.0, 5.0, null);
        ProductoResponse result = service.actualizar(1L, request);

        assertEquals(0.0, existente.getStockActual());
        assertEquals(0.0, result.stockEnDeposito());
        assertEquals(10.0, result.stockConsignado());
        assertEquals(10.0, result.stockTotal());
        verify(loteStockService).consumir(existente, 7.0);
    }

    @Test
    void actualizar_overrideSubeStock_restauraLotes() {
        Producto existente = new Producto();
        existente.setId(1L);
        existente.setNombre("Jabon");
        existente.setStockActual(2.0);

        when(repository.findById(1L)).thenReturn(Optional.of(existente));
        when(repository.save(any())).thenReturn(existente);
        when(consignacionRepository.findLineasByProductoIdAndEstadoNot(1L, EstadoConsignacion.RENDIDO_TOTAL))
                .thenReturn(List.of());

        service.actualizar(1L, new ProductoRequest("Jabon", 50.0, 8.0, 5.0, null));

        assertEquals(8.0, existente.getStockActual());
        verify(loteStockService).restaurar(existente, 6.0);
    }

    @Test
    void calcularStockConsignado_ignoraLineaTotalmenteRendida() {
        Consignacion c = new Consignacion();
        c.setId(10L);
        LineaConsignacion lc1 = new LineaConsignacion();
        lc1.setId(1L);
        lc1.setConsignacion(c);
        lc1.setCantidad(10.0);
        LineaConsignacion lc2 = new LineaConsignacion();
        lc2.setId(2L);
        lc2.setConsignacion(c);
        lc2.setCantidad(10.0);

        Rendicion r = new Rendicion();
        r.setId(1L);
        LineaRendicion lr = new LineaRendicion();
        lr.setLineaConsignacion(lc1);
        lr.setCantidadVendida(10.0);
        lr.setCantidadDevuelta(0.0);
        r.getLineas().add(lr);

        when(consignacionRepository.findLineasByProductoIdAndEstadoNot(1L, EstadoConsignacion.RENDIDO_TOTAL))
                .thenReturn(List.of(lc1, lc2));
        when(rendicionRepository.findByConsignacionIdIn(anyList())).thenReturn(List.of(r));

        assertEquals(10.0, service.calcularStockConsignado(1L), 0.001);
    }

    @Test
    void eliminar_borraPorId() {
        service.eliminar(1L);
        verify(repository).deleteById(1L);
    }

    @Test
    void eliminar_cuandoEstaEnReceta_lanzaExcepcion() {
        when(recetaRepository.countByProductoId(1L)).thenReturn(1L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(repository, never()).deleteById(any());
    }

    @Test
    void eliminar_cuandoTieneLotes_lanzaExcepcion() {
        when(loteRepository.countByProductoId(1L)).thenReturn(2L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(repository, never()).deleteById(any());
    }

    @Test
    void eliminar_cuandoTieneVentas_lanzaExcepcion() {
        when(ventaRepository.countLineasByProductoId(1L)).thenReturn(3L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(repository, never()).deleteById(any());
    }

    @Test
    void eliminar_cuandoTieneConsignaciones_lanzaExcepcion() {
        when(consignacionRepository.countLineasByProductoId(1L)).thenReturn(4L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(repository, never()).deleteById(any());
    }
}
