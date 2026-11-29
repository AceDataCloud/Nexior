import { anonymousHttpClient } from './common';

export type EarlyAccessModels = Record<string, { minimum_ace_tier: number }>;

export async function getEarlyAccessModels(apiId: string): Promise<EarlyAccessModels> {
  const { data } = await anonymousHttpClient.get<{ models: EarlyAccessModels }>('/api-request-access/early-access/', {
    params: { api_id: apiId }
  });
  return data.models ?? {};
}
