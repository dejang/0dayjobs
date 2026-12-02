import { cx } from 'pane-ui/cx';
import { useProviders, type Provider } from '@/state/auth-store.js';

interface ProviderButtonsProps {
  onPress: (provider: Provider) => void;
  /** Added to every button, such as a width. */
  className?: string;
}

/** One "Continue with …" button for each way to log in, each in its provider's own style. */
export function ProviderButtons({ onPress, className }: ProviderButtonsProps) {
  return useProviders().map((provider) => (
    <button
      key={provider.id}
      type="button"
      className={cx(
        'grid grid-cols-(--provider-cols) items-center gap-2.5 w-full min-h-10 px-3 appearance-none rounded-sm cursor-default select-none border border-(--provider-stroke) bg-(--provider-fill) text-(--provider-label) text-(length:--type-body) leading-(--type-body--line-height) font-medium font-google transition-[background-color,box-shadow] duration-(--duration-fast) ease-(--ease-standard) hover:wash-hover active:wash-pressed focus-visible:outline-none focus-visible:rounded-sm focus-visible:shadow-(--elevation-focus) motion-reduce:transition-none [--provider-fill:#ffffff] [--provider-stroke:#747775] [--provider-label:#1f1f1f] [--provider-mark:var(--icon-lg)] [--provider-cols:var(--provider-mark)_1fr_var(--provider-mark)] dark:[--provider-fill:#131314] dark:[--provider-stroke:#8e918f] dark:[--provider-label:#e3e3e3]',
        className,
      )}
      onClick={() => onPress(provider)}
    >
      <span className="flex items-center h-(--provider-mark)" aria-hidden="true">
        <img className="h-full w-auto max-w-none dark:hidden" src={provider.mark.light} alt="" />
        <img className="hidden h-full w-auto max-w-none dark:block" src={provider.mark.dark} alt="" />
      </span>
      <span className="text-center">{`Continue with ${provider.name}`}</span>
    </button>
  ));
}
