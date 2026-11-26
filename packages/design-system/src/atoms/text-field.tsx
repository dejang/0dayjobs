import * as React from 'react';
import { Input } from '@base-ui/react/input';
import { cx } from '../cx.js';
import { Icon, type IconName } from './icon.js';

export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** sm 24px · md 30px (default) · lg 36px. */
  size?: 'sm' | 'md' | 'lg';
  /** Paints the boundary in `danger`. FormField sets this for you from its `error`. */
  invalid?: boolean;
  /** Leading icon inside the field. */
  icon?: IconName;
  /** Content at the trailing edge: a clear button, a unit, a keycap. */
  trailing?: React.ReactNode;
  /** Called with the new text on every change. */
  onValueChange?: (value: string) => void;
  /** Class on the outer frame; other props go to the <input>. */
  className?: string;
}

type MarkedTextInput<T> = T & { pnTextInput?: boolean };

/** Atom. A single-line text input in a bordered frame, built on Base UI Input so it wires itself into FormField. */
export const TextField: MarkedTextInput<React.ForwardRefExoticComponent<TextFieldProps & React.RefAttributes<HTMLInputElement>>> = React.forwardRef<
  HTMLInputElement,
  TextFieldProps
>(function TextField({ size = 'md', invalid, icon, trailing, className, disabled, type = 'text', onValueChange, ...rest }, ref) {
  const inputProps = rest as Omit<React.ComponentProps<typeof Input>, 'ref' | 'type' | 'disabled' | 'aria-invalid' | 'className' | 'onValueChange'>;
  return (
    <span className={cx('pn-field', 'pn-field--' + size, invalid && 'is-invalid', disabled && 'is-disabled', className)}>
      {icon && <Icon name={icon} size={size === 'sm' ? 'sm' : 'md'} className="pn-field__icon" />}
      <Input
        ref={ref}
        type={type}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className="pn-field__input"
        onValueChange={onValueChange ? (v: unknown) => onValueChange(String(v ?? '')) : undefined}
        {...inputProps}
      />
      {trailing != null && <span className="pn-field__trailing">{trailing}</span>}
    </span>
  );
});

TextField.pnTextInput = true;
