package com.luadministra.lote;

import com.luadministra.exception.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(LoteController.class)
@Import(GlobalExceptionHandler.class)
class LoteControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private LoteService service;

    @Test
    void crear_conDiasVigenciaNoPositivo_retorna400() throws Exception {
        mockMvc.perform(post("/api/lotes")
                        .contentType("application/json")
                        .content("""
                                {"productoId":1,"fecha":"2025-01-15","cantidadFabricada":10,"diasVigencia":0}
                                """))
                .andExpect(status().isBadRequest());
    }
}
