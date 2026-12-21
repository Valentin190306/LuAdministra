package com.luadministra.consignacion;

import com.luadministra.consignatario.Consignatario;
import com.luadministra.consignatario.ConsignatarioRepository;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.exception.StockInsuficienteException;
import com.luadministra.lote.LoteStockService;
import com.luadministra.producto.Producto;
import com.luadministra.producto.ProductoRepository;
import com.luadministra.rendicion.LineaRendicion;
import com.luadministra.rendicion.Rendicion;
import com.luadministra.rendicion.RendicionRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ConsignacionServiceTest {

    @Mock
    private ConsignacionRepository repository;

    @Mock
    private ConsignatarioRepository consignatarioRepository;

    @Mock
    private ProductoRepository productoRepository;

    @Mock
    private RendicionRepository rendicionRepository;

    @Mock
    private LoteStockService loteStockService;

    @InjectMocks
    private ConsignacionService service;

    @Test
    void eliminar_sinRendiciones_elimina() {
        Consignacion consignacion = new Consignacion();
        consignacion.setId(1L);
        when(repository.findById(1L)).thenReturn(Optional.of(consignacion));
        when(rendicionRepository.countByConsignacionId(1L)).thenReturn(0L);

        service.eliminar(1L);

        verify(repository).delete(consignacion);
    }

    @Test
    void eliminar_pendienteConLineas_restauraStockYPendienteEnLotes() {
        Producto pt = producto(1L, "Jabon", 2.0);
        Consignacion consignacion = new Consignacion();
        consignacion.setId(1L);
        consignacion.setEstado(EstadoConsignacion.PENDIENTE);
        LineaConsignacion lc = new LineaConsignacion();
        lc.setId(10L);
        lc.setConsignacion(consignacion);
        lc.setProducto(pt);
        lc.setCantidad(8.0);
        consignacion.getLineas().add(lc);

        when(repository.findById(1L)).thenReturn(Optional.of(consignacion));
        when(rendicionRepository.countByConsignacionId(1L)).thenReturn(0L);

        service.eliminar(1L);

        assertEquals(10.0, pt.getStockActual(), 0.001);
        verify(productoRepository).save(pt);
        verify(loteStockService).restaurar(pt, 8.0);
        verify(repository).delete(consignacion);
    }

    @Test
    void eliminar_conRendiciones_lanzaExcepcion() {
        Consignacion consignacion = new Consignacion();
        consignacion.setId(1L);
        when(repository.findById(1L)).thenReturn(Optional.of(consignacion));
        when(rendicionRepository.countByConsignacionId(1L)).thenReturn(2L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(repository, never()).delete(any());
    }

    @Test
    void eliminar_cuandoEstadoNoEsPendiente_lanzaExcepcion() {
        Consignacion consignacion = new Consignacion();
        consignacion.setId(1L);
        consignacion.setEstado(EstadoConsignacion.RENDIDO_PARCIAL);
        when(repository.findById(1L)).thenReturn(Optional.of(consignacion));
        when(rendicionRepository.countByConsignacionId(1L)).thenReturn(0L);

        assertThrows(SolicitudInvalidaException.class, () -> service.eliminar(1L));
        verify(productoRepository, never()).save(any());
        verify(repository, never()).delete(any());
    }

    @Test
    void eliminar_cuandoNoExiste_lanzaExcepcion() {
        when(repository.findById(99L)).thenReturn(Optional.empty());
        assertThrows(RecursoNoEncontradoException.class, () -> service.eliminar(99L));
    }

    private Producto producto(Long id, String nombre, double stock) {
        Producto p = new Producto();
        p.setId(id);
        p.setNombre(nombre);
        p.setStockActual(stock);
        p.setPrecioVenta(100.0);
        return p;
    }

    private ConsignacionRequest request(Long consignatarioId, LineaConsignacionRequest... lineas) {
        return new ConsignacionRequest(consignatarioId, LocalDate.now(), List.of(lineas));
    }

    private void mockConsignatario() {
        Consignatario c = new Consignatario();
        c.setId(1L);
        c.setNombre("Consignataria");
        when(consignatarioRepository.findById(1L)).thenReturn(Optional.of(c));
    }

    @Test
    void crear_cuandoStockSuficiente_descuentaDepositoYCrea() {
        mockConsignatario();
        Producto pt = producto(1L, "Jabon", 10.0);
        when(productoRepository.findById(1L)).thenReturn(Optional.of(pt));
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        ConsignacionResponse result = service.crear(request(1L, new LineaConsignacionRequest(1L, 4.0)));

        assertEquals(1, result.productos().size());
        assertEquals(4.0, result.productos().get(0).cantidad());
        assertEquals(6.0, pt.getStockActual(), 0.001);
        verify(productoRepository).save(pt);
        verify(loteStockService).consumir(pt, 4.0);
        verify(repository).save(any());
    }

    @Test
    void crear_cuandoStockInsuficiente_lanzaExcepcion() {
        mockConsignatario();
        when(productoRepository.findById(1L)).thenReturn(Optional.of(producto(1L, "Jabon", 4.0)));

        assertThrows(StockInsuficienteException.class,
                () -> service.crear(request(1L, new LineaConsignacionRequest(1L, 5.0))));
        verify(repository, never()).save(any());
        verify(loteStockService, never()).consumir(any(), anyDouble());
    }

    @Test
    void crear_repiteProducto_sumaValidaContraDeposito() {
        mockConsignatario();
        Producto pt = producto(1L, "Jabon", 5.0);
        when(productoRepository.findById(1L)).thenReturn(Optional.of(pt));

        assertThrows(StockInsuficienteException.class, () -> service.crear(request(1L,
                new LineaConsignacionRequest(1L, 3.0),
                new LineaConsignacionRequest(1L, 3.0))));
        verify(productoRepository, never()).save(any());
        verify(repository, never()).save(any());
    }

    @Test
    void crear_repiteProducto_cuandoTotalAlcanza_descuentaUnaSolaVez() {
        mockConsignatario();
        Producto pt = producto(1L, "Jabon", 5.0);
        when(productoRepository.findById(1L)).thenReturn(Optional.of(pt));
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        service.crear(request(1L,
                new LineaConsignacionRequest(1L, 2.0),
                new LineaConsignacionRequest(1L, 3.0)));

        assertEquals(0.0, pt.getStockActual(), 0.001);
        verify(loteStockService).consumir(pt, 5.0);
    }

    @Test
    void crear_cuandoCantidadCero_lanzaExcepcion() {
        mockConsignatario();

        assertThrows(SolicitudInvalidaException.class,
                () -> service.crear(request(1L, new LineaConsignacionRequest(1L, 0.0))));
        verify(repository, never()).save(any());
    }

    @Test
    void stockConsignado_usaPendienteRealPorLinea() {
        Producto a = producto(1L, "Producto A", 0.0);
        Producto b = producto(2L, "Producto B", 0.0);

        Consignacion c = new Consignacion();
        c.setId(1L);
        LineaConsignacion lcA = new LineaConsignacion();
        lcA.setId(11L);
        lcA.setConsignacion(c);
        lcA.setProducto(a);
        lcA.setCantidad(10.0);
        LineaConsignacion lcB = new LineaConsignacion();
        lcB.setId(12L);
        lcB.setConsignacion(c);
        lcB.setProducto(b);
        lcB.setCantidad(5.0);
        c.getLineas().add(lcA);
        c.getLineas().add(lcB);

        Rendicion r = new Rendicion();
        r.setId(1L);
        LineaRendicion lr = new LineaRendicion();
        lr.setLineaConsignacion(lcA);
        lr.setCantidadVendida(7.0);
        lr.setCantidadDevuelta(2.0);
        r.getLineas().add(lr);

        when(consignatarioRepository.existsById(1L)).thenReturn(true);
        when(repository.findActivosByConsignatarioId(1L)).thenReturn(List.of(c));
        when(rendicionRepository.findByConsignacionIdIn(List.of(1L))).thenReturn(List.of(r));

        List<StockConsignadoResponse> result = service.stockConsignado(1L);

        assertEquals(2, result.size());
        StockConsignadoResponse ra = result.stream().filter(x -> x.productoId().equals(1L)).findFirst().orElseThrow();
        assertEquals(10.0, ra.cantidadConsignada());
        assertEquals(7.0, ra.cantidadVendida());
        assertEquals(2.0, ra.cantidadDevuelta());
        assertEquals(9.0, ra.cantidadRendida());
        assertEquals(1.0, ra.cantidadPendiente());
        StockConsignadoResponse rb = result.stream().filter(x -> x.productoId().equals(2L)).findFirst().orElseThrow();
        assertEquals(5.0, rb.cantidadPendiente());
    }
}
