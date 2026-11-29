import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import full from './assets/logo.svg?raw';
import short from './assets/logo-short.svg?raw';
import { Logo } from './logo.js';

describe('Logo', () => {
  test('with a title it is an image with that name', () => {
    render(<Logo artwork={short} title="Northwind" />);
    expect(screen.getByRole('img', { name: 'Northwind' })).toBeTruthy();
  });

  test('without a title it is hidden from assistive technology', () => {
    const { container } = render(<Logo artwork={full} />);
    expect(container.querySelector('svg')?.closest('[aria-hidden="true"]')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  test.each([
    ['full', full],
    ['short', short],
  ])('the %s artwork takes the text color, and its fold can be colored on its own', (_name, artwork) => {
    const { container } = render(<Logo artwork={artwork} />);
    expect(container.querySelector('[fill="currentColor"]')).toBeTruthy();
    expect(container.querySelectorAll('.fill-accent-text')).toHaveLength(1);
  });
});
