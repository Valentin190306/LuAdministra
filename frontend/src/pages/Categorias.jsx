import { useState, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { api } from '../api/client';
import Table from '../components/ui/Table';
import Button from '../components/ui/Button';
import ActionMenu from '../components/ui/ActionMenu';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FormField from '../components/ui/FormField';
import Loading from '../components/ui/Loading';
import { downloadCSV } from '../utils/csv';
import { useNotify } from '../context/NotificationContext';
import styles from './Categorias.module.css';

const TIPOS = {
  MATERIA_PRIMA: { label: 'Materia Prima', subtitle: 'de Materias Primas', csvName: 'categorias-materias-primas.csv' },
  PRODUCTO: { label: 'Producto', subtitle: 'de Productos', csvName: 'categorias-productos.csv' },
};

const emptyForm = { nombre: '', categoriaPadreId: '' };

export default function Categorias() {
  const { notify } = useNotify();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const tipo = searchParams.get('tipo') || 'MATERIA_PRIMA';
  const tipoInfo = TIPOS[tipo] || TIPOS.MATERIA_PRIMA;

  const { data, isLoading: loading, error } = useQuery({
    queryKey: ['categorias', tipo],
    queryFn: () => api.get(`/categorias?tipo=${tipo}`),
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: emptyForm });

  const setTipo = useCallback((newTipo) => {
    setSearchParams({ tipo: newTipo });
  }, [setSearchParams]);

  const saveMutation = useMutation({
    mutationFn: (body) => (editing
      ? api.put(`/categorias/${editing.id}`, body)
      : api.post('/categorias', body)),
    onSuccess: () => {
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      queryClient.invalidateQueries({ queryKey: ['materias-primas'] });
      queryClient.invalidateQueries({ queryKey: ['productos'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, tipo: tipoActual }) => api.delete(`/categorias/${id}?tipo=${tipoActual}`),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      queryClient.invalidateQueries({ queryKey: ['materias-primas'] });
      queryClient.invalidateQueries({ queryKey: ['productos'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const openCreate = useCallback(() => {
    setEditing(null);
    reset(emptyForm);
    setModalOpen(true);
  }, [reset]);

  const openEdit = useCallback((cat) => {
    setEditing(cat);
    reset({ nombre: cat.nombre, categoriaPadreId: cat.categoriaPadreId ?? '' });
    setModalOpen(true);
  }, [reset]);

  const onSubmit = async (values) => {
    const body = {
      nombre: values.nombre.trim(),
      categoriaPadreId: values.categoriaPadreId === '' ? null : Number(values.categoriaPadreId),
      tipo,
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
      await deleteMutation.mutateAsync({ id: deleteTarget.id, tipo });
    } catch {
      // El error se notifica desde onError de la mutación.
    }
  };

  const columns = useMemo(() => [
    { key: 'id', label: 'ID' },
    { key: 'nombre', label: 'Nombre' },
    { key: 'categoriaPadreNombre', label: 'Categoría Padre', render: (r) => r.categoriaPadreNombre ?? '—' },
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

  if (loading) return <Loading />;
  if (error) return <p className={styles.errorMsg}>Error al cargar: {error.message}</p>;

  return (
    <div>
      <div className={styles.tabs}>
        {Object.entries(TIPOS).map(([key, info]) => (
          <button
            key={key}
            className={`${styles.tab} ${tipo === key ? styles.active : ''}`}
            onClick={() => setTipo(key)}
          >
            {info.label}
          </button>
        ))}
      </div>

      <div className={styles.header}>
        <h1 className={styles.pageTitle}>Categorías {tipoInfo.subtitle}</h1>
        <div className={styles.headerActions}>
          <Button variant="ghost" onClick={() => downloadCSV(data, [
            { key: 'nombre', label: 'Nombre' },
            { key: 'categoriaPadreNombre', label: 'Categoría Padre' },
          ], tipoInfo.csvName)}>Exportar CSV</Button>
          <Button onClick={openCreate}>Nueva Categoría</Button>
        </div>
      </div>

      <Table columns={columns} data={data} />

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Categoría' : 'Nueva Categoría'}>
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          <FormField label="Nombre" error={errors.nombre?.message}>
            <input {...register('nombre', { required: 'Requerido' })} autoFocus />
          </FormField>
          <FormField label="Categoría Padre (opcional)">
            <select {...register('categoriaPadreId')}>
              <option value="">Ninguna (categoría raíz)</option>
              {data?.filter((c) => c.id !== editing?.id)?.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </select>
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
        title="Eliminar Categoría"
        message={`¿Eliminar "${deleteTarget?.nombre}"?`}
      />
    </div>
  );
}
