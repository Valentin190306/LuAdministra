import { useState, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { api } from '../api/client';
import Table, { EntityCell } from '../components/ui/Table';
import Button from '../components/ui/Button';
import ActionMenu from '../components/ui/ActionMenu';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FormField from '../components/ui/FormField';
import Loading from '../components/ui/Loading';
import Icon from '../components/ui/Icon';
import PageHeader from '../components/ui/PageHeader';
import DetailModal, { DetailActions, DetailItem, DetailList } from '../components/ui/DetailModal';
import { downloadCSV } from '../utils/csv';
import { useNotify } from '../context/NotificationContext';
import styles from './Categorias.module.css';

const TIPOS = {
  MATERIA_PRIMA: { label: 'Materia prima', subtitle: 'de materias primas', csvName: 'categorias-materias-primas.csv' },
  PRODUCTO: { label: 'Producto', subtitle: 'de productos', csvName: 'categorias-productos.csv' },
};

const emptyForm = { nombre: '', categoriaPadreId: '' };

export default function Categorias() {
  const { notify } = useNotify();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const tipoParam = searchParams.get('tipo');
  const tipo = TIPOS[tipoParam] ? tipoParam : 'MATERIA_PRIMA';
  const tipoInfo = TIPOS[tipo];

  const { data, isLoading: loading, error } = useQuery({
    queryKey: ['categorias', tipo],
    queryFn: () => api.get(`/categorias?tipo=${tipo}`),
  });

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

  const setTipo = useCallback((newTipo) => {
    setDetail(null);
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
    {
      key: 'nombre',
      label: 'Nombre',
      render: (r) => (
        <EntityCell
          icon="folder"
          name={r.nombre}
          subtitle={r.categoriaPadreNombre ? `Categoría padre: ${r.categoriaPadreNombre}` : 'Sin categoría padre'}
          onClick={() => setDetail(r)}
          ariaLabel={`Ver detalle de la categoría ${r.nombre}`}
        />
      ),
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

  if (loading) return <Loading />;
  if (error) return <p className={styles.errorMsg}>No se pudieron cargar las categorías: {error.message}</p>;

  return (
    <div>
      <PageHeader
        title={`Categorías ${tipoInfo.subtitle}`}
        description="Organización jerárquica de materias primas y productos."
      >
        <Button variant="ghost" onClick={() => {
          const exported = downloadCSV(data, [
            { key: 'nombre', label: 'Nombre' },
            { key: 'categoriaPadreNombre', label: 'Categoría padre' },
          ], tipoInfo.csvName);
          if (!exported) notify('No hay datos para exportar.', 'warning');
        }}>
          <Icon name="download" size={16} />
          Exportar CSV
        </Button>
        <Button onClick={openCreate}>
          <Icon name="plus" size={16} />
          Nueva categoría
        </Button>
      </PageHeader>

      <div className={styles.tabs} role="tablist" aria-label="Tipo de categoría">
        {Object.entries(TIPOS).map(([key, info]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tipo === key}
            className={`${styles.tab} ${tipo === key ? styles.active : ''}`}
            onClick={() => setTipo(key)}
          >
            {info.label}
          </button>
        ))}
      </div>

      <Table columns={columns} data={data} emptyMessage="No hay categorías registradas." />

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar categoría' : 'Nueva categoría'}>
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          <FormField label="Nombre" error={errors.nombre?.message}>
            <input {...register('nombre', { required: 'Requerido' })} autoFocus />
          </FormField>
          <FormField label="Categoría padre (opcional)">
            <select {...register('categoriaPadreId')}>
              <option value="">Ninguna (categoría raíz)</option>
              {data?.filter((c) => c.id !== editing?.id)?.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </select>
          </FormField>
          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Guardar categoría'}</Button>
          </div>
        </form>
      </Modal>

      <DetailModal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? detail.nombre : 'Detalle de categoría'}
        subtitle={detail ? `Categoría ${tipoInfo.subtitle} · ID ${detail.id}` : ''}
      >
        {detail && (
          <>
            <DetailList>
              <DetailItem label="Nombre">{detail.nombre}</DetailItem>
              <DetailItem label="Tipo">{tipoInfo.label}</DetailItem>
              <DetailItem label="Categoría padre">{detail.categoriaPadreNombre ?? 'Sin categoría padre'}</DetailItem>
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
        title="Eliminar categoría"
        message={`Se eliminará "${deleteTarget?.nombre}". Los elementos asociados quedarán sin categoría y las subcategorías pasarán a ser categorías raíz.`}
        confirmLabel="Eliminar categoría"
      />
    </div>
  );
}
