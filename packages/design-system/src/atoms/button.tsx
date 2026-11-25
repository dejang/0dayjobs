import * as React from 'react';
import { cx } from '../cx.js';
import { Icon, type IconName } from './icon.js';
import { Tooltip } from './tooltip.js';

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
      aria-label={name}
      {...rest}
      className={cx('pn-btn', 'pn-btn--' + variant, 'pn-btn--' + size, iconOnly && 'pn-btn--icon', className)}
    >
      {icon && <Icon name={icon} size={iconSize} />}
      {!iconOnly && children != null && <span className="pn-btn__label">{children}</span>}
      {trailingIcon && <Icon name={trailingIcon} size="sm" className="pn-btn__trailing" />}
    </button>
  );
  const tip = tooltip === false ? null : (tooltip ?? name);
  return tip ? <Tooltip content={tip}>{button}</Tooltip> : button;
});
