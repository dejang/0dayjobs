import * as React from 'react';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';

export interface TooltipProps {
  /** What the tooltip says: the control's name, plus its shortcut if it has one. */
  content: React.ReactNode;
  /** The element it describes. It must accept a ref and spread props onto a DOM node (Pane's Button does). */
  children: React.ReactElement;
  /** Which side it appears on (default bottom, as on the desktop). */
  side?: 'top' | 'bottom' | 'left' | 'right';
  /** Milliseconds of hover before it shows (default 600). */
  delay?: number;
  disabled?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Atom. A small label that appears on hover or keyboard focus, built on Base UI Tooltip. */
export function Tooltip({ content, children, side = 'bottom', delay, disabled, open, defaultOpen, onOpenChange }: TooltipProps) {
  return (
    <BaseTooltip.Root disabled={disabled} open={open} defaultOpen={defaultOpen} onOpenChange={(o: boolean) => onOpenChange?.(o)}>
      <BaseTooltip.Trigger render={children} delay={delay} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} sideOffset={6} className="z-(--z-index-tooltip)">
          <BaseTooltip.Popup
            className="max-w-65 py-0.75 px-2 rounded-[calc(var(--radius-sm)_-_0.0625rem)] bg-material-menu text-label shadow-(--elevation-popover) material-blur text-(length:--type-footnote) leading-(--type-footnote--line-height) transition-[opacity,transform,scale] origin-(--transform-origin) data-[starting-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[ending-style]:scale-[0.97] data-[instant]:transition-none motion-reduce:transition-none"
          >
            {content}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}
