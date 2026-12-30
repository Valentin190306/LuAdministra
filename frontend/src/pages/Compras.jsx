import { useState, useMemo, useCallback } from 'react';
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
import Icon from '../components/ui/Icon';
import PageHeader from '../components/ui/PageHeader';
import DetailModal, { DetailActions, DetailItem, DetailLink, DetailList } from '../components/ui/DetailModal';
import { downloadCSV } from '../utils/csv';
import { todayStr } from '../utils/dates';
import { useNotify } from '../context/NotificationContext';
import styles from './Compras.module.css';

function createEmptyForm() {
  return { materiaPrimaId: '', fecha: todayStr(), cantidad: '', precio: '', lugar: '', url: '', precioMLReferencia: '' };
}

function isHttpUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function Compras() {
  const { notify } = useNotify();
  const queryClient = useQueryClient();

  const { data: materiasPrimas } = useQuery({
    queryKey: ['materias-primas'],
    queryFn: () => api.get('/materias-primas'),
  });

  const [filterMpId, setFilterMpId] = useState('');
  const [sortBy, setSortBy] = useState('fecha');
  const [sortDir, setSortDir] = useState('desc');

  const buildUrl = useCallback((page, size) => {
    const base = filterMpId ? `/compras/materia-prima/${filterMpId}` : '/compras';
    return `${base}?page=${page}&size=${size}&sortBy=${sortBy}&sortDir=${sortDir}`;
  }, [filterMpId, sortBy, sortDir]);

  const { data, loading, hasMore, error, sentinelRef } = useInfiniteScroll(
    ['compras', { filterMpId, sortBy, sortDir }],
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

  const saveMutation = useMutation({
    mutationFn: (body) => api.post('/compras', body),
    onSuccess: () => {
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['compras'] });
      queryClient.invalidateQueries({ queryKey: ['materias-primas'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/compras/${id}`),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['compras'] });
      queryClient.invalidateQueries({ queryKey: ['materias-primas'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const mpOptions = useMemo(() => {
    if (!materiasPrimas) return [];
    return [{ id: '', nombre: 'Todas' }, ...materiasPrimas];
  }, [materiasPrimas]);

  const openCreate = useCallback(() => {
    reset(createEmptyForm());
    setModalOpen(true);
  }, [reset]);

  useOpenCreateFromQuery(openCreate);

  const onSubmit = async (values) => {
    const body = {
      materiaPrimaId: Number(values.materiaPrimaId),
      fecha: values.fecha,
      cantidad: Number(values.cantidad),
      precio: Number(values.precio),
      lugar: values.lugar.trim() || null,
      url: values.url.trim() || null,
      precioMLReferencia: values.precioMLReferencia ? Number(values.precioMLReferencia) : null,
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
      key: 'materiaPrimaNombre',
      label: 'Materia prima',
      render: (r) => (
        <EntityCell
          icon="cart"
          name={r.materiaPrimaNombre}
          subtitle={`Compra #${r.id}`}
          onClick={() => setDetail(r)}
          ariaLabel={`Ver detalle de la compra de ${r.materiaPrimaNombre}`}
        />
      ),
    },
    { key: 'fecha', label: 'Fecha' },
    {
      key: 'cantidad',
      label: 'Cantidad',
      align: 'right',
      render: (r) => `${r.cantidad}`,
    },
    {
      key: 'precio',
      label: 'Precio',
      align: 'right',
      render: (r) => `$${r.precio.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`,
    },
    { key: 'lugar', label: 'Lugar', render: (r) => r.lugar ?? '—' },
    {
      key: 'url',
      label: 'Enlace',
      render: (r) => isHttpUrl(r.url) ? (
        <a className={styles.linkAction} href={r.url} target="_blank" rel="noopener noreferrer">Abrir enlace</a>
      ) : '—',
    },
    {
      key: 'precioMLReferencia',
      label: 'Precio ML ref.',
      align: 'right',
      render: (r) => r.precioMLReferencia != null ? `$${r.precioMLReferencia.toLocaleString('es-AR', { minimumFractionDigits: 2 })}` : '—',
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
      <div className={styles.filters} role="search" aria-label="Filtrar y ordenar compras">
        <label className={styles.filterLabel}>
          Materia prima
          <select
            value={filterMpId}
            onChange={(e) => setFilterMpId(e.target.value)}
            className={styles.filterSelect}
          >
            {mpOptions.map((mp) => (
              <option key={mp.id} value={mp.id}>{mp.nombre}</option>
            ))}
          </select>
        </label>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className={styles.filterSelect}
          aria-label="Ordenar compras"
        >
          <option value="fecha">Ordenar por fecha</option>
          <option value="precio">Ordenar por precio</option>
          <option value="cantidad">Ordenar por cantidad</option>
        </select>
        <Button
          variant="ghost"
          onClick={() => setSortDir((d) => d === 'asc' ? 'desc' : 'asc')}
          aria-label={`Dirección de orden: ${sortDir === 'asc' ? 'ascendente' : 'descendente'}`}
        >
          {sortDir === 'asc' ? 'Ascendente' : 'Descendente'}
        </Button>
      </div>
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <p className={styles.errorMsg}>No se pudieron cargar las compras: {error.message}</p>;

  return (
    <div>
      <PageHeader
        title="Compras"
        description="Registro de compras y evolución de precios de materias primas."
      >
        <Button variant="ghost" onClick={() => {
          const exported = downloadCSV(data, [
            { key: 'id', label: 'ID' },
            { key: 'materiaPrimaNombre', label: 'Materia prima' },
            { key: 'fecha', label: 'Fecha' },
            { key: 'cantidad', label: 'Cantidad' },
            { key: 'precio', label: 'Precio' },
            { key: 'lugar', label: 'Lugar' },
            { key: 'url', label: 'Enlace' },
            { key: 'precioMLReferencia', label: 'Precio ML de referencia' },
          ], 'compras.csv');
          if (!exported) notify('No hay datos para exportar.', 'warning');
        }}>
          <Icon name="download" size={16} />
          Exportar CSV
        </Button>
        <Button onClick={openCreate}>
          <Icon name="plus" size={16} />
          Registrar compra
        </Button>
      </PageHeader>

      {error && <p className={styles.errorMsg}>No se pudieron actualizar las compras: {error.message}</p>}

      <Table toolbar={toolbar} columns={columns} data={data ?? []} sentinelRef={sentinelRef} emptyMessage="No hay compras registradas." />

      {loading && hasMore && <p className={styles.loadingMore}>Cargando más resultados…</p>}

      {filterMpId && data && data.length > 0 && (
        <section className={styles.priceHistory}>
          <h2 className={styles.historyTitle}>Historial de precios</h2>
          <div className={styles.historyGrid}>
            {data.map((c) => (
              <div key={c.id} className={styles.historyItem}>
                <span className={styles.historyDate}>{c.fecha}</span>
                <span className={styles.historyPrice}>${c.precio.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                <span className={styles.historyQty}>{c.cantidad} {materiasPrimas?.find((m) => m.id === Number(filterMpId))?.unidadMedida ?? 'u'}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Registrar compra">
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          <FormField label="Materia prima" error={errors.materiaPrimaId?.message}>
            <select {...register('materiaPrimaId', { required: 'Requerido' })}>
              <option value="">Seleccionar…</option>
              {materiasPrimas?.map((mp) => (
                <option key={mp.id} value={mp.id}>{mp.nombre}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Fecha">
            <input type="date" {...register('fecha')} />
          </FormField>
          <div className={styles.row}>
            <FormField label="Cantidad" error={errors.cantidad?.message}>
              <input type="number" step="any" min="0" {...register('cantidad', { required: 'Requerido' })} />
            </FormField>
            <FormField label="Precio ($)" error={errors.precio?.message}>
              <input type="number" step="any" min="0" {...register('precio', { required: 'Requerido' })} />
            </FormField>
          </div>
          <FormField label="Lugar o proveedor (opcional)">
            <input {...register('lugar')} placeholder="Ej.: Mercado Central" />
          </FormField>
          <FormField label="Enlace al producto (opcional)" error={errors.url?.message}>
            <input
              type="url"
              {...register('url', {
                validate: (value) => !value?.trim() || isHttpUrl(value.trim()) || 'Ingrese una URL válida con http o https.',
              })}
              placeholder="https://ejemplo.com/producto"
            />
          </FormField>
          <FormField label="Precio de Mercado Libre de referencia ($) (opcional)">
            <input type="number" step="any" min="0" {...register('precioMLReferencia')} placeholder="Ej.: 19949" />
          </FormField>
          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Registrar compra'}</Button>
          </div>
        </form>
      </Modal>

      <DetailModal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? detail.materiaPrimaNombre : 'Detalle de compra'}
        subtitle={detail ? `Compra #${detail.id}` : ''}
      >
        {detail && (
          <>
            <DetailList>
              <DetailItem label="Fecha">{detail.fecha}</DetailItem>
              <DetailItem label="Cantidad">{detail.cantidad}</DetailItem>
              <DetailItem label="Precio unitario">
                ${Number(detail.precio).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </DetailItem>
              <DetailItem label="Total">
                ${(Number(detail.cantidad) * Number(detail.precio)).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </DetailItem>
              <DetailItem label="Lugar o proveedor">{detail.lugar ?? 'Sin registrar'}</DetailItem>
              <DetailItem label="Precio ML de referencia">
                {detail.precioMLReferencia != null
                  ? `$${Number(detail.precioMLReferencia).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
                  : 'No informado'}
              </DetailItem>
              <DetailItem label="Enlace al producto" wide>
                {isHttpUrl(detail.url)
                  ? <DetailLink href={detail.url}>Abrir enlace</DetailLink>
                  : 'Sin enlace'}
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
        title="Eliminar compra"
        message={`Se eliminará la compra de "${deleteTarget?.materiaPrimaNombre}" del ${deleteTarget?.fecha} y se revertirá el stock de la materia prima.`}
        confirmLabel="Eliminar compra"
      />
    </div>
  );
}
