import { useState, useCallback, useMemo } from 'react';
import { api } from '../api/client';
import { useApi } from '../hooks/useApi';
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
  const [sortBy, setSortBy] = useState('fecha');
  const [sortDir, setSortDir] = useState('desc');
  const [desde, setDesde] = useState(monthAgo());
  const [hasta, setHasta] = useState(todayStr());
  const [usarPeriodo, setUsarPeriodo] = useState(false);
  const { data: ptList, refetch: refetchProductos } = useApi('/productos');

  const buildUrl = useCallback((page, size) => {
    if (usarPeriodo) {
      return `/lotes/periodo?desde=${desde}&hasta=${hasta}&page=${page}&size=${size}`;
    }
    return `/lotes?page=${page}&size=${size}&sortBy=${sortBy}&sortDir=${sortDir}`;
  }, [sortBy, sortDir, usarPeriodo, desde, hasta]);

  const { data, loading, hasMore, error, sentinelRef, refetch } = useInfiniteScroll(buildUrl);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(createEmptyForm);
  const [errores, setErrores] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const openCreate = useCallback(() => {
    setForm(createEmptyForm());
    setErrores({});
    setModalOpen(true);
  }, []);

  function validar() {
    const e = {};
    if (!form.productoId) e.productoId = 'Requerido';
    if (!form.cantidadFabricada) e.cantidadFabricada = 'Requerido';
    setErrores(e);
    return Object.keys(e).length === 0;
  }

  const handleSave = useCallback(async (e) => {
    e.preventDefault();
    if (!validar()) return;
    setSaving(true);
    try {
      await api.post('/lotes', {
        productoId: Number(form.productoId),
        fecha: form.fecha,
        cantidadFabricada: Number(form.cantidadFabricada),
        diasVigencia: form.diasVigencia === '' ? null : Number(form.diasVigencia),
      });
      setModalOpen(false);
      refetch();
      refetchProductos();
    } catch (err) {
      notify(err, 'error');
    } finally {
      setSaving(false);
    }
  }, [form, refetch, refetchProductos]);

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/lotes/${deleteTarget.id}`);
      setDeleteTarget(null);
      refetch();
      refetchProductos();
    } catch (err) {
      notify(err, 'error');
    }
  }, [deleteTarget, refetch, refetchProductos]);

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
        <form onSubmit={handleSave} className={styles.form} noValidate>
          <FormField label="Producto" error={errores.productoId}>
            <select value={form.productoId} onChange={(e) => { setForm({ ...form, productoId: e.target.value }); setErrores((prev) => ({ ...prev, productoId: undefined })); }}>
              <option value="">Seleccionar...</option>
              {ptList?.map((pt) => (
                <option key={pt.id} value={pt.id}>{pt.nombre}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Fecha">
            <input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} />
          </FormField>
          <FormField label="Cantidad Fabricada" error={errores.cantidadFabricada}>
            <input type="number" step="any" min="0" value={form.cantidadFabricada} onChange={(e) => { setForm({ ...form, cantidadFabricada: e.target.value }); setErrores((prev) => ({ ...prev, cantidadFabricada: undefined })); }} />
          </FormField>
          <FormField label="Días de vigencia (opcional)">
            <input type="number" min="1" step="1" value={form.diasVigencia} onChange={(e) => setForm({ ...form, diasVigencia: e.target.value })} placeholder="Ej: 365" />
          </FormField>
          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</Button>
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
