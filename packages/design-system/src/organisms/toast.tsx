import * as React from 'react';
import { Toast as BaseToast } from '@base-ui/react/toast';
import { cx } from '../cx.js';
import { Icon, type IconName } from '../atoms/icon.js';

export interface ToastOptions {
  /** What happened, in a few words: "Application sent". */
  title: React.ReactNode;
  /** One line of detail. */
  message?: React.ReactNode;
  /** neutral (default) · success · warning · danger: picks the icon and its color; danger is announced at once. */
  tone?: 'neutral' | 'success' | 'warning' | 'danger';
  /** Replace the tone's icon. */
  icon?: IconName;
  /** Replace the icon with an element, e.g. a company Avatar. */
  leading?: React.ReactNode;
  /** One follow-up action; choosing it also dismisses the toast. */
  action?: { label: string; onClick: () => void };
  /** Milliseconds before it leaves on its own (default 5000; 0 keeps it until dismissed). Paused while hovered or focused. */
  duration?: number;
  /** Reuse an id to update a toast in place (progress, then done). */
  id?: string;
}
/** The options of toast(); the name the design system's Toast card documents. */
export type ToastProps = ToastOptions;

const TONE_ICON: Record<string, IconName> = { neutral: 'info', success: 'check', warning: 'warning', danger: 'warning' };
type Extra = { icon?: IconName; leading?: React.ReactNode };

// One manager for the whole app, so toast() works from anywhere, inside React or not.
const manager = BaseToast.createToastManager();
let seq = 0;
// Toasts raised before a Toaster has mounted (e.g. during start-up) wait here instead of being lost.
let mounted = 0;
let pending: Array<() => void> = [];

/** Shows a toast in the mounted Toaster (PaneProvider mounts one) and returns its id. */
export function toast(options: ToastOptions): string {
  const id = options.id ?? 'pn-toast-' + ++seq;
  const tone = options.tone ?? 'neutral';
  const action = options.action;
  const show = () =>
    manager.add<Extra>({
      id,
      title: options.title,
      description: options.message,
      type: tone,
      timeout: options.duration,
      priority: tone === 'danger' ? 'high' : 'low',
      actionProps: action
        ? {
            children: action.label,
            onClick: () => {
              action.onClick();
              manager.close(id);
            },
          }
        : undefined,
      data: { icon: options.icon, leading: options.leading },
    });
  if (mounted > 0) show();
  else pending.push(show);
  return id;
}
/** Removes one toast, or all of them. */
toast.dismiss = (id?: string) => {
  if (!id) pending = [];
  manager.close(id);
};

export interface ToasterProps {
  /** How many toasts show at once; later ones wait their turn (default 3). */
  limit?: number;
  className?: string;
}

function ToastList() {
  const { toasts } = BaseToast.useToastManager<Extra>();
  return (
    <>
      {toasts.map((t) => {
        const tone = t.type ?? 'neutral';
        return (
          <BaseToast.Root key={t.id} toast={t} swipeDirection={['right', 'up']} className={cx('pn-toast', 'pn-toast--' + tone)}>
            <span className="pn-toast__leading">{t.data?.leading ?? <Icon name={t.data?.icon ?? TONE_ICON[tone] ?? 'info'} size="lg" />}</span>
            <div className="pn-toast__text">
              <BaseToast.Title className="pn-toast__title" />
              <BaseToast.Description className="pn-toast__message" />
            </div>
            {t.actionProps && <BaseToast.Action className="pn-btn pn-btn--default pn-btn--sm pn-toast__action" />}
            <BaseToast.Close className="pn-btn pn-btn--plain pn-btn--sm pn-btn--icon pn-toast__close" aria-label="Dismiss">
              <Icon name="close" size="sm" />
            </BaseToast.Close>
          </BaseToast.Root>
        );
      })}
    </>
  );
}

/** Organism. The notification area in the window's top-right corner where toast() calls appear, built on Base UI Toast. Mount it once (PaneProvider does). */
export function Toaster({ limit = 3, className }: ToasterProps) {
  React.useEffect(() => {
    mounted += 1;
    const queued = pending;
    pending = [];
    // Let the provider subscribe to the manager first.
    const t = setTimeout(() => queued.forEach((show) => show()), 0);
    return () => {
      mounted -= 1;
      clearTimeout(t);
    };
  }, []);
  return (
    <BaseToast.Provider toastManager={manager} limit={limit}>
      <BaseToast.Portal>
        <BaseToast.Viewport className={cx('pn-toaster', className)}>
          <ToastList />
        </BaseToast.Viewport>
      </BaseToast.Portal>
    </BaseToast.Provider>
  );
}
