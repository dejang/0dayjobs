import { Component, Suspense, lazy, use, useCallback, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { Button } from 'pane-ui/atoms/button';
import { Icon } from 'pane-ui/atoms/icon';
import { Spinner } from 'pane-ui/atoms/spinner';
import { PaneProvider } from 'pane-ui/provider';
import { fetchMe, type MeStatus, type Provider } from '@/log-in/auth.js';
import { LogInDialog } from '@/log-in/log-in-dialog.js';
import logo from '@/shared/assets/logo.svg?raw';
import { abandonLastProvider, beginLastProvider, confirmLastProvider, readLastProvider } from '@/shared/last-provider.js';
import { Logo } from '@/shared/logo.js';
import type { ProviderId } from '@/shared/provider-id.js';
import previewDark from './assets/preview-dark.webp';
import previewLight from './assets/preview-light.webp';

const PHOTO = 'absolute inset-0 size-full object-cover object-left-top blur-glass scale-[1.04]';

export interface DashboardGateProps {
  checkMe?: () => Promise<MeStatus>;
  loadDashboard?: () => Promise<{ default: ComponentType }>;
  openUrl?: (url: string) => void;
}

const defaultLoadDashboard = () =>
  import('./dashboard.js').then(({ Dashboard }) => ({
    default: () => <Dashboard />,
  }));
const defaultCheckMe = () => fetchMe();
const defaultOpenUrl = (url: string) => window.location.assign(url);
const getNull = () => null;

function checkSessionWithHint(check: () => Promise<MeStatus>): Promise<MeStatus> {
  return check().then((status) => {
    if (status === 'authenticated') confirmLastProvider();
    else if (status === 'unauthenticated') abandonLastProvider();
    return status;
  });
}

export function DashboardGate({ checkMe, loadDashboard, openUrl }: DashboardGateProps = {}) {
  const [runCheckMe] = useState(() => checkMe ?? defaultCheckMe);
  const [runLoadDashboard] = useState(() => loadDashboard ?? defaultLoadDashboard);
  const [navigate] = useState(() => openUrl ?? defaultOpenUrl);
  const [state, setState] = useState(() => ({
    attempt: 0,
    mePromise: checkSessionWithHint(runCheckMe),
    LazyDashboard: lazy(runLoadDashboard),
  }));
  const [openingId, setOpeningId] = useState<ProviderId | null>(null);
  const [lastUsedId] = useState<ProviderId | null>(() => readLastProvider());
  const started = useRef(false);

  const retry = useCallback(() => {
    started.current = false;
    setOpeningId(null);
    const mePromise = checkSessionWithHint(runCheckMe);
    const LazyDashboard = lazy(runLoadDashboard);
    setState((previous) => ({
      attempt: previous.attempt + 1,
      mePromise,
      LazyDashboard,
    }));
  }, [runCheckMe, runLoadDashboard]);

  const subscribePageShow = useCallback(() => {
    function recover(event: PageTransitionEvent) {
      if (!event.persisted) return;
      abandonLastProvider();
      retry();
    }
    window.addEventListener('pageshow', recover);
    return () => window.removeEventListener('pageshow', recover);
  }, [retry]);
  useSyncExternalStore(subscribePageShow, getNull, getNull);

  function handleProviderPress(provider: Provider) {
    if (started.current) return;
    started.current = true;
    setOpeningId(provider.id);
    beginLastProvider(provider.id);
    const url = new URL(provider.url, window.location.origin);
    const current = window.location.pathname + window.location.search;
    url.searchParams.set('to', current || '/dashboard');
    navigate(url.href);
  }

  return (
    <PaneProvider>
      <GateErrorBoundary key={state.attempt} onRetry={retry}>
        <Suspense fallback={<DashboardLoading />}>
          <DashboardGateContent
            mePromise={state.mePromise}
            LazyDashboard={state.LazyDashboard}
            openingId={openingId}
            lastUsedId={lastUsedId}
            onPress={handleProviderPress}
            onRetry={retry}
          />
        </Suspense>
      </GateErrorBoundary>
    </PaneProvider>
  );
}

interface DashboardGateContentProps {
  mePromise: Promise<MeStatus>;
  LazyDashboard: ComponentType;
  openingId: ProviderId | null;
  lastUsedId: ProviderId | null;
  onPress: (provider: Provider) => void;
  onRetry: () => void;
}

function DashboardGateContent({ mePromise, LazyDashboard, openingId, lastUsedId, onPress, onRetry }: DashboardGateContentProps) {
  const status = use(mePromise);

  if (status === 'authenticated') {
    return <LazyDashboard />;
  }

  if (status === 'error') {
    return (
      <DashboardBackdrop>
        <DashboardError onRetry={onRetry} />
      </DashboardBackdrop>
    );
  }

  return (
    <DashboardBackdrop scrim={false}>
      <LogInDialog open dismissible={false} onClose={() => {}} openingId={openingId} lastUsedId={lastUsedId} onPress={onPress} />
    </DashboardBackdrop>
  );
}

function DashboardBackdrop({ scrim = true, children }: { scrim?: boolean; children?: ReactNode }) {
  return (
    <div data-gate className="relative w-full h-dvh overflow-hidden bg-surface-window">
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none" aria-hidden="true">
        <img className={PHOTO + ' dark:hidden'} src={previewLight} alt="" />
        <img className={PHOTO + ' hidden dark:block'} src={previewDark} alt="" />
        {scrim && <div className="absolute inset-0 bg-scrim [-webkit-backdrop-filter:blur(var(--blur-glass))] backdrop-blur-glass" />}
      </div>
      {children != null && <div className="relative z-1 grid place-items-center h-full p-5">{children}</div>}
    </div>
  );
}

function DashboardLoading() {
  return (
    <DashboardBackdrop>
      <div className="grid justify-items-center gap-3 min-w-55 px-8 py-6 rounded-lg bg-surface-content shadow-(--elevation-window)">
        <Spinner size="lg" label="Checking session" />
        <p className="m-0 type-callout text-label-secondary" aria-hidden="true">
          Checking session…
        </p>
      </div>
    </DashboardBackdrop>
  );
}

function DashboardError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="grid gap-4 w-[min(24rem,100%)] p-8 rounded-lg bg-surface-content shadow-(--elevation-window) max-tight:px-5 max-tight:py-6" role="alert">
      <Logo artwork={logo} className="h-7" />
      <h1 className="m-0 type-title-3 text-label">Couldn’t reach 0dayjobs</h1>
      <p className="grid grid-cols-[auto_1fr] gap-2 m-0 p-3 rounded-sm bg-danger-soft text-danger text-pretty type-callout">
        <Icon name="warning" className="mt-0.25" />
        <span>We couldn’t verify your session right now. Check your connection and try again.</span>
      </p>
      <div className="flex justify-end mt-2">
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

interface GateErrorBoundaryProps {
  onRetry: () => void;
  children: ReactNode;
}

class GateErrorBoundary extends Component<GateErrorBoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (this.state.failed) {
      return (
        <DashboardBackdrop>
          <DashboardError onRetry={this.props.onRetry} />
        </DashboardBackdrop>
      );
    }
    return this.props.children;
  }
}
