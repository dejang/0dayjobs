import { Icon } from 'pane-ui/atoms/icon';

export interface LogInMessageProps {
  /** neutral: something to know · danger: log in did not work. */
  tone: 'neutral' | 'danger';
  children: string;
}

/** What happened in the last attempt. The icon repeats the tone, so color never carries it alone. */
export function LogInMessage({ tone, children }: LogInMessageProps) {
  return (
    <p className={'callout log-in__message log-in__message--' + tone}>
      <Icon name={tone === 'danger' ? 'warning' : 'info'} className="log-in__message-icon" />
      <span>{children}</span>
    </p>
  );
}
