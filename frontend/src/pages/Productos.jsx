import { useState, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { api } from '../api/client';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useNotify } from '../context/NotificationContext';
import Table from '../components/ui/Table';
import Button from '../components/ui/Button';
import ActionMenu from '../components/ui/ActionMenu';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FormField from '../components/ui/FormField';
import Loading from '../components/ui/Loading';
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

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: emptyForm });

  const { data: lotesData, isLoading: loadingLotes } = useQuery({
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
    { key: 'nombre', label: 'Nombre' },
    {
      key: 'precioVenta',
      label: 'Precio de Venta',
      render: (r) => `$${r.precioVenta.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`,
    },
    {
      key: 'stockEnDeposito',
      label: 'En Depósito',
      render: (row) => (
        <span className={row.stockMinimo != null && row.stockEnDeposito < row.stockMinimo ? styles.lowStock : undefined}>
          {row.stockEnDeposito}
        </span>
      ),
    },
    {
      key: 'stockConsignado',
      label: 'Consignado',
      render: (r) => r.stockConsignado ?? 0,
    },
    { key: 'stockMinimo', label: 'Stock Mínimo', render: (r) => r.stockMinimo ?? '—' },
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

  if (loading && !data) return <Loading />;
  if (error && !data) return <p className={styles.errorMsg}>Error al cargar: {error.message}</p>;

  const handleExport = async () => {
    try {
      const params = new URLSearchParams();
      if (busqueda) params.set('nombre', busqueda);
      if (filtroCategoria) params.set('categoriaId', filtroCategoria);
      params.set('sortBy', sortBy);
      params.set('sortDir', sortDir);
      const full = await api.get(`/productos?${params}`);
      downloadCSV(full, [
        { key: 'nombre', label: 'Nombre' },
        { key: 'categoriaNombre', label: 'Categoría' },
        { key: 'precioVenta', label: 'Precio de Venta' },
        { key: 'stockEnDeposito', label: 'En Depósito' },
        { key: 'stockConsignado', label: 'Consignado' },
        { key: 'stockMinimo', label: 'Stock Mínimo' },
      ], 'productos.csv');
    } catch (err) {
      notify(err, 'error');
    }
  };

  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.pageTitle}>Productos</h1>
        <div className={styles.headerActions}>
          <Button variant="ghost" onClick={handleExport}>Exportar CSV</Button>
          <Button onClick={openCreate}>Nuevo Producto</Button>
        </div>
      </div>

      <div className={styles.filters}>
        <input
          type="text"
          placeholder="Buscar por nombre..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className={styles.searchInput}
        />
        <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
          <option value="">Todas las categorías</option>
          {categorias?.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre}</option>
          ))}
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          <option value="nombre">Ordenar por nombre</option>
          <option value="precioVenta">Ordenar por precio</option>
          <option value="stockEnDeposito">Ordenar por stock en depósito</option>
        </select>
        <Button variant="ghost" onClick={() => setSortDir((d) => d === 'asc' ? 'desc' : 'asc')}>
          {sortDir === 'asc' ? '↑ Asc' : '↓ Desc'}
        </Button>
      </div>

      {error && <p className={styles.errorMsg}>Error: {error.message}</p>}

      <Table columns={columns} data={data ?? []} sentinelRef={sentinelRef} emptyMessage="No hay productos. Creá uno primero." />

      {loading && hasMore && <p className={styles.loadingMore}>Cargando más...</p>}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Producto' : 'Nuevo Producto'}>
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          <FormField label="Nombre / Variante" error={errors.nombre?.message}>
            <input {...register('nombre', { required: 'Requerido' })} autoFocus />
          </FormField>
          <FormField label="Precio de Venta ($)" error={errors.precioVenta?.message}>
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
          <FormField label={editing ? 'Stock en Depósito (override manual)' : 'Stock Inicial en Depósito'} error={errors.stockEnDeposito?.message}>
            <input
              type="number"
              step="any"
              min="0"
              {...register('stockEnDeposito', { validate: validateNonNegative })}
              placeholder={editing ? 'Dejar vacío para mantener el actual' : 'Dejar vacío para iniciar en 0'}
            />
          </FormField>
          <FormField label="Stock Mínimo (opcional)" error={errors.stockMinimo?.message}>
            <input
              type="number"
              step="any"
              min="0"
              {...register('stockMinimo', { validate: validateNonNegative })}
            />
          </FormField>
          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando...' : 'Guardar'}</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!lotesModal} onClose={() => setLotesModal(null)} title={`Vencimientos - ${lotesModal?.nombre}`}>
        {loadingLotes ? <Loading /> : (
          lotesData && lotesData.length > 0 ? (
            <table className={styles.lotesTable}>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Fecha Producción</th>
                  <th>Cantidad</th>
                  <th>Días Vigencia</th>
                  <th>Fecha Vencimiento</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {lotesData.map((l) => {
                  const vencido = l.fechaVencimiento && new Date(l.fechaVencimiento) < new Date();
                  return (
                    <tr key={l.id} className={vencido ? styles.vencidoRow : undefined}>
                      <td data-label="ID">{l.id}</td>
                      <td data-label="Fecha Producción">{l.fecha}</td>
                      <td data-label="Cantidad">{l.cantidadFabricada} u</td>
                      <td data-label="Días Vigencia">{l.diasVigencia ?? '—'}</td>
                      <td data-label="Fecha Vencimiento">{l.fechaVencimiento ?? 'Imperecedero'}</td>
                      <td data-label="Estado">{vencido ? '⚠ Vencido' : '✓ Vigente'}</td>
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

      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Eliminar Producto"
        message={`¿Eliminar "${deleteTarget?.nombre}"? Esta acción no se puede deshacer.`}
      />
    </div>
  );
}
