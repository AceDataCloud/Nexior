import { commitHistory } from '@/store/factories/historyCursor';
import { setApplication } from '@/utils/tokenExchange';
import { applicationOperator, credentialOperator, qwenimageOperator, serviceOperator } from '@/operators';
import { IQwenImageState } from './models';
import { ActionContext } from 'vuex';
import { IRootState } from '../common/models';
import { IApplication, ICredential, IQwenImageConfig, IQwenImageTask, IService } from '@/models';
import { Status } from '@/models/common';
import { QWEN_IMAGE_SERVICE_ID } from '@/constants';
import { mergeAndSortLists } from '@/utils/merge';
import { pendingUntilResponse, refreshPendingTaskItems } from '@/store/factories/taskPolling';

export const resetAll = ({ commit }: ActionContext<IQwenImageState, IRootState>): void => {
  commit('resetAll');
};

export { setApplication };

export const setApplications = async ({ commit }: any, payload: IApplication[]): Promise<void> => {
  commit('setApplications', payload);
};

export const setService = async ({ commit }: any, payload: IService): Promise<void> => {
  console.debug('set service', payload);
  commit('setService', payload);
};

export const setCredential = async ({ commit }: any, payload: ICredential): Promise<void> => {
  commit('setCredential', payload);
};

export const createCredential = async ({ commit, state }: any): Promise<ICredential | undefined> => {
  const application = state.application;
  if (!application) {
    console.error('Application not found');
    return undefined;
  }
  const { data: credential } = await credentialOperator.create({
    application_id: application?.id,
    host: window.location.origin
  });
  commit('setCredential', credential);
  return credential;
};

export const getService = async ({
  commit,
  state
}: ActionContext<IQwenImageState, IRootState>): Promise<IService | undefined> => {
  state.status.getService = Status.Request;
  try {
    const { data: service } = await serviceOperator.get(QWEN_IMAGE_SERVICE_ID);
    state.status.getService = Status.Success;
    commit('setService', service);
    return service;
  } catch (error) {
    state.status.getService = Status.Error;
    commit('setService', undefined);
  }
};

export const getApplications = async ({
  commit,
  state
}: ActionContext<IQwenImageState, IRootState>): Promise<IApplication[] | undefined> => {
  state.status.getApplications = Status.Request;
  try {
    const { data: applications } = await applicationOperator.getAll({
      user_id: 'me',
      service_id: QWEN_IMAGE_SERVICE_ID,
      affiliation: ['owner', 'granted']
    });
    state.status.getApplications = Status.Success;
    commit('setApplications', applications.items);
    return applications.items;
  } catch (error) {
    console.error('get applications failed', error);
    state.status.getApplications = Status.Error;
    commit('setApplications', undefined);
    commit('setApplication', undefined);
  }
};

export const setConfig = ({ commit }: any, payload: IQwenImageConfig) => {
  commit('setConfig', payload);
};

export const setTasks = ({ commit }: any, payload: any) => {
  commit('setTasks', payload);
};

export const setTasksItems = ({ commit }: any, payload: IQwenImageTask[]) => {
  commit('setTasksItems', payload);
};

export const setTasksTotal = ({ commit }: any, payload: number) => {
  commit('setTasksTotal', payload);
};

export const setTasksActive = ({ commit }: any, payload: IQwenImageTask) => {
  commit('setTasksActive', payload);
};

export const getTasks = async (
  { commit, state, rootState }: ActionContext<IQwenImageState, IRootState>,
  {
    offset,
    limit,
    createdAtMin,
    createdAtMax,
    cursor,
    replace
  }: {
    cursor?: string;
    replace?: boolean;
    offset?: number;
    limit?: number;
    createdAtMin?: number;
    createdAtMax?: number;
  }
): Promise<IQwenImageTask[]> => {
  state.status.getTasks = Status.Request;
  return new Promise((resolve, reject) => {
    console.debug('start to get tasks', offset, limit);
    const credential = state.credential;
    const token = credential?.token;
    if (!token) {
      state.status.getTasks = Status.Error;
      return reject('no token');
    }
    qwenimageOperator
      .tasks(
        {
          userId: rootState?.user?.id,
          offset,
          limit,
          createdAtMin,
          createdAtMax,
          cursor,
          type: 'images'
        },
        {
          token
        }
      )
      .then((response) => {
        console.debug('get images tasks success', response.data.items);
        const existingItems = replace ? [] : state?.tasks?.items || [];
        console.debug('existing items', existingItems);
        const newItems = response.data.items || [];
        console.debug('new items', newItems);
        const mergedItems = mergeAndSortLists(existingItems, newItems);
        commitHistory(commit, state.tasks, mergedItems, response.data, { replace, cursor, createdAtMin });
        commit('setTasksTotal', response.data.count);
        state.status.getTasks = Status.Success;
        resolve(response.data.items);
      })
      .catch((error) => {
        state.status.getTasks = Status.Error;
        return reject(error);
      });
  });
};

export const refreshPendingTasks = async ({
  commit,
  state
}: ActionContext<IQwenImageState, IRootState>): Promise<IQwenImageTask[]> => {
  const token = state.credential?.token;
  if (!token) throw new Error('no token');
  const requestOptions = { token };
  return refreshPendingTaskItems({
    getItems: () => state.tasks?.items || [],
    isPending: pendingUntilResponse,
    fetch: async (ids) => (await qwenimageOperator.tasks({ ids, type: 'images' }, requestOptions)).data.items || [],
    commit: (items) => commit('setTasksItems', items)
  });
};

export default {
  refreshPendingTasks,
  createCredential,
  setService,
  getService,
  resetAll,
  setCredential,
  setConfig,
  setApplications,
  setApplication,
  getApplications,
  setTasks,
  setTasksItems,
  setTasksTotal,
  setTasksActive,
  getTasks
};
