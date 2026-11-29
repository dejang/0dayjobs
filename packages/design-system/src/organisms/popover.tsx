import * as React from 'react';
import { Popover as BasePopover } from '@base-ui/react/popover';
import { cx } from '../cx.js';

const POPUP =
  'relative max-w-[calc(100vw_-_2rem)] p-4 rounded-md outline-none text-left bg-material-menu text-label shadow-(--elevation-popover) material-blur text-(length:--type-callout) leading-(--type-callout--line-height) transition-[opacity,transform,scale] duration-[140ms] ease-(--ease-standard) origin-(--transform-origin) data-[starting-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[ending-style]:scale-[0.98] motion-reduce:transition-none';

export interface PopoverProps {
  /** The control that opens it, usually a Button. It must forward its ref and props. */
  trigger: React.ReactElement;
  /** The popover's content: a few controls, a short form, a preview. */
  children?: React.ReactNode;
  /** A short heading at the top, which also names the popover. */
  title?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** bottom (default) · top · left · right: preferred side; it flips when there is no room. */
  placement?: 'bottom' | 'top' | 'left' | 'right';
  /** Which edge of the trigger the panel lines up with (default start). */
  align?: 'start' | 'center' | 'end';
  /** Panel width as a CSS length (default `17.5rem`). */
  width?: string;
  /** Accessible name when there is no title. */
  'aria-label'?: string;
  className?: string;
}

/** Organism. A translucent panel with an arrow, anchored to its trigger, built on Base UI Popover. */
export function Popover({
  trigger,
  children,
  title,
  open,
  defaultOpen,
  onOpenChange,
  placement = 'bottom',
  align = 'start',
  width = '17.5rem',
  className,
  'aria-label': ariaLabel,
}: PopoverProps) {
  return (
    <BasePopover.Root open={open} defaultOpen={defaultOpen} onOpenChange={(o: boolean) => onOpenChange?.(o)}>
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner side={placement} align={align} sideOffset={10} collisionPadding={8} className="z-(--z-index-menu)">
          <BasePopover.Popup className={cx(POPUP, className)} style={{ width }} aria-label={title ? undefined : ariaLabel}>
            <BasePopover.Arrow className="relative w-5 h-2.75 pointer-events-none [&>svg]:block [&>svg]:overflow-visible data-[side=bottom]:-top-2.5 data-[side=top]:-bottom-2.5 data-[side=top]:rotate-180 data-[side=left]:-right-3.75 data-[side=left]:rotate-90 data-[side=right]:-left-3.75 data-[side=right]:-rotate-90">
              <svg width="20" height="11" viewBox="0 0 20 11" aria-hidden="true">
                <path className="fill-(--color-material-menu)" d="M0 11 L10 1 L20 11 Z" />
                <path className="fill-none stroke-separator stroke-1" d="M0.5 10.5 L10 1 L19.5 10.5" />
              </svg>
            </BasePopover.Arrow>
            {title != null && <BasePopover.Title className="m-0 mb-3 type-headline">{title}</BasePopover.Title>}
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
