import { cx } from 'pane-ui/cx';
import { Button } from 'pane-ui/atoms/button';
import { Icon } from 'pane-ui/atoms/icon';
import { PaneProvider } from 'pane-ui/provider';
import { useState, type SubmitEvent } from 'react';
import { searchDestination, type Person } from '@/log-in/auth.js';
import { LogInDialog } from '@/log-in/log-in-dialog.js';
import { useLogIn } from '@/log-in/use-log-in.js';
import logo from '@/shared/assets/logo.svg?raw';
import { Logo } from '@/shared/logo.js';
import { LandingLinksBuilder, type LandingLinks } from './links.js';

const LINK_BUTTON =
  'inline-flex items-center justify-center gap-2 h-(--control-md) px-3 rounded-sm bg-surface-control text-label shadow-(--elevation-control) type-body font-medium whitespace-nowrap no-underline cursor-default transition-[background-color,box-shadow] hover:wash-hover hover:no-underline active:wash-pressed max-narrow:min-h-11 focus-visible:outline-none focus-visible:rounded-sm focus-visible:shadow-(--elevation-focus) motion-reduce:transition-none';

const SKIP =
  'absolute left-(--edge) -top-20 z-2 inline-flex items-center h-(--control-lg) px-4 rounded-sm bg-surface-control text-label shadow-(--elevation-popover) no-underline focus:top-3 max-narrow:min-h-11 focus-visible:outline-none focus-visible:rounded-sm focus-visible:shadow-(--elevation-focus)';

const NAV =
  'flex gap-6 [&>a]:text-label-secondary [&>a]:no-underline [&>a]:transition-colors [&>a]:hover:text-label [&>a]:focus-visible:outline-none [&>a]:focus-visible:rounded-sm [&>a]:focus-visible:shadow-(--elevation-focus) max-narrow:[&>a:not(:last-child)]:hidden max-tiny:hidden';

const OPENING = 'flex flex-wrap items-center gap-y-18 gap-x-16 max-w-(--measure) mx-auto pt-22 pb-34 px-(--edge) max-wide:gap-12 max-wide:pt-12 max-wide:pb-20';

const PART =
  'flex flex-wrap gap-y-4 gap-x-16 mx-auto pt-24 pb-22 w-[min(100%_-_2_*_var(--edge),var(--measure)_-_2_*_var(--edge))] border-separator max-wide:pt-16 max-wide:pb-14 [&+section]:border-t';

const PART_WORDS = 'flex-[2_1_27.5rem] max-w-160 grid gap-5 type-display-part [&>p]:text-pretty';

const DAY_ZERO =
  'relative @container w-[min(20rem,62vw)] aspect-[320/372] animate-peel [--fold:calc(30cqw_*_var(--peel))]';

const DAY_PAGE = 'absolute inset-0 rounded-[12.5cqw]';

const DAY_RING = 'absolute top-0 w-[5.6cqw] h-[11.9cqw] rounded-b-[2.8cqw] bg-surface-window';

export interface LandingProps {
  who?: () => Promise<Person | null>;
  links?: LandingLinks;
}

