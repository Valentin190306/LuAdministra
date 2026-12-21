package com.luadministra.lote;

import com.luadministra.producto.Producto;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import org.eclipse.jdt.annotation.Nullable;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "lote")
public class Lote {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Version
    private Long version;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "producto_id", nullable = false)
    private Producto producto;

    @NotNull
    @Column(nullable = false)
    private LocalDate fecha;

    @NotNull
    @Column(name = "cantidad_fabricada", nullable = false)
    private Double cantidadFabricada;

    /** Unidades de este lote que siguen fisicamente en deposito. */
    @Column(name = "cantidad_restante")
    private @Nullable Double cantidadRestante;

    @Column(name = "dias_vigencia")
    private @Nullable Integer diasVigencia;

    @OneToMany(mappedBy = "lote", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<LoteInsumo> insumos = new ArrayList<>();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Producto getProducto() { return producto; }
    public void setProducto(Producto producto) { this.producto = producto; }

    public LocalDate getFecha() { return fecha; }
    public void setFecha(LocalDate fecha) { this.fecha = fecha; }

    public Double getCantidadFabricada() { return cantidadFabricada; }
    public void setCantidadFabricada(Double cantidadFabricada) { this.cantidadFabricada = cantidadFabricada; }

    public Double getCantidadRestante() {
        return cantidadRestante != null ? cantidadRestante : cantidadFabricada;
    }
    public void setCantidadRestante(@Nullable Double cantidadRestante) { this.cantidadRestante = cantidadRestante; }

    public @Nullable Integer getDiasVigencia() { return diasVigencia; }
    public void setDiasVigencia(@Nullable Integer diasVigencia) { this.diasVigencia = diasVigencia; }

    public List<LoteInsumo> getInsumos() { return insumos; }
    public void setInsumos(List<LoteInsumo> insumos) { this.insumos = insumos; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Lote other)) return false;
        return id != null && id.equals(other.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
