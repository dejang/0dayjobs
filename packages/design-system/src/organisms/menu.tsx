import * as React from 'react';
import { Menu as BaseMenu } from '@base-ui/react/menu';
import { ContextMenu as BaseContextMenu } from '@base-ui/react/context-menu';
import { cx } from '../cx.js';
import { Icon, type IconName } from '../atoms/icon.js';
import { Button, type ButtonProps } from '../atoms/button.js';

export interface MenuAction {
  label: string;
  icon?: IconName;
  /** Shortcut glyphs, shown right-aligned: ['⌘', 'S']. Display only: bind the keys yourself. */
  shortcut?: string[];
  onSelect?: () => void;
  /** Painted in `danger`. Put it last, after a separator. */
  destructive?: boolean;
  disabled?: boolean;
  /** Shows a check in the leading column (toggles and single choice). */
  checked?: boolean;
}
export type MenuEntry = MenuAction | { type: 'separator' } | { type: 'heading'; label: string };

const isAction = (e: MenuEntry): e is MenuAction => !('type' in e);

// Menu and ContextMenu share their parts, so one renderer serves both.
type Parts = typeof BaseMenu | typeof BaseContextMenu;

function renderEntries(P: Parts, items: MenuEntry[]) {
  const hasChecks = items.some((e) => isAction(e) && e.checked !== undefined);
  const out: React.ReactNode[] = [];
  const seen = new Map<string, number>();
  const nextKey = (stem: string) => {
    const count = (seen.get(stem) ?? 0) + 1;
    seen.set(stem, count);
    return `${stem}-${count}`;
  };
  let group: { label: string; children: React.ReactNode[]; key: string } | null = null;
  const flush = () => {
    if (!group) return;
    out.push(
      <P.Group key={group.key} className="pn-menu__group">
        <P.GroupLabel className="pn-menu__heading">{group.label}</P.GroupLabel>
        {group.children}
      </P.Group>,
    );
    group = null;
  };
  items.forEach((e) => {
    if (!isAction(e)) {
      flush();
      if (e.type === 'separator') out.push(<P.Separator key={nextKey('sep')} className="pn-menu__sep" />);
      else group = { label: e.label, children: [], key: nextKey('grp-' + e.label) };
      return;
    }
    const itemKey = nextKey('item-' + e.label);
    const inner = (
      <>
        {e.icon && <Icon name={e.icon} />}
        <span className="pn-menu__label">{e.label}</span>
        {e.shortcut && <span className="pn-menu__shortcut">{e.shortcut.join('')}</span>}
      </>
    );
    const cls = cx('pn-menu__item', e.destructive && 'is-destructive');
    const node =
      e.checked !== undefined ? (
        <P.CheckboxItem key={itemKey} className={cls} checked={e.checked} onCheckedChange={() => e.onSelect?.()} closeOnClick disabled={e.disabled}>
          <span className="pn-menu__check">
            <P.CheckboxItemIndicator>
              <Icon name="check" size="sm" />
            </P.CheckboxItemIndicator>
          </span>
          {inner}
        </P.CheckboxItem>
      ) : (
        <P.Item key={itemKey} className={cls} onClick={() => e.onSelect?.()} disabled={e.disabled}>
          {hasChecks && <span className="pn-menu__check" />}
          {inner}
        </P.Item>
      );
    (group ? (group as { children: React.ReactNode[] }).children : out).push(node);
  });
  flush();
  return out;
}

export interface MenuProps {
  /** The element that opens the menu: usually a Button. It must forward its ref and props. */
  trigger: React.ReactElement;
  items: MenuEntry[];
  /** Which side of the trigger it opens on (default bottom). */
  side?: 'bottom' | 'top' | 'left' | 'right';
  /** Which edge of the trigger it lines up with (default start). */
  align?: 'start' | 'center' | 'end';
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

/** Organism. A translucent menu opened from a trigger, built on Base UI Menu: icons, checks, shortcuts, headings, separators. */
export function Menu({ trigger, items, side = 'bottom', align = 'start', open, defaultOpen, onOpenChange, className }: MenuProps) {
  return (
    <BaseMenu.Root open={open} defaultOpen={defaultOpen} onOpenChange={(o: boolean) => onOpenChange?.(o)}>
      <BaseMenu.Trigger render={trigger} />
      <BaseMenu.Portal>
        <BaseMenu.Positioner side={side} align={align} sideOffset={4} className="pn-menu-positioner">
          <BaseMenu.Popup className={cx('pn-menu', className)}>{renderEntries(BaseMenu, items)}</BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

export interface MenuButtonProps extends Omit<ButtonProps, 'trailingIcon'> {
  items: MenuEntry[];
  /** Which edge of the button the menu lines up with (default start). */
  align?: 'start' | 'center' | 'end';
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Organism. A Pane Button that opens a Menu beneath it. */
export function MenuButton({ items, align = 'start', open, defaultOpen, onOpenChange, iconOnly, children, ...buttonProps }: MenuButtonProps) {
  return (
    <Menu
      items={items}
      align={align}
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      trigger={
        <Button iconOnly={iconOnly} trailingIcon={iconOnly ? undefined : 'chevron-down'} {...buttonProps}>
          {children}
        </Button>
      }
    />
  );
}

export interface ContextMenuProps {
  items: MenuEntry[];
  /** The area that opens the menu on right-click or long-press, e.g. a ListItem or a table row. */
  children: React.ReactElement;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

/** Organism. The same menu, opened by right-click or long-press on its child, built on Base UI ContextMenu. */
export function ContextMenu({ items, children, onOpenChange, className }: ContextMenuProps) {
  return (
    <BaseContextMenu.Root onOpenChange={(o: boolean) => onOpenChange?.(o)}>
      <BaseContextMenu.Trigger render={children} />
      <BaseContextMenu.Portal>
        <BaseContextMenu.Positioner className="pn-menu-positioner">
          <BaseContextMenu.Popup className={cx('pn-menu', className)}>{renderEntries(BaseContextMenu, items)}</BaseContextMenu.Popup>
        </BaseContextMenu.Positioner>
      </BaseContextMenu.Portal>
    </BaseContextMenu.Root>
  );
}
