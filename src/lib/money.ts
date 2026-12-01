/** Integer number of kobo. ₦1 = 100 kobo. Never use floats for stored amounts. */
export type Kobo = number;

export function assertKobo(value: number): asserts value is Kobo {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Invalid kobo amount: ${value}`);
  }
}

export function nairaToKobo(naira: number): Kobo {
  const kobo = Math.round(naira * 100);
  assertKobo(kobo);
  return kobo;
}

const whole = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 });
const fractional = new Intl.NumberFormat('en-NG', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatNaira(kobo: Kobo): string {
  assertKobo(kobo);
  const naira = kobo / 100;
  return `₦${kobo % 100 === 0 ? whole.format(naira) : fractional.format(naira)}`;
}

export function sumKobo(values: Kobo[]): Kobo {
  const total = values.reduce((acc, v) => acc + v, 0);
  assertKobo(total);
  return total;
}
