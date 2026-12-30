import { useState, useMemo, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useOpenCreateFromQuery } from '../hooks/useOpenCreateFromQuery';
import { useNotify } from '../context/NotificationContext';
import { downloadCSV } from '../utils/csv';
import Table, { EntityCell } from '../components/ui/Table';
import Button from '../components/ui/Button';
import ActionMenu from '../components/ui/ActionMenu';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Loading from '../components/ui/Loading';
import Badge from '../components/ui/Badge';
import Icon from '../components/ui/Icon';
import PageHeader from '../components/ui/PageHeader';
import DetailModal, { DetailActions, DetailItem, DetailList, DetailSection, DetailTable } from '../components/ui/DetailModal';
import ConsignacionForm from './ConsignacionForm';
import RendicionForm from './RendicionForm';
import DevolverForm from './DevolverForm';
import VerRendiciones from './VerRendiciones';
import StockConsignadoModal from './StockConsignadoModal';
import styles from './Consignaciones.module.css';

const estadoLabels = {
  PENDIENTE: 'Pendiente',
  RENDIDO_PARCIAL: 'Rendido parcial',
  RENDIDO_TOTAL: 'Finalizada',
};

const estadoTones = {
  PENDIENTE: 'low',
  RENDIDO_PARCIAL: 'violet',
  RENDIDO_TOTAL: 'ok',
};

const estadoOptions = [
  { value: '', label: 'Todos los estados' },
  { value: 'PENDIENTE', label: 'Pendiente' },
  { value: 'RENDIDO_PARCIAL', label: 'Rendido parcial' },
  { value: 'RENDIDO_TOTAL', label: 'Finalizada' },
];

