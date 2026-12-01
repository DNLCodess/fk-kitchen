// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { LoginForm } from '@/components/admin/login-form';

afterEach(cleanup);

test('shows the error copy when sign-in fails', async () => {
  const action = vi.fn(async () => ({ error: "That email and password don't match. Try again or reset your password." }));
  render(<LoginForm action={action} next="/admin/orders" />);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.ng' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/don't match/);
});

test('the button says Signing in… while pending', async () => {
  let release!: () => void;
  const action = vi.fn(() => new Promise<{ error: null }>((r) => (release = () => r({ error: null }))));
  render(<LoginForm action={action} next="/admin/orders" />);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.ng' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('button', { name: 'Signing in…' })).toBeTruthy();
  release();
});
