import axios, { AxiosResponse } from 'axios';
import {
  IQwenImageGenerateRequest,
  IQwenImageGenerateResponse,
  IQwenImageTaskResponse,
  IQwenImageTasksResponse
} from '@/models';
import { BASE_URL_API } from '@/constants';

class QwenImageOperator {
  async task(id: string, options: { token: string }): Promise<AxiosResponse<IQwenImageTaskResponse>> {
    return await axios.post(
      `/qwen-image/tasks`,
      {
        action: 'retrieve',
        id: id
      },
      {
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          authorization: `Bearer ${options.token}`,
          'x-record-exempt': 'true'
        },
        baseURL: BASE_URL_API
      }
    );
  }

  async tasks(
    filter: {
      ids?: string[];
      applicationId?: string;
      userId?: string;
      type?: string;
      limit?: number;
      offset?: number;
      createdAtMax?: number;
      cursor?: string;
      createdAtMin?: number;
    },
    options: { token: string }
  ): Promise<AxiosResponse<IQwenImageTasksResponse>> {
    return await axios.post(
      `/qwen-image/tasks`,
      {
        action: 'retrieve_batch',
        ...(filter.ids
          ? {
              ids: filter.ids
            }
          : {}),
        ...(filter.applicationId
          ? {
              application_id: filter.applicationId
            }
          : {}),
        ...(filter.userId
          ? {
              user_id: filter.userId
            }
          : {}),
        ...(filter.type
          ? {
              type: filter.type
            }
          : {}),
        ...(filter.limit !== undefined
          ? {
              limit: filter.limit
            }
          : {}),
        ...(filter.offset !== undefined
          ? {
              offset: filter.offset
            }
          : {}),
        ...(filter.cursor ? { cursor: filter.cursor } : {}),
        ...(filter.createdAtMax !== undefined
          ? {
              created_at_max: filter.createdAtMax
            }
          : {}),
        ...(filter.createdAtMin !== undefined
          ? {
              created_at_min: filter.createdAtMin
            }
          : {})
      },
      {
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          authorization: `Bearer ${options.token}`,
          'x-record-exempt': 'true'
        },
        baseURL: BASE_URL_API
      }
    );
  }

  async generate(
    data: IQwenImageGenerateRequest,
    options: {
      token: string;
    }
  ): Promise<AxiosResponse<IQwenImageGenerateResponse>> {
    return await axios.post('/qwen-image/images', data, {
      headers: {
        authorization: `Bearer ${options.token}`,
        'content-type': 'application/json',
        accept: 'application/x-ndjson'
      },
      baseURL: BASE_URL_API
    });
  }
}

export const qwenimageOperator = new QwenImageOperator();
