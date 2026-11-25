import { Spinner } from 'pane-ui/atoms/spinner';
import type { Provider } from './provider.js';

export interface ProviderButtonProps {
  provider: Provider;
  /** ready: can be pressed · opening: pressed, on its way to the provider · waiting: another one was pressed. */
  state: 'ready' | 'opening' | 'waiting';
  label: string;
  onPress: () => void;
}

/**
 * The approved exception to Pane: Google requires its own logo, button colors and typeface, and the
 * same look serves every provider so that none stands out.
 */
export function ProviderButton({ provider, state, label, onPress }: ProviderButtonProps) {
  return (
    <button
      type="button"
      className={'provider-button provider-button--' + state}
      disabled={state === 'waiting'}
      // Not `disabled` while opening: that would drop keyboard focus.
      aria-disabled={state === 'opening' || undefined}
      onClick={state === 'ready' ? onPress : undefined}
    >
      <span className="provider-button__mark" aria-hidden="true">
        {state === 'opening' ? (
          <Spinner />
        ) : (
          <>
            <img className="provider-button__on-light" src={provider.mark.light} alt="" />
            <img className="provider-button__on-dark" src={provider.mark.dark} alt="" />
          </>
        )}
      </span>
      <span className="provider-button__label">{label}</span>
    </button>
  );
}
