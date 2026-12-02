import { cx } from "pane-ui/cx";
import { type ReactNode } from "react";

export function LinkButton({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a
      className={cx(
        'inline-flex items-center justify-center gap-2 h-(--control-md) px-3 rounded-sm bg-surface-control text-label shadow-(--elevation-control) type-body font-medium whitespace-nowrap no-underline cursor-default transition-[background-color,box-shadow] hover:wash-hover hover:no-underline active:wash-pressed max-narrow:min-h-11 focus-visible:outline-none focus-visible:rounded-sm focus-visible:shadow-(--elevation-focus) motion-reduce:transition-none',
        className,
      )}
      href={href}
    >
      {children}
    </a>
  );
}
