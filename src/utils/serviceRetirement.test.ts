import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CAPABILITY_KEYS } from '@/constants/capabilities';
import { getApplicationPurchaseRoute } from './applicationPurchase';
import { retiredApplication, retiredService } from './serviceRetirement';
import { requiresLogin } from '@/router/authPolicy';
import { isScenarioX402Supported } from './x402/scenarioPayment';

describe('closed service boundaries', () => {
  it.each(['pika', 'pixverse', 'qrart', 'riffusion', 'sora', 'digital-human'])(
    'keeps /%s account-only without a generator or wallet path',
    (slug) => {
      const name = slug.replace('-', '');
      expect(requiresLogin('/' + slug)).toBe(true);
      expect(CAPABILITY_KEYS).not.toContain(name);
      expect(isScenarioX402Supported(name)).toBe(false);
      for (const file of ['src/operators/index.ts', 'src/store/lazy.ts', 'src/constants/index.ts']) {
        expect(readFileSync(resolve(file), 'utf8')).not.toContain("'./" + name + "'");
      }
    }
  );
  it('does not sell retired products even if the application payload has no metadata', () => {
    const service_id = '38ecf158-36f2-42f2-8e7f-6786cdfc2452';
    expect(retiredApplication({ service_id })).toBe(true);
    expect(getApplicationPurchaseRoute({ id: 'app', service_id, type: 'Usage' as any })).toBeUndefined();
    expect(retiredService({ metadata: { retirement: { status: 'retired' } } })).toBe(true);
    expect(retiredApplication({ service_id: '91764559-2f6c-4f6e-a8d7-af1428394d3e' })).toBe(false);
    expect(retiredApplication({ service_id: 'dff45a0d-2858-4936-8e2b-3d49c52aff11' })).toBe(false);
  });
});
