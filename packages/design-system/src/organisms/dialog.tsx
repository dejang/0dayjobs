import * as React from 'react';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { cx } from '../cx.js';
import { Button, type ButtonProps } from '../atoms/button.js';

const BODY = 'mt-1.5 mb-0 text-(length:--type-callout) leading-(--type-callout--line-height) text-label-secondary [&>*+*]:mt-3';

export interface DialogProps {
  /** Controlled open state. Leave it out and pass `trigger` (or `defaultOpen`) to let the dialog manage itself. */
  open?: boolean;
  defaultOpen?: boolean;
  /** Called when the dialog wants to close: Escape, a click on the scrim, a DialogClose. */
  onClose?: () => void;
  /** An element that opens it, e.g. <Button variant="destructive">Remove…</Button>. */
  trigger?: React.ReactElement;
  /** A short question or statement: "Remove this search?" */
  title: React.ReactNode;
  /** The consequence, in one or two sentences, or a small form. */
  children?: React.ReactNode;
  /** Buttons, in reading order: Cancel (a DialogClose) first, the default action last. */
  actions?: React.ReactNode;
  /** An Icon or Avatar above the title. */
  icon?: React.ReactNode;
  /** Panel width as a CSS length (default `26.25rem`). */
  width?: string;
  className?: string;
}

/** Organism. A modal panel over a scrim, built on Base UI Dialog: focus is trapped and returned, Escape closes. */
export function Dialog({ open, defaultOpen, onClose, trigger, title, children, actions, icon, width = '26.25rem', className }: DialogProps) {
  return (
    <BaseDialog.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={(o: boolean) => {
        if (!o) onClose?.();
      }}
    >
      {trigger && <BaseDialog.Trigger render={trigger} />}
      <BaseDialog.Portal>
        <BaseDialog.Backdrop data-slot="dialog-scrim" className="fixed inset-0 z-(--z-index-scrim) bg-scrim transition-opacity duration-[160ms] ease-(--ease-standard) data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:transition-none" />
        <BaseDialog.Viewport className="fixed inset-0 z-(--z-index-dialog) grid grid-cols-[minmax(0,1fr)] place-items-center p-6 overflow-y-auto">
          <BaseDialog.Popup
            className={cx(
              'max-w-full p-5 outline-none rounded-lg bg-surface-content text-label shadow-(--elevation-window) transition-[opacity,transform,scale] duration-(--duration-slow) ease-(--ease-standard) data-[starting-style]:opacity-0 data-[starting-style]:translate-y-1.5 data-[starting-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[ending-style]:translate-y-1.5 data-[ending-style]:scale-[0.98] motion-reduce:transition-none',
              className,
            )}
            style={{ width }}
          >
            {icon != null && <div className="mb-3">{icon}</div>}
            <BaseDialog.Title data-slot="dialog-title" className="m-0 type-title-3">{title}</BaseDialog.Title>
            {children != null &&
              (typeof children === 'string' ? (
                <BaseDialog.Description data-slot="dialog-body" className={BODY}>{children}</BaseDialog.Description>
              ) : (
                <div data-slot="dialog-body" className={BODY}>{children}</div>
              ))}
            {actions != null && <div className="flex justify-end gap-2 mt-5">{actions}</div>}
          </BaseDialog.Popup>
        </BaseDialog.Viewport>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

/** A Pane Button that closes the Dialog it sits in. Use it for Cancel. */
export const DialogClose = React.forwardRef<HTMLButtonElement, ButtonProps>(function DialogClose(props, ref) {
  return <BaseDialog.Close render={<Button ref={ref} {...props} />} />;
});
