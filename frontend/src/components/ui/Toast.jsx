import { useEffect, useRef } from 'react';
import styles from './Toast.module.css';

const DURATIONS = { success: 5000, info: 5000, warning: 6000, error: 8000 };

export default function Toast({ message, type = 'info', onClose }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const timer = setTimeout(() => onCloseRef.current?.(), DURATIONS[type] ?? 6000);
    return () => clearTimeout(timer);
  }, [type]);

  return (
    <div className={`${styles.toast} ${styles[type]}`}>
      <span>{message}</span>
      <button type="button" className={styles.close} onClick={onClose} aria-label="Cerrar notificación">&times;</button>
    </div>
  );
}
