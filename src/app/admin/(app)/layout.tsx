import { Suspense } from 'react';
import { BottomNav } from '@/components/admin/bottom-nav';
import { serverEnv } from '@/lib/env';
import { OwnerShell } from './owner-shell';

export default function AppShell({ children }: LayoutProps<'/admin'>) {
  return (
    <OwnerShell env={serverEnv().appEnv}>
      <div className="min-h-dvh pb-[92px]">
        {children}
        <Suspense fallback={null}>
          <BottomNav />
        </Suspense>
      </div>
    </OwnerShell>
  );
}
