'use client';

import type { BoardFeed } from '@/components/admin/use-board';
import { createBrowserSupabase } from '@/lib/supabase/browser';
import { boardAction } from './orders/actions';

/** The owner's live order feed: server-action fetches plus Realtime on this environment's orders. */
export function liveFeed(env: string): BoardFeed {
  return {
    fetchBoard: async () => {
      const r = await boardAction();
      return r.ok ? { orders: r.orders, doneToday: r.doneToday, attention: r.attention } : null;
    },
    subscribe: (onChange, onStatus) => {
      // Each subscribe makes a new channel, which re-reads the session (fresh after signing in again).
      const supabase = createBrowserSupabase();
      const channel = supabase
        .channel(`board-${env}-${Date.now()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `env=eq.${env}` }, onChange)
        // Rider updates (status, name) change the cards without touching the order row.
        .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries' }, onChange)
        .subscribe((status) => onStatus(status === 'SUBSCRIBED' ? 'live' : status === 'CLOSED' ? 'offline' : 'reconnecting'));
      return () => void supabase.removeChannel(channel);
    },
  };
}
