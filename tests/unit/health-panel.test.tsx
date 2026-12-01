// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { HealthPanel } from '@/components/admin/health-panel';

afterEach(cleanup);

test('shows each line with a clear OK or problem marker', () => {
  render(<HealthPanel health={{ ok: false, lines: [{ ok: true, text: 'Payments: OK' }, { ok: false, text: '1 background task failed. Check them or contact your developer.' }] }} />);
  const panel = screen.getByRole('region', { name: 'System check' });
  expect(panel.textContent).toContain('Payments: OK');
  expect(screen.getByText(/1 background task failed/).closest('li')!.getAttribute('data-ok')).toBe('false');
});
