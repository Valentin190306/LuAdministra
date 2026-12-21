package com.luadministra.integration;

import com.luadministra.compra.CompraRepository;
import com.luadministra.compra.CompraRequest;
import com.luadministra.compra.CompraResponse;
import com.luadministra.compra.CompraService;
import com.luadministra.consignacion.ConsignacionRequest;
import com.luadministra.consignacion.ConsignacionResponse;
import com.luadministra.consignacion.ConsignacionService;
import com.luadministra.consignacion.EstadoConsignacion;
import com.luadministra.consignacion.LineaConsignacionRequest;
import com.luadministra.consignacion.StockConsignadoResponse;
import com.luadministra.consignatario.ConsignatarioRequest;
import com.luadministra.consignatario.ConsignatarioResponse;
import com.luadministra.consignatario.ConsignatarioService;
import com.luadministra.exception.RecursoNoEncontradoException;
import com.luadministra.exception.SolicitudInvalidaException;
import com.luadministra.exception.StockInsuficienteException;
import com.luadministra.lote.LoteRequest;
import com.luadministra.lote.LoteResponse;
import com.luadministra.lote.LoteService;
import com.luadministra.materiaprima.MateriaPrimaRequest;
import com.luadministra.materiaprima.MateriaPrimaResponse;
import com.luadministra.materiaprima.MateriaPrimaService;
import com.luadministra.producto.ProductoRequest;
import com.luadministra.producto.ProductoResponse;
import com.luadministra.producto.ProductoService;
import com.luadministra.receta.RecetaDetalleRequest;
import com.luadministra.receta.RecetaRequest;
import com.luadministra.receta.RecetaService;
import com.luadministra.rendicion.LineaRendicionRequest;
import com.luadministra.rendicion.RendicionRequest;
import com.luadministra.rendicion.RendicionResponse;
import com.luadministra.rendicion.RendicionService;
import com.luadministra.venta.LineaVentaRequest;
import com.luadministra.venta.VentaRequest;
import com.luadministra.venta.VentaResponse;
import com.luadministra.venta.VentaService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
class StockDepositoIntegrationTest {

    private static final Path DB_PATH;

    static {
        try {
            DB_PATH = Files.createTempFile("luadministra-stock-it-", ".db");
            Files.deleteIfExists(DB_PATH);
        } catch (Exception e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + DB_PATH);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
    }

    @Autowired private ProductoService productoService;
    @Autowired private MateriaPrimaService materiaPrimaService;
    @Autowired private ConsignatarioService consignatarioService;
    @Autowired private ConsignacionService consignacionService;
    @Autowired private RendicionService rendicionService;
    @Autowired private VentaService ventaService;
    @Autowired private RecetaService recetaService;
    @Autowired private CompraService compraService;
    @Autowired private LoteService loteService;
    @Autowired private CompraRepository compraRepository;

    private ProductoResponse crearProducto(String nombre, double stock) {
        return productoService.crear(new ProductoRequest(nombre, 100.0, stock, 5.0, null));
    }

    private ConsignatarioResponse crearConsignatario(String nombre) {
        return consignatarioService.crear(new ConsignatarioRequest(nombre, null));
    }

