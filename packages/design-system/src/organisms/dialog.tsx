import * as React from 'react';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { cx } from '../cx.js';
import { Button, type ButtonProps } from '../atoms/button.js';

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
  /** Panel width in px (default 420). */
  width?: number;
  className?: string;
}

/** Organism. A modal panel over a scrim, built on Base UI Dialog: focus is trapped and returned, Escape closes. */
export function Dialog({ open, defaultOpen, onClose, trigger, title, children, actions, icon, width = 420, className }: DialogProps) {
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
        <BaseDialog.Backdrop className="pn-dialog-scrim" />
        <BaseDialog.Viewport className="pn-dialog-viewport">
          <BaseDialog.Popup className={cx('pn-dialog', className)} style={{ width }}>
            {icon != null && <div className="pn-dialog__icon">{icon}</div>}
            <BaseDialog.Title className="pn-dialog__title">{title}</BaseDialog.Title>
            {children != null &&
              (typeof children === 'string' ? (
                <BaseDialog.Description className="pn-dialog__body">{children}</BaseDialog.Description>
              ) : (
                <div className="pn-dialog__body">{children}</div>
              ))}
            {actions != null && <div className="pn-dialog__actions">{actions}</div>}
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
