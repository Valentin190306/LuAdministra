package com.luadministra.compra;

import com.luadministra.materiaprima.MateriaPrima;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import org.eclipse.jdt.annotation.Nullable;
import java.time.LocalDate;

@Entity
@Table(name = "compra")
public class Compra {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Version
    private Long version;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY)
    private MateriaPrima materiaPrima;

    @NotNull
    @Column(nullable = false)
    private LocalDate fecha;

    @NotNull
    @Column(nullable = false)
    private Double cantidad;

    /** Unidades de esta compra que aun no fueron consumidas en produccion. */
    @Column(name = "cantidad_restante")
    private @Nullable Double cantidadRestante;

    @NotNull
    @Column(nullable = false)
    private Double precio;

    private @Nullable String lugar;
    private @Nullable String url;
    @Column(name = "precio_ml_referencia")
    private @Nullable Double precioMLReferencia;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public MateriaPrima getMateriaPrima() { return materiaPrima; }
    public void setMateriaPrima(MateriaPrima materiaPrima) { this.materiaPrima = materiaPrima; }

    public LocalDate getFecha() { return fecha; }
    public void setFecha(LocalDate fecha) { this.fecha = fecha; }

    public Double getCantidad() { return cantidad; }
    public void setCantidad(Double cantidad) { this.cantidad = cantidad; }

    public Double getCantidadRestante() {
        return cantidadRestante != null ? cantidadRestante : cantidad;
    }
    public void setCantidadRestante(@Nullable Double cantidadRestante) { this.cantidadRestante = cantidadRestante; }

    public Double getPrecio() { return precio; }
    public void setPrecio(Double precio) { this.precio = precio; }

    public @Nullable String getLugar() { return lugar; }
    public void setLugar(@Nullable String lugar) { this.lugar = lugar; }

    public @Nullable String getUrl() { return url; }
    public void setUrl(@Nullable String url) { this.url = url; }

    public @Nullable Double getPrecioMLReferencia() { return precioMLReferencia; }
    public void setPrecioMLReferencia(@Nullable Double precioMLReferencia) { this.precioMLReferencia = precioMLReferencia; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Compra other)) return false;
        return id != null && id.equals(other.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
