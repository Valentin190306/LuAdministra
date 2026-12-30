import Icon from './Icon';
import styles from './Table.module.css';

export function EntityLink({ children, onClick, ariaLabel }) {
  return (
    <button type="button" className={styles.entityLink} onClick={onClick} aria-label={ariaLabel}>
      {children}
    </button>
  );
}

export function EntityCell({ icon = 'box', name, subtitle, badge, onClick, ariaLabel }) {
  const label = ariaLabel ?? `Ver detalle de ${name}`;
  return (
    <div className={styles.productCell}>
      <span className={styles.productIcon}>
        <Icon name={icon} size={17} />
      </span>
      <span className={styles.productInfo}>
        {onClick ? (
          <button
            type="button"
            className={`${styles.productName} ${styles.entityLink}`}
            onClick={onClick}
            aria-label={label}
          >
            {name}
          </button>
        ) : (
          <span className={styles.productName}>{name}</span>
        )}
        {subtitle && <span className={styles.productSubtitle}>{subtitle}</span>}
        {badge && <span className={styles.productBadge}>{badge}</span>}
      </span>
    </div>
  );
}

export function ProductCell(props) {
  return <EntityCell {...props} />;
}

export function StockCell({ value, min, display }) {
  const numeric = Number(value ?? 0);
  const minimum = min == null ? null : Number(min);
  let tone = 'ok';
  if (numeric <= 0) tone = 'out';
  else if (minimum != null && numeric < minimum) tone = 'low';

  const pct = minimum != null && minimum > 0
    ? Math.min(100, Math.round((numeric / (minimum * 2)) * 100))
    : 100;

  return (
    <span className={styles.stockCell}>
      <span className={`${styles.stockValue} ${tone !== 'ok' ? styles.stockValueLow : ''}`}>
        {display ?? value}
      </span>
      <span className={`${styles.stockMeter} ${styles[`meter${tone[0].toUpperCase()}${tone.slice(1)}`]}`} aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

export default function Table({
  columns,
  data,
  onRowClick,
  emptyMessage = 'Sin datos',
  rowClassName,
  sentinelRef,
  toolbar,
  compact = false,
}) {
  const hasData = data && data.length > 0;

  return (
    <div className={`${styles.wrapper} ${compact ? styles.compact : ''}`}>
      {toolbar && <div className={styles.toolbar}>{toolbar}</div>}

      {!hasData ? (
        <p className={styles.empty}>{emptyMessage}</p>
      ) : (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className={`${styles.th} ${col.align === 'right' ? styles.alignRight : ''}`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((row, i) => (
                  <tr
                    key={row.id ?? i}
                    className={[onRowClick ? styles.clickable : undefined, rowClassName?.(row, i)].filter(Boolean).join(' ') || undefined}
                    onClick={() => onRowClick?.(row)}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`${styles.td} ${col.align === 'right' ? styles.alignRight : ''} ${col.key === 'id' ? styles.idCell : ''}`}
                        data-label={col.label}
                      >
                        {col.render ? col.render(row) : row[col.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {sentinelRef && <div ref={sentinelRef} className={styles.sentinel} />}
          </div>
        </>
      )}
    </div>
  );
}
