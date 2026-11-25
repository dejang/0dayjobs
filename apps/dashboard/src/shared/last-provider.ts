import { isProviderId, type ProviderId } from './provider-id.js';

const USED_KEY = 'log-in.last-provider';
const ATTEMPT_KEY = 'log-in.attempt';

const defaultStorage = () => window.localStorage;

function readKey(key: string, storage: () => Storage): ProviderId | null {
  try {
    const value = storage().getItem(key);
    return isProviderId(value) ? value : null;
  } catch {
    return null;
  }
}

function writeStorage(storage: () => Storage, write: (store: Storage) => void): void {
  try {
    write(storage());
  } catch {
    // Storage is blocked or full.
  }
}

/** The provider that last logged someone in on this device, or null. */
export function readLastProvider(storage: () => Storage = defaultStorage): ProviderId | null {
  return readKey(USED_KEY, storage);
}

/** Records that the person left for this provider. */
export function beginLastProvider(provider: ProviderId, storage: () => Storage = defaultStorage): void {
  writeStorage(storage, (store) => store.setItem(ATTEMPT_KEY, provider));
}

/** Promotes a pending login attempt once a session proves it worked. */
export function confirmLastProvider(storage: () => Storage = defaultStorage): void {
  const provider = readKey(ATTEMPT_KEY, storage);
  if (provider !== null) writeStorage(storage, (store) => store.setItem(USED_KEY, provider));
  abandonLastProvider(storage);
}

/** Clears a pending login attempt that did not log anyone in. */
export function abandonLastProvider(storage: () => Storage = defaultStorage): void {
  writeStorage(storage, (store) => store.removeItem(ATTEMPT_KEY));
}
