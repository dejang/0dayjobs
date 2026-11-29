import * as React from 'react';
import { cx } from '../cx.js';
import { Icon, type IconName } from './icon.js';
import { Tooltip } from './tooltip.js';

const BASE =
  'inline-flex items-center justify-center gap-1 appearance-none font-medium whitespace-nowrap cursor-default select-none transition-[background-color,box-shadow] hover:wash-hover active:wash-pressed focus-visible:outline-none focus-visible:shadow-(--elevation-focus) disabled:opacity-(--opacity-disabled) disabled:pointer-events-none motion-reduce:transition-none';

const TYPE = 'text-(length:--type-body) leading-(--type-body--line-height) tracking-(--type-body--letter-spacing)';

const VARIANTS = {
  default: 'bg-surface-control text-label shadow-(--elevation-control)',
  primary: 'bg-accent text-on-accent shadow-(--elevation-control)',
  destructive: 'bg-surface-control text-danger shadow-(--elevation-control)',
  plain: 'bg-transparent text-label shadow-none',
};

const SIZES = {
  sm: 'h-(--control-sm) rounded-[calc(var(--radius-sm)_-_0.0625rem)] text-(length:--type-callout) leading-(--type-callout--line-height) tracking-(--type-body--letter-spacing)',
  md: cx('h-(--control-md) rounded-sm', TYPE),
  lg: cx('h-(--control-lg) rounded-sm', TYPE),
};

const PADDING = { sm: 'px-2', md: 'px-3', lg: 'px-4' };

const SQUARE = { sm: 'w-(--control-sm)', md: 'w-(--control-md)', lg: 'w-(--control-lg)' };

/** The Button class string, for Base UI slots that render their own button element. */
export function buttonClasses(opts: { variant?: ButtonProps['variant']; size?: ButtonProps['size']; iconOnly?: boolean } = {}) {
  const { variant = 'default', size = 'md', iconOnly } = opts;
  const s = size ?? 'md';
  return cx(BASE, VARIANTS[variant ?? 'default'], SIZES[s], iconOnly ? cx('px-0', SQUARE[s]) : PADDING[s]);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** default: raised push button · primary: the one accent action · plain: borderless, for toolbars and rows · destructive: push button with a danger label. */
  variant?: 'default' | 'primary' | 'plain' | 'destructive';
  /** sm 24px · md 30px (default) · lg 36px. */
  size?: 'sm' | 'md' | 'lg';
  /** Leading icon. */
  icon?: IconName;
  /** Trailing icon, e.g. external on a link-out button. */
  trailingIcon?: IconName;
  /** Square, icon-only button. A string child becomes its accessible name and its tooltip. */
  iconOnly?: boolean;
  /** Tooltip text; defaults to the name of an icon-only button. Pass false for none. */
  tooltip?: React.ReactNode | false;
}

/** Atom. The push button: default, primary, plain or destructive. Icon-only buttons get a tooltip. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'default', size = 'md', icon, trailingIcon, iconOnly, tooltip, className, children, type = 'button', ...rest },
  ref,
) {
  const iconSize = size === 'sm' ? 'sm' : 'md';
  const name = iconOnly && typeof children === 'string' ? children : undefined;
  const button = (
    <button
      ref={ref}
      type={type}
      data-variant={variant}
      aria-label={name}
      {...rest}
      className={cx(buttonClasses({ variant, size, iconOnly }), className)}
    >
      {icon && <Icon name={icon} size={iconSize} />}
      {!iconOnly && children != null && <span>{children}</span>}
      {trailingIcon && <Icon name={trailingIcon} size="sm" className="-ml-0.25 opacity-80" />}
    </button>
  );
  const tip = tooltip === false ? null : (tooltip ?? name);
  return tip ? <Tooltip content={tip}>{button}</Tooltip> : button;
});
