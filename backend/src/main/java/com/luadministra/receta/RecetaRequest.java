package com.luadministra.receta;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import org.eclipse.jdt.annotation.Nullable;
import java.util.List;

public record RecetaRequest(
        @NotNull Long productoId,
        @NotEmpty @NotNull List<@NotNull @Valid RecetaDetalleRequest> detalles,
        @Nullable String notas
) {}