    @Test
    void flujoDeposito_consignarRendirVenderYDevolver() {
        ProductoResponse producto = crearProducto("Producto flujo depósito", 10.0);
        ConsignatarioResponse consignatario = crearConsignatario("Consignataria flujo");

        ConsignacionResponse consignacion = consignacionService.crear(new ConsignacionRequest(
                consignatario.id(), LocalDate.now(),
                List.of(new LineaConsignacionRequest(producto.id(), 10.0))));
        long lineaId = consignacion.productos().get(0).id();

        ProductoResponse trasConsignar = productoService.obtener(producto.id());
        assertEquals(0.0, trasConsignar.stockEnDeposito(), 0.001);
        assertEquals(10.0, trasConsignar.stockConsignado(), 0.001);
        assertEquals(10.0, trasConsignar.stockTotal(), 0.001);

        // Una venta normal no puede consumir unidades consignadas (F02).
        assertThrows(StockInsuficienteException.class, () -> ventaService.crear(new VentaRequest(
                LocalDate.now(), List.of(new LineaVentaRequest(producto.id(), 1.0, null)))));

        RendicionResponse rendicion = rendicionService.crear(new RendicionRequest(
                consignacion.id(), List.of(new LineaRendicionRequest(lineaId, 6.0, 0.0)),
                600.0, LocalDate.now()));
        assertNotNull(rendicion.id());

        ProductoResponse trasRendir = productoService.obtener(producto.id());
        assertEquals(0.0, trasRendir.stockEnDeposito(), 0.001);
        assertEquals(4.0, trasRendir.stockConsignado(), 0.001);
        assertEquals(4.0, trasRendir.stockTotal(), 0.001);
        assertEquals(EstadoConsignacion.RENDIDO_PARCIAL,
                consignacionService.obtener(consignacion.id()).estado());

        // La rendición posterior sigue siendo posible, pero no puede superar el pendiente real.
        assertThrows(SolicitudInvalidaException.class, () -> rendicionService.crear(new RendicionRequest(
                consignacion.id(),
                List.of(new LineaRendicionRequest(lineaId, 3.0, 0.0),
                        new LineaRendicionRequest(lineaId, 2.0, 0.0)),
                0.0, LocalDate.now())));

        rendicionService.crear(new RendicionRequest(
                consignacion.id(), List.of(new LineaRendicionRequest(lineaId, 0.0, 4.0)),
                0.0, LocalDate.now()));

        ProductoResponse trasDevolver = productoService.obtener(producto.id());
        assertEquals(4.0, trasDevolver.stockEnDeposito(), 0.001);
        assertEquals(0.0, trasDevolver.stockConsignado(), 0.001);
        assertEquals(4.0, trasDevolver.stockTotal(), 0.001);
        assertEquals(EstadoConsignacion.RENDIDO_TOTAL,
                consignacionService.obtener(consignacion.id()).estado());

        VentaResponse venta = ventaService.crear(new VentaRequest(
                LocalDate.now(), List.of(new LineaVentaRequest(producto.id(), 1.0, null))));
        assertFalse(venta.deRendicion());
        assertEquals(3.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);
    }

    @Test
    void segundaConsignacion_usaDepositoYPendienteRealNoCantidadOriginal() {
        ProductoResponse producto = crearProducto("Producto pendiente real", 10.0);
        ConsignatarioResponse consignatario = crearConsignatario("Consignataria pendiente");

        ConsignacionResponse primera = consignacionService.crear(new ConsignacionRequest(
                consignatario.id(), LocalDate.now(),
                List.of(new LineaConsignacionRequest(producto.id(), 10.0))));
        long lineaId = primera.productos().get(0).id();

        rendicionService.crear(new RendicionRequest(
                primera.id(), List.of(new LineaRendicionRequest(lineaId, 6.0, 0.0)),
                600.0, LocalDate.now()));

        // Override manual: fija unidades en depósito independientemente de lo consignado.
        ProductoResponse override = productoService.actualizar(producto.id(),
                new ProductoRequest("Producto pendiente real", 100.0, 5.0, 5.0, null));
        assertEquals(5.0, override.stockEnDeposito(), 0.001);
        assertEquals(4.0, override.stockConsignado(), 0.001);
        assertEquals(9.0, override.stockTotal(), 0.001);

        consignacionService.crear(new ConsignacionRequest(
                consignatario.id(), LocalDate.now(),
                List.of(new LineaConsignacionRequest(producto.id(), 5.0))));

        ProductoResponse finalProducto = productoService.obtener(producto.id());
        assertEquals(0.0, finalProducto.stockEnDeposito(), 0.001);
        assertEquals(9.0, finalProducto.stockConsignado(), 0.001);
        assertEquals(9.0, finalProducto.stockTotal(), 0.001);

        List<StockConsignadoResponse> stock = consignacionService.stockConsignado(consignatario.id());
        assertEquals(1, stock.size());
        assertEquals(15.0, stock.get(0).cantidadConsignada(), 0.001);
        assertEquals(6.0, stock.get(0).cantidadVendida(), 0.001);
        assertEquals(9.0, stock.get(0).cantidadPendiente(), 0.001);
    }

