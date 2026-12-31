import { describe, expect, it } from 'vitest';
import { linksToUnlistedService } from './catalogVisibility';
import { requiresLogin } from '@/router/authPolicy';

describe('unlisted Studio services', () => {
  it.each(['luma', 'hailuo', 'producer'])('hides /%s from discovery without adding login requirements', (service) => {
    expect(requiresLogin('/' + service)).toBe(false);
    expect(linksToUnlistedService('/' + service + '?lang=zh')).toBe(true);
  });
  it('hides old first-party destinations without matching other products or external hosts', () => {
    expect(linksToUnlistedService('https://platform.acedata.cloud/documents/tripo-tasks')).toBe(true);
    expect(linksToUnlistedService('https://other.example/producer')).toBe(false);
    expect(linksToUnlistedService('/lumafoo')).toBe(false);
    expect(linksToUnlistedService('/minimax')).toBe(false);
  });
});
