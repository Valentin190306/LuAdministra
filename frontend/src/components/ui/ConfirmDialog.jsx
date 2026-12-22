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
  return (
    <AlertDialog.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={styles.overlay}>
          <AlertDialog.Content className={styles.modal}>
            <div className={styles.header}>
              <AlertDialog.Title className={styles.title}>{title ?? 'Confirmar'}</AlertDialog.Title>
            </div>
            <div className={styles.body}>
              <AlertDialog.Description style={{ marginBottom: 'var(--spacing-lg)', fontSize: '1.4rem' }}>
                {message}
              </AlertDialog.Description>
              <div style={{ display: 'flex', gap: 'var(--spacing-sm)', justifyContent: 'flex-end' }}>
                <AlertDialog.Cancel asChild>
                  <Button variant="ghost">Cancelar</Button>
                </AlertDialog.Cancel>
                <AlertDialog.Action asChild>
                  <Button
                    variant={variant}
                    onClick={(e) => {
                      e.preventDefault();
                      onConfirm?.();
                    }}
                  >
                    {confirmLabel}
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
