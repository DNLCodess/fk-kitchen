// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { MenuItemForm } from '@/components/admin/menu-item-form';

afterEach(cleanup);

test('shows how the item appears on Google, falling back to generated text', () => {
  render(<MenuItemForm onSubmit={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Egg & Fish' } });
  fireEvent.change(screen.getByLabelText('Price (₦)'), { target: { value: '900' } });
  const preview = screen.getByRole('region', { name: 'How it appears on Google' });
  expect(preview.textContent).toContain('Egg & Fish moinmoin, ₦900');
});

test('submits the price in kobo', () => {
  const onSubmit = vi.fn();
  render(<MenuItemForm onSubmit={onSubmit} />);
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Liver' } });
  fireEvent.change(screen.getByLabelText('Price (₦)'), { target: { value: '700' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save item' }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Liver', priceKobo: 70000 }));
});

test('a zero price shows an error instead of saving', () => {
  const onSubmit = vi.fn();
  render(<MenuItemForm onSubmit={onSubmit} />);
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Liver' } });
  fireEvent.change(screen.getByLabelText('Price (₦)'), { target: { value: '0' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save item' }));
  expect(screen.getByRole('alert').textContent).toMatch(/price/i);
  expect(onSubmit).not.toHaveBeenCalled();
});
