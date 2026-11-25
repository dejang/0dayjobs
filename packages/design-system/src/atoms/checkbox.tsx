import * as React from 'react';
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { cx } from '../cx.js';
import { Icon } from './icon.js';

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
  const box = (
    <BaseCheckbox.Root
      {...rest}
      onCheckedChange={onCheckedChange ? (c: boolean) => onCheckedChange(c) : undefined}
      className={cx('pn-check__box', label == null && className)}
    >
      <BaseCheckbox.Indicator className="pn-check__indicator">
        <Icon name={rest.indeterminate ? 'minus' : 'check'} size={12} />
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  );
  if (label == null) return box;
  return (
    <label className={cx('pn-check', rest.disabled && 'is-disabled', className)}>
      {box}
      <span className="pn-check__label">{label}</span>
    </label>
  );
}
