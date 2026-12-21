package com.luadministra.lote;

import com.luadministra.producto.Producto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LoteStockServiceTest {

    @Mock
    private LoteRepository loteRepository;

    @InjectMocks
    private LoteStockService service;

    private Producto producto(Long id, double stock) {
        Producto p = new Producto();
        p.setId(id);
        p.setStockActual(stock);
        return p;
    }

    private Lote lote(Long id, double fabricada, double restante) {
        Lote l = new Lote();
        l.setId(id);
        l.setCantidadFabricada(fabricada);
        l.setCantidadRestante(restante);
        return l;
    }

    @Test
    void consumir_conStockNoRespaldado_noTocaLotes() {
        Producto p = producto(1L, 12.0);
        Lote lote = lote(10L, 5.0, 5.0);
        when(loteRepository.findByProductoIdOrderByFechaAscIdAsc(1L)).thenReturn(List.of(lote));

        // 15 unidades antes de vender 3: 10 no respaldadas por lotes + 5 del lote.
        service.consumir(p, 3.0);

        assertEquals(5.0, lote.getCantidadRestante(), 0.001);
        verify(loteRepository, never()).saveAll(anyList());
    }

    @Test
    void consumir_cuandoExcedeLoNoRespaldado_consumeSoloElExcedente() {
        Producto p = producto(1L, 3.0);
        Lote lote = lote(10L, 5.0, 5.0);
        when(loteRepository.findByProductoIdOrderByFechaAscIdAsc(1L)).thenReturn(List.of(lote));

        // 15 unidades antes de vender 12: 10 no respaldadas + 2 del lote.
        service.consumir(p, 12.0);

        assertEquals(3.0, lote.getCantidadRestante(), 0.001);
        verify(loteRepository).saveAll(List.of(lote));
    }

    @Test
    void consumir_sinStockNoRespaldado_consumeLotesFIFO() {
        Producto p = producto(1L, 7.0);
        Lote primero = lote(10L, 5.0, 5.0);
        Lote segundo = lote(11L, 5.0, 5.0);
        when(loteRepository.findByProductoIdOrderByFechaAscIdAsc(1L)).thenReturn(List.of(primero, segundo));

        service.consumir(p, 3.0);

        assertEquals(2.0, primero.getCantidadRestante(), 0.001);
        assertEquals(5.0, segundo.getCantidadRestante(), 0.001);
    }

    @Test
    void restaurar_restauraEnOrdenInversoHastaCapacidad() {
        Producto p = producto(1L, 3.0);
        Lote primero = lote(10L, 5.0, 0.0);
        Lote segundo = lote(11L, 5.0, 5.0);
        when(loteRepository.findByProductoIdOrderByFechaAscIdAsc(1L)).thenReturn(List.of(primero, segundo));

        service.restaurar(p, 2.0);

        assertEquals(2.0, primero.getCantidadRestante(), 0.001);
        assertEquals(5.0, segundo.getCantidadRestante(), 0.001);
    }
}
