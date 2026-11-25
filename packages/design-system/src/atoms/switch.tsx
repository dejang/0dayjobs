import * as React from 'react';
import { Switch as BaseSwitch } from '@base-ui/react/switch';
import { cx } from '../cx.js';

export interface SwitchProps {
  /** Text naming the setting. */
  label?: React.ReactNode;
  /** start: label first, switch at the trailing edge (settings lists) · end: label after (default). */
  labelPosition?: 'start' | 'end';
  /** sm 26×15 · md 32×18 (default). */
  size?: 'sm' | 'md';
  checked?: boolean;
  defaultChecked?: boolean;
  /** Called with the new state. */
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
}

/** Atom. An on/off switch for settings that take effect immediately, built on Base UI Switch. */
export function Switch({ label, labelPosition = 'end', size = 'md', className, onCheckedChange, ...rest }: SwitchProps) {
  const track = (
    <BaseSwitch.Root
      {...rest}
      onCheckedChange={onCheckedChange ? (c: boolean) => onCheckedChange(c) : undefined}
      className={cx('pn-switch__track', label == null && className)}
    >
      <BaseSwitch.Thumb className="pn-switch__knob" />
    </BaseSwitch.Root>
  );
  return (
    <label
      className={cx('pn-switch', 'pn-switch--' + size, labelPosition === 'start' && 'pn-switch--start', rest.disabled && 'is-disabled', label != null && className)}
    >
      {track}
      {label != null && <span className="pn-switch__label">{label}</span>}
    </label>
  );
}
