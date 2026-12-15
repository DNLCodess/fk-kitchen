// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ShareButton } from '@/components/site/share-button';

afterEach(() => {
  cleanup();
  delete (navigator as unknown as { share?: unknown }).share;
});

describe('ShareButton', () => {
  test('uses the Web Share API when available, with an absolute url', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true });
    render(<ShareButton url="/menu" title="FK Kitchen" />);
    fireEvent.click(screen.getByRole('button', { name: /share/i }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0].title).toBe('FK Kitchen');
    expect(share.mock.calls[0][0].url).toContain('/menu');
  });

  test('copies the link when the Web Share API is unavailable', async () => {
    delete (navigator as unknown as { share?: unknown }).share;
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true });
    render(<ShareButton url="/menu" title="FK Kitchen" />);
    fireEvent.click(screen.getByRole('button', { name: /share/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(String(writeText.mock.calls[0][0])).toContain('/menu');
    expect(await screen.findByText(/copied/i)).toBeTruthy();
  });
});
