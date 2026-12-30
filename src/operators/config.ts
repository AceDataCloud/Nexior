import { AxiosResponse } from 'axios';
import { anonymousHttpClient, optionalHttpClient } from './common';
import { IConfigResponse } from '@/models';

class ConfigService {
  key = 'config';

  async get(authenticated = false): Promise<AxiosResponse<IConfigResponse>> {
    if (authenticated) return optionalHttpClient.get('/config/');
    return await anonymousHttpClient.get(`/${this.key}/`);
  }
}

export const configOperator = new ConfigService();
