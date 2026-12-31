import { beforeEach, afterEach, it, vi, expect } from 'vitest';
const context = vi.hoisted(() => ({ token: 'ace-device-v1.device' }));
vi.mock('./credentials', () => ({
  getToken: () => context.token,
  getDeviceId: () => 'device',
  getSiteOrigin: () => 'site'
}));
import { api, UnauthorizedError } from './api';
import { pairDevice, revokeDeviceToken, clearDeviceRuns } from './deviceSession';
const fetchMock = vi.fn();
const json = (data: unknown, status = 200) => ({ ok: status === 200, status, json: async () => data });
const session = {
  scope: 'scheduled.device',
  token_type: 'Bearer',
  access_token: 'eyJ0eXAiOiJhdCtqd3QifQ.e30.c2ln',
  expires_in: 60
};
const message = { metadata: { source: 'scheduled_task', scheduled_task_id: 'task', run_id: 'run' } };
beforeEach(() => {
  fetchMock.mockReset();
  context.token = 'ace-device-v1.device';
  vi.stubGlobal('fetch', fetchMock);
  clearDeviceRuns();
});
afterEach(() => vi.unstubAllGlobals());
it('only uses the device proof for exchange and restricts chat to an active local claim', async () => {
  await expect(api.chat(message)).rejects.toThrow('Missing local execution claim');
  expect(fetchMock).not.toHaveBeenCalled();
  fetchMock.mockResolvedValueOnce(json(session)).mockResolvedValueOnce(json({ run_id: 'run' }));
  await api.claimRun('task', 'device', 1);
  expect(fetchMock.mock.calls[0][0]).toBe('https://auth.acedata.cloud/api/v1/auth/scheduled-grants/');
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    device_id: 'device',
    action: 'device'
  });
  expect(fetchMock.mock.calls[0][1].headers.Origin).toBeUndefined();
  expect(fetchMock.mock.calls[0][1].redirect).toBe('error');
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer ' + context.token);
  expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer ' + session.access_token);
  await expect(api.chat({ metadata: { ...message.metadata, scheduled_task_id: 'other' } })).rejects.toThrow();
  fetchMock.mockResolvedValueOnce(json(session)).mockResolvedValueOnce(json({ answer: 'ok' }));
  await expect(api.chat(message)).resolves.toEqual({ answer: 'ok' });
  fetchMock.mockResolvedValueOnce(json(session)).mockResolvedValueOnce(json({}));
  await api.finishRun({ device_id: 'device', run_id: 'run' });
  await expect(api.chat(message)).rejects.toThrow('Missing local execution claim');
});
it('fails closed on mismatched device, revoked proof or changed account', async () => {
  await expect(api.listLocalTasks('other')).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
  fetchMock.mockResolvedValueOnce(json({}, 403));
  await expect(api.listLocalTasks('device')).rejects.toBeInstanceOf(UnauthorizedError);
  fetchMock.mockImplementationOnce(async () => {
    context.token = 'changed';
    return json(session);
  });
  await expect(api.listLocalTasks('device')).rejects.toBeInstanceOf(UnauthorizedError);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
it('rejects a login-shaped response and does not send it to API', async () => {
  fetchMock.mockResolvedValueOnce(json({ ...session, access_token: 'eyJ0eXAiOiJKV1QifQ.e30.c2ln' }));
  await expect(api.listLocalTasks('device')).rejects.toBeInstanceOf(UnauthorizedError);
  expect(fetchMock).toHaveBeenCalledOnce();
});
it('revokes only device credentials, retains legacy API transport unchanged', async () => {
  fetchMock.mockResolvedValueOnce(json({}));
  await revokeDeviceToken(context.token);
  expect(fetchMock.mock.calls[0][0]).toBe('https://auth.acedata.cloud/api/v1/auth/scheduled-grants/');
  expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  context.token = 'legacy';
  await revokeDeviceToken(context.token);
  fetchMock.mockResolvedValueOnce(json({ items: [] }));
  await api.listLocalTasks('device');
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer legacy');
});

it('pairs by one-time consent only and checks the account/credential before storage', async () => {
  const data = {
    user_id: 'u',
    credential_id: 'c',
    refresh_token: context.token,
    grant_id: 'g',
    expires_at: Date.now() / 1000 + 1000
  };
  fetchMock.mockResolvedValue(json(data));
  const proof = 'a'.repeat(43);
  await expect(pairDevice(proof, 'u', 'c')).resolves.toEqual(data);
  const options = fetchMock.mock.calls[0][1];
  expect(options.headers.Authorization).toBeUndefined();
  expect(options.redirect).toBe('error');
  expect(JSON.parse(options.body)).toEqual({ action: 'pair', target: 'device', subject_token: proof });
  await expect(pairDevice(proof, 'other', 'c')).rejects.toThrow();
  await expect(pairDevice(proof, 'u', 'other')).rejects.toThrow();
});
