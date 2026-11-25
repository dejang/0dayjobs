import * as React from 'react';
import { cx } from '../cx.js';
import { Icon, type IconName } from '../atoms/icon.js';

export interface SegmentedOption {
  value: string;
  label?: string;
  icon?: IconName;
  /** Required when the option has an icon and no label. */
  'aria-label'?: string;
}

export interface SegmentedControlProps {
  options: SegmentedOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** sm 24px · md 30px (default). */
  size?: 'sm' | 'md';
  /** Stretch to the container's width with equal segments. */
  fill?: boolean;
  /** Names the group for assistive tech (or use aria-labelledby; FormField sets it). */
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  id?: string;
  className?: string;
}

/** Molecule. Two to five mutually exclusive views or filters in one raised track. */
export function SegmentedControl({
  options,
  value,
  defaultValue,
  onChange,
  size = 'md',
  fill,
  className,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
}: SegmentedControlProps) {
  const [own, setOwn] = React.useState(defaultValue ?? options[0]?.value);
  const current = value ?? own;
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const select = (v: string) => {
    if (value === undefined) setOwn(v);
    onChange?.(v);
  };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const n = (i + (e.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length;
    select(options[n].value);
    refs.current[n]?.focus();
  };
  return (
    <div id={id} role="radiogroup" aria-label={ariaLabel} aria-labelledby={labelledBy} aria-describedby={describedBy} className={cx('pn-seg', 'pn-seg--' + size, fill && 'pn-seg--fill', className)}>
      {options.map((o, i) => {
        const on = o.value === current;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o['aria-label']}
            tabIndex={on ? 0 : -1}
            className={cx('pn-seg__item', on && 'is-selected')}
            onClick={() => select(o.value)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {o.icon && <Icon name={o.icon} size={size === 'sm' ? 'sm' : 'md'} />}
            {o.label && <span>{o.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
