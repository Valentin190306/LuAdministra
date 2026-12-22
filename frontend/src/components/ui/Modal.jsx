import * as Dialog from '@radix-ui/react-dialog';
import styles from './Modal.module.css';

export default function Modal({ isOpen, onClose, title, children }) {
  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay}>
          <Dialog.Content
            className={styles.modal}
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => {
              const target = e.currentTarget.querySelector('input:not([type="hidden"]), select, textarea');
              if (target) {
                e.preventDefault();
                target.focus();
              }
            }}
          >
            <div className={styles.header}>
              <Dialog.Title className={styles.title}>{title}</Dialog.Title>
              <Dialog.Close asChild>
                <button className={styles.close} aria-label="Cerrar">&times;</button>
              </Dialog.Close>
            </div>
            <div className={styles.body}>
              {children}
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
