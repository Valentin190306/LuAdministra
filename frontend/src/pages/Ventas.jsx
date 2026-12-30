import { useState, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useFieldArray } from 'react-hook-form';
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

  useOpenCreateFromQuery(openCreate);

  const addLinea = useCallback(() => {
    append({ productoId: '', cantidad: '' });
    clearErrors('lineas');
  }, [append, clearErrors]);

  const removeLinea = useCallback((index) => {
    remove(index);
    clearErrors('lineas');
  }, [remove, clearErrors]);

  const onSubmit = async (values) => {
    const lineas = values.lineas ?? [];
    const incompletas = lineas.some((l) =>
      (l.productoId && !(Number(l.cantidad) > 0))
      || (!l.productoId && Number(l.cantidad) > 0)
    );
    if (incompletas) {
      setError('lineas', { type: 'manual', message: 'Complete producto y una cantidad mayor a 0 en cada línea.' });
      return;
    }
    const valid = lineas.filter((l) => l.productoId && Number(l.cantidad) > 0);
    if (valid.length === 0) {
      setError('lineas', { type: 'manual', message: 'Agregue al menos un producto con cantidad mayor a 0.' });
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
    {
      key: 'fecha',
      label: 'Fecha',
      render: (r) => (
        <EntityCell
          icon="receipt"
          name={r.fecha}
          subtitle={`Venta #${r.id}`}
          onClick={() => setDetailVenta(r)}
          ariaLabel={`Ver detalle de la venta #${r.id} del ${r.fecha}`}
        />
      ),
    },
    {
      key: 'origen',
      label: 'Origen',
      render: (r) => (
        r.deRendicion
          ? <Badge tone="violet">Rendición</Badge>
          : <Badge tone="neutral">Venta directa</Badge>
      ),
    },
    {
      key: 'cantidadDeProductos',
      label: 'Productos',
      align: 'right',
      render: (r) => `${r.lineas.length} u`,
    },
    {
      key: 'total',
      label: 'Total',
      align: 'right',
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

  const toolbar = (
      <div className={styles.filters} role="search" aria-label="Filtrar y ordenar ventas">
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
              aria-label="Ordenar ventas"
            >
              <option value="fecha">Ordenar por fecha</option>
              <option value="cantidadDeProductos">Ordenar por cantidad de productos</option>
              <option value="total">Ordenar por total</option>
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
  if (error && !data) return <p className={styles.errorMsg}>No se pudieron cargar las ventas: {error.message}</p>;

  return (
    <div>
      <PageHeader
        title="Ventas"
        description="Registro y consulta de ventas. Al registrar una venta se descuenta automáticamente el stock de cada producto."
      >
        <Button variant="ghost" onClick={() => {
          const exported = downloadCSV(data?.map((v) => ({
            id: v.id,
            fecha: v.fecha,
            cantidadDeProductos: v.lineas.length,
            total: v.total,
            lineasIds: v.lineas.map((l) => l.id).join('; '),
            productos: v.lineas.map((l) => `${l.productoNombre} (${l.cantidad})`).join('; '),
          })) ?? [], [
            { key: 'id', label: 'ID' },
            { key: 'fecha', label: 'Fecha' },
            { key: 'cantidadDeProductos', label: 'Productos' },
            { key: 'total', label: 'Total' },
            { key: 'lineasIds', label: 'IDs de líneas' },
            { key: 'productos', label: 'Productos' },
          ], 'ventas.csv');
          if (!exported) notify('No hay datos para exportar.', 'warning');
        }}>
          <Icon name="download" size={16} />
          Exportar CSV
        </Button>
        <Button onClick={openCreate}>
          <Icon name="plus" size={16} />
          Registrar venta
        </Button>
      </PageHeader>

      {error && <p className={styles.errorMsg}>No se pudieron actualizar las ventas: {error.message}</p>}

      <Table
        toolbar={toolbar}
        columns={columns}
        data={data ?? []}
        sentinelRef={sentinelRef}
        emptyMessage="No hay ventas registradas."
      />

      {loading && hasMore && <p className={styles.loadingMore}>Cargando más resultados…</p>}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Registrar venta">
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
                  <FormField label={i === 0 ? 'Producto terminado' : undefined}>
                    <select
                      {...productoReg}
                      onChange={(e) => { productoReg.onChange(e); clearErrors('lineas'); }}
                    >
                      <option value="">Seleccionar…</option>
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
                        <button type="button" className={styles.removeBtn} onClick={() => removeLinea(i)} aria-label="Quitar producto de la venta">&times;</button>
                      )}
                    </div>
                  </FormField>
                </div>
              );
            })}
          </div>

          {(errors.lineas?.root?.message ?? errors.lineas?.message) && (
            <p className={styles.inlineError}>{errors.lineas?.root?.message ?? errors.lineas?.message}</p>
          )}

          <div>
            <Button variant="ghost" type="button" onClick={addLinea}>Agregar producto</Button>
          </div>

          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Registrar venta'}</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!detailVenta} onClose={() => setDetailVenta(null)} title={detailVenta ? `Venta del ${detailVenta.fecha}` : ''}>
        <div className={styles.detailContent}>
          <table className={styles.detailTable}>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Cantidad</th>
                <th>Precio unitario</th>
                <th>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {detailVenta?.lineas.map((l) => (
                <tr key={l.id}>
                  <td data-label="Producto">{l.productoNombre}</td>
                  <td data-label="Cantidad">{l.cantidad} u</td>
                  <td data-label="Precio unitario">${Number(l.precioUnitario).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
                  <td data-label="Subtotal">${(l.cantidad * l.precioUnitario).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.detailTotal}>Total: ${Number(detailVenta?.total ?? 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</p>
          {detailVenta?.deRendicion && (
            <p className={styles.detailNotice}>Esta venta se originó en una rendición de consignación y no puede eliminarse.</p>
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
        title="Eliminar venta"
        message={`Se eliminará la venta del ${deleteTarget?.fecha} y se revertirá el stock de todos los productos incluidos.`}
        confirmLabel="Eliminar venta"
      />
    </div>
  );
}
