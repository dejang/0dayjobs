import * as React from 'react';
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { cx } from '../cx.js';
import { Icon } from './icon.js';

const BOX = 'inline-grid place-items-center flex-none size-4 align-middle rounded-xs bg-surface-content text-on-accent outline-none transition-[background-color] shadow-[inset_0_0_0_0.0625rem_var(--color-border-control)] data-[checked]:bg-accent data-[checked]:shadow-none data-[indeterminate]:bg-accent data-[indeterminate]:shadow-none focus-visible:shadow-(--elevation-focus) focus-visible:data-[checked]:shadow-(--elevation-focus) focus-visible:data-[indeterminate]:shadow-(--elevation-focus) motion-reduce:transition-none';

export interface CheckboxProps {
  /** Text beside the box. Clicking it toggles the box. */
  label?: React.ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  /** Called with the new state. */
  onCheckedChange?: (checked: boolean) => void;
  /** Shows a dash: some, not all, children are checked. */
  indeterminate?: boolean;
  disabled?: boolean;
  /** Form field name; the checkbox submits `value` (default "on") when checked. */
  name?: string;
  value?: string;
  required?: boolean;
  id?: string;
  className?: string;
}

/** Atom. A 16px box that fills with the accent when checked, built on Base UI Checkbox. */
export function Checkbox({ label, className, onCheckedChange, ...rest }: CheckboxProps) {
  const inLabel = label != null;
  const box = (
    <BaseCheckbox.Root
      {...rest}
      onCheckedChange={onCheckedChange ? (c: boolean) => onCheckedChange(c) : undefined}
      className={cx(BOX, inLabel && 'mt-0.5', !inLabel && 'data-[disabled]:opacity-(--opacity-disabled)', !inLabel && className)}
    >
      <BaseCheckbox.Indicator className="inline-flex [&>svg]:stroke-[2.4]">
        <Icon name={rest.indeterminate ? 'minus' : 'check'} size={12} />
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  );
  if (!inLabel) return box;
  return (
    <label
      className={cx(
        'inline-flex items-start gap-2 text-label cursor-default text-(length:--type-body) leading-(--type-body--line-height)',
        rest.disabled && 'opacity-(--opacity-disabled)',
        className,
      )}
    >
      {box}
      <span>{label}</span>
    </label>
  );
}
