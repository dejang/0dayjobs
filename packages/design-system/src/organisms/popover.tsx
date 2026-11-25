import * as React from 'react';
import { Popover as BasePopover } from '@base-ui/react/popover';
import { cx } from '../cx.js';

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
  /** Panel width in px (default 280). */
  width?: number;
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
  width = 280,
  className,
  'aria-label': ariaLabel,
}: PopoverProps) {
  return (
    <BasePopover.Root open={open} defaultOpen={defaultOpen} onOpenChange={(o: boolean) => onOpenChange?.(o)}>
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner side={placement} align={align} sideOffset={10} collisionPadding={8} className="pn-popover-positioner">
          <BasePopover.Popup className={cx('pn-popover', className)} style={{ width }} aria-label={title ? undefined : ariaLabel}>
            <BasePopover.Arrow className="pn-popover__arrow">
              <svg width="20" height="11" viewBox="0 0 20 11" aria-hidden="true">
                <path className="pn-popover__arrow-fill" d="M0 11 L10 1 L20 11 Z" />
                <path className="pn-popover__arrow-edge" d="M0.5 10.5 L10 1 L19.5 10.5" />
              </svg>
            </BasePopover.Arrow>
            {title != null && <BasePopover.Title className="pn-popover__title">{title}</BasePopover.Title>}
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
