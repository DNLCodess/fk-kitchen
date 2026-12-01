'use client';

import { useMemo } from 'react';
import { Board, type BoardDeps } from '@/components/admin/board';
import type { BoardData } from '@/components/admin/use-board';
import { liveFeed } from '../live-feed';
import { advanceAction, setAcceptingAction } from './actions';

export function BoardClient({
  initial,
  accepting,
  env,
  healthIssue,
  deliveryEnabled,
}: {
  initial: BoardData;
  accepting: boolean;
  env: string;
  healthIssue: string | null;
  deliveryEnabled: boolean;
}) {
  // The live feed itself comes from the owner layout; these are the board's own actions.
  const deps = useMemo<BoardDeps>(
    () => ({
      ...liveFeed(env),
      advance: (id, to, version) => advanceAction(id, to, version),
      setAccepting: async (on) => ({ ok: (await setAcceptingAction(on)).ok }),
    }),
    [env],
  );
  return <Board initial={initial} accepting={accepting} deps={deps} healthIssue={healthIssue} deliveryEnabled={deliveryEnabled} />;
}
