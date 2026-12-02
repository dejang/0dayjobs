import { cx } from 'pane-ui/cx';
import { Icon } from 'pane-ui/atoms/icon';
import { Dialog, DialogClose } from 'pane-ui/organisms/dialog';
import { useCallback } from 'react';
import logo from '@/shared/assets/logo.svg?raw';
import { Logo } from '@/shared/logo.js';
import { closeDialog, pressProvider, useIsOpen, useNotice } from '@/state/auth-store.js';
import { ProviderButtons } from './provider-buttons.js';

export function LogInDialog() {
  const open = useIsOpen();
  const notice = useNotice();

  return (
    <Dialog
      open={open}
      onClose={closeDialog}
      width="24rem"
      className="relative p-8 max-tight:px-5 max-tight:py-6 [&_[data-slot=dialog-title]]:type-title-1 [&_[data-slot=dialog-title]]:text-balance [&_[data-slot=dialog-body]]:mt-1"
      icon={<Logo artwork={logo} className="mb-6 h-(--control-md)" />}
      title="Log in to 0dayjobs"
    >
      <div>
        <p className="m-0 type-body text-label-secondary">Your first log in creates your account.</p>
        {notice && (
          <p
            className={cx(
              'mt-5 mb-0 grid grid-cols-[auto_1fr] gap-2 p-3 rounded-sm type-callout text-pretty',
              notice.tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-surface-sunken text-label',
            )}
          >
            <Icon name={notice.tone === 'danger' ? 'warning' : 'info'} className="mt-0.25" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{notice.message}</span>
          </p>
        )}
        <div className={notice ? 'mt-5 grid gap-3' : 'mt-6 grid gap-3'}>
          <ProviderButtons onPress={pressProvider} />
        </div>
        <Announcer news={notice?.message ?? ''} />
        <DialogClose variant="plain" icon="close" iconOnly tooltip={false} className="absolute top-4 right-4">
          Close
        </DialogClose>
      </div>
    </Dialog>
  );
}

/** A live region is only read out when its text changes after it is mounted. */
function Announcer({ news }: { news: string }) {
  const attach = useCallback(
    (node: HTMLOutputElement | null) => {
      if (!node) return;
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) node.textContent = news;
      });
      return () => {
        cancelled = true;
      };
    },
    [news],
  );
  return <output ref={attach} className="sr-only" />;
}

