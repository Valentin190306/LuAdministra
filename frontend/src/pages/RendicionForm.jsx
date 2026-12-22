import { useState, useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import { useNotify } from '../context/NotificationContext';
import { useRendicionesConsignacion } from '../hooks/useRendiciones';
import { todayStr } from '../utils/dates';
import { rendidoPorLineaDesde } from '../utils/rendiciones';
import styles from './Consignaciones.module.css';

const estadoLabels = {
  PENDIENTE: 'Pendiente',
  RENDIDO_PARCIAL: 'Rendido Parcial',
  RENDIDO_TOTAL: 'Finalizada',
};

export default function RendicionForm({ consignacion, onClose }) {
  const { notify, notifySuccess } = useNotify();
  const queryClient = useQueryClient();
  const [productos, setProductos] = useState([]);
  const [monto, setMonto] = useState('');
  const [fecha, setFecha] = useState(todayStr());
  const loadedKeyRef = useRef(null);

  const { data: rendiciones, isLoading } = useRendicionesConsignacion(consignacion?.id);

  useEffect(() => {
    if (!consignacion) {
      loadedKeyRef.current = null;
      setProductos([]);
      setMonto('');
      return;
    }
    if (loadedKeyRef.current === consignacion.id || isLoading) return;
    loadedKeyRef.current = consignacion.id;
    setMonto('');
    setFecha(todayStr());
    const rendido = rendidoPorLineaDesde(rendiciones);
    setProductos(
      consignacion.productos.map((p) => ({
        lineaConsignacionId: p.id,
        productoId: p.productoId,
        productoNombre: p.productoNombre,
        cantidadDespachada: p.cantidad - (rendido.get(p.id) ?? 0),
        cantidadVendida: '',
      }))
    );
  }, [consignacion, rendiciones, isLoading]);

  const saveMutation = useMutation({
    mutationFn: (body) => api.post('/rendiciones', body),
    onSuccess: () => {
      onClose();
      notifySuccess('Rendición registrada correctamente');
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
    setProductos((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], cantidadVendida: value };
      return next;
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    const valid = productos.filter((p) => Number(p.cantidadVendida) > 0);
    if (valid.length === 0) return;
    try {
      await saveMutation.mutateAsync({
        consignacionId: consignacion.id,
        montoEntregado: Number(monto) || 0,
        fecha,
        productos: valid.map((p) => ({
          lineaConsignacionId: p.lineaConsignacionId,
          cantidadVendida: Number(p.cantidadVendida) || 0,
        })),
      });
    } catch {
      // El error se notifica desde onError de la mutación.
    }
  }

  const loading = !!consignacion && (isLoading || loadedKeyRef.current !== consignacion.id);

  return (
    <Modal isOpen={!!consignacion} onClose={onClose} title={`Rendición de Consignación #${consignacion?.id}`}>
      {consignacion && (
        <div>
          <p className={styles.despachoInfo}>
            <strong>{consignacion.consignatarioNombre}</strong> — {consignacion.productos.length} producto(s)
            {' | '}Estado: {estadoLabels[consignacion.estado]}
          </p>
          <form onSubmit={handleSave} className={styles.form}>
            <div className={styles.productosSection}>
              <label className={styles.sectionLabel}>Productos rendidos</label>
              {loading ? <p>Cargando productos...</p> : (
                productos.map((p, i) => (
                  <div key={i} className={styles.rendicionProducto}>
                    <span className={styles.rendicionProductoNombre}>{p.productoNombre}</span>
                    <span className={styles.rendicionProductoDisponible}>Disp: {Math.max(p.cantidadDespachada - (Number(p.cantidadVendida) || 0), 0)}</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max={p.cantidadDespachada}
                      placeholder="Vendido"
                      value={p.cantidadVendida}
                      onChange={(e) => updateProducto(i, e.target.value)}
                    />
                  </div>
                ))
              )}
            </div>
            <div className={styles.row}>
              <FormField label="Monto Entregado ($)">
                <input type="number" step="any" min="0" value={monto} onChange={(e) => setMonto(e.target.value)} />
              </FormField>
              <FormField label="Fecha">
                <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
              </FormField>
            </div>
            <div className={styles.formActions}>
              <Button variant="ghost" type="button" onClick={onClose}>Cancelar</Button>
              <Button type="submit" disabled={saveMutation.isPending}>{saveMutation.isPending ? 'Guardando...' : 'Registrar Rendición'}</Button>
            </div>
          </form>
        </div>
      )}
    </Modal>
  );
}
