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

const ITEM =
  'inline-flex items-center justify-center gap-1 min-w-7 appearance-none rounded-[calc(var(--radius-sm)_-_0.125rem)] font-medium whitespace-nowrap cursor-default transition-[background-color,color] focus-visible:outline-none focus-visible:shadow-(--elevation-focus) motion-reduce:transition-none';

const ITEM_OFF = 'bg-transparent text-label-secondary hover:bg-fill-hover hover:text-label';

const ITEM_SIZES = {
  sm: 'px-2 text-(length:--type-footnote) leading-(--type-footnote--line-height)',
  md: 'px-3 text-(length:--type-callout) leading-(--type-callout--line-height)',
};

const ITEM_ON = 'bg-surface-control text-label shadow-(--elevation-control)';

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
    <div id={id} role="radiogroup" aria-label={ariaLabel} aria-labelledby={labelledBy} aria-describedby={describedBy} className={cx('gap-0.5 p-0.5 bg-surface-sunken rounded-sm', fill ? 'flex w-full [&>button]:flex-1' : 'inline-flex', size === 'sm' ? 'h-(--control-sm)' : 'h-(--control-md)', className)}>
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
            className={cx(ITEM, ITEM_SIZES[size], on ? ITEM_ON : ITEM_OFF)}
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
