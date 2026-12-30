import { useEffect, useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useFieldArray } from 'react-hook-form';
import { api } from '../api/client';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import { useNotify } from '../context/NotificationContext';
import { todayStr } from '../utils/dates';
import styles from './Consignaciones.module.css';

function createEmptyForm() {
  return { consignatarioId: '', fecha: todayStr(), productos: [{ productoId: '', cantidad: '' }] };
}

export default function ConsignacionForm({ isOpen, onClose, consignatarios, productos }) {
  const { notify, notifySuccess } = useNotify();
  const queryClient = useQueryClient();

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: createEmptyForm() });

  const { fields, append, remove } = useFieldArray({ control, name: 'productos' });

  useEffect(() => {
    if (isOpen) {
      reset(createEmptyForm());
      clearErrors();
    }
  }, [isOpen, reset, clearErrors]);

  const saveMutation = useMutation({
    mutationFn: (body) => api.post('/consignaciones', body),
    onSuccess: () => {
      onClose();
      notifySuccess('Consignación registrada correctamente.');
      queryClient.invalidateQueries({ queryKey: ['consignaciones'] });
      queryClient.invalidateQueries({ queryKey: ['productos'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['lotes'] });
    },
    onError: (err) => notify(err, 'error'),
  });

  const addProducto = useCallback(() => {
    append({ productoId: '', cantidad: '' });
    clearErrors('productos');
  }, [append, clearErrors]);

  const removeProducto = useCallback((index) => {
    remove(index);
    clearErrors('productos');
  }, [remove, clearErrors]);

  const onSubmit = async (values) => {
    const productos = values.productos ?? [];
    const incompletos = productos.some((p) =>
      (p.productoId && !(Number(p.cantidad) > 0))
      || (!p.productoId && Number(p.cantidad) > 0)
    );
    if (incompletos) {
      setError('productos', { type: 'manual', message: 'Complete producto y una cantidad mayor a 0 en cada línea.' });
      return;
    }
    const valid = productos.filter((p) => p.productoId && Number(p.cantidad) > 0);
    if (valid.length === 0) {
      setError('productos', { type: 'manual', message: 'Agregue al menos un producto con cantidad mayor a 0.' });
      return;
    }
    clearErrors('productos');
    const body = {
      consignatarioId: Number(values.consignatarioId),
      fecha: values.fecha,
      productos: valid.map((p) => ({
        productoId: Number(p.productoId),
        cantidad: Number(p.cantidad),
      })),
    };
    try {
      await saveMutation.mutateAsync(body);
    } catch {
      // El error se notifica desde onError de la mutación.
    }
  };

  const productosError = errors.productos?.root?.message ?? errors.productos?.message;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Nueva consignación">
      <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
        <FormField label="Consignataria" error={errors.consignatarioId?.message}>
          <select {...register('consignatarioId', { required: 'Requerido' })}>
            <option value="">Seleccionar…</option>
            {consignatarios?.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Fecha" error={errors.fecha?.message}>
          <input type="date" {...register('fecha', { required: 'Requerido' })} />
        </FormField>
        <div className={styles.productosSection}>
          <label className={styles.sectionLabel}>Productos</label>
          {fields.map((field, i) => {
            const productoReg = register(`productos.${i}.productoId`);
            const cantidadReg = register(`productos.${i}.cantidad`);
            return (
              <div key={field.id} className={styles.productoRow}>
                <select
                  {...productoReg}
                  onChange={(e) => { productoReg.onChange(e); clearErrors('productos'); }}
                >
                  <option value="">Seleccionar…</option>
                  {productos?.map((pt) => (
                    <option key={pt.id} value={pt.id}>{pt.nombre} (disponible: {pt.stockEnDeposito} u)</option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Cantidad"
                  {...cantidadReg}
                  onChange={(e) => { cantidadReg.onChange(e); clearErrors('productos'); }}
                />
                {fields.length > 1 && (
                  <button type="button" className={styles.removeBtn} onClick={() => removeProducto(i)} aria-label="Quitar producto">&times;</button>
                )}
              </div>
            );
          })}
          {productosError && <p className={styles.inlineError}>{productosError}</p>}
          <div>
            <Button variant="ghost" type="button" onClick={addProducto}>Agregar producto</Button>
          </div>
        </div>
        <div className={styles.formActions}>
          <Button variant="ghost" type="button" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Guardando…' : 'Registrar consignación'}</Button>
        </div>
      </form>
    </Modal>
  );
}
