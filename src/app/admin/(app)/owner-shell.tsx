'use client';

import { useMemo } from 'react';
import { OwnerFeed } from '@/components/admin/owner-feed';
import { SessionOverlay } from '@/components/admin/session-overlay';
import { signInInlineAction } from '../(auth)/login/actions';
import { liveFeed } from './live-feed';

/** One live feed for every owner page: the new-order alert and a started shift follow the owner. */
export function OwnerShell({ env, children }: { env: string; children: React.ReactNode }) {
  const feed = useMemo(() => liveFeed(env), [env]);
  return (
    <OwnerFeed feed={feed} overlay={({ signedOut, refresh }) => (signedOut ? <SessionOverlay signIn={signInInlineAction} refresh={refresh} /> : null)}>
      {children}
    </OwnerFeed>
  );
}
