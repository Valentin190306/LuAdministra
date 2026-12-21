package com.luadministra.receta;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record RecetaDetalleRequest(
        @NotNull Long materiaPrimaId,
        @NotNull @Positive Double cantidad
) {}
