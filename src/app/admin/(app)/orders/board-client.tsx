'use client';

import { useMemo } from 'react';
import { Board, type BoardDeps } from '@/components/admin/board';
import { SessionOverlay } from '@/components/admin/session-overlay';
import { signInInlineAction } from '../../(auth)/login/actions';
import type { BoardData } from '@/components/admin/use-board';
import { createBrowserSupabase } from '@/lib/supabase/browser';
import { advanceAction, boardAction, setAcceptingAction } from './actions';

export function BoardClient({ initial, accepting, env, healthIssue }: { initial: BoardData; accepting: boolean; env: string; healthIssue: string | null }) {
  const deps = useMemo<BoardDeps>(
    () => ({
      fetchBoard: async () => {
        const r = await boardAction();
        return r.ok ? { orders: r.orders, doneToday: r.doneToday, attention: r.attention } : null;
      },
      subscribe: (onChange, onStatus) => {
        const supabase = createBrowserSupabase();
        const channel = supabase
          .channel(`board-${env}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `env=eq.${env}` }, onChange)
          .subscribe((status) => onStatus(status === 'SUBSCRIBED' ? 'live' : status === 'CLOSED' ? 'offline' : 'reconnecting'));
        return () => void supabase.removeChannel(channel);
      },
      advance: async (id, to, version) => {
        const r = await advanceAction(id, to, version);
        return r;
      },
      setAccepting: async (on) => {
        const r = await setAcceptingAction(on);
        return { ok: r.ok };
      },
    }),
    [env],
  );
  return (
    <Board
      initial={initial}
      accepting={accepting}
      deps={deps}
      healthIssue={healthIssue}
      overlay={({ signedOut, refresh }) => (signedOut ? <SessionOverlay signIn={signInInlineAction} refresh={refresh} /> : null)}
    />
  );
}