export function Landing({ who, links = new LandingLinksBuilder().build() }: LandingProps = {}) {
  const logIn = useLogIn(who ? { who } : undefined);
  const [work, setWork] = useState('');
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);

  const photo = logIn.account.status === 'in' ? logIn.account.person.picture : null;
  const showPhoto = photo !== null && photo !== failedPhoto;

  function submitSearch(event: SubmitEvent) {
    event.preventDefault();
    logIn.goTo(searchDestination(work));
  }

  return (
    <PaneProvider theme="dark" toaster={false}>
      <div
        data-landing
        className="[--edge:clamp(calc(var(--spacing)*5),2.5vw,calc(var(--spacing)*8))] [--measure:79rem] type-body text-label antialiased overflow-x-clip [&_*::selection]:bg-accent [&_*::selection]:text-on-accent"
      >
        <a className={SKIP} href="#work">
          Skip to finding a job
        </a>
        <header className="flex items-center gap-6 max-w-(--measure) mx-auto py-5 px-(--edge)">
          <a className="flex mr-auto" href="/">
            <Logo artwork={logo} title="0dayjobs" className="h-5.5" />
          </a>
          <nav className={NAV} aria-label="Main">
            <a href="#extension">Resume extension</a>
            <a href={links.repository}>GitHub</a>
          </nav>
          {logIn.account.status === 'in' ? (
            <a
              className={cx(LINK_BUTTON, 'max-w-65 has-[img]:pl-2')}
              href="/dashboard"
              title={logIn.account.person.name || undefined}
              aria-label={logIn.account.person.name ? `${logIn.account.person.name}, open the dashboard` : undefined}
            >
              {showPhoto && (
                <img
                  className="flex-none block size-(--icon-lg) rounded-full object-cover"
                  src={photo}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setFailedPhoto(photo)}
                />
              )}
              <span className="min-w-0 overflow-hidden text-ellipsis">{logIn.account.person.name || 'Dashboard'}</span>
            </a>
          ) : (
            <a
              data-account
              className={cx(LINK_BUTTON, 'max-w-65', logIn.account.status === 'checking' && 'invisible')}
              href="/log-in"
              onClick={(event) => {
                // A new tab or window still opens the log in address.
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                logIn.open();
              }}
            >
              Log in
            </a>
          )}
        </header>

        <main>
          <section className={OPENING} aria-labelledby="headline">
            <div className="flex-[1.5_1_30rem] min-w-0 grid gap-12">
              <h1 id="headline" className="type-display-hero text-balance">
                See a job the day it’s posted.
              </h1>
              <form className="grid gap-3 max-w-140" role="search" action="/dashboard" onSubmit={submitSearch}>
                <label className="type-display-label" htmlFor="work">
                  What work do you do?
                </label>
                <div className="flex flex-wrap gap-2">
                  <div className="flex-1 basis-60 min-w-0 flex items-center gap-3 h-13 px-4 bg-surface-content border border-border-control rounded-md cursor-text transition-[box-shadow,border-color] focus-within:border-accent-text focus-within:shadow-(--elevation-focus) motion-reduce:transition-none">
                    <Icon name="search" size={18} className="flex-none text-label-secondary" />
                    <input
                      className="flex-1 min-w-0 h-full p-0 border-0 outline-none bg-transparent text-label caret-accent-text type-display-band placeholder:text-label-secondary placeholder:opacity-100 placeholder:overflow-ellipsis"
                      id="work"
                      name="q"
                      type="text"
                      value={work}
                      placeholder="Nurse, welder, accountant…"
                      autoComplete="organization-title"
                      enterKeyHint="search"
                      onChange={(event) => setWork(event.target.value)}
                    />
                  </div>
                  <Button variant="primary" size="lg" type="submit" className="flex-none h-13! px-6! rounded-md! type-display-cta! max-narrow:flex-1 max-narrow:basis-auto">
                    Find a job
                  </Button>
                </div>
              </form>
            </div>
            <div className="flex-1 basis-80 min-w-0 flex justify-center">
              <div className={DAY_ZERO} role="img" aria-label="A page-a-day calendar showing 0. Its bottom right corner is folding up.">
                <span className={cx(DAY_PAGE, 'bg-label-tertiary rotate-[7deg] translate-x-[4.4cqw] translate-y-[1.9cqw]')} />
                <span className={cx(DAY_PAGE, 'bg-label-secondary -rotate-[4deg] -translate-x-[1.9cqw] translate-y-[1.25cqw]')} />
                <span className={cx(DAY_PAGE, 'bg-label [clip-path:polygon(0_0,100%_0,100%_calc(100%_-_var(--fold)),calc(100%_-_var(--fold))_100%,0_100%)]')} />
                <span className={cx(DAY_RING, 'left-[24%]')} />
                <span className={cx(DAY_RING, 'right-[24%]')} />
                <span className="absolute inset-0 grid place-items-center pt-[8.75cqw] select-none text-surface-window font-bold tracking-[-0.04em] lining-nums text-[77.5cqw] leading-[1]" aria-hidden="true">
                  0
                </span>
                <span className="absolute right-0 bottom-0 rounded-tl-[calc(6.9cqw_*_var(--peel))] bg-accent w-(--fold) h-(--fold) [clip-path:polygon(0_0,100%_0,0_100%)]" />
              </div>
            </div>
          </section>

          <section className="border-t border-separator" aria-label="What 0dayjobs is">
            <p className="max-w-(--measure) mx-auto py-28 px-(--edge) type-display-lede text-pretty max-wide:py-18">
              Listings come straight from the employer’s own job board, and you apply on their site.{' '}
              <span id="extension" className="text-label-secondary scroll-mt-12">
                The Chrome and Firefox extension reads the application you’re on and tailors your resume to it. It works with your own AI provider, including free local ones.
              </span>
            </p>
          </section>

          <div>
            <section className={PART} id="why" aria-labelledby="why-title">
              <h2 id="why-title" className="flex-1 basis-70 type-display-section">
                Why it’s free
              </h2>
              <div className={PART_WORDS}>
                <p>I don’t believe anyone should be forced into a subscription to find a job, least of all someone who has just lost one.</p>
                <p>What job sites charge for is basic, and can now be built with AI.</p>
                <p>People are being let go left and right, and the job market is brutal. We only have each other.</p>
                <p className="font-semibold">Dejan</p>
              </div>
            </section>

            <section className={PART} id="source" aria-labelledby="source-title">
              <h2 id="source-title" className="flex-1 basis-70 type-display-section">
                Open source
              </h2>
              <div className={PART_WORDS}>
                <p>0dayjobs is open source under AGPL-3.0. Read it, use it, change it, run your own.</p>
                <p className="flex flex-wrap gap-2 mt-1">
                  <a className={cx(LINK_BUTTON, 'h-(--control-lg) px-4')} href={links.repository}>
                    Open GitHub
                  </a>
                  <a className={cx(LINK_BUTTON, 'h-(--control-lg) px-4 bg-transparent shadow-none')} href={links.issues}>
                    Report a problem
                  </a>
                </p>
              </div>
            </section>
          </div>
        </main>

        <footer className="border-t border-separator">
          <div className="flex flex-wrap items-center gap-y-3 gap-x-6 max-w-(--measure) mx-auto py-6 px-(--edge) type-callout">
            <Logo artwork={logo} title="0dayjobs" className="h-4 mr-auto" />
            <nav className={cx(NAV, 'flex-wrap max-narrow:[&>a]:inline-flex max-narrow:[&>a]:items-center max-narrow:[&>a]:min-h-11')} aria-label="Footer">
              <a href={links.issues}>Report a problem</a>
              <a href={links.license}>AGPL-3.0</a>
            </nav>
          </div>
        </footer>

        <LogInDialog
          open={logIn.isOpen}
          onClose={logIn.close}
          notice={logIn.notice}
          openingId={logIn.openingId}
          lastUsedId={logIn.lastUsedId}
          onPress={logIn.press}
        />
      </div>
    </PaneProvider>
  );
}
