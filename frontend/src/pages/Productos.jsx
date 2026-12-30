import { useState, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { api } from '../api/client';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useNotify } from '../context/NotificationContext';
import Table, { ProductCell, StockCell } from '../components/ui/Table';
import Button from '../components/ui/Button';
import ActionMenu from '../components/ui/ActionMenu';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FormField from '../components/ui/FormField';
import Loading from '../components/ui/Loading';
import Icon from '../components/ui/Icon';
import Badge from '../components/ui/Badge';
import PageHeader from '../components/ui/PageHeader';
import DetailModal, { DetailActions, DetailItem, DetailList } from '../components/ui/DetailModal';
import { downloadCSV } from '../utils/csv';
import styles from './Productos.module.css';

const emptyForm = { nombre: '', precioVenta: '', stockEnDeposito: '', stockMinimo: '', categoriaId: '' };

function validateNonNegative(value) {
  if (value === '' || value == null) return true;
  return Number(value) >= 0 || 'No puede ser negativo';
}

function validatePositive(value) {
  if (value === '' || value == null) return true;
  return Number(value) > 0 || 'Debe ser mayor a 0';
}

function stockStatus(stock, minimo) {
  if (Number(stock) <= 0) return { label: 'Sin stock', tone: 'out' };
  if (minimo != null && Number(stock) < Number(minimo)) return { label: 'Stock bajo', tone: 'low' };
  if (minimo == null) return { label: 'Sin mínimo', tone: 'neutral' };
  return { label: 'Disponible', tone: 'ok' };
}

