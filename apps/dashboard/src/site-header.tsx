import { cx } from 'pane-ui/cx';
import { Avatar } from 'pane-ui/atoms/avatar';
import { Button } from 'pane-ui/atoms/button';
import { MenuButton } from 'pane-ui/organisms/menu';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { openDialog, useAuthSession } from '@/state/auth-store.js';
import logo from '@/shared/assets/logo.svg?raw';
import { Logo } from '@/shared/logo.js';
import { Theme, useTheme } from '@/state/app-store';
import { LinkButton } from '@/shared/linkbutton';

const NEXT_THEME: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
const THEME_ICON: Record<Theme, 'contrast' | 'sun' | 'moon'> = { system: 'contrast', light: 'sun', dark: 'moon' };

export type Place = 'jobs' | 'saved' | 'applications' | 'extension';

export function SiteHeader() {
  const [session, _] = useAuthSession();
  return (
    <header className="flex-none flex flex-wrap items-center gap-x-6 gap-y-3 w-full py-4 max-wide:gap-x-2">
      <Link className="flex mr-3 max-wide:mr-auto focus-visible:outline-none focus-visible:rounded-sm focus-visible:shadow-(--elevation-focus)" to="/">
        <Logo artwork={logo} title="0dayjobs" className="h-5.5" />
      </Link>
      <nav
        className="flex gap-6 mr-auto whitespace-nowrap max-wide:order-3 max-wide:w-full max-wide:mr-0 max-wide:overflow-x-auto"
        aria-label="Main"
      >
        <HeaderLink to="/dashbaord/extension">Chrome extension</HeaderLink>
        {session && <HeaderLink to="/dashboard/saved">Saved searches</HeaderLink>}
        {session && <HeaderLink to="/dashboard/applications">Applications</HeaderLink>}
      </nav>
      <LinkButton href="#">Donate</LinkButton>
      {/*{trailing}*/}
      <Account />
    </header>
  );
}

function HeaderLink({ to, end, children }: { to: string; end?: boolean; children: ReactNode }) {
  return (
    <NavLink
      className={({ isActive }) =>
        cx(
          'no-underline transition-colors hover:text-label hover:no-underline focus-visible:outline-none focus-visible:rounded-sm focus-visible:shadow-(--elevation-focus) max-narrow:inline-flex max-narrow:items-center max-narrow:min-h-11',
          isActive ? 'text-label font-semibold' : 'text-label-secondary',
        )
      }
      to={to}
      end={end}
    >
      {children}
    </NavLink>
  );
}

function ThemeButton() {
  const [theme, setTheme] = useTheme();
  const next = NEXT_THEME[theme];
  return (
    <Button
      variant="plain"
      icon={THEME_ICON[theme]}
      iconOnly
      className="max-narrow:min-h-11"
      tooltip={`Theme: ${theme}. Switch to ${next}.`}
      onClick={() => setTheme(next)}
    >
      Theme
    </Button>
  );
}

function Account() {
  const [session, setSession] = useAuthSession();
  if (session) {
    const { name, picture } = session;
    return (
      <MenuButton
        align="end"
        className="max-w-60 max-narrow:min-h-11"
        aria-label={name ? `${name}, account` : 'Account'}
        items={[{ label: 'Log out', icon: 'person', onSelect: () => setSession(null) }]}
      >
        <Avatar name={name || 'Account'} src={picture ?? undefined} size="sm" className="-ml-1.5 size-5 rounded-full" />
        <span className="min-w-0 overflow-hidden text-ellipsis max-narrow:hidden">{name || 'Account'}</span>
      </MenuButton>
    );
  }
  return (
    <Button
      className={cx('max-narrow:min-h-11', session === undefined && 'invisible')}
      data-account
      onClick={() => openDialog(window.location.pathname + window.location.search)}
    >
      Log in
    </Button>
  );
}
