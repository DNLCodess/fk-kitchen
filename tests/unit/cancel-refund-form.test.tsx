// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { CancelRefundForm } from '@/components/admin/cancel-refund-form';

const order = { id: 'o1', ref: 'FK-4M8D', version: 2, totalKobo: 274113, processingFeeKobo: 4113, refundedKobo: 0 };
afterEach(cleanup);

test('choosing who was at fault fills in the refund', () => {
  render(<CancelRefundForm order={order} onSubmit={vi.fn()} />);
  fireEvent.click(screen.getByRole('radio', { name: /Customer asked to cancel/ }));
  expect((screen.getByLabelText('Refund amount (₦)') as HTMLInputElement).value).toBe('2700');
  fireEvent.click(screen.getByRole('radio', { name: /We ran out or made a mistake/ }));
  expect((screen.getByLabelText('Refund amount (₦)') as HTMLInputElement).value).toBe('2741.13');
});

test('the refund cannot be more than the maximum', () => {
  render(<CancelRefundForm order={order} onSubmit={vi.fn()} />);
  fireEvent.click(screen.getByRole('radio', { name: /Customer asked to cancel/ }));
  fireEvent.change(screen.getByLabelText('Refund amount (₦)'), { target: { value: '3000' } });
  expect(screen.getByText(/at most ₦2,700/)).toBeTruthy();
  expect((screen.getByRole('button', { name: /Cancel and refund/ }) as HTMLButtonElement).disabled).toBe(true);
});

test('the confirm button states the amount and submits it in kobo', () => {
  const onSubmit = vi.fn();
  render(<CancelRefundForm order={order} onSubmit={onSubmit} />);
  fireEvent.click(screen.getByRole('radio', { name: /Customer asked to cancel/ }));
  fireEvent.change(screen.getByLabelText('Refund amount (₦)'), { target: { value: '2000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cancel and refund ₦2,000' }));
  expect(onSubmit).toHaveBeenCalledWith({ fault: 'customer', amountKobo: 200000, reason: 'Customer asked to cancel' });
});

test('refund-only mode (for an already cancelled order) says Refund, not Cancel', () => {
  const onSubmit = vi.fn();
  render(<CancelRefundForm order={{ ...order, refundedKobo: 0 }} onSubmit={onSubmit} mode="refund" />);
  fireEvent.click(screen.getByRole('button', { name: 'Refund ₦2,741.13' }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ fault: 'kitchen', amountKobo: 274113 }));
});
