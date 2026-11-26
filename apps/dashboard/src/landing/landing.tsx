import { PaneProvider } from 'pane-ui/provider';
import { useState, type SubmitEvent } from 'react';
import { searchDestination, type Person } from '@/log-in/auth.js';
import { LogInDialog } from '@/log-in/log-in-dialog.js';
import { useLogIn } from '@/log-in/use-log-in.js';
import logo from '@/shared/assets/logo.svg?raw';
import { useMedia } from '@/shared/hooks/use-media.js';
import { Logo } from '@/shared/logo.js';
import { PeopleRow } from './people-row.js';
import zero from './pictures/zero.svg?raw';

const REPO_URL = 'https://github.com/dejang/0dayjobs';

export interface LandingProps {
  who?: () => Promise<Person | null>;
}

export function Landing({ who }: LandingProps = {}) {
  const contrast = useMedia('(prefers-contrast: more)');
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
    <PaneProvider theme={contrast ? 'hc-light' : 'light'} toaster={false}>
      <div className="landing">
        <a className="skip" href="#work">
          Skip to finding a job
        </a>
        <header className="masthead">
          <a className="masthead__home" href="/">
            <Logo artwork={logo} title="0dayjobs" className="masthead__logo" />
          </a>
          <nav className="masthead__nav" aria-label="Main">
            <a href="#extension">The extension</a>
            <a href="#why">Why it’s free</a>
            <a href={REPO_URL}>GitHub</a>
          </nav>
          {logIn.account.status === 'in' ? (
            <a
              className="account account--in"
              href="/dashboard"
              title={logIn.account.person.name || undefined}
              aria-label={logIn.account.person.name ? `${logIn.account.person.name}, open the dashboard` : undefined}
            >
              {showPhoto && (
                <img
                  className="account__photo"
                  src={photo}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setFailedPhoto(photo)}
                />
              )}
              <span className="account__name">{logIn.account.person.name || 'Dashboard'}</span>
            </a>
          ) : (
            <a
              className={'account' + (logIn.account.status === 'checking' ? ' account--checking' : '')}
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
          <section className="opening" aria-labelledby="headline">
            <h1 id="headline" className="opening__headline">
              <span className="opening__sentence">
                Today it’s <em>me.</em>
              </span>{' '}
              Tomorrow it could be you.
            </h1>
            <div className="opening__row">
              <PeopleRow work={work} frozen={logIn.isOpen} onPick={setWork} />
            </div>
            <form className="band" role="search" action="/dashboard" onSubmit={submitSearch}>
              <label className="band__label" htmlFor="work">
                What work do you do?
              </label>
              <div className="band__entry">
                <input
                  className="band__field"
                  id="work"
                  name="q"
                  type="text"
                  value={work}
                  placeholder="Nurse, welder, accountant…"
                  autoComplete="organization-title"
                  enterKeyHint="search"
                  onChange={(event) => setWork(event.target.value)}
                />
                <button className="band__action" type="submit">
                  Find a job
                </button>
              </div>
            </form>
          </section>

          <section className="part part--ochre" id="extension" aria-labelledby="extension-title">
            <h2 id="extension-title" className="title">
              Resume extension
            </h2>
            <p className="statement">
              The Chrome and Firefox extension reads the application you’re on and tailors your resume to it. It works with your own AI provider, including free local ones.
            </p>
          </section>

          <section className="part" id="why" aria-labelledby="why-title">
            <h2 id="why-title" className="title">
              Why it’s free
            </h2>
            <div className="part__words">
              <p className="statement">I don’t believe anyone should be forced into a subscription to find a job, least of all someone who has just lost one.</p>
              <p className="statement">What job sites charge for is basic, and can now be built with AI.</p>
              <p className="statement">People are being let go left and right, and the job market is brutal. We only have each other.</p>
              <p className="statement signature">Dejan</p>
            </div>
          </section>

          <section className="people" id="people" aria-labelledby="people-title">
            <div
              className="people__picture"
              role="img"
              aria-label="People building a giant zero out of bricks. A few bricks are still missing at the top."
              dangerouslySetInnerHTML={{ __html: zero }}
            />
            <div className="people__words">
              <h2 id="people-title" className="title">
                By the people, for the people.
              </h2>
              <p className="text">0dayjobs is open source under AGPL-3.0. Read it, use it, change it, run your own.</p>
              <p className="people__actions">
                <a className="button" href={REPO_URL}>
                  Help on GitHub
                </a>
                <a className="button button--line" href={`${REPO_URL}/issues`}>
                  Report something
                </a>
              </p>
            </div>
          </section>
        </main>

        <footer className="footer">
          <Logo artwork={logo} title="0dayjobs" className="footer__logo" />
          <nav className="footer__nav" aria-label="Footer">
            <a href="#extension">The extension</a>
            <a href="#why">Why it’s free</a>
            <a href={`${REPO_URL}/issues`}>Report a problem</a>
            <a href={`${REPO_URL}/blob/main/LICENSE`}>AGPL-3.0</a>
          </nav>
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
