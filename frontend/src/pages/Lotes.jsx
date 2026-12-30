import { useState, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { api } from '../api/client';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useOpenCreateFromQuery } from '../hooks/useOpenCreateFromQuery';
import Table, { EntityCell } from '../components/ui/Table';
import Button from '../components/ui/Button';
import ActionMenu from '../components/ui/ActionMenu';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FormField from '../components/ui/FormField';
import Loading from '../components/ui/Loading';
import Badge from '../components/ui/Badge';
import Icon from '../components/ui/Icon';
import PageHeader from '../components/ui/PageHeader';
import DetailModal, { DetailActions, DetailItem, DetailList } from '../components/ui/DetailModal';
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
  const [detail, setDetail] = useState(null);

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

  useOpenCreateFromQuery(openCreate);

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
    {
      key: 'productoNombre',
      label: 'Producto',
      render: (r) => (
        <EntityCell
          icon="box"
          name={r.productoNombre}
          subtitle={`Lote #${r.id}`}
          onClick={() => setDetail(r)}
          ariaLabel={`Ver detalle del lote de ${r.productoNombre}`}
        />
      ),
    },
    { key: 'fecha', label: 'Fecha' },
    {
      key: 'cantidadFabricada',
      label: 'Cantidad',
      align: 'right',
      render: (r) => `${r.cantidadFabricada} u`,
    },
    {
      key: 'fechaVencimiento',
      label: 'Vencimiento',
      render: (r) => {
        if (!r.fechaVencimiento) return <Badge tone="neutral">Imperecedero</Badge>;
        const vencido = new Date(r.fechaVencimiento) < new Date();
        if (!vencido) return r.fechaVencimiento;
        return (
          <span className={styles.expiryCell}>
            <span>{r.fechaVencimiento}</span>
            <Badge tone="out">Vencido</Badge>
          </span>
        );
      },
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

  const toolbar = (
      <div className={styles.filters} role="search" aria-label="Filtrar y ordenar lotes">
        <label className={styles.filterLabel}>
          <input type="checkbox" checked={usarPeriodo} onChange={(e) => setUsarPeriodo(e.target.checked)} />
          Filtrar por período
        </label>
        {usarPeriodo && (
          <>
            <label className={styles.filterLabel}>
              Desde
              <input
                type="date"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                className={styles.filterSelect}
                aria-label="Fecha desde"
              />
            </label>
            <label className={styles.filterLabel}>
              Hasta
              <input
                type="date"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
                className={styles.filterSelect}
                aria-label="Fecha hasta"
              />
            </label>
          </>
        )}
        {!usarPeriodo && (
          <>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className={styles.filterSelect}
              aria-label="Ordenar lotes"
            >
              <option value="fecha">Ordenar por fecha</option>
              <option value="cantidadFabricada">Ordenar por cantidad</option>
              <option value="fechaVencimiento">Ordenar por vencimiento</option>
            </select>
            <Button
              variant="ghost"
              onClick={() => setSortDir((d) => d === 'asc' ? 'desc' : 'asc')}
              aria-label={`Dirección de orden: ${sortDir === 'asc' ? 'ascendente' : 'descendente'}`}
            >
              {sortDir === 'asc' ? 'Ascendente' : 'Descendente'}
            </Button>
          </>
        )}
      </div>
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <p className={styles.errorMsg}>No se pudieron cargar los lotes: {error.message}</p>;

  return (
    <div>
      <PageHeader
        title="Lotes de producción"
        description="Al registrar una producción se descuenta automáticamente el stock de materias primas según la receta y se incrementa el stock del producto terminado."
      >
        <Button variant="ghost" onClick={() => {
          const exported = downloadCSV(data, [
            { key: 'id', label: 'ID' },
            { key: 'productoNombre', label: 'Producto' },
            { key: 'fecha', label: 'Fecha' },
            { key: 'cantidadFabricada', label: 'Cantidad fabricada' },
            { key: 'fechaVencimiento', label: 'Fecha de vencimiento' },
          ], 'lotes.csv');
          if (!exported) notify('No hay datos para exportar.', 'warning');
        }}>
          <Icon name="download" size={16} />
          Exportar CSV
        </Button>
        <Button onClick={openCreate}>
          <Icon name="plus" size={16} />
          Registrar lote
        </Button>
      </PageHeader>

      {error && <p className={styles.errorMsg}>No se pudieron actualizar los lotes: {error.message}</p>}

      <Table
        toolbar={toolbar}
        columns={columns}
        data={data ?? []}
        sentinelRef={sentinelRef}
        rowClassName={(r) => r.fechaVencimiento && new Date(r.fechaVencimiento) < new Date() ? styles.vencidoRow : undefined}
        emptyMessage="No hay lotes registrados."
      />

      {loading && hasMore && <p className={styles.loadingMore}>Cargando más resultados…</p>}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Registrar lote">
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          <FormField label="Producto" error={errors.productoId?.message}>
            <select {...register('productoId', { required: 'Requerido' })}>
              <option value="">Seleccionar…</option>
              {ptList?.map((pt) => (
                <option key={pt.id} value={pt.id}>{pt.nombre}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Fecha">
            <input type="date" {...register('fecha')} />
          </FormField>
          <FormField label="Cantidad fabricada" error={errors.cantidadFabricada?.message}>
            <input type="number" step="any" min="0" {...register('cantidadFabricada', { required: 'Requerido' })} />
          </FormField>
          <FormField label="Días de vigencia (opcional)">
            <input type="number" min="1" step="1" {...register('diasVigencia')} placeholder="Ej.: 365" />
          </FormField>
          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Registrar lote'}</Button>
          </div>
        </form>
      </Modal>

      <DetailModal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? detail.productoNombre : 'Detalle de lote'}
        subtitle={detail ? `Lote #${detail.id}` : ''}
      >
        {detail && (
          <>
            <DetailList>
              <DetailItem label="Fecha">{detail.fecha}</DetailItem>
              <DetailItem label="Cantidad fabricada">{detail.cantidadFabricada} u</DetailItem>
              <DetailItem label="Cantidad restante">{detail.cantidadRestante != null ? `${detail.cantidadRestante} u` : '—'}</DetailItem>
              <DetailItem label="Días de vigencia">
                {detail.diasVigencia != null ? `${detail.diasVigencia} días` : 'No especificado'}
              </DetailItem>
              <DetailItem label="Vencimiento">
                {detail.fechaVencimiento ?? 'Imperecedero'}
              </DetailItem>
            </DetailList>
            <DetailActions>
              <Button variant="ghost" onClick={() => setDetail(null)}>Cerrar</Button>
            </DetailActions>
          </>
        )}
      </DetailModal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Eliminar lote"
        message={`Se eliminará la producción de "${deleteTarget?.productoNombre}" del ${deleteTarget?.fecha} y se quitarán ${deleteTarget?.cantidadFabricada} unidades del stock del producto.`}
        confirmLabel="Eliminar lote"
      />
    </div>
  );
}
