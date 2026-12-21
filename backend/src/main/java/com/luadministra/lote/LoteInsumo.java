package com.luadministra.lote;

import com.luadministra.compra.Compra;
import com.luadministra.materiaprima.MateriaPrima;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import org.eclipse.jdt.annotation.Nullable;

/**
 * Snapshot de una materia prima consumida al fabricar un lote, indicando
 * tambien de que compra se consumio (si aplica) para poder revertir el consumo
 * al eliminar el lote.
 */
@Entity
@Table(name = "lote_insumo")
public class LoteInsumo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "lote_id", nullable = false)
    private Lote lote;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "materia_prima_id", nullable = false)
    private MateriaPrima materiaPrima;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "compra_id")
    private @Nullable Compra compra;

    @NotNull
    @Column(nullable = false)
    private Double cantidad;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Lote getLote() { return lote; }
    public void setLote(Lote lote) { this.lote = lote; }

    public MateriaPrima getMateriaPrima() { return materiaPrima; }
    public void setMateriaPrima(MateriaPrima materiaPrima) { this.materiaPrima = materiaPrima; }

    public @Nullable Compra getCompra() { return compra; }
    public void setCompra(@Nullable Compra compra) { this.compra = compra; }

    public Double getCantidad() { return cantidad; }
    public void setCantidad(Double cantidad) { this.cantidad = cantidad; }
}
