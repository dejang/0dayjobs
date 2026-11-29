import { twMerge } from 'tailwind-merge';

/** Joins class names, skipping falsy values, and drops earlier utilities a later one overrides. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return twMerge(parts.filter(Boolean).join(' '));
}
