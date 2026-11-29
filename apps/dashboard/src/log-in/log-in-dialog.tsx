import { cx } from 'pane-ui/cx';
import { Icon } from 'pane-ui/atoms/icon';
import { Spinner } from 'pane-ui/atoms/spinner';
import { Dialog, DialogClose } from 'pane-ui/organisms/dialog';
import { useCallback } from 'react';
import logo from '@/shared/assets/logo.svg?raw';
import { Logo } from '@/shared/logo.js';
import type { ProviderId } from '@/shared/provider-id.js';
import { PROVIDERS, type Notice, type Provider } from './auth.js';

const PROVIDER_BUTTON =
  'grid grid-cols-(--provider-cols) items-center gap-2.5 w-full min-h-10 px-3 appearance-none rounded-sm cursor-default select-none border border-(--provider-stroke) bg-(--provider-fill) text-(--provider-label) text-(length:--type-body) leading-(--type-body--line-height) font-medium font-google transition-[background-color,box-shadow,opacity] duration-(--duration-fast) ease-(--ease-standard) focus-visible:outline-none focus-visible:shadow-(--elevation-focus) motion-reduce:transition-none [--provider-fill:#ffffff] [--provider-stroke:#747775] [--provider-label:#1f1f1f] [--provider-mark:var(--icon-lg)] [--provider-cols:var(--provider-mark)_1fr_var(--provider-mark)] dark:[--provider-fill:#131314] dark:[--provider-stroke:#8e918f] dark:[--provider-label:#e3e3e3]';

export interface LogInDialogProps {
  open: boolean;
  onClose: () => void;
  dismissible?: boolean;
  notice?: Notice | null;
  openingId?: ProviderId | null;
  lastUsedId?: ProviderId | null;
  onPress: (provider: Provider) => void;
}

export function LogInDialog({
  open,
  onClose,
  dismissible = true,
  notice = null,
  openingId = null,
  lastUsedId = null,
  onPress,
}: LogInDialogProps) {
  const opening = PROVIDERS.find((provider) => provider.id === openingId);
  const lastUsed = PROVIDERS.find((provider) => provider.id === lastUsedId);
  const message = notice ? noticeText(notice) : null;
  const tone = notice && (notice.kind === 'failed' || notice.kind === 'unverified') ? 'danger' : 'neutral';

  return (
    <Dialog
      open={open}
      onClose={dismissible ? onClose : undefined}
      width="24rem"
      className="relative p-8 max-tight:px-5 max-tight:py-6 [&_[data-slot=dialog-title]]:type-title-1 [&_[data-slot=dialog-title]]:text-balance [&_[data-slot=dialog-body]]:mt-1"
      icon={<Logo artwork={logo} className="mb-6 h-(--control-md)" />}
      title="Log in to 0dayjobs"
    >
      <div>
        <p className="m-0 type-body text-label-secondary">Your first log in creates your account.</p>
        {message && (
          <p
            className={cx(
              'mt-5 mb-0 grid grid-cols-[auto_1fr] gap-2 p-3 rounded-sm type-callout text-pretty',
              tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-surface-sunken text-label',
            )}
          >
            <Icon name={tone === 'danger' ? 'warning' : 'info'} className="mt-0.25" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{message}</span>
          </p>
        )}
        <div className={message ? 'mt-5 grid gap-3' : 'mt-6 grid gap-3'}>
          {PROVIDERS.map((provider) => {
            const state = openingId === null ? 'ready' : openingId === provider.id ? 'opening' : 'waiting';
            const label = state === 'opening' ? `Opening ${provider.name}…` : `Continue with ${provider.name}`;
            return (
              <button
                key={provider.id}
                type="button"
                className={cx(PROVIDER_BUTTON, state === 'ready' && 'hover:wash-hover active:wash-pressed', state === 'waiting' && 'opacity-(--opacity-disabled)')}
                disabled={state === 'waiting'}
                // Not `disabled` while opening: that would drop keyboard focus.
                aria-disabled={state === 'opening' || undefined}
                onClick={state === 'ready' ? () => onPress(provider) : undefined}
              >
                <span className={cx('flex items-center h-(--provider-mark)', state === 'opening' && 'justify-center')} aria-hidden="true">
                  {state === 'opening' ? (
                    <Spinner />
                  ) : (
                    <>
                      <img className="h-full w-auto max-w-none dark:hidden" src={provider.mark.light} alt="" />
                      <img className="hidden h-full w-auto max-w-none dark:block" src={provider.mark.dark} alt="" />
                    </>
                  )}
                </span>
                <span className="text-center">{label}</span>
              </button>
            );
          })}
        </div>
        {lastUsed && <p className="mt-4 mb-0 text-center type-footnote text-label-secondary">You last used {lastUsed.name} on this device.</p>}
        <Announcer news={opening ? `Opening ${opening.name}…` : (message ?? '')} />
        {dismissible && (
          <DialogClose variant="plain" icon="close" iconOnly tooltip={false} className="absolute top-4 right-4">
            Close
          </DialogClose>
        )}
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

function noticeText(notice: Notice): string {
  if (notice.kind === 'cancelled') return 'Log in was cancelled. Choose an option to try again.';
  if (notice.kind === 'ended') return 'Your session ended. Log in to continue.';
  const provider = PROVIDERS.find((candidate) => candidate.id === notice.provider);
  const other = PROVIDERS.find((candidate) => candidate.id !== notice.provider);
  if (!provider || !other) return 'Log in did not finish. Try again, or choose another option.';
  if (notice.kind === 'unverified') return `${provider.name} did not confirm your email address. Continue with ${other.name} instead.`;
  return `Log in with ${provider.name} did not finish. Try again, or continue with ${other.name}.`;
}
