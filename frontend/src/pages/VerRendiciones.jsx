import Modal from '../components/ui/Modal';
import Loading from '../components/ui/Loading';
import { useRendicionesConsignacion } from '../hooks/useRendiciones';
import styles from './Consignaciones.module.css';

export default function VerRendiciones({ consignacion, onClose }) {
  const { data, isLoading, isError, error } = useRendicionesConsignacion(consignacion?.id);
  const loading = !!consignacion && isLoading;

  return (
    <Modal isOpen={!!consignacion} onClose={onClose} title={`Rendiciones de la consignación #${consignacion?.id}`}>
      {loading ? <Loading /> : isError ? (
        <p className={styles.inlineError}>No se pudieron cargar las rendiciones: {error.message}</p>
      ) : (
        data && data.length > 0 ? (
          <div className={styles.rendicionesList}>
            {data.map((r) => (
              <div key={r.id} className={styles.rendicionItem}>
                <div className={styles.rendicionHeader}>
                  <span className={styles.rendicionFecha}>{r.fecha}</span>
                  <span>Monto: <strong>${r.montoEntregado.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</strong></span>
                </div>
                <div className={styles.rendicionDetalles}>
                  {r.productos.map((p, i) => (
                    <div key={i} className={styles.rendicionDetalle}>
                      {p.productoNombre}: vendido <strong>{p.cantidadVendida}</strong>, devuelto <strong>{p.cantidadDevuelta}</strong>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p>No hay rendiciones registradas para esta consignación.</p>
        )
      )}
    </Modal>
  );
}
