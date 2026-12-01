import { expect, test } from 'vitest';
import config from '../../next.config';

test('server actions accept a 4 MB menu photo plus multipart overhead', () => {
  expect(config.experimental?.serverActions?.bodySizeLimit).toBe('5mb');
});
