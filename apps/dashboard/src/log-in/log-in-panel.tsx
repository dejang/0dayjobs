import { useId, type ReactNode } from 'react';

export interface LogInPanelProps {
  title: string;
  children: ReactNode;
}

/** The one panel on the log in page. */
export function LogInPanel({ title, children }: LogInPanelProps) {
  const id = useId();
  return (
    <main className="log-in">
      <section className="log-in__panel" aria-labelledby={id}>
        <h1 id={id} className="title-1 log-in__title">
          {title}
        </h1>
        {children}
      </section>
    </main>
  );
}