    @Test
    void eliminarConsignacionPendiente_restauraSoloPendienteReal() {
        ProductoResponse producto = crearProducto("Producto eliminar consignacion", 10.0);
        ConsignatarioResponse consignatario = crearConsignatario("Consignataria eliminar");
        ConsignacionResponse consignacion = consignacionService.crear(new ConsignacionRequest(
                consignatario.id(), LocalDate.now(),
                List.of(new LineaConsignacionRequest(producto.id(), 4.0))));

        assertEquals(6.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);
        assertEquals(4.0, productoService.obtener(producto.id()).stockConsignado(), 0.001);

        consignacionService.eliminar(consignacion.id());

        ProductoResponse finalProducto = productoService.obtener(producto.id());
        assertEquals(10.0, finalProducto.stockEnDeposito(), 0.001);
        assertEquals(0.0, finalProducto.stockConsignado(), 0.001);
    }

    @Test
    void lote_conInsumosYCompraFIFO_seBorraYRestauraMPYCompra() {
        MateriaPrimaResponse mp = materiaPrimaService.crear(
                new MateriaPrimaRequest("MP lote FIFO", "ml", 10.0, null, null));
        CompraResponse compra = compraService.crear(new CompraRequest(
                mp.id(), LocalDate.of(2026, 1, 1), 5.0, 100.0, null, null, null));
        ProductoResponse producto = crearProducto("Producto lote FIFO", 0.0);
        recetaService.guardar(new RecetaRequest(producto.id(),
                List.of(new RecetaDetalleRequest(mp.id(), 2.0)), null));

        LoteResponse lote = loteService.crear(new LoteRequest(
                producto.id(), LocalDate.of(2026, 2, 1), 5.0, 30));

        assertEquals(5.0, lote.cantidadRestante(), 0.001);
        assertEquals(5.0, materiaPrimaService.obtener(mp.id()).stockActual(), 0.001);
        assertEquals(5.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);
        assertEquals(0.0, compraRepository.findById(compra.id()).orElseThrow().getCantidadRestante(), 0.001);

        loteService.eliminar(lote.id());

        assertTrue(loteService.listarLotesPorProducto(producto.id()).isEmpty());
        assertEquals(0.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);
        assertEquals(15.0, materiaPrimaService.obtener(mp.id()).stockActual(), 0.001);
        assertEquals(5.0, compraRepository.findById(compra.id()).orElseThrow().getCantidadRestante(), 0.001);

        compraService.eliminar(compra.id());

        assertEquals(10.0, materiaPrimaService.obtener(mp.id()).stockActual(), 0.001);
        assertTrue(compraRepository.findById(compra.id()).isEmpty());
    }

    @Test
    void lote_conDosLotesYUnidadesConsignadas_bloqueaBorradoYDescuentaSoloSuRemanente() {
        MateriaPrimaResponse mp = materiaPrimaService.crear(
                new MateriaPrimaRequest("MP dos lotes", "ml", 20.0, null, null));
        ProductoResponse producto = crearProducto("Producto dos lotes", 0.0);
        recetaService.guardar(new RecetaRequest(producto.id(),
                List.of(new RecetaDetalleRequest(mp.id(), 1.0)), null));
        ConsignatarioResponse consignatario = crearConsignatario("Consignataria lotes");

        LoteResponse lote1 = loteService.crear(new LoteRequest(
                producto.id(), LocalDate.of(2026, 1, 1), 2.0, 90));
        LoteResponse lote2 = loteService.crear(new LoteRequest(
                producto.id(), LocalDate.of(2026, 2, 1), 3.0, 90));

        assertEquals(5.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);

        // Borrar el lote más nuevo descuenta solo sus 3 unidades, no todo el stock del producto.
        loteService.eliminar(lote2.id());

        assertEquals(2.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);
        assertTrue(loteService.listarLotesPorProducto(producto.id()).stream()
                .anyMatch(l -> l.id().equals(lote1.id())));
        assertEquals(18.0, materiaPrimaService.obtener(mp.id()).stockActual(), 0.001);

        // Consignar consume FIFO del lote1; ya no se puede borrar aunque haya stock de otro lote.
        consignacionService.crear(new ConsignacionRequest(
                consignatario.id(), LocalDate.now(),
                List.of(new LineaConsignacionRequest(producto.id(), 1.0))));
        assertEquals(1.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);
        assertEquals(1.0, loteService.obtener(lote1.id()).cantidadRestante(), 0.001);

        assertThrows(SolicitudInvalidaException.class, () -> loteService.eliminar(lote1.id()));
        assertEquals(1.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);
    }

