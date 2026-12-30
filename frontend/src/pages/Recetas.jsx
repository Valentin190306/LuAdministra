import { useState, useCallback, useMemo, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useFieldArray } from 'react-hook-form';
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
import Badge from '../components/ui/Badge';
import DetailModal, { DetailActions, DetailItem, DetailList, DetailNote, DetailSection, DetailTable } from '../components/ui/DetailModal';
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
  const [detailPt, setDetailPt] = useState(null);
  const [recipeLoading, setRecipeLoading] = useState(false);
  const recipeRequestRef = useRef(0);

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
    } catch (err) {
      if (err.status === 404) return null;
      throw err;
    }
  }, []);

  const closeModal = useCallback(() => {
    recipeRequestRef.current += 1;
    setModalOpen(false);
    setCreatingNew(false);
    setRecipeLoading(false);
  }, []);

  const openModal = useCallback(async (pt) => {
    const requestId = ++recipeRequestRef.current;
    setCreatingNew(false);
    setSelectedPt(pt);
    clearErrors();
    reset(createEmptyForm());
    setRecipeLoading(true);
    setModalOpen(true);
    try {
      const recipe = await loadRecipe(pt.id);
      if (requestId !== recipeRequestRef.current) return;
      if (recipe) {
        reset({
          newPtId: '',
          detalles: recipe.detalles.map((d) => ({ materiaPrimaId: d.materiaPrimaId, cantidad: d.cantidad })),
          notas: recipe.notas ?? '',
        });
      }
    } catch (err) {
      if (requestId !== recipeRequestRef.current) return;
      notify(err, 'error');
      setModalOpen(false);
    } finally {
      if (requestId === recipeRequestRef.current) setRecipeLoading(false);
    }
  }, [loadRecipe, reset, clearErrors, notify]);

  const openNewRecipe = useCallback(() => {
    recipeRequestRef.current += 1;
    setCreatingNew(true);
    setSelectedPt(null);
    setRecipeLoading(false);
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
    const detalles = values.detalles ?? [];
    const incompletos = detalles.some((d) =>
      (d.materiaPrimaId && !(Number(d.cantidad) > 0))
      || (!d.materiaPrimaId && Number(d.cantidad) > 0)
    );
    if (incompletos) {
      setError('detalles', { type: 'manual', message: 'Complete materia prima y una cantidad mayor a 0 en cada ingrediente.' });
      return;
    }
    const valid = detalles.filter((d) => d.materiaPrimaId && Number(d.cantidad) > 0);
    if (valid.length === 0) {
      setError('detalles', { type: 'manual', message: 'Agregue al menos un ingrediente con cantidad mayor a 0.' });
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
    {
      key: 'nombre',
      label: 'Producto terminado',
      render: (row) => (
        <EntityCell
          icon="book"
          name={row.nombre}
          subtitle={row.categoriaNombre ?? 'Sin categoría'}
          onClick={() => setDetailPt(row)}
          ariaLabel={`Ver receta de ${row.nombre}`}
        />
      ),
    },
    {
      key: 'receta',
      label: 'Receta',
      render: (row) => {
        const recipe = recipeLookup[row.id];
        if (!recipe) return <Badge tone="neutral">Sin receta</Badge>;
        return <span className={styles.recipeCount}>{recipe.detalles.length} ingredientes</span>;
      },
    },
    {
      key: 'acciones',
      label: '',
      render: (row) => {
        const items = [];
        items.push({ label: recipeLookup[row.id] ? 'Editar receta' : 'Configurar receta', onClick: () => openModal(row) });
        if (recipeLookup[row.id]) items.push({ label: 'Eliminar', onClick: () => setDeleting(row) });
        return <ActionMenu actions={items} />;
      },
    },
  ], [recipeLookup, openModal]);

  if (ptLoading) return <Loading />;

  const detallesError = errors.detalles?.root?.message ?? errors.detalles?.message;

  return (
    <div>
      <PageHeader
        title="Recetas"
        description="Seleccione un producto terminado para definir su receta, con las materias primas y cantidades necesarias."
      >
        <Button variant="ghost" onClick={() => {
          const flat = (ptList ?? []).map((pt) => {
            const r = recipeLookup[pt.id];
            return {
              producto: pt.nombre,
              ingredientes: r ? r.detalles.map((d) => `${d.materiaPrimaNombre} (${d.cantidad} ${mpLookup[d.materiaPrimaId] ?? ''})`).join('; ') : 'Sin receta',
              notas: r?.notas ?? '',
            };
          });
          const exported = downloadCSV(flat, [
            { key: 'producto', label: 'Producto terminado' },
            { key: 'ingredientes', label: 'Ingredientes' },
            { key: 'notas', label: 'Notas' },
          ], 'recetas.csv');
          if (!exported) notify('No hay datos para exportar.', 'warning');
        }}>
          <Icon name="download" size={16} />
          Exportar CSV
        </Button>
        <Button onClick={openNewRecipe}>
          <Icon name="plus" size={16} />
          Nueva receta
        </Button>
      </PageHeader>

      <Table
        columns={columns}
        data={ptList}
        emptyMessage="No hay productos terminados registrados."
      />

      <Modal isOpen={modalOpen} onClose={closeModal} title={creatingNew ? 'Nueva receta' : (selectedPt?.nombre ?? 'Receta')}>
        {recipeLoading ? <Loading text="Cargando receta…" /> : (
        <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
          {creatingNew && (
            <FormField label="Producto terminado" error={errors.newPtId?.message}>
              <select {...register('newPtId', { required: 'Requerido' })}>
                <option value="">Seleccionar…</option>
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
                  <FormField label={i === 0 ? 'Materia prima' : undefined}>
                    <select
                      {...mpReg}
                      onChange={(e) => { mpReg.onChange(e); clearErrors('detalles'); }}
                    >
                      <option value="">Seleccionar…</option>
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
                        <button type="button" className={styles.removeBtn} onClick={() => removeDetalle(i)} aria-label="Quitar ingrediente">&times;</button>
                      )}
                    </div>
                  </FormField>
                </div>
              );
            })}
          </div>

          {detallesError && <p className={styles.inlineError}>{detallesError}</p>}

          <div>
            <Button variant="ghost" type="button" onClick={addDetalle}>Agregar ingrediente</Button>
          </div>

          <FormField label="Notas (opcional)">
            <textarea
              {...register('notas')}
              className={styles.notasInput}
              rows={3}
              placeholder="Observaciones o procedimiento de fabricación"
            />
          </FormField>

          <div className={styles.formActions}>
            <Button variant="ghost" type="button" onClick={closeModal}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting || recipeLoading}>{isSubmitting ? 'Guardando…' : 'Guardar receta'}</Button>
          </div>
        </form>
        )}
      </Modal>

      <DetailModal
        isOpen={!!detailPt}
        onClose={() => setDetailPt(null)}
        title={detailPt ? `Receta de ${detailPt.nombre}` : 'Detalle de receta'}
        subtitle={detailPt ? `Producto terminado · ID ${detailPt.id}` : ''}
      >
        {detailPt && (() => {
          const recipe = recipeLookup[detailPt.id];
          return (
            <>
              <DetailList>
                <DetailItem label="Categoría">{detailPt.categoriaNombre ?? 'Sin categoría'}</DetailItem>
                <DetailItem label="Estado de la receta">
                  {recipe ? <Badge tone="ok">Con receta</Badge> : <Badge tone="neutral">Sin receta</Badge>}
                </DetailItem>
                {recipe && (
                  <DetailItem label="Ingredientes">{recipe.detalles.length}</DetailItem>
                )}
              </DetailList>
              {recipe ? (
                <>
                  <DetailSection title="Ingredientes">
                    <DetailTable
                      label={`Ingredientes de la receta de ${detailPt.nombre}`}
                      rows={recipe.detalles}
                      emptyMessage="La receta no tiene ingredientes."
                      columns={[
                        {
                          key: 'materiaPrima',
                          label: 'Materia prima',
                          render: (d) => d.materiaPrimaNombre,
                        },
                        {
                          key: 'cantidad',
                          label: 'Cantidad',
                          align: 'right',
                          render: (d) => `${d.cantidad} ${mpLookup[d.materiaPrimaId] ?? ''}`,
                        },
                      ]}
                    />
                  </DetailSection>
                  <DetailSection title="Notas">
                    <DetailNote>{recipe.notas || 'Sin notas registradas.'}</DetailNote>
                  </DetailSection>
                </>
              ) : (
                <DetailNote>Este producto terminado no tiene una receta configurada.</DetailNote>
              )}
              <DetailActions>
                <Button variant="ghost" onClick={() => setDetailPt(null)}>Cerrar</Button>
              </DetailActions>
            </>
          );
        })()}
      </DetailModal>

      <ConfirmDialog
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Eliminar receta"
        message={`Se eliminará la receta de "${deleting?.nombre}". El producto quedará sin receta.`}
        confirmLabel="Eliminar receta"
      />
    </div>
  );
}
