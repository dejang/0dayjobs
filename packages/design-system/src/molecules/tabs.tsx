import * as React from 'react';
import { Tabs as BaseTabs } from '@base-ui/react/tabs';
import { cx } from '../cx.js';
import { Icon, type IconName } from '../atoms/icon.js';

export interface TabItem {
  value: string;
  label: string;
  icon?: IconName;
  /** A count after the label, e.g. notes or open roles. */
  count?: number | string;
  disabled?: boolean;
  /** The panel shown while this tab is selected. Omit on every tab to render the tab list alone. */
  content?: React.ReactNode;
}

export interface TabsProps {
  tabs: TabItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Names the tab list for assistive tech. */
  'aria-label'?: string;
  className?: string;
}

/** Molecule. A row of text tabs with a sliding accent underline, built on Base UI Tabs. */
export function Tabs({ tabs, value, defaultValue, onChange, className, 'aria-label': ariaLabel }: TabsProps) {
  const first = tabs.find((t) => !t.disabled)?.value;
  const hasPanels = tabs.some((t) => t.content !== undefined);
  return (
    <BaseTabs.Root
      className={cx('pn-tabs', className)}
      value={value}
      defaultValue={value === undefined ? (defaultValue ?? first) : undefined}
      onValueChange={(v: unknown) => onChange?.(String(v))}
    >
      <BaseTabs.List className="pn-tabs__list" aria-label={ariaLabel} activateOnFocus>
        {tabs.map((t) => (
          <BaseTabs.Tab key={t.value} value={t.value} disabled={t.disabled} className="pn-tabs__tab">
            {t.icon && <Icon name={t.icon} size="sm" />}
            <span>{t.label}</span>
            {t.count != null && <span className="pn-tabs__count">{t.count}</span>}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator className="pn-tabs__indicator" />
      </BaseTabs.List>
      {hasPanels &&
        tabs.map((t) => (
          <BaseTabs.Panel key={t.value} value={t.value} className="pn-tabs__panel">
            {t.content}
          </BaseTabs.Panel>
        ))}
    </BaseTabs.Root>
  );
}
