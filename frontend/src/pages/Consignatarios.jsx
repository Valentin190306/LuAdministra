import { useState, useCallback, useMemo } from 'react';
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
import styles from './Consignatarios.module.css';

const emptyForm = { nombre: '', contacto: '' };

export default function Consignatarios() {
  const { notify } = useNotify();
  const queryClient = useQueryClient();

  const { data, isLoading: loading, error } = useQuery({
    queryKey: ['consignatarios'],
    queryFn: () => api.get('/consignatarios'),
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

  const saveMutation = useMutation({
    mutationFn: (body) => (editing
      ? api.put(`/consignatarios/${editing.id}`, body)
      : api.post('/consignatarios', body)),
    onSuccess: () => {
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['consignatarios'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/consignatarios/${id}`),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['consignatarios'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const openCreate = useCallback(() => {
    setEditing(null);
    reset(emptyForm);
    setModalOpen(true);
  }, [reset]);

  const openEdit = useCallback((c) => {
    setEditing(c);
    reset({ nombre: c.nombre, contacto: c.contacto ?? '' });
    setModalOpen(true);
  }, [reset]);

  const onSubmit = async (values) => {
    const body = {
      nombre: values.nombre.trim(),
      contacto: values.contacto.trim() || null,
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
      label: 'Nombre',
      render: (r) => (
        <EntityCell
          icon="user"
          name={r.nombre}
          subtitle={r.contacto ?? 'Sin contacto registrado'}
          onClick={() => setDetail(r)}
          ariaLabel={`Ver detalle de ${r.nombre}`}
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
  if (error) return <p className={styles.errorMsg}>No se pudieron cargar los consignatarios: {error.message}</p>;

  return (
    <div>
      <PageHeader
        title="Consignatarios"
        description="Directorio de consignatarias y datos de contacto."
      >
        <Button variant="ghost" onClick={() => {
          const exported = downloadCSV(data, [
            { key: 'nombre', label: 'Nombre' },
            { key: 'contacto', label: 'Contacto' },
          ], 'consignatarios.csv');
          if (!exported) notify('No hay datos para exportar.', 'warning');
        }}>
          <Icon name="download" size={16} />
          Exportar CSV
        </Button>
        <Button onClick={openCreate}>
          <Icon name="plus" size={16} />
          Nuevo consignatario
        </Button>
      </PageHeader>

      <Table columns={columns} data={data} emptyMessage="No hay consignatarios registrados." />

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar consignatario' : 'Nuevo consignatario'}>
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          <FormField label="Nombre" error={errors.nombre?.message}>
            <input {...register('nombre', { required: 'Requerido' })} autoFocus />
          </FormField>
          <FormField label="Contacto (opcional)">
            <input {...register('contacto')} placeholder="Teléfono, correo electrónico, etc." />
          </FormField>
          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Guardar consignatario'}</Button>
          </div>
        </form>
      </Modal>

      <DetailModal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? detail.nombre : 'Detalle de consignatario'}
        subtitle={detail ? `ID ${detail.id}` : ''}
      >
        {detail && (
          <>
            <DetailList>
              <DetailItem label="Nombre">{detail.nombre}</DetailItem>
              <DetailItem label="Contacto">{detail.contacto ?? 'Sin contacto registrado'}</DetailItem>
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
        title="Eliminar consignatario"
        message={`Se eliminará "${deleteTarget?.nombre}". Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar consignatario"
      />
    </div>
  );
}
