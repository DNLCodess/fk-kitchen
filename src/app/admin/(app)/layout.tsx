import { Suspense } from 'react';
import { BottomNav } from '@/components/admin/bottom-nav';

export default function AppShell({ children }: LayoutProps<'/admin'>) {
  return (
    <div className="min-h-dvh pb-[92px]">
      {children}
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
