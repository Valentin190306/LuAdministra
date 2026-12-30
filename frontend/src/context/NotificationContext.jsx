import { createContext, useContext, useState, useCallback } from 'react';
import Toast from '../components/ui/Toast';
import styles from '../components/ui/Toast.module.css';

const NotificationContext = createContext(null);

export function useNotify() {
  return useContext(NotificationContext);
}

export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((err, type) => {
    let mensaje = typeof err === 'string' ? err : 'Error inesperado';
    let effectiveType = type || 'error';
    if (err && typeof err === 'object' && typeof err.message === 'string') {
      const raw = err.message;
      mensaje = raw;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          mensaje = parsed.mensaje || parsed.message || raw;
          effectiveType = type || (parsed.tipo === 'VALIDACION' ? 'warning' : 'error');
        }
      } catch {
        // El mensaje no es JSON: se conserva el texto original.
      }
    }
    addToast(mensaje, effectiveType);
  }, [addToast]);

  const notifySuccess = useCallback((msg) => addToast(msg, 'success'), [addToast]);

  return (
    <NotificationContext.Provider value={{ notify, notifySuccess, addToast }}>
      {children}
      <div className={styles.container}>
        {toasts.map((t) => (
          <Toast key={t.id} message={t.message} type={t.type} onClose={() => removeToast(t.id)} />
        ))}
      </div>
    </NotificationContext.Provider>
  );
}