export default function Consignaciones() {
  const { notify, notifySuccess } = useNotify();
  const queryClient = useQueryClient();

  const { data: consignatarios } = useQuery({
    queryKey: ['consignatarios'],
    queryFn: () => api.get('/consignatarios'),
  });
  const { data: productos } = useQuery({
    queryKey: ['productos'],
    queryFn: () => api.get('/productos'),
  });

  const [filterConsignatarioId, setFilterConsignatarioId] = useState('');
  const [filterEstado, setFilterEstado] = useState('');
  const [sortBy, setSortBy] = useState('fecha');
  const [sortDir, setSortDir] = useState('desc');

  const [consignacionFormOpen, setConsignacionFormOpen] = useState(false);
  const [rendicionTarget, setRendicionTarget] = useState(null);
  const [devolverTarget, setDevolverTarget] = useState(null);
  const [verRendicionesTarget, setVerRendicionesTarget] = useState(null);
  const [stockTarget, setStockTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [detail, setDetail] = useState(null);

  useOpenCreateFromQuery(() => setConsignacionFormOpen(true));

  const buildUrl = useCallback((page, size) => {
    const params = new URLSearchParams({ page, size, sortBy, sortDir });
    if (filterConsignatarioId) params.set('consignatarioId', filterConsignatarioId);
    if (filterEstado) params.set('estado', filterEstado);
    return `/consignaciones?${params}`;
  }, [filterConsignatarioId, filterEstado, sortBy, sortDir]);

  const { data, loading, hasMore, error, sentinelRef } = useInfiniteScroll(
    ['consignaciones', { filterConsignatarioId, filterEstado, sortBy, sortDir }],
    buildUrl
  );

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/consignaciones/${id}`),
    onSuccess: () => {
      setDeleteTarget(null);
      notifySuccess('Consignación eliminada correctamente.');
      queryClient.invalidateQueries({ queryKey: ['consignaciones'] });
      queryClient.invalidateQueries({ queryKey: ['productos'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['lotes'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const consignatarioOptions = useMemo(() => {
    if (!consignatarios) return [];
    return [{ id: '', nombre: 'Todas' }, ...consignatarios];
  }, [consignatarios]);

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
    } catch {
      // El error se notifica desde onError de la mutación.
    }
  }

  const columns = [
    { key: 'id', label: 'ID' },
    {
      key: 'consignatarioNombre',
      label: 'Consignataria',
      render: (r) => (
        <EntityCell
          icon="truck"
          name={r.consignatarioNombre}
          subtitle={`Consignación #${r.id}`}
          onClick={() => setDetail(r)}
          ariaLabel={`Ver detalle de la consignación de ${r.consignatarioNombre}`}
        />
      ),
    },
    {
      key: 'productos',
      label: 'Productos',
      align: 'right',
      render: (r) => `${r.productos.length} producto(s)`,
    },
    { key: 'fecha', label: 'Fecha' },
    {
      key: 'estado',
      label: 'Estado',
      render: (r) => (
        <Badge tone={estadoTones[r.estado] ?? 'neutral'}>
          {estadoLabels[r.estado] ?? r.estado}
        </Badge>
      ),
    },
    {
      key: 'acciones',
      label: '',
      render: (row) => {
        const items = [
          { label: 'Ver rendiciones', onClick: () => setVerRendicionesTarget(row) },
          { label: 'Ver stock en consignación', onClick: () => setStockTarget(row) },
        ];
        if (row.estado !== 'RENDIDO_TOTAL') {
          items.push({ label: 'Registrar rendición', onClick: () => setRendicionTarget(row) });
          items.push({ label: 'Registrar devolución', onClick: () => setDevolverTarget(row) });
        }
        if (row.estado === 'PENDIENTE') {
          items.push({ label: 'Eliminar', onClick: () => setDeleteTarget(row) });
        }
        return <ActionMenu actions={items} />;
      },
    },
  ];

  const csvColumns = [
    { key: 'id', label: 'ID' },
    { key: 'consignatarioNombre', label: 'Consignataria' },
    { key: 'fecha', label: 'Fecha' },
    { key: 'estado', label: 'Estado', value: (r) => estadoLabels[r.estado] ?? r.estado },
  ];

  const toolbar = (
      <div className={styles.filters} role="search" aria-label="Filtrar y ordenar consignaciones">
        <label className={styles.filterLabel}>
          Consignataria
          <select value={filterConsignatarioId} onChange={(e) => setFilterConsignatarioId(e.target.value)} className={styles.filterSelect}>
            {consignatarioOptions.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>
        </label>
        <label className={styles.filterLabel}>
          Estado
          <select value={filterEstado} onChange={(e) => setFilterEstado(e.target.value)} className={styles.filterSelect}>
            {estadoOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className={styles.filterSelect}
          aria-label="Ordenar consignaciones"
        >
          <option value="fecha">Ordenar por fecha</option>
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
  if (error && !data) return <p className={styles.errorMsg}>No se pudieron cargar las consignaciones: {error.message}</p>;

  return (
    <div>
      <PageHeader
        title="Consignaciones"
        description="Control de entregas, rendiciones y devoluciones en consignación."
      >
        <Button variant="ghost" onClick={() => {
          const exported = downloadCSV(data, csvColumns, 'consignaciones.csv');
          if (!exported) notify('No hay datos para exportar.', 'warning');
        }}>
          <Icon name="download" size={16} />
          Exportar CSV
        </Button>
        <Button onClick={() => setConsignacionFormOpen(true)}>
          <Icon name="plus" size={16} />
          Nueva consignación
        </Button>
      </PageHeader>

      {error && <p className={styles.errorMsg}>No se pudieron actualizar las consignaciones: {error.message}</p>}

      <Table toolbar={toolbar} columns={columns} data={data ?? []} sentinelRef={sentinelRef} emptyMessage="No hay consignaciones registradas." />

      {loading && hasMore && <p className={styles.loadingMore}>Cargando más resultados…</p>}

      <DetailModal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? detail.consignatarioNombre : 'Detalle de consignación'}
        subtitle={detail ? `Consignación #${detail.id}` : ''}
      >
        {detail && (
          <>
            <DetailList>
              <DetailItem label="Fecha">{detail.fecha}</DetailItem>
              <DetailItem label="Estado">
                <Badge tone={estadoTones[detail.estado] ?? 'neutral'}>
                  {estadoLabels[detail.estado] ?? detail.estado}
                </Badge>
              </DetailItem>
              <DetailItem label="Cantidad de productos">{(detail.productos ?? []).length}</DetailItem>
              <DetailItem label="Total">
                ${((detail.productos ?? []).reduce((acc, p) => acc + Number(p.cantidad) * Number(p.precioUnitario), 0))
                  .toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </DetailItem>
            </DetailList>
            <DetailSection title="Productos">
              <DetailTable
                label={`Productos de la consignación #${detail.id}`}
                rows={detail.productos ?? []}
                emptyMessage="La consignación no tiene productos."
                columns={[
                  {
                    key: 'producto',
                    label: 'Producto',
                    render: (p) => p.productoNombre,
                  },
                  {
                    key: 'cantidad',
                    label: 'Cantidad',
                    align: 'right',
                    render: (p) => `${p.cantidad} u`,
                  },
                  {
                    key: 'precioUnitario',
                    label: 'Precio unitario',
                    align: 'right',
                    render: (p) => `$${Number(p.precioUnitario).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`,
                  },
                  {
                    key: 'subtotal',
                    label: 'Subtotal',
                    align: 'right',
                    render: (p) => `$${(Number(p.cantidad) * Number(p.precioUnitario)).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`,
                  },
                ]}
              />
            </DetailSection>
            <DetailActions>
              <Button variant="ghost" onClick={() => setDetail(null)}>Cerrar</Button>
            </DetailActions>
          </>
        )}
      </DetailModal>

      <ConsignacionForm
        isOpen={consignacionFormOpen}
        onClose={() => setConsignacionFormOpen(false)}
        consignatarios={consignatarios}
        productos={productos}
      />

      <RendicionForm
        consignacion={rendicionTarget}
        onClose={() => setRendicionTarget(null)}
      />

      <DevolverForm
        consignacion={devolverTarget}
        onClose={() => setDevolverTarget(null)}
      />

      <VerRendiciones
        consignacion={verRendicionesTarget}
        onClose={() => setVerRendicionesTarget(null)}
      />

      <StockConsignadoModal
        consignacion={stockTarget}
        onClose={() => setStockTarget(null)}
      />

      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Eliminar consignación"
        message={`Se eliminará la consignación de "${deleteTarget?.consignatarioNombre}" del ${deleteTarget?.fecha}. El stock pendiente se restaurará en depósito.`}
        confirmLabel="Eliminar consignación"
      />
    </div>
  );
}
