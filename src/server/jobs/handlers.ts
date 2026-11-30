import 'server-only';
import type { JobHandlers } from './queue';

/** Job type → handler. Later tasks register theirs here. */
export function jobHandlers(): JobHandlers {
  return {};
}
