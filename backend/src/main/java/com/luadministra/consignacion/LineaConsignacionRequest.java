package com.luadministra.consignacion;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record LineaConsignacionRequest(
        @NotNull Long productoId,
        @NotNull @Positive Double cantidad
) {}
