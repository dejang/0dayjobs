import * as React from 'react';
import { Toast as BaseToast } from '@base-ui/react/toast';
import { cx } from '../cx.js';
import { buttonClasses } from '../atoms/button.js';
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

const TONE_LEADING: Record<string, string> = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-accent-text',
  info: 'text-accent-text',
};

const TOAST =
  'group relative flex items-center gap-3 p-3 pl-3.5 rounded-lg select-none bg-material-menu text-label shadow-(--elevation-popover) material-blur transition-[opacity,transform] duration-(--duration-slow) ease-(--ease-standard) motion-reduce:transition-none [transform:translate(var(--toast-swipe-movement-x,0),var(--toast-swipe-movement-y,0))] data-[starting-style]:opacity-0 data-[starting-style]:[transform:translateX(0.75rem)] data-[ending-style]:opacity-0 data-[ending-style]:[transform:translate(calc(var(--toast-swipe-movement-x,0)_+_1.5rem),var(--toast-swipe-movement-y,0))] data-[limited]:hidden';

const CLOSE =
  'absolute -top-1.5 -left-1.5 inline-flex items-center justify-center appearance-none cursor-default select-none size-5 rounded-full bg-material-menu text-label-secondary shadow-(--elevation-popover) opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:outline-none focus-visible:shadow-(--elevation-focus) [&_svg]:size-2.5 [&_svg]:stroke-[2.2] motion-reduce:transition-none';

function ToastList() {
  const { toasts } = BaseToast.useToastManager<Extra>();
  return (
    <>
      {toasts.map((t) => {
        const tone = t.type ?? 'neutral';
        return (
          <BaseToast.Root key={t.id} toast={t} swipeDirection={['right', 'up']} className={TOAST}>
            <span className={cx('flex-none inline-flex', TONE_LEADING[tone] ?? 'text-accent-text')}>
              {t.data?.leading ?? <Icon name={t.data?.icon ?? TONE_ICON[tone] ?? 'info'} size="lg" />}
            </span>
            <div className="flex-1 min-w-0">
              <BaseToast.Title className="m-0 text-(length:--type-callout) leading-(--type-callout--line-height) font-semibold" />
              <BaseToast.Description className="m-0 text-(length:--type-callout) leading-(--type-callout--line-height) text-label-secondary line-clamp-2" />
            </div>
            {t.actionProps && <BaseToast.Action className={cx(buttonClasses({ size: 'sm' }), 'flex-none')} />}
            <BaseToast.Close className={CLOSE} aria-label="Dismiss">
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
        <BaseToast.Viewport className={cx('fixed top-4 right-4 z-(--z-index-toast) flex flex-col gap-2 w-90 max-w-[calc(100vw_-_2rem)] outline-none', className)}>
          <ToastList />
        </BaseToast.Viewport>
      </BaseToast.Portal>
    </BaseToast.Provider>
  );
}
