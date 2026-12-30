import { useState, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { api } from '../api/client';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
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
import { useNotify } from '../context/NotificationContext';
import styles from './MateriasPrimas.module.css';

const emptyForm = { nombre: '', unidadMedida: '', stockActual: '', stockMinimo: '', categoriaId: '' };

function validateNonNegative(value) {
  if (value === '' || value == null) return true;
  return Number(value) >= 0 || 'No puede ser negativo';
}

function stockStatus(stock, minimo) {
  if (Number(stock) <= 0) return { label: 'Sin stock', tone: 'out' };
  if (minimo != null && Number(stock) < Number(minimo)) return { label: 'Stock bajo', tone: 'low' };
  if (minimo == null) return { label: 'Sin mínimo', tone: 'neutral' };
  return { label: 'Disponible', tone: 'ok' };
}

export default function MateriasPrimas() {
  const { notify } = useNotify();
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [sortBy, setSortBy] = useState('nombre');
  const [sortDir, setSortDir] = useState('asc');

  const { data: categorias } = useQuery({
    queryKey: ['categorias', 'MATERIA_PRIMA'],
    queryFn: () => api.get('/categorias?tipo=MATERIA_PRIMA'),
  });

  const buildUrl = useCallback((page, size) => {
    const params = new URLSearchParams();
    if (busqueda) params.set('nombre', busqueda);
    if (filtroCategoria) params.set('categoriaId', filtroCategoria);
    params.set('sortBy', sortBy);
    params.set('sortDir', sortDir);
    params.set('page', page);
    params.set('size', size);
    return `/materias-primas?${params}`;
  }, [busqueda, filtroCategoria, sortBy, sortDir]);

  const { data, loading, hasMore, error, sentinelRef } = useInfiniteScroll(
    ['materias-primas', { busqueda, filtroCategoria, sortBy, sortDir }],
    buildUrl
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [detail, setDetail] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: emptyForm });

  const saveMutation = useMutation({
    mutationFn: (body) => (editing
      ? api.put(`/materias-primas/${editing.id}`, body)
      : api.post('/materias-primas', body)),
    onSuccess: () => {
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['materias-primas'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/materias-primas/${id}`),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['materias-primas'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const openCreate = useCallback(() => {
    setEditing(null);
    reset(emptyForm);
    setModalOpen(true);
  }, [reset]);

  const openEdit = useCallback((mp) => {
    setEditing(mp);
    reset({
      nombre: mp.nombre,
      unidadMedida: mp.unidadMedida,
      stockActual: mp.stockActual ?? '',
      stockMinimo: mp.stockMinimo ?? '',
      categoriaId: mp.categoriaId ?? '',
    });
    setModalOpen(true);
  }, [reset]);

  const onSubmit = async (values) => {
    const body = {
      nombre: values.nombre.trim(),
      unidadMedida: values.unidadMedida.trim(),
      stockActual: values.stockActual === '' || values.stockActual == null ? null : Number(values.stockActual),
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

  const columns = useMemo(() => [
    { key: 'id', label: 'ID' },
    {
      key: 'nombre',
      label: 'Materia prima',
      render: (r) => (
        <ProductCell
          icon="leaf"
          name={r.nombre}
          subtitle={r.categoriaNombre}
          onClick={() => setDetail(r)}
        />
      ),
    },
    { key: 'unidadMedida', label: 'Unidad de medida' },
    {
      key: 'stockActual',
      label: 'Stock actual',
      align: 'right',
      render: (row) => (
        <StockCell
          value={row.stockActual}
          min={row.stockMinimo}
          display={`${row.stockActual} ${row.unidadMedida}`}
        />
      ),
    },
    {
      key: 'stockMinimo',
      label: 'Stock mínimo',
      align: 'right',
      render: (r) => (r.stockMinimo != null ? `${r.stockMinimo} ${r.unidadMedida}` : '—'),
    },
    {
      key: 'estado',
      label: 'Estado',
      render: (r) => {
        const status = stockStatus(r.stockActual, r.stockMinimo);
        return <Badge tone={status.tone}>{status.label}</Badge>;
      },
    },
    {
      key: 'acciones',
      label: '',
      render: (row) => (
        <ActionMenu actions={[
          { label: 'Editar', onClick: () => openEdit(row) },
          { label: 'Eliminar', onClick: () => setDeleteTarget(row) },
        ]} />
      ),
    },
  ], [openEdit]);

  const toolbar = (
      <div className={styles.filters} role="search" aria-label="Buscar y filtrar materias primas">
        <input
          type="search"
          placeholder="Buscar por nombre…"
          aria-label="Buscar materias primas por nombre"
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
          aria-label="Ordenar materias primas"
          className={styles.filterSelect}
        >
          <option value="nombre">Ordenar por nombre</option>
          <option value="stockActual">Ordenar por stock</option>
          <option value="unidadMedida">Ordenar por unidad</option>
          <option value="ultimaCompraFecha">Ordenar por última compra (fecha)</option>
          <option value="ultimaCompraPrecio">Ordenar por última compra (precio)</option>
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
  if (error && !data) return <p className={styles.errorMsg}>No se pudieron cargar las materias primas: {error.message}</p>;

  const handleExport = async () => {
    try {
      const params = new URLSearchParams();
      if (busqueda) params.set('nombre', busqueda);
      if (filtroCategoria) params.set('categoriaId', filtroCategoria);
      params.set('sortBy', sortBy);
      params.set('sortDir', sortDir);
      const full = await api.get(`/materias-primas?${params}`);
      const exported = downloadCSV(full, [
        { key: 'nombre', label: 'Nombre' },
        { key: 'categoriaNombre', label: 'Categoría' },
        { key: 'unidadMedida', label: 'Unidad de Medida' },
        { key: 'stockActual', label: 'Stock Actual' },
        { key: 'stockMinimo', label: 'Stock Mínimo' },
      ], 'materias-primas.csv');
      if (!exported) notify('No hay datos para exportar.', 'warning');
    } catch (err) {
      notify(err, 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Materias primas"
        description="Control de insumos, unidades, stock disponible y niveles mínimos."
      >
        <Button variant="ghost" onClick={handleExport}>
          <Icon name="download" size={16} />
          Exportar CSV
        </Button>
        <Button onClick={openCreate}>
          <Icon name="plus" size={16} />
          Nueva materia prima
        </Button>
      </PageHeader>

      {error && <p className={styles.errorMsg}>No se pudieron actualizar las materias primas: {error.message}</p>}

      <Table toolbar={toolbar} columns={columns} data={data ?? []} sentinelRef={sentinelRef} emptyMessage="No hay materias primas registradas." />

      {loading && hasMore && <p className={styles.loadingMore}>Cargando más resultados…</p>}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar materia prima' : 'Nueva materia prima'}>
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          <FormField label="Nombre" error={errors.nombre?.message}>
            <input {...register('nombre', { required: 'Requerido' })} autoFocus />
          </FormField>
          <FormField label="Unidad de medida" error={errors.unidadMedida?.message}>
            <select {...register('unidadMedida', { required: 'Requerido' })}>
              <option value="">Seleccionar…</option>
              <option value="gramos">Gramos</option>
              <option value="kg">Kilogramos</option>
              <option value="ml">Mililitros</option>
              <option value="litros">Litros</option>
              <option value="mg">Miligramos</option>
              <option value="unidades">Unidades</option>
              <option value="unidad">Unidad</option>
              <option value="cucharadas">Cucharadas</option>
              <option value="gotas">Gotas</option>
            </select>
          </FormField>
          <FormField label="Categoría (opcional)">
            <select {...register('categoriaId')}>
              <option value="">Sin categoría</option>
              {categorias?.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </select>
          </FormField>
          <FormField label={editing ? 'Stock actual (ajuste manual)' : 'Stock inicial'} error={errors.stockActual?.message}>
            <input
              type="number"
              step="any"
              min="0"
              {...register('stockActual', { validate: validateNonNegative })}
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
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Guardar materia prima'}</Button>
          </div>
        </form>
      </Modal>

      <DetailModal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? detail.nombre : 'Detalle de materia prima'}
        subtitle={detail ? `Materia prima · ID ${detail.id}` : ''}
      >
        {detail && (
          <>
            <DetailList>
              <DetailItem label="Categoría">{detail.categoriaNombre ?? 'Sin categoría'}</DetailItem>
              <DetailItem label="Unidad de medida">{detail.unidadMedida}</DetailItem>
              <DetailItem label="Stock actual">{detail.stockActual} {detail.unidadMedida}</DetailItem>
              <DetailItem label="Stock mínimo">
                {detail.stockMinimo != null ? `${detail.stockMinimo} ${detail.unidadMedida}` : 'Sin mínimo'}
              </DetailItem>
              <DetailItem label="Estado">
                <Badge tone={stockStatus(detail.stockActual, detail.stockMinimo).tone}>
                  {stockStatus(detail.stockActual, detail.stockMinimo).label}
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
        title="Eliminar materia prima"
        message={`Se eliminará "${deleteTarget?.nombre}". Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar materia prima"
      />
    </div>
  );
}
