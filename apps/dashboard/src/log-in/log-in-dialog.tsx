import { Icon } from 'pane-ui/atoms/icon';
import { Spinner } from 'pane-ui/atoms/spinner';
import { Dialog, DialogClose } from 'pane-ui/organisms/dialog';
import { useCallback } from 'react';
import logo from '@/shared/assets/logo.svg?raw';
import { Logo } from '@/shared/logo.js';
import type { ProviderId } from '@/shared/provider-id.js';
import { PROVIDERS, type Notice, type Provider } from './auth.js';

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
      width={384}
      className="log-in"
      icon={<Logo artwork={logo} className="log-in__logo" />}
      title="Log in to 0dayjobs"
    >
      <div>
        <p className="body log-in__help">Your first log in creates your account.</p>
        {message && (
          <p className={'callout log-in__message log-in__message--' + tone}>
            <Icon name={tone === 'danger' ? 'warning' : 'info'} className="log-in__message-icon" />
            <span>{message}</span>
          </p>
        )}
        <div className="log-in__providers">
          {PROVIDERS.map((provider) => {
            const state = openingId === null ? 'ready' : openingId === provider.id ? 'opening' : 'waiting';
            const label = state === 'opening' ? `Opening ${provider.name}…` : `Continue with ${provider.name}`;
            return (
              <button
                key={provider.id}
                type="button"
                className={'provider-button provider-button--' + state}
                disabled={state === 'waiting'}
                // Not `disabled` while opening: that would drop keyboard focus.
                aria-disabled={state === 'opening' || undefined}
                onClick={state === 'ready' ? () => onPress(provider) : undefined}
              >
                <span className="provider-button__mark" aria-hidden="true">
                  {state === 'opening' ? (
                    <Spinner />
                  ) : (
                    <>
                      <img className="provider-button__on-light" src={provider.mark.light} alt="" />
                      <img className="provider-button__on-dark" src={provider.mark.dark} alt="" />
                    </>
                  )}
                </span>
                <span className="provider-button__label">{label}</span>
              </button>
            );
          })}
        </div>
        {lastUsed && <p className="footnote log-in__hint">You last used {lastUsed.name} on this device.</p>}
        <Announcer news={opening ? `Opening ${opening.name}…` : (message ?? '')} />
        {dismissible && (
          <DialogClose variant="plain" icon="close" iconOnly tooltip={false} className="log-in__close">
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
  return <output ref={attach} className="log-in__announcer" />;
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