    @Test
    void compras_borradoSoloSiNoFueConsumidaYDescuentaSoloSuCantidad() {
        MateriaPrimaResponse mp = materiaPrimaService.crear(
                new MateriaPrimaRequest("MP compras", "g", 0.0, null, null));
        CompraResponse compraA = compraService.crear(new CompraRequest(
                mp.id(), LocalDate.of(2026, 1, 1), 5.0, 100.0, null, null, null));
        CompraResponse compraB = compraService.crear(new CompraRequest(
                mp.id(), LocalDate.of(2026, 2, 1), 5.0, 120.0, null, null, null));

        assertEquals(10.0, materiaPrimaService.obtener(mp.id()).stockActual(), 0.001);

        compraService.eliminar(compraA.id());

        assertEquals(5.0, materiaPrimaService.obtener(mp.id()).stockActual(), 0.001);

        ProductoResponse producto = crearProducto("Producto consumo compra", 0.0);
        recetaService.guardar(new RecetaRequest(producto.id(),
                List.of(new RecetaDetalleRequest(mp.id(), 1.0)), null));

        loteService.crear(new LoteRequest(producto.id(), LocalDate.of(2026, 3, 1), 2.0, null));

        assertEquals(3.0, compraRepository.findById(compraB.id()).orElseThrow().getCantidadRestante(), 0.001);
        assertThrows(SolicitudInvalidaException.class, () -> compraService.eliminar(compraB.id()));
        assertEquals(3.0, materiaPrimaService.obtener(mp.id()).stockActual(), 0.001);
    }

    @Test
    void eliminarMateriaPrimaConsumidaEnLote_bloqueaAunqueSeQuiteDeLaReceta() {
        MateriaPrimaResponse consumida = materiaPrimaService.crear(
                new MateriaPrimaRequest("MP consumida en lote", "g", 10.0, null, null));
        MateriaPrimaResponse reemplazo = materiaPrimaService.crear(
                new MateriaPrimaRequest("MP reemplazo", "g", 10.0, null, null));
        ProductoResponse producto = crearProducto("Producto MP consumida", 0.0);
        recetaService.guardar(new RecetaRequest(producto.id(),
                List.of(new RecetaDetalleRequest(consumida.id(), 1.0)), null));

        LoteResponse lote = loteService.crear(new LoteRequest(
                producto.id(), LocalDate.of(2026, 1, 1), 5.0, null));

        // La receta deja de usar la MP, pero el lote historico sigue referenciandola.
        recetaService.guardar(new RecetaRequest(producto.id(),
                List.of(new RecetaDetalleRequest(reemplazo.id(), 1.0)), null));

        assertThrows(SolicitudInvalidaException.class, () -> materiaPrimaService.eliminar(consumida.id()));
        assertEquals(5.0, materiaPrimaService.obtener(consumida.id()).stockActual(), 0.001);

        // Al borrar el lote se eliminan sus insumos y la MP vuelve a poder eliminarse.
        loteService.eliminar(lote.id());
        materiaPrimaService.eliminar(consumida.id());
        assertThrows(RecursoNoEncontradoException.class, () -> materiaPrimaService.obtener(consumida.id()));
    }

