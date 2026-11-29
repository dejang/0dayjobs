import * as React from 'react';
import { Switch as BaseSwitch } from '@base-ui/react/switch';
import { cx } from '../cx.js';

const LABEL = 'inline-flex items-center gap-2 text-label cursor-default text-(length:--type-body) leading-(--type-body--line-height)';

const TRACK =
  'group relative inline-block flex-none rounded-full outline-none bg-surface-sunken transition-[background-color] duration-[180ms] ease-(--ease-standard) shadow-[inset_0_0_0_0.0625rem_var(--color-border-control)] data-[checked]:bg-accent data-[checked]:shadow-none focus-visible:shadow-(--elevation-focus) focus-visible:data-[checked]:shadow-(--elevation-focus) motion-reduce:transition-none';

const KNOB =
  'absolute top-0.5 left-0.5 rounded-full bg-knob shadow-(--elevation-control) transition-transform duration-[180ms] ease-(--ease-standard) motion-reduce:transition-none';

const TRACK_SIZES = { sm: 'w-6.5 h-3.75', md: 'w-8 h-4.5' };

const KNOB_SIZES = {
  sm: 'size-2.75 group-data-[checked]:translate-x-2.75',
  md: 'size-3.5 group-data-[checked]:translate-x-3.5',
};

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
      className={cx(TRACK, TRACK_SIZES[size], label == null && className)}
    >
      <BaseSwitch.Thumb className={cx(KNOB, KNOB_SIZES[size])} />
    </BaseSwitch.Root>
  );
  return (
    <label
      className={cx(
        LABEL,
        labelPosition === 'start' && 'flex-row-reverse justify-between',
        rest.disabled && 'opacity-(--opacity-disabled)',
        label != null && className,
      )}
    >
      {track}
      {label != null && <span>{label}</span>}
    </label>
  );
}
