import { useState, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useFieldArray } from 'react-hook-form';
import { api } from '../api/client';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import Table from '../components/ui/Table';
import Button from '../components/ui/Button';
import ActionMenu from '../components/ui/ActionMenu';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FormField from '../components/ui/FormField';
import Loading from '../components/ui/Loading';
import { downloadCSV } from '../utils/csv';
import { todayStr, monthAgo } from '../utils/dates';
import { useNotify } from '../context/NotificationContext';
import styles from './Ventas.module.css';

function createEmptyForm() {
  return { fecha: todayStr(), lineas: [{ productoId: '', cantidad: '' }] };
}

export default function Ventas() {
  const { notify } = useNotify();
  const queryClient = useQueryClient();
  const [sortBy, setSortBy] = useState('fecha');
  const [sortDir, setSortDir] = useState('desc');
  const [desde, setDesde] = useState(monthAgo());
  const [hasta, setHasta] = useState(todayStr());
  const [usarPeriodo, setUsarPeriodo] = useState(false);

  const { data: ptList } = useQuery({
    queryKey: ['productos'],
    queryFn: () => api.get('/productos'),
  });

  const buildUrl = useCallback((page, size) => {
    if (usarPeriodo) {
      return `/ventas/periodo?desde=${desde}&hasta=${hasta}&page=${page}&size=${size}`;
    }
    return `/ventas?page=${page}&size=${size}&sortBy=${sortBy}&sortDir=${sortDir}`;
  }, [sortBy, sortDir, usarPeriodo, desde, hasta]);

  const { data, loading, hasMore, error, sentinelRef } = useInfiniteScroll(
    ['ventas', { sortBy, sortDir, usarPeriodo, desde, hasta }],
    buildUrl
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [detailVenta, setDetailVenta] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    control,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: createEmptyForm() });

  const { fields, append, remove } = useFieldArray({ control, name: 'lineas' });

  const invalidateVentaData = () => {
    queryClient.invalidateQueries({ queryKey: ['ventas'] });
    queryClient.invalidateQueries({ queryKey: ['productos'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['lotes'] });
  };

  const saveMutation = useMutation({
    mutationFn: (body) => api.post('/ventas', body),
    onSuccess: () => {
      setModalOpen(false);
      invalidateVentaData();
    },
    onError: (err) => notify(err, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/ventas/${id}`),
    onSuccess: () => {
      setDeleteTarget(null);
      invalidateVentaData();
    },
    onError: (err) => notify(err, 'error'),
  });

  const openCreate = useCallback(() => {
    reset(createEmptyForm());
    clearErrors();
    setModalOpen(true);
  }, [reset, clearErrors]);

  const addLinea = useCallback(() => {
    append({ productoId: '', cantidad: '' });
    clearErrors('lineas');
  }, [append, clearErrors]);

  const removeLinea = useCallback((index) => {
    remove(index);
    clearErrors('lineas');
  }, [remove, clearErrors]);

  const onSubmit = async (values) => {
    const valid = (values.lineas ?? []).filter((l) => l.productoId && l.cantidad);
    if (valid.length === 0) {
      setError('lineas', { type: 'manual', message: 'Agregue al menos un producto con cantidad' });
      return;
    }
    clearErrors('lineas');
    const body = {
      fecha: values.fecha,
      lineas: valid.map((l) => ({
        productoId: Number(l.productoId),
        cantidad: Number(l.cantidad),
      })),
    };
    try {
      await saveMutation.mutateAsync(body);
    } catch {
      // El error se notifica desde onError de la mutación.
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
    } catch {
      // El error se notifica desde onError de la mutación.
    }
  };

  const columns = useMemo(() => [
    { key: 'id', label: 'ID' },
    { key: 'fecha', label: 'Fecha' },
    {
      key: 'cantidadDeProductos',
      label: 'Cant. Productos',
      render: (r) => `${r.lineas.length} u`,
    },
    {
      key: 'total',
      label: 'Total',
      render: (r) => `$${Number(r.total).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`,
    },
    {
      key: 'acciones',
      label: '',
      render: (row) => (
        <ActionMenu actions={[
          { label: 'Ver detalle', onClick: () => setDetailVenta(row) },
          ...(row.deRendicion ? [] : [{ label: 'Eliminar', onClick: () => setDeleteTarget(row) }]),
        ]} />
      ),
    },
  ], []);

  if (loading && !data) return <Loading />;
  if (error && !data) return <p className={styles.errorMsg}>Error al cargar: {error.message}</p>;

  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.pageTitle}>Ventas</h1>
        <div className={styles.headerActions}>
          <Button variant="ghost" onClick={() => downloadCSV(data?.map((v) => ({
            id: v.id,
            fecha: v.fecha,
            cantidadDeProductos: v.lineas.length,
            total: v.total,
            lineasIds: v.lineas.map((l) => l.id).join('; '),
            productos: v.lineas.map((l) => `${l.productoNombre} (${l.cantidad})`).join('; '),
          })) ?? [], [
            { key: 'id', label: 'ID' },
            { key: 'fecha', label: 'Fecha' },
            { key: 'cantidadDeProductos', label: 'Cant. Productos' },
            { key: 'total', label: 'Total' },
            { key: 'lineasIds', label: 'IDs Líneas' },
            { key: 'productos', label: 'Productos' },
          ], 'ventas.csv')}>Exportar CSV</Button>
          <Button onClick={openCreate}>Registrar Venta</Button>
        </div>
      </div>

      <p className={styles.hint}>Al registrar una venta se descuenta automáticamente el stock de cada producto.</p>

      <div className={styles.filters}>
        <label className={styles.filterLabel}>
          <input type="checkbox" checked={usarPeriodo} onChange={(e) => setUsarPeriodo(e.target.checked)} />
          Filtrar por período
        </label>
        {usarPeriodo && (
          <>
            <label className={styles.filterLabel}>
              Desde:
              <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className={styles.filterSelect} />
            </label>
            <label className={styles.filterLabel}>
              Hasta:
              <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className={styles.filterSelect} />
            </label>
          </>
        )}
        {!usarPeriodo && (
          <>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="fecha">Ordenar por fecha</option>
              <option value="cantidadDeProductos">Ordenar por cant. productos</option>
              <option value="total">Ordenar por total</option>
            </select>
            <Button variant="ghost" onClick={() => setSortDir((d) => d === 'asc' ? 'desc' : 'asc')}>
              {sortDir === 'asc' ? '↑ Asc' : '↓ Desc'}
            </Button>
          </>
        )}
      </div>

      {error && <p className={styles.errorMsg}>Error: {error.message}</p>}

      <Table
        columns={columns}
        data={data ?? []}
        sentinelRef={sentinelRef}
        emptyMessage="No hay ventas registradas."
      />

      {loading && hasMore && <p className={styles.loadingMore}>Cargando más...</p>}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Registrar Venta">
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          <FormField label="Fecha" error={errors.fecha?.message}>
            <input type="date" {...register('fecha', { required: 'Requerido' })} />
          </FormField>

          <div className={styles.lineasContainer}>
            {fields.map((field, i) => {
              const productoReg = register(`lineas.${i}.productoId`);
              const cantidadReg = register(`lineas.${i}.cantidad`);
              return (
                <div key={field.id} className={styles.lineaRow}>
                  <FormField label={i === 0 ? 'Producto Terminado' : undefined}>
                    <select
                      {...productoReg}
                      onChange={(e) => { productoReg.onChange(e); clearErrors('lineas'); }}
                    >
                      <option value="">Seleccionar...</option>
                      {ptList?.map((pt) => (
                        <option key={pt.id} value={pt.id}>{pt.nombre} (stock en depósito: {pt.stockEnDeposito} u)</option>
                      ))}
                    </select>
                  </FormField>
                  <FormField label={i === 0 ? 'Cantidad' : undefined}>
                    <div className={styles.cantidadRow}>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        {...cantidadReg}
                        onChange={(e) => { cantidadReg.onChange(e); clearErrors('lineas'); }}
                      />
                      {fields.length > 1 && (
                        <button type="button" className={styles.removeBtn} onClick={() => removeLinea(i)} aria-label="Eliminar">&times;</button>
                      )}
                    </div>
                  </FormField>
                </div>
              );
            })}
          </div>

          {(errors.lineas?.root?.message ?? errors.lineas?.message) && (
            <p className={styles.errorMsg}>{errors.lineas?.root?.message ?? errors.lineas?.message}</p>
          )}

          <Button variant="ghost" type="button" onClick={addLinea}>+ Agregar producto</Button>

          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando...' : 'Guardar'}</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!detailVenta} onClose={() => setDetailVenta(null)} title={detailVenta ? `Venta del ${detailVenta.fecha}` : ''}>
        <div className={styles.detailContent}>
          <table className={styles.detailTable}>
            <thead>
              <tr>
                <th>Producto Terminado</th>
                <th>Cant.</th>
                <th>P.U.</th>
                <th>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {detailVenta?.lineas.map((l) => (
                <tr key={l.id}>
                  <td>{l.productoNombre}</td>
                  <td>{l.cantidad} u</td>
                  <td>${Number(l.precioUnitario).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
                  <td>${(l.cantidad * l.precioUnitario).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.detailTotal}>Total: ${Number(detailVenta?.total ?? 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</p>
          {detailVenta?.deRendicion && (
            <p className={styles.errorMsg}>Esta venta se originó en una rendición de consignación y no puede eliminarse.</p>
          )}
          <div className={styles.formActions}>
            {!detailVenta?.deRendicion && (
              <Button variant="danger" onClick={() => {
                setDeleteTarget(detailVenta);
                setDetailVenta(null);
              }}>Eliminar venta</Button>
            )}
            <Button variant="ghost" onClick={() => setDetailVenta(null)}>Cerrar</Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Eliminar Venta"
        message={`¿Eliminar la venta del ${deleteTarget?.fecha}? Se revertirá el stock de todos los productos incluidos.`}
      />
    </div>
  );
}