    @Test
    void stockInicialMasLote_ventaConsumePrimeroLoNoRespaldado() {
        MateriaPrimaResponse mp = materiaPrimaService.crear(
                new MateriaPrimaRequest("MP stock inicial", "g", 10.0, null, null));
        ProductoResponse producto = crearProducto("Producto stock inicial", 10.0);
        recetaService.guardar(new RecetaRequest(producto.id(),
                List.of(new RecetaDetalleRequest(mp.id(), 1.0)), null));

        LoteResponse lote = loteService.crear(new LoteRequest(
                producto.id(), LocalDate.of(2026, 1, 1), 5.0, null));
        assertEquals(15.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);

        ventaService.crear(new VentaRequest(LocalDate.of(2026, 2, 1),
                List.of(new LineaVentaRequest(producto.id(), 3.0, null))));

        // La venta sale del stock inicial (no respaldado), por lo que el lote conserva sus 5 u.
        assertEquals(5.0, loteService.obtener(lote.id()).cantidadRestante(), 0.001);
        loteService.eliminar(lote.id());
        assertEquals(7.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);
        assertEquals(10.0, materiaPrimaService.obtener(mp.id()).stockActual(), 0.001);
    }

    @Test
    void overrideStockProducto_reconciliaLotesEnAmbosSentidos() {
        MateriaPrimaResponse mp = materiaPrimaService.crear(
                new MateriaPrimaRequest("MP override lotes", "g", 20.0, null, null));
        ProductoResponse producto = crearProducto("Producto override lotes", 0.0);
        recetaService.guardar(new RecetaRequest(producto.id(),
                List.of(new RecetaDetalleRequest(mp.id(), 1.0)), null));
        LoteResponse lote1 = loteService.crear(new LoteRequest(
                producto.id(), LocalDate.of(2026, 1, 1), 10.0, null));
        LoteResponse lote2 = loteService.crear(new LoteRequest(
                producto.id(), LocalDate.of(2026, 2, 1), 10.0, null));

        productoService.actualizar(producto.id(),
                new ProductoRequest("Producto override lotes", 100.0, 15.0, 5.0, null));
        assertEquals(5.0, loteService.obtener(lote1.id()).cantidadRestante(), 0.001);
        assertEquals(10.0, loteService.obtener(lote2.id()).cantidadRestante(), 0.001);

        productoService.actualizar(producto.id(),
                new ProductoRequest("Producto override lotes", 100.0, 25.0, 5.0, null));
        assertEquals(10.0, loteService.obtener(lote1.id()).cantidadRestante(), 0.001);
        assertEquals(10.0, loteService.obtener(lote2.id()).cantidadRestante(), 0.001);

        loteService.eliminar(lote2.id());
        loteService.eliminar(lote1.id());
        assertEquals(5.0, productoService.obtener(producto.id()).stockEnDeposito(), 0.001);
    }

    @Test
    void overrideStockMateriaPrima_reconciliaComprasEnAmbosSentidos() {
        MateriaPrimaResponse mp = materiaPrimaService.crear(
                new MateriaPrimaRequest("MP override compras", "g", 0.0, null, null));
        CompraResponse compra = compraService.crear(new CompraRequest(
                mp.id(), LocalDate.of(2026, 1, 1), 10.0, 100.0, null, null, null));

        materiaPrimaService.actualizar(mp.id(),
                new MateriaPrimaRequest("MP override compras", "g", 6.0, null, null));
        assertEquals(6.0, compraRepository.findById(compra.id()).orElseThrow().getCantidadRestante(), 0.001);
        assertThrows(SolicitudInvalidaException.class, () -> compraService.eliminar(compra.id()));

        materiaPrimaService.actualizar(mp.id(),
                new MateriaPrimaRequest("MP override compras", "g", 12.0, null, null));
        assertEquals(10.0, compraRepository.findById(compra.id()).orElseThrow().getCantidadRestante(), 0.001);
        compraService.eliminar(compra.id());
        assertEquals(2.0, materiaPrimaService.obtener(mp.id()).stockActual(), 0.001);
    }
}
