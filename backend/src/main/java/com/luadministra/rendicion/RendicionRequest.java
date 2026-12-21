package com.luadministra.rendicion;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import java.time.LocalDate;
import java.util.List;

public record RendicionRequest(
        @NotNull Long consignacionId,
        @NotEmpty @NotNull List<@NotNull @Valid LineaRendicionRequest> productos,
        @NotNull @PositiveOrZero Double montoEntregado,
        @NotNull LocalDate fecha
) {}
