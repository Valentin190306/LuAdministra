import { useState, useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import { useNotify } from '../context/NotificationContext';
import { useRendicionesConsignacion } from '../hooks/useRendiciones';
import { todayStr } from '../utils/dates';
import { rendidoPorLineaDesde } from '../utils/rendiciones';
import styles from './Consignaciones.module.css';

const estadoLabels = {
  PENDIENTE: 'Pendiente',
  RENDIDO_PARCIAL: 'Rendido parcial',
  RENDIDO_TOTAL: 'Finalizada',
};

export default function DevolverForm({ consignacion, onClose }) {
  const { notify, notifySuccess } = useNotify();
  const queryClient = useQueryClient();
  const [productos, setProductos] = useState([]);
  const [formError, setFormError] = useState('');
  const loadedKeyRef = useRef(null);

  const { data: rendiciones, isLoading } = useRendicionesConsignacion(consignacion?.id);

  useEffect(() => {
    if (!consignacion) {
      loadedKeyRef.current = null;
      setProductos([]);
      setFormError('');
      return;
    }
    if (loadedKeyRef.current === consignacion.id || isLoading) return;
    loadedKeyRef.current = consignacion.id;
    setFormError('');
    const rendido = rendidoPorLineaDesde(rendiciones);
    setProductos(
      consignacion.productos.map((p) => ({
        lineaConsignacionId: p.id,
        productoId: p.productoId,
        productoNombre: p.productoNombre,
        cantidadDespachada: p.cantidad - (rendido.get(p.id) ?? 0),
        cantidadDevuelta: '',
      }))
    );
  }, [consignacion, rendiciones, isLoading]);

  const saveMutation = useMutation({
    mutationFn: (body) => api.post('/rendiciones', body),
    onSuccess: () => {
      onClose();
      notifySuccess('Devolución registrada correctamente.');
      queryClient.invalidateQueries({ queryKey: ['rendiciones'] });
      queryClient.invalidateQueries({ queryKey: ['consignaciones'] });
      queryClient.invalidateQueries({ queryKey: ['productos'] });
      queryClient.invalidateQueries({ queryKey: ['ventas'] });
      queryClient.invalidateQueries({ queryKey: ['lotes'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  function updateProducto(index, value) {
    setFormError('');
    setProductos((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], cantidadDevuelta: value };
      return next;
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    const valid = productos.filter((p) => Number(p.cantidadDevuelta) > 0);
    if (valid.length === 0) {
      setFormError('Ingrese al menos una cantidad devuelta mayor a 0.');
      return;
    }
    if (valid.some((p) => Number(p.cantidadDevuelta) > p.cantidadDespachada)) {
      setFormError('La cantidad devuelta no puede superar el stock disponible.');
      return;
    }
    setFormError('');
    try {
      await saveMutation.mutateAsync({
        consignacionId: consignacion.id,
        montoEntregado: 0,
        fecha: todayStr(),
        productos: valid.map((p) => ({
          lineaConsignacionId: p.lineaConsignacionId,
          cantidadVendida: 0,
          cantidadDevuelta: Number(p.cantidadDevuelta),
        })),
      });
    } catch {
      // El error se notifica desde onError de la mutación.
    }
  }

  const loading = !!consignacion && (isLoading || loadedKeyRef.current !== consignacion.id);

  return (
    <Modal isOpen={!!consignacion} onClose={onClose} title={`Registrar devolución · Consignación #${consignacion?.id}`}>
      {consignacion && (
        <div>
          <p className={styles.despachoInfo}>
            <strong>{consignacion.consignatarioNombre}</strong> · {consignacion.productos.length} producto(s)
            {' · '}Estado: {estadoLabels[consignacion.estado]}
          </p>
          <form onSubmit={handleSave} className={styles.form}>
            <div className={styles.productosSection}>
              <label className={styles.sectionLabel}>Productos a devolver</label>
              {loading ? <p>Cargando productos…</p> : productos.map((p, i) => (
                <div key={i} className={styles.rendicionProducto}>
                  <span className={styles.rendicionProductoNombre}>{p.productoNombre}</span>
                  <span className={styles.rendicionProductoDisponible}>Disponible: {Math.max(p.cantidadDespachada - (Number(p.cantidadDevuelta) || 0), 0)}</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max={p.cantidadDespachada}
                    placeholder="Cantidad"
                    aria-label={`Cantidad devuelta de ${p.productoNombre}`}
                    value={p.cantidadDevuelta}
                    onChange={(e) => updateProducto(i, e.target.value)}
                  />
                </div>
              ))}
            </div>
            {formError && <p className={styles.inlineError}>{formError}</p>}
            <div className={styles.formActions}>
              <Button variant="ghost" type="button" onClick={onClose}>Cancelar</Button>
              <Button type="submit" disabled={saveMutation.isPending}>{saveMutation.isPending ? 'Guardando…' : 'Registrar devolución'}</Button>
            </div>
          </form>
        </div>
      )}
    </Modal>
  );
}
