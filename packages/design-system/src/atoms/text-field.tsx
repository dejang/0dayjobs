import * as React from 'react';
import { Input } from '@base-ui/react/input';
import { cx } from '../cx.js';
import { Icon, type IconName } from './icon.js';

const FRAME_SIZES = {
  sm: 'h-(--control-sm) px-1.5',
  md: 'h-(--control-md) px-2',
  lg: 'h-(--control-lg) px-3',
};

const FRAME_SHAPES = {
  sm: { square: 'rounded-[calc(var(--radius-sm)_-_0.0625rem)]', pill: 'rounded-full' },
  md: { square: 'rounded-sm', pill: 'rounded-full' },
  lg: { square: 'rounded-sm', pill: 'rounded-full' },
};

const INPUT =
  'appearance-none min-w-0 h-full flex-1 m-0 p-0 rounded-none border-0 bg-transparent shadow-none outline-none text-label cursor-text tracking-(--type-body--letter-spacing) placeholder:text-label-secondary placeholder:opacity-100 [&::-webkit-search-decoration]:hidden [&::-webkit-search-decoration]:appearance-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-cancel-button]:appearance-none';

const INPUT_TYPE = {
  sm: 'text-(length:--type-callout) leading-(--type-callout--line-height) tracking-(--type-body--letter-spacing)',
  md: 'text-(length:--type-body) leading-(--type-body--line-height)',
  lg: 'text-(length:--type-body) leading-(--type-body--line-height)',
};

export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** sm 24px · md 30px (default) · lg 36px. */
  size?: 'sm' | 'md' | 'lg';
  /** square (default) · pill, for search-style fields. */
  shape?: 'square' | 'pill';
  /** Paints the boundary in `danger`. FormField sets this for you from its `error`. */
  invalid?: boolean;
  /** Leading icon inside the field. */
  icon?: IconName;
  /** Content at the trailing edge: a clear button, a unit, a keycap. */
  trailing?: React.ReactNode;
  /** Called with the new text on every change. */
  onValueChange?: (value: string) => void;
  /** Overrides the frame's `data-slot`, so a parent can target this field by role. */
  slot?: string;
  /** Class on the outer frame; other props go to the <input>. */
  className?: string;
}

type MarkedTextInput<T> = T & { pnTextInput?: boolean };

/** Atom. A single-line text input in a bordered frame, built on Base UI Input so it wires itself into FormField. */
export const TextField: MarkedTextInput<React.ForwardRefExoticComponent<TextFieldProps & React.RefAttributes<HTMLInputElement>>> = React.forwardRef<
  HTMLInputElement,
  TextFieldProps
>(function TextField({ size = 'md', shape = 'square', invalid, icon, trailing, slot = 'text-field', className, disabled, type = 'text', onValueChange, ...rest }, ref) {
  const inputProps = rest as Omit<React.ComponentProps<typeof Input>, 'ref' | 'type' | 'disabled' | 'aria-invalid' | 'className' | 'onValueChange'>;
  return (
    <span
      data-slot={slot}
      className={cx(
        'inline-flex items-center gap-1 min-w-0 bg-surface-content text-label border transition-[box-shadow,border-color] focus-within:border-accent focus-within:shadow-(--elevation-focus) motion-reduce:transition-none',
        FRAME_SIZES[size],
        FRAME_SHAPES[size][shape],
        invalid ? 'border-danger' : 'border-border-control',
        disabled ? 'opacity-(--opacity-disabled) cursor-default' : 'cursor-text',
        className,
      )}
    >
      {icon && <Icon name={icon} size={size === 'sm' ? 'sm' : 'md'} className="text-label-secondary" />}
      <Input
        ref={ref}
        type={type}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className={cx(INPUT, INPUT_TYPE[size])}
        onValueChange={onValueChange ? (v: unknown) => onValueChange(String(v ?? '')) : undefined}
        {...inputProps}
      />
      {trailing != null && (
        <span className="inline-flex items-center flex-none text-label-secondary text-(length:--type-footnote) leading-(--type-footnote--line-height)">{trailing}</span>
      )}
    </span>
  );
});

TextField.pnTextInput = true;
