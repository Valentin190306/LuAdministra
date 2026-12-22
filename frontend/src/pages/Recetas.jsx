import { useState, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useFieldArray } from 'react-hook-form';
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
import styles from './Recetas.module.css';

function createEmptyForm() {
  return { newPtId: '', detalles: [{ materiaPrimaId: '', cantidad: '' }], notas: '' };
}

export default function Recetas() {
  const { notify } = useNotify();
  const queryClient = useQueryClient();

  const { data: ptList, isLoading: ptLoading } = useQuery({
    queryKey: ['productos'],
    queryFn: () => api.get('/productos'),
  });
  const { data: mpList } = useQuery({
    queryKey: ['materias-primas'],
    queryFn: () => api.get('/materias-primas'),
  });
  const { data: allRecipes } = useQuery({
    queryKey: ['recetas'],
    queryFn: () => api.get('/recetas'),
  });

  const recipeLookup = useMemo(() => Object.fromEntries((allRecipes ?? []).map((r) => [r.productoId, r])), [allRecipes]);
  const mpLookup = useMemo(() => Object.fromEntries((mpList ?? []).map((mp) => [mp.id, mp.unidadMedida])), [mpList]);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPt, setSelectedPt] = useState(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: createEmptyForm() });

  const { fields, append, remove } = useFieldArray({ control, name: 'detalles' });

  const loadRecipe = useCallback(async (ptId) => {
    try {
      return await api.get(`/recetas/producto/${ptId}`);
    } catch {
      return null;
    }
  }, []);

  const openModal = useCallback((pt) => {
    setCreatingNew(false);
    setSelectedPt(pt);
    clearErrors();
    loadRecipe(pt.id).then((recipe) => {
      if (recipe) {
        reset({
          newPtId: '',
          detalles: recipe.detalles.map((d) => ({ materiaPrimaId: d.materiaPrimaId, cantidad: d.cantidad })),
          notas: recipe.notas ?? '',
        });
      } else {
        reset(createEmptyForm());
      }
      setModalOpen(true);
    });
  }, [loadRecipe, reset, clearErrors]);

  const openNewRecipe = useCallback(() => {
    setCreatingNew(true);
    setSelectedPt(null);
    clearErrors();
    reset(createEmptyForm());
    setModalOpen(true);
  }, [reset, clearErrors]);

  const saveMutation = useMutation({
    mutationFn: ({ recipeId, body }) => (recipeId
      ? api.put(`/recetas/${recipeId}`, body)
      : api.post('/recetas', body)),
    onSuccess: () => {
      setModalOpen(false);
      setCreatingNew(false);
      queryClient.invalidateQueries({ queryKey: ['recetas'] });
      queryClient.invalidateQueries({ queryKey: ['productos'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/recetas/${id}`),
    onSuccess: () => {
      setDeleting(null);
      queryClient.invalidateQueries({ queryKey: ['recetas'] });
      queryClient.invalidateQueries({ queryKey: ['productos'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const addDetalle = useCallback(() => {
    append({ materiaPrimaId: '', cantidad: '' });
    clearErrors('detalles');
  }, [append, clearErrors]);

  const removeDetalle = useCallback((index) => {
    remove(index);
    clearErrors('detalles');
  }, [remove, clearErrors]);

  const onSubmit = async (values) => {
    const valid = (values.detalles ?? []).filter((d) => d.materiaPrimaId && d.cantidad);
    if (valid.length === 0) {
      setError('detalles', { type: 'manual', message: 'Agregue al menos un ingrediente con cantidad' });
      return;
    }
    clearErrors('detalles');

    const ptId = creatingNew ? Number(values.newPtId) : selectedPt.id;
    const body = {
      productoId: ptId,
      detalles: valid.map((d) => ({
        materiaPrimaId: Number(d.materiaPrimaId),
        cantidad: Number(d.cantidad),
      })),
      notas: values.notas.trim() || null,
    };
    const existing = !creatingNew && recipeLookup[selectedPt.id];
    try {
      await saveMutation.mutateAsync({ recipeId: existing?.id ?? null, body });
    } catch {
      // El error se notifica desde onError de la mutación.
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    const recipe = recipeLookup[deleting.id];
    if (!recipe) {
      setDeleting(null);
      return;
    }
    try {
      await deleteMutation.mutateAsync(recipe.id);
    } catch {
      // El error se notifica desde onError de la mutación.
    }
  };

  const columns = useMemo(() => [
    { key: 'id', label: 'ID' },
    { key: 'nombre', label: 'Producto Terminado' },
    {
      key: 'receta',
      label: 'Receta',
      render: (row) => {
        const recipe = recipeLookup[row.id];
        if (!recipe) return <span className={styles.noRecipe}>Sin receta</span>;
        return <span className={styles.hasRecipe}>{recipe.detalles.length} ingredientes</span>;
      },
    },
    {
      key: 'acciones',
      label: '',
      render: (row) => {
        const items = [];
        items.push({ label: recipeLookup[row.id] ? 'Editar Receta' : 'Configurar', onClick: () => openModal(row) });
        if (recipeLookup[row.id]) items.push({ label: 'Eliminar', onClick: () => setDeleting(row) });
        return <ActionMenu actions={items} />;
      },
    },
  ], [recipeLookup, openModal]);

  if (ptLoading) return <Loading />;

  const detallesError = errors.detalles?.root?.message ?? errors.detalles?.message;

  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.pageTitle}>Recetas</h1>
        <div className={styles.headerActions}>
          <Button variant="ghost" onClick={() => {
            const flat = (ptList ?? []).map((pt) => {
              const r = recipeLookup[pt.id];
              return {
                producto: pt.nombre,
                ingredientes: r ? r.detalles.map((d) => `${d.materiaPrimaNombre} (${d.cantidad} ${mpLookup[d.materiaPrimaId] ?? ''})`).join('; ') : 'Sin receta',
                notas: r?.notas ?? '',
              };
            });
            downloadCSV(flat, [
              { key: 'producto', label: 'Producto Terminado' },
              { key: 'ingredientes', label: 'Ingredientes' },
              { key: 'notas', label: 'Notas' },
            ], 'recetas.csv');
          }}>Exportar CSV</Button>
          <Button onClick={openNewRecipe}>Nueva Receta</Button>
        </div>
      </div>

      <p className={styles.hint}>Seleccioná un producto terminado para definir su receta (materias primas y cantidades necesarias).</p>

      <Table
        columns={columns}
        data={ptList}
        emptyMessage="No hay productos terminados. Creá uno primero."
      />

      <Modal isOpen={modalOpen} onClose={() => { setModalOpen(false); setCreatingNew(false); }} title={creatingNew ? 'Nueva Receta' : (selectedPt?.nombre ?? 'Receta')}>
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          {creatingNew && (
            <FormField label="Producto Terminado" error={errors.newPtId?.message}>
              <select {...register('newPtId', { required: 'Requerido' })}>
                <option value="">Seleccionar...</option>
                {ptList?.map((pt) => (
                  <option key={pt.id} value={pt.id}>{pt.nombre}</option>
                ))}
              </select>
            </FormField>
          )}
          <div className={styles.detalles}>
            {fields.map((field, i) => {
              const mpReg = register(`detalles.${i}.materiaPrimaId`);
              const cantidadReg = register(`detalles.${i}.cantidad`);
              return (
                <div key={field.id} className={styles.detalleRow}>
                  <FormField label={i === 0 ? 'Materia Prima' : undefined}>
                    <select
                      {...mpReg}
                      onChange={(e) => { mpReg.onChange(e); clearErrors('detalles'); }}
                    >
                      <option value="">Seleccionar...</option>
                      {mpList?.map((mp) => (
                        <option key={mp.id} value={mp.id}>{mp.nombre} ({mp.unidadMedida})</option>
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
                        onChange={(e) => { cantidadReg.onChange(e); clearErrors('detalles'); }}
                      />
                      {fields.length > 1 && (
                        <button type="button" className={styles.removeBtn} onClick={() => removeDetalle(i)} aria-label="Eliminar">&times;</button>
                      )}
                    </div>
                  </FormField>
                </div>
              );
            })}
          </div>

          {detallesError && <p className={styles.errorMsg}>{detallesError}</p>}

          <Button variant="ghost" type="button" onClick={addDetalle}>+ Agregar ingrediente</Button>

          <FormField label="Notas (opcional)">
            <textarea
              {...register('notas')}
              className={styles.notasInput}
              rows={3}
              placeholder="Observaciones, procedimiento de fabricación, etc."
            />
          </FormField>

          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando...' : 'Guardar Receta'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Eliminar Receta"
        message={`¿Eliminar la receta de "${deleting?.nombre}"?`}
      />
    </div>
  );
}
