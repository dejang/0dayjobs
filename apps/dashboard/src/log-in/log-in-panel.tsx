import { useId, type ReactNode } from 'react';
import { Logo } from '../shared/logo.js';

export interface LogInPanelProps {
  /** The logo as SVG source. The title says the product's name. */
  logo: string;
  title: string;
  children: ReactNode;
}

/** The one panel on the log in page. */
export function LogInPanel({ logo, title, children }: LogInPanelProps) {
  const id = useId();
  return (
    <main className="log-in">
      <section className="log-in__panel" aria-labelledby={id}>
        <Logo artwork={logo} className="log-in__logo" />
        <h1 id={id} className="title-1 log-in__title">
          {title}
        </h1>
        {children}
      </section>
    </main>
  );
}
