import { useState } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import Button from './Button';
import styles from './Modal.module.css';

export default function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Eliminar',
  variant = 'danger',
}) {
  const [pending, setPending] = useState(false);

  async function handleConfirm() {
    if (pending) return;
    setPending(true);
    try {
      await onConfirm?.();
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog.Root open={isOpen} onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={styles.overlay}>
          <AlertDialog.Content className={styles.modal}>
            <div className={styles.header}>
              <AlertDialog.Title className={styles.title}>{title ?? 'Confirmar acción'}</AlertDialog.Title>
            </div>
            <div className={styles.body}>
              <AlertDialog.Description className={styles.description}>
                {message}
              </AlertDialog.Description>
              <div className={styles.actions}>
                <AlertDialog.Cancel asChild>
                  <Button variant="ghost" disabled={pending}>Cancelar</Button>
                </AlertDialog.Cancel>
                <AlertDialog.Action asChild>
                  <Button
                    variant={variant}
                    disabled={pending}
                    onClick={(e) => {
                      e.preventDefault();
                      handleConfirm();
                    }}
                  >
                    {pending ? 'Procesando…' : confirmLabel}
                  </Button>
                </AlertDialog.Action>
              </div>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Overlay>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
