import type { Metadata } from 'next';
import { LookupForm } from '@/components/tracking/lookup-form';

export const metadata: Metadata = { title: 'Find your order', robots: { index: false, follow: false } };

export default function FindOrderPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 pt-8 pb-16">
      <h1 className="text-[28px] leading-tight">Find your order</h1>
      <p className="mt-2 mb-5 text-[15px] text-ink-2">
        Lost your tracking link? Enter the phone number you ordered with and your order number (it looks like FK-4M8D).
      </p>
      <LookupForm />
    </main>
  );
}
