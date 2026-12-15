// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { SiteShell } from '@/components/site/site-shell';
import type { StoreSettings } from '@/server/catalog/types';

const settings = {
  kitchenAddress: 'E9/341 Olaogun, Old Ife Road, Ibadan',
  kitchenPhone: '+2349059445993',
  openTime: '09:00',
  closeTime: '17:00',
} as unknown as StoreSettings;

describe('SiteShell', () => {
  test('frames children with a header, a main and a footer', () => {
    const { container } = render(
      <SiteShell settings={settings}>
        <p>body content</p>
      </SiteShell>,
    );
    expect(container.querySelector('header')).not.toBeNull();
    expect(container.querySelector('main')).not.toBeNull();
    expect(container.querySelector('footer')).not.toBeNull();
    expect(screen.getByText('body content')).toBeTruthy();
  });

  test('links the marketing nav to the right pages', () => {
    const { container } = render(
      <SiteShell settings={settings}>
        <p>body</p>
      </SiteShell>,
    );
    const hrefs = Array.from(container.querySelectorAll('header nav a')).map((a) => a.getAttribute('href'));
    for (const path of ['/', '/menu', '/about', '/delivery', '/faq', '/track']) {
      expect(hrefs, path).toContain(path);
    }
  });

  test('shows the NAP address in the footer', () => {
    const { container } = render(
      <SiteShell settings={settings}>
        <p>body</p>
      </SiteShell>,
    );
    expect(container.querySelector('footer')?.textContent).toContain('Old Ife Road, Ibadan');
  });
});
