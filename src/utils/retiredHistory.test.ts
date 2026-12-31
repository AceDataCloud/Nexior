import { beforeEach, expect, it, vi } from 'vitest';
import type { ICredential } from '@/models';
import axios from 'axios';
import { deliveredFiles, historyApps, historyServices, readHistory } from './retiredHistory';
import { getApplicationPurchaseRoute } from './applicationPurchase';
import { retiredApplication } from './serviceRetirement';
import { requiresLogin } from '@/router/authPolicy';

vi.mock('axios', () => ({ default: { post: vi.fn() } }));
beforeEach(() => {
  vi.clearAllMocks();
});
it.each(Object.entries(historyServices))(
  'preserves signed-in history without checkout for %s',
  async (service, definition) => {
    expect(requiresLogin('/' + service)).toBe(true);
    expect(getApplicationPurchaseRoute({ id: 'app', service_id: definition.id, type: 'Usage' as any })).toBeUndefined();
    if (!definition.path) {
      await expect(readHistory(service as keyof typeof historyServices, 'me', 'app', 'saved')).rejects.toThrow();
      expect(axios.post).not.toHaveBeenCalled();
      return;
    }
    vi.mocked(axios.post).mockResolvedValue({ data: { items: [] } });
    expect(await readHistory(service as keyof typeof historyServices, 'me', 'app', 'saved')).toEqual([]);
    expect(axios.post).toHaveBeenCalledExactlyOnceWith(
      definition.path,
      { action: 'retrieve_batch', user_id: 'me', application_id: 'app', limit: 20 },
      expect.objectContaining({ headers: expect.objectContaining({ 'x-record-exempt': 'true' }) })
    );
  }
);
it('accepts protected owner and grantee IDs, skips foreign, stale, managed and cross-origin credentials', () => {
  const row = { id: 'cred', type: 'Token', user_id: 'me', token_once: true } as ICredential;
  const apps = historyApps(
    [
      {
        id: 'one',
        credentials: [
          row,
          { ...row, user_id: 'other' },
          { ...row, host: 'https://bad.test' },
          { ...row, metadata: { purpose: 'offline' } },
          { ...row, expired_at: '2000-01-01' }
        ]
      },
      { id: 'two', role: 'grantee', credentials: [row] },
      { id: 'empty' }
    ],
    'me',
    'https://studio.example'
  );
  expect(apps.map((app) => app.credentials)).toEqual([[row], [row]]);
});
it('keeps delivered HTTPS media only, without reusing input or exposing unsafe links', () => {
  expect(
    deliveredFiles({
      id: 'task',
      response: {
        image_url: 'https://example.test/image',
        data: [
          { video_url: 'https://example.test/video' },
          { image_url: 'javascript:alert(1)' },
          { audio_url: 'https://me@bad.test/item' }
        ]
      }
    })
  ).toEqual(['https://example.test/image', 'https://example.test/video']);
  expect(retiredApplication({ service_id: '91764559-2f6c-4f6e-a8d7-af1428394d3e' })).toBe(false);
  expect(retiredApplication({ service_id: 'dff45a0d-2858-4936-8e2b-3d49c52aff11' })).toBe(false);
});
