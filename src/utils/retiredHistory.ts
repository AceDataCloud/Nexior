import type { IApplication } from '@/models';
import axios from 'axios';
import { BASE_URL_API } from '@/constants';

// Only these history endpoints remain during the export window. No endpoint
// or action is constructed from a route parameter or from a task response.
export const historyServices = {
  pika: { name: 'Pika', id: 'c7d407fa-0f87-4031-abbb-4f0716ff51ad', path: '/pika/tasks' },
  pixverse: { name: 'PixVerse', id: '74e74695-ceff-49d1-ac84-cfa876225ae8', path: '/pixverse/tasks' },
  qrart: { name: 'QR Art', id: '38ecf158-36f2-42f2-8e7f-6786cdfc2452', path: '/qrart/tasks' },
  riffusion: { name: 'Riffusion', id: '88231e63-48c8-44f3-ab81-4d06696eaa85', path: '/riffusion/tasks' },
  'digital-human': { name: 'Digital Human', id: '5b132265-40e8-4a79-9582-589f8eea4733', path: '/digital-human/tasks' },
  sora: { name: 'Sora', id: 'b0761231-74e6-42d3-a095-c1987a61e900', path: '' }
} as const;

export type HistoryService = keyof typeof historyServices;
export interface HistoryTask {
  id: string;
  created_at?: number;
  state?: string;
  response?: {
    data?: Record<string, unknown>[];
    state?: string;
    voice_id?: string;
    success?: boolean;
    [key: string]: unknown;
  };
}

export function deliveredFiles(task: HistoryTask): string[] {
  const result = task.response;
  if (!result) return [];
  const files = new Set<string>();
  for (const row of [result, ...(Array.isArray(result.data) ? result.data : [])]) {
    for (const value of [row?.video_url, row?.image_url, row?.audio_url, row?.file_url]) {
      if (typeof value !== 'string') continue;
      try {
        const url = new URL(value);
        if (url.protocol === 'https:' && !url.username && !url.password) files.add(url.href);
      } catch {
        // Some failed historical deliveries have a non-URL placeholder.
      }
    }
  }
  return [...files];
}

export function historyApps(apps: IApplication[], user: string, origin: string): IApplication[] {
  return apps
    .map((app) => ({
      ...app,
      credentials: app.credentials?.filter(
        (c) =>
          c.user_id === user &&
          c.id &&
          c.type === 'Token' &&
          !c.tags?.length &&
          !Object.keys(c.metadata || {}).length &&
          (!c.host || c.host === origin) &&
          (!c.expired_at || Date.parse(c.expired_at) > Date.now())
      )
    }))
    .filter((app) => app.id && app.credentials?.length);
}

export async function readHistory(
  service: HistoryService,
  user: string,
  application: string,
  token: string,
  before?: number
) {
  const path = historyServices[service]?.path;
  if (!path || !user || !application || !token) throw new Error('History unavailable');
  const { data } = await axios.post<{ items: HistoryTask[] }>(
    path,
    {
      action: 'retrieve_batch',
      user_id: user,
      application_id: application,
      limit: 20,
      ...(before ? { created_at_max: before } : {})
    },
    { baseURL: BASE_URL_API, headers: { authorization: 'Bearer ' + token, 'x-record-exempt': 'true' } }
  );
  if (!Array.isArray(data?.items)) throw new Error('Invalid history');
  return data.items;
}
