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
    <div className="dashboard-backdrop">
      <div className="dashboard-backdrop__media" aria-hidden="true">
        <img className="dashboard-backdrop__photo dashboard-backdrop__photo--light" src={previewLight} alt="" />
        <img className="dashboard-backdrop__photo dashboard-backdrop__photo--dark" src={previewDark} alt="" />
        {scrim && <div className="dashboard-backdrop__scrim" />}
      </div>
      {children != null && <div className="dashboard-backdrop__center">{children}</div>}
    </div>
  );
}

function DashboardLoading() {
  return (
    <DashboardBackdrop>
      <div className="dashboard-loading">
        <Spinner size="lg" label="Checking session" />
        <p className="callout dashboard-loading__label" aria-hidden="true">
          Checking session…
        </p>
      </div>
    </DashboardBackdrop>
  );
}

function DashboardError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="dashboard-error" role="alert">
      <Logo artwork={logo} className="dashboard-error__logo" />
      <h1 className="title-3 dashboard-error__title">Couldn’t reach 0dayjobs</h1>
      <p className="callout dashboard-error__message">
        <Icon name="warning" className="dashboard-error__icon" />
        <span>We couldn’t verify your session right now. Check your connection and try again.</span>
      </p>
      <div className="dashboard-error__actions">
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
