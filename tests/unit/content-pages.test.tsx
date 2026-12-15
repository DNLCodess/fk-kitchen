// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { StoreSettings } from '@/server/catalog/types';

vi.mock('@/components/maps/lazy-pin-map', () => ({ LazyPinMap: () => <div data-testid="pin-map" /> }));

beforeAll(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_x');
  vi.stubEnv('JOBS_SECRET', 'a'.repeat(32));
  vi.stubEnv('APP_ENV', 'local');
  vi.stubEnv('SITE_URL', 'https://fk.example');
});
afterEach(() => cleanup());
afterAll(() => vi.unstubAllEnvs());

import * as About from '@/app/(public)/about/page';
import * as Delivery from '@/app/(public)/delivery/page';
import * as Contact from '@/app/(public)/contact/page';

const settings = (over: Partial<StoreSettings> = {}) =>
  ({
    kitchenAddress: 'E9/341 Olaogun, Old Ife Road, Ibadan',
    kitchenPhone: '+2349059445993',
    kitchenLat: 7.4,
    kitchenLng: 3.9,
    openTime: '09:00',
    closeTime: '17:00',
    deliveryRadiusKm: 10,
    ...over,
  }) as unknown as StoreSettings;

describe('content page canonicals', () => {
  test('about', () => expect(About.metadata.alternates?.canonical).toBe('/about'));
  test('delivery', () => expect(Delivery.metadata.alternates?.canonical).toBe('/delivery'));
  test('contact', () => expect(Contact.metadata.alternates?.canonical).toBe('/contact'));
});

describe('about', () => {
  test('one h1, a story placeholder, and the visit block with the address', () => {
    const { container, getByTestId } = render(<About.AboutContent settings={settings()} />);
    expect(container.querySelectorAll('h1').length).toBe(1);
    expect(getByTestId('about-story')).toBeTruthy();
    expect(container.textContent).toContain('Visit the kitchen');
    expect(container.textContent).toContain('Old Ife Road, Ibadan');
  });
});

describe('delivery', () => {
  test('one h1 and names the service area', () => {
    const { container } = render(<Delivery.DeliveryContent settings={settings()} />);
    expect(container.querySelectorAll('h1').length).toBe(1);
    expect(container.textContent).toContain('10km');
    expect(container.textContent).toContain('Old Ife Road');
    expect(container.textContent).toMatch(/Bodija/);
  });
});

describe('contact', () => {
  test('one h1, an address with NAP, a directions link, the map, and JSON-LD', () => {
    const { container, getByTestId } = render(<Contact.ContactContent settings={settings()} />);
    expect(container.querySelectorAll('h1').length).toBe(1);
    expect(container.querySelector('address')?.textContent).toContain('Old Ife Road, Ibadan');
    expect(container.querySelector('a[href*="google.com/maps"]')).not.toBeNull();
    expect(getByTestId('pin-map')).toBeTruthy();
    expect(container.querySelector('script[type="application/ld+json"]')).not.toBeNull();
  });

  test('without a kitchen pin, shows a no-map fallback instead of the map', () => {
    const { queryByTestId, getByTestId } = render(
      <Contact.ContactContent settings={settings({ kitchenLat: null, kitchenLng: null })} />,
    );
    expect(queryByTestId('pin-map')).toBeNull();
    expect(getByTestId('contact-no-map')).toBeTruthy();
  });
});
