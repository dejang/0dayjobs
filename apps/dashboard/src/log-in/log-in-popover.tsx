import { Popover } from 'pane-ui/organisms/popover';
import type { ReactElement } from 'react';
import { aim, pressProvider } from '@/state/auth-store.js';
import { ProviderButtons } from './provider-buttons.js';

interface LogInPopoverProps {
  /** The control that needs an account, such as "Save this search". */
  trigger: ReactElement;
  /** What logging in is for, said in one line. */
  say: string;
  /** Where to land after logging in: this page, with what was asked for. */
  destination: string;
  align?: 'start' | 'center' | 'end';
}

/** Asks for log in right at the thing that needs it, instead of in a wall or a dialog. */
export function LogInPopover({ trigger, say, destination, align = 'start' }: LogInPopoverProps) {
  return (
    <Popover
      trigger={trigger}
      align={align}
      width="19rem"
      aria-label={say}
      onOpenChange={(open) => {
        if (open) aim(destination);
      }}
    >
      <div className="grid gap-3">
        <p className="m-0 type-headline text-label text-pretty">{say}</p>
        <div className="grid gap-2">
          <ProviderButtons onPress={pressProvider} />
        </div>
        <p className="m-0 type-footnote text-label-secondary">Your first log in creates your account.</p>
      </div>
    </Popover>
  );
}
