import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import Icon from './Icon';
import styles from './ActionMenu.module.css';

export default function ActionMenu({ actions }) {
  if (!actions || actions.length === 0) return null;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button className={styles.trigger} aria-label="Acciones">
          <Icon name="dots" size={17} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className={styles.menu}
          sideOffset={4}
          collisionPadding={8}
          align="end"
        >
          {actions.map((a) => (
            <DropdownMenu.Item
              key={a.label}
              className={styles.menuItem}
              onSelect={() => a.onClick()}
            >
              {a.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
