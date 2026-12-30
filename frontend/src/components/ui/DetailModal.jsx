import Modal from './Modal';
import styles from './DetailModal.module.css';

export default function DetailModal({ isOpen, onClose, title, subtitle, children }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      <div className={styles.content}>{children}</div>
    </Modal>
  );
}

export function DetailList({ children }) {
  return <dl className={styles.list}>{children}</dl>;
}

export function DetailItem({ label, children, wide = false }) {
  return (
    <div className={`${styles.item} ${wide ? styles.wide : ''}`}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{children ?? '—'}</dd>
    </div>
  );
}

export function DetailSection({ title, children }) {
  return (
    <section className={styles.section}>
      {title && <h3 className={styles.sectionTitle}>{title}</h3>}
      {children}
    </section>
  );
}

export function DetailTable({ label, columns, rows = [], emptyMessage = 'Sin datos' }) {
  if (!rows || rows.length === 0) {
    return <p className={styles.empty}>{emptyMessage}</p>;
  }

  return (
    <div className={styles.tableWrap} role="region" aria-label={label} tabIndex={0}>
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={col.align === 'right' ? styles.alignRight : undefined}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id ?? index}>
              {columns.map((col) => (
                <td
                  key={col.key}
                  data-label={col.label}
                  className={col.align === 'right' ? styles.alignRight : undefined}
                >
                  <span className={styles.cellValue}>
                    {col.render ? col.render(row) : row[col.key]}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DetailNote({ children }) {
  return <p className={styles.note}>{children}</p>;
}

export function DetailActions({ children }) {
  return <div className={styles.actions}>{children}</div>;
}

export function DetailLink({ href, children }) {
  return (
    <a className={styles.link} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
