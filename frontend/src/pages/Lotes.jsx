import { useState, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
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
import styles from './Lotes.module.css';

function createEmptyForm() {
  return { productoId: '', fecha: todayStr(), cantidadFabricada: '', diasVigencia: '' };
}

export default function Lotes() {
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
      return `/lotes/periodo?desde=${desde}&hasta=${hasta}&page=${page}&size=${size}`;
    }
    return `/lotes?page=${page}&size=${size}&sortBy=${sortBy}&sortDir=${sortDir}`;
  }, [sortBy, sortDir, usarPeriodo, desde, hasta]);

  const { data, loading, hasMore, error, sentinelRef } = useInfiniteScroll(
    ['lotes', { usarPeriodo, desde, hasta, sortBy, sortDir }],
    buildUrl
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: createEmptyForm() });

  const invalidateLoteData = () => {
    queryClient.invalidateQueries({ queryKey: ['lotes'] });
    queryClient.invalidateQueries({ queryKey: ['productos'] });
    queryClient.invalidateQueries({ queryKey: ['materias-primas'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const saveMutation = useMutation({
    mutationFn: (body) => api.post('/lotes', body),
    onSuccess: () => {
      setModalOpen(false);
      invalidateLoteData();
    },
    onError: (err) => notify(err, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/lotes/${id}`),
    onSuccess: () => {
      setDeleteTarget(null);
      invalidateLoteData();
    },
    onError: (err) => notify(err, 'error'),
  });

  const openCreate = useCallback(() => {
    reset(createEmptyForm());
    setModalOpen(true);
  }, [reset]);

  const onSubmit = async (values) => {
    const body = {
      productoId: Number(values.productoId),
      fecha: values.fecha,
      cantidadFabricada: Number(values.cantidadFabricada),
      diasVigencia: values.diasVigencia === '' || values.diasVigencia == null ? null : Number(values.diasVigencia),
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
    { key: 'productoNombre', label: 'Producto' },
    { key: 'fecha', label: 'Fecha' },
    {
      key: 'cantidadFabricada',
      label: 'Cantidad',
      render: (r) => `${r.cantidadFabricada} u`,
    },
    {
      key: 'fechaVencimiento',
      label: 'Vencimiento',
      render: (r) => r.fechaVencimiento ?? 'Imperecedero',
    },
    {
      key: 'acciones',
      label: '',
      render: (row) => (
        <ActionMenu actions={[
          { label: 'Eliminar', onClick: () => setDeleteTarget(row) },
        ]} />
      ),
    },
  ], []);

  if (loading && !data) return <Loading />;
  if (error && !data) return <p className={styles.errorMsg}>Error al cargar: {error.message}</p>;

  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.pageTitle}>Lotes de Producción</h1>
        <div className={styles.headerActions}>
          <Button variant="ghost" onClick={() => downloadCSV(data, [
            { key: 'id', label: 'ID' },
            { key: 'productoNombre', label: 'Producto' },
            { key: 'fecha', label: 'Fecha' },
            { key: 'cantidadFabricada', label: 'Cantidad Fabricada' },
            { key: 'fechaVencimiento', label: 'Fecha Vencimiento' },
          ], 'lotes.csv')}>Exportar CSV</Button>
          <Button onClick={openCreate}>Registrar Lote</Button>
        </div>
      </div>

      <p className={styles.hint}>Al registrar una producción se descuenta automáticamente el stock de materias primas según la receta y se incrementa el stock del producto terminado.</p>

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
              <option value="cantidadFabricada">Ordenar por cantidad</option>
              <option value="fechaVencimiento">Ordenar por vencimiento</option>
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
        rowClassName={(r) => r.fechaVencimiento && new Date(r.fechaVencimiento) < new Date() ? styles.vencidoRow : undefined}
        emptyMessage="No hay lotes registrados."
      />

      {loading && hasMore && <p className={styles.loadingMore}>Cargando más...</p>}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Registrar Lote">
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          <FormField label="Producto" error={errors.productoId?.message}>
            <select {...register('productoId', { required: 'Requerido' })}>
              <option value="">Seleccionar...</option>
              {ptList?.map((pt) => (
                <option key={pt.id} value={pt.id}>{pt.nombre}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Fecha">
            <input type="date" {...register('fecha')} />
          </FormField>
          <FormField label="Cantidad Fabricada" error={errors.cantidadFabricada?.message}>
            <input type="number" step="any" min="0" {...register('cantidadFabricada', { required: 'Requerido' })} />
          </FormField>
          <FormField label="Días de vigencia (opcional)">
            <input type="number" min="1" step="1" {...register('diasVigencia')} placeholder="Ej: 365" />
          </FormField>
          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando...' : 'Guardar'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Eliminar Lote"
        message={`¿Eliminar la producción de "${deleteTarget?.productoNombre}" del ${deleteTarget?.fecha}? Se quitarán las ${deleteTarget?.cantidadFabricada} unidades del stock del producto.`}
      />
    </div>
  );
}
