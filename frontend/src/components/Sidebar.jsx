import { NavLink } from 'react-router-dom';
import Icon from './ui/Icon';
import styles from './Sidebar.module.css';

const sections = [
  {
    label: 'General',
    links: [
      { to: '/dashboard', label: 'Resumen', icon: 'dashboard' },
    ],
  },
  {
    label: 'Stock',
    links: [
      { to: '/materias-primas', label: 'Materias Primas', icon: 'leaf' },
      { to: '/productos', label: 'Productos', icon: 'box' },
    ],
  },
  {
    label: 'Operaciones',
    links: [
      { to: '/compras', label: 'Compras', icon: 'cart' },
      { to: '/recetas', label: 'Recetas', icon: 'book' },
      { to: '/lotes', label: 'Lotes', icon: 'layers' },
      { to: '/ventas', label: 'Ventas', icon: 'receipt' },
      { to: '/consignaciones', label: 'Consignaciones', icon: 'truck' },
    ],
  },
  {
    label: 'Configuración',
    links: [
      { to: '/categorias', label: 'Categorías', icon: 'folder' },
      { to: '/consignatarios', label: 'Consignatarios', icon: 'user' },
    ],
  },
];

export default function Sidebar({ onNavigate }) {
  return (
    <aside className={styles.sidebar}>
      <div className={styles.art} aria-hidden="true" />

      <div className={styles.brand}>
        <img src="/logo.png" alt="Casa del Sol" className={styles.logoImg} />
        <div className={styles.brandSub}>Gestión de inventario</div>
      </div>

      <nav className={styles.nav} aria-label="Principal">
        {sections.map((section) => (
          <div key={section.label} className={styles.section}>
            <div className={styles.navLabel}>{section.label}</div>
            {section.links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === '/dashboard'}
                className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
                onClick={onNavigate}
              >
                <Icon name={l.icon} size={17} className={styles.navIcon} />
                {l.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
    </aside>
  );
}
