package com.luadministra.integration;

import com.luadministra.compra.Compra;
import com.luadministra.consignacion.Consignacion;
import com.luadministra.lote.Lote;
import com.luadministra.materiaprima.MateriaPrima;
import com.luadministra.producto.Producto;
import com.luadministra.producto.ProductoRequest;
import com.luadministra.producto.ProductoResponse;
import com.luadministra.producto.ProductoRepository;
import com.luadministra.producto.ProductoService;
import jakarta.persistence.Version;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.lang.reflect.Field;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
class OptimisticLockingIntegrationTest {

    private static final Path DB_PATH;

    static {
        try {
            DB_PATH = Files.createTempFile("luadministra-lock-it-", ".db");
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
    @Autowired private ProductoRepository productoRepository;

    @Test
    void entidadesDeStock_tienenVersionParaEvitarLostUpdates() {
        for (Class<?> tipo : List.of(Producto.class, MateriaPrima.class, Lote.class, Compra.class, Consignacion.class)) {
            boolean tieneVersion = false;
            for (Field field : tipo.getDeclaredFields()) {
                if (field.isAnnotationPresent(Version.class)) {
                    tieneVersion = true;
                    break;
                }
            }
            assertTrue(tieneVersion, tipo.getSimpleName() + " debe tener @Version");
        }
    }

    @Test
    void guardarEntidadConVersionObsoleta_lanzaConflictoOptimista() {
        ProductoResponse creado = productoService.crear(
                new ProductoRequest("Producto lock optimista", 100.0, 10.0, 5.0, null));

        Producto obsoleto = productoRepository.findById(creado.id()).orElseThrow();
        assertEquals(10.0, obsoleto.getStockActual(), 0.001);

        productoService.actualizar(creado.id(),
                new ProductoRequest("Producto lock optimista", 100.0, 5.0, 5.0, null));

        // Simula otra transacción que había leído stock 10 (versión anterior) y guarda tarde.
        obsoleto.setStockActual(7.0);
        assertThrows(OptimisticLockingFailureException.class,
                () -> productoRepository.saveAndFlush(obsoleto));

        assertEquals(5.0, productoService.obtener(creado.id()).stockEnDeposito(), 0.001);
    }
}
