// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { SettingsForm } from '@/components/admin/settings-form';

const initial = { openTime: '09:00', closeTime: '17:00', prepBufferMin: 15, maxQtyPerItem: 20, maxItemsPerOrder: 50, kitchenPhone: '+2349059445993', pickupEnabled: true, deliveryRadiusKm: 10, closedMessage: '' };
afterEach(cleanup);

test('saves the changed hours', () => {
  const onSubmit = vi.fn();
  render(<SettingsForm initial={initial} onSubmit={onSubmit} />);
  fireEvent.change(screen.getByLabelText('Closes'), { target: { value: '18:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ openTime: '09:00', closeTime: '18:30' }));
});

test('refuses a closing time before the opening time', () => {
  const onSubmit = vi.fn();
  render(<SettingsForm initial={initial} onSubmit={onSubmit} />);
  fireEvent.change(screen.getByLabelText('Closes'), { target: { value: '08:00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
  expect(screen.getByRole('alert').textContent).toMatch(/after it opens/);
  expect(onSubmit).not.toHaveBeenCalled();
});