export default function Productos() {
  const { notify } = useNotify();
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [sortBy, setSortBy] = useState('nombre');
  const [sortDir, setSortDir] = useState('asc');

  const { data: categorias } = useQuery({
    queryKey: ['categorias', 'PRODUCTO'],
    queryFn: () => api.get('/categorias?tipo=PRODUCTO'),
  });

  const buildUrl = useCallback((page, size) => {
    const params = new URLSearchParams();
    if (busqueda) params.set('nombre', busqueda);
    if (filtroCategoria) params.set('categoriaId', filtroCategoria);
    params.set('sortBy', sortBy);
    params.set('sortDir', sortDir);
    params.set('page', page);
    params.set('size', size);
    return `/productos?${params}`;
  }, [busqueda, filtroCategoria, sortBy, sortDir]);

  const { data, loading, hasMore, error, sentinelRef } = useInfiniteScroll(
    ['productos', { busqueda, filtroCategoria, sortBy, sortDir }],
    buildUrl
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [lotesModal, setLotesModal] = useState(null);
  const [detail, setDetail] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: emptyForm });

  const { data: lotesData, isLoading: loadingLotes, isError: lotesError, error: lotesErrorObj } = useQuery({
    queryKey: ['lotes', 'por-producto', lotesModal?.id],
    queryFn: () => api.get(`/lotes/por-producto?productoId=${lotesModal.id}`),
    enabled: !!lotesModal,
  });

  const invalidateProductoData = () => {
    queryClient.invalidateQueries({ queryKey: ['productos'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['recetas'] });
    queryClient.invalidateQueries({ queryKey: ['lotes'] });
  };

  const saveMutation = useMutation({
    mutationFn: (body) => (editing
      ? api.put(`/productos/${editing.id}`, body)
      : api.post('/productos', body)),
    onSuccess: () => {
      setModalOpen(false);
      invalidateProductoData();
    },
    onError: (err) => notify(err, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/productos/${id}`),
    onSuccess: () => {
      setDeleteTarget(null);
      invalidateProductoData();
    },
    onError: (err) => notify(err, 'error'),
  });

  const openCreate = useCallback(() => {
    setEditing(null);
    reset(emptyForm);
    setModalOpen(true);
  }, [reset]);

  const openEdit = useCallback((pt) => {
    setEditing(pt);
    reset({
      nombre: pt.nombre,
      precioVenta: String(pt.precioVenta),
      stockEnDeposito: pt.stockEnDeposito ?? '',
      stockMinimo: pt.stockMinimo ?? '',
      categoriaId: pt.categoriaId ?? '',
    });
    setModalOpen(true);
  }, [reset]);

  const onSubmit = async (values) => {
    const body = {
      nombre: values.nombre.trim(),
      precioVenta: Number(values.precioVenta),
      stockEnDeposito: values.stockEnDeposito === '' || values.stockEnDeposito == null ? null : Number(values.stockEnDeposito),
      stockMinimo: values.stockMinimo === '' || values.stockMinimo == null ? null : Number(values.stockMinimo),
      categoriaId: values.categoriaId === '' || values.categoriaId == null ? null : Number(values.categoriaId),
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

  const openLotes = useCallback((pt) => {
    setLotesModal(pt);
  }, []);

  const columns = useMemo(() => [
    { key: 'id', label: 'ID' },
    {
      key: 'nombre',
      label: 'Producto',
      render: (r) => (
        <ProductCell
          name={r.nombre}
          subtitle={r.categoriaNombre}
          onClick={() => setDetail(r)}
        />
      ),
    },
    {
      key: 'precioVenta',
      label: 'Precio',
      align: 'right',
      render: (r) => `$${r.precioVenta.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`,
    },
    {
      key: 'stockEnDeposito',
      label: 'En depósito',
      align: 'right',
      render: (row) => (
        <StockCell
          value={row.stockEnDeposito}
          min={row.stockMinimo}
          display={`${row.stockEnDeposito} u`}
        />
      ),
    },
    {
      key: 'stockConsignado',
      label: 'Consignado',
      align: 'right',
      render: (r) => `${r.stockConsignado ?? 0} u`,
    },
    {
      key: 'stockMinimo',
      label: 'Mínimo',
      align: 'right',
      render: (r) => (r.stockMinimo != null ? `${r.stockMinimo} u` : '—'),
    },
    {
      key: 'estado',
      label: 'Estado',
      render: (r) => {
        const status = stockStatus(r.stockEnDeposito, r.stockMinimo);
        return <Badge tone={status.tone}>{status.label}</Badge>;
      },
    },
    {
      key: 'acciones',
      label: '',
      render: (row) => (
        <ActionMenu actions={[
          { label: 'Editar', onClick: () => openEdit(row) },
          { label: 'Ver vencimientos', onClick: () => openLotes(row) },
          { label: 'Eliminar', onClick: () => setDeleteTarget(row) },
        ]} />
      ),
    },
  ], [openEdit, openLotes]);

  const toolbar = (
      <div className={styles.filters} role="search" aria-label="Buscar y filtrar productos">
        <input
          type="search"
          placeholder="Buscar por nombre…"
          aria-label="Buscar productos por nombre"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className={styles.searchInput}
        />
        <select
          value={filtroCategoria}
          onChange={(e) => setFiltroCategoria(e.target.value)}
          aria-label="Filtrar por categoría"
          className={styles.filterSelect}
        >
          <option value="">Todas las categorías</option>
          {categorias?.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre}</option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Ordenar productos"
          className={styles.filterSelect}
        >
          <option value="nombre">Ordenar por nombre</option>
          <option value="precioVenta">Ordenar por precio</option>
          <option value="stockEnDeposito">Ordenar por stock en depósito</option>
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
  if (error && !data) return <p className={styles.errorMsg}>No se pudieron cargar los productos: {error.message}</p>;

  const handleExport = async () => {
    try {
      const params = new URLSearchParams();
      if (busqueda) params.set('nombre', busqueda);
      if (filtroCategoria) params.set('categoriaId', filtroCategoria);
      params.set('sortBy', sortBy);
      params.set('sortDir', sortDir);
      const full = await api.get(`/productos?${params}`);
      const exported = downloadCSV(full, [
        { key: 'nombre', label: 'Nombre' },
        { key: 'categoriaNombre', label: 'Categoría' },
        { key: 'precioVenta', label: 'Precio de Venta' },
        { key: 'stockEnDeposito', label: 'En Depósito' },
        { key: 'stockConsignado', label: 'Consignado' },
        { key: 'stockMinimo', label: 'Stock Mínimo' },
      ], 'productos.csv');
      if (!exported) notify('No hay datos para exportar.', 'warning');
    } catch (err) {
      notify(err, 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Productos"
        description="Administración del catálogo, precios y stock en depósito."
      >
        <Button variant="ghost" onClick={handleExport}>
          <Icon name="download" size={16} />
          Exportar CSV
        </Button>
        <Button onClick={openCreate}>
          <Icon name="plus" size={16} />
          Nuevo producto
        </Button>
      </PageHeader>

      {error && <p className={styles.errorMsg}>No se pudieron actualizar los productos: {error.message}</p>}

      <Table toolbar={toolbar} columns={columns} data={data ?? []} sentinelRef={sentinelRef} emptyMessage="No hay productos registrados." />

      {loading && hasMore && <p className={styles.loadingMore}>Cargando más resultados…</p>}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar producto' : 'Nuevo producto'}>
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          <FormField label="Nombre o variante" error={errors.nombre?.message}>
            <input {...register('nombre', { required: 'Requerido' })} autoFocus />
          </FormField>
          <FormField label="Precio de venta ($)" error={errors.precioVenta?.message}>
            <input
              type="number"
              step="any"
              min="0"
              {...register('precioVenta', { required: 'Requerido', validate: validatePositive })}
            />
          </FormField>
          <FormField label="Categoría (opcional)">
            <select {...register('categoriaId')}>
              <option value="">Sin categoría</option>
              {categorias?.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </select>
          </FormField>
          <FormField label={editing ? 'Stock en depósito (ajuste manual)' : 'Stock inicial en depósito'} error={errors.stockEnDeposito?.message}>
            <input
              type="number"
              step="any"
              min="0"
              {...register('stockEnDeposito', { validate: validateNonNegative })}
              placeholder={editing ? 'Dejar vacío para mantener el stock actual' : 'Dejar vacío para iniciar en 0'}
            />
          </FormField>
          <FormField label="Stock mínimo (opcional)" error={errors.stockMinimo?.message}>
            <input
              type="number"
              step="any"
              min="0"
              {...register('stockMinimo', { validate: validateNonNegative })}
            />
          </FormField>
          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Guardar producto'}</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!lotesModal} onClose={() => setLotesModal(null)} title={`Vencimientos de ${lotesModal?.nombre ?? ''}`}>
        {loadingLotes ? <Loading /> : lotesError ? (
          <p className={styles.errorMsg}>No se pudieron cargar los vencimientos: {lotesErrorObj.message}</p>
        ) : (
          lotesData && lotesData.length > 0 ? (
            <table className={styles.lotesTable}>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Fecha de producción</th>
                  <th>Cantidad</th>
                  <th>Días de vigencia</th>
                  <th>Fecha de vencimiento</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {lotesData.map((l) => {
                  const vencido = l.fechaVencimiento && new Date(l.fechaVencimiento) < new Date();
                  return (
                    <tr key={l.id} className={vencido ? styles.vencidoRow : undefined}>
                      <td data-label="ID">{l.id}</td>
                      <td data-label="Fecha de producción">{l.fecha}</td>
                      <td data-label="Cantidad">{l.cantidadFabricada} u</td>
                      <td data-label="Días de vigencia">{l.diasVigencia ?? '—'}</td>
                      <td data-label="Fecha de vencimiento">{l.fechaVencimiento ?? 'Imperecedero'}</td>
                      <td data-label="Estado">
                        <Badge tone={vencido ? 'out' : 'ok'}>{vencido ? 'Vencido' : 'Vigente'}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p>No hay lotes registrados para este producto.</p>
          )
        )}
      </Modal>

      <DetailModal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? detail.nombre : 'Detalle de producto'}
        subtitle={detail ? `Producto terminado · ID ${detail.id}` : ''}
      >
        {detail && (
          <>
            <DetailList>
              <DetailItem label="Categoría">{detail.categoriaNombre ?? 'Sin categoría'}</DetailItem>
              <DetailItem label="Precio de venta">
                ${Number(detail.precioVenta).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </DetailItem>
              <DetailItem label="En depósito">{detail.stockEnDeposito} u</DetailItem>
              <DetailItem label="Consignado">{detail.stockConsignado ?? 0} u</DetailItem>
              <DetailItem label="Stock total">{detail.stockTotal ?? ((detail.stockEnDeposito ?? 0) + (detail.stockConsignado ?? 0))} u</DetailItem>
              <DetailItem label="Stock mínimo">
                {detail.stockMinimo != null ? `${detail.stockMinimo} u` : 'Sin mínimo'}
              </DetailItem>
              <DetailItem label="Estado">
                <Badge tone={stockStatus(detail.stockEnDeposito, detail.stockMinimo).tone}>
                  {stockStatus(detail.stockEnDeposito, detail.stockMinimo).label}
                </Badge>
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
        title="Eliminar producto"
        message={`Se eliminará "${deleteTarget?.nombre}". Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar producto"
      />
    </div>
  );
}
