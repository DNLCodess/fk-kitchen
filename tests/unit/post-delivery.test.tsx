// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PostDelivery } from '@/components/tracking/post-delivery';

afterEach(() => cleanup());

describe('PostDelivery', () => {
  test('shows the Google review ask only when a review url is set', () => {
    render(<PostDelivery shareUrl="/menu" reviewUrl="https://g.page/r/review" />);
    expect(screen.getByRole('link', { name: /review/i }).getAttribute('href')).toBe('https://g.page/r/review');
    cleanup();
    render(<PostDelivery shareUrl="/menu" />);
    expect(screen.queryByRole('link', { name: /review/i })).toBeNull();
  });

  test('offers an order-again link to the menu and a share button', () => {
    render(<PostDelivery shareUrl="/menu" />);
    expect(screen.getByRole('link', { name: /order again/i }).getAttribute('href')).toBe('/menu');
    expect(screen.getByRole('button', { name: /share/i })).toBeTruthy();
  });
});
