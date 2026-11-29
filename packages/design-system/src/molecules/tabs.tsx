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
      className={cx('min-w-0', className)}
      value={value}
      defaultValue={value === undefined ? (defaultValue ?? first) : undefined}
      onValueChange={(v: unknown) => onChange?.(String(v))}
    >
      <BaseTabs.List className="relative flex gap-5 border-b border-separator overflow-x-auto [scrollbar-width:none]" aria-label={ariaLabel} activateOnFocus>
        {tabs.map((t) => (
          <BaseTabs.Tab
            key={t.value}
            value={t.value}
            disabled={t.disabled}
            className="relative inline-flex items-center gap-1.5 flex-none h-9 px-0.5 appearance-none bg-transparent text-label-secondary whitespace-nowrap cursor-default text-(length:--type-callout) leading-(--type-callout--line-height) font-medium transition-colors hover:text-label aria-selected:text-label focus-visible:outline-none focus-visible:rounded-xs focus-visible:shadow-(--elevation-focus) data-[disabled]:text-label-tertiary motion-reduce:transition-none"
          >
            {t.icon && <Icon name={t.icon} size="sm" />}
            <span>{t.label}</span>
            {t.count != null && <span className="text-(length:--type-footnote) leading-(--type-footnote--line-height) text-label-secondary font-normal tabular-nums">{t.count}</span>}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator className="absolute bottom-0 left-(--active-tab-left) w-(--active-tab-width) h-0.5 rounded-t-[0.125rem] bg-accent transition-[left,width] duration-(--duration-slow) ease-(--ease-standard) motion-reduce:transition-none" />
      </BaseTabs.List>
      {hasPanels &&
        tabs.map((t) => (
          <BaseTabs.Panel key={t.value} value={t.value} className="pt-4 outline-none focus-visible:rounded-xs focus-visible:shadow-(--elevation-focus)">
            {t.content}
          </BaseTabs.Panel>
        ))}
    </BaseTabs.Root>
  );
}
