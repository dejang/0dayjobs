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
        <BaseTooltip.Positioner side={side} sideOffset={6} className="pn-tooltip-positioner">
          <BaseTooltip.Popup className="pn-tooltip">{content}</BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}
