import { commitHistory } from '@/store/factories/historyCursor';
import { setApplication } from '@/utils/tokenExchange';
import { applicationOperator, producerOperator, serviceOperator, credentialOperator } from '@/operators';
import { IProducerState } from './models';
import { ActionContext } from 'vuex';
import { IRootState } from '../common/models';
import { IApplication, ICredential, IProducerConfig, IProducerTask, IService } from '@/models';
import { Status } from '@/models/common';
import { PRODUCER_SERVICE_ID } from '@/constants';
import { mergeAndSortLists } from '@/utils/merge';
import { pendingUntilResponse, refreshPendingTaskItems } from '@/store/factories/taskPolling';

export const resetAll = ({ commit }: ActionContext<IProducerState, IRootState>): void => {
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
}: ActionContext<IProducerState, IRootState>): Promise<IService | undefined> => {
  state.status.getService = Status.Request;
  try {
    const { data: service } = await serviceOperator.get(PRODUCER_SERVICE_ID);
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
}: ActionContext<IProducerState, IRootState>): Promise<IApplication[] | undefined> => {
  state.status.getApplications = Status.Request;
  try {
    const { data: applications } = await applicationOperator.getAll({
      user_id: 'me',
      service_id: PRODUCER_SERVICE_ID,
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

export const setConfig = ({ commit }: any, payload: IProducerConfig) => {
  commit('setConfig', payload);
};

export const setTasks = ({ commit }: any, payload: any) => {
  commit('setTasks', payload);
};

export const setTasksItems = ({ commit }: any, payload: IProducerTask[]) => {
  commit('setTasksItems', payload);
};

export const setTasksTotal = ({ commit }: any, payload: number) => {
  commit('setTasksTotal', payload);
};

export const setTasksActive = ({ commit }: any, payload: IProducerTask) => {
  commit('setTasksActive', payload);
};

export const setAudio = ({ commit }: any, payload: any) => {
  commit('setAudio', payload);
};

export const getTasks = async (
  { commit, state, rootState }: ActionContext<IProducerState, IRootState>,
  {
    replace,
    offset,
    limit,
    createdAtMin,
    createdAtMax,
    cursor,
    mode = 'credits',
    ids
  }: {
    replace?: boolean;
    offset?: number;
    limit?: number;
    createdAtMin?: number;
    createdAtMax?: number;
    cursor?: string;
    mode?: 'credits' | 'x402';
    ids?: string[];
  }
): Promise<IProducerTask[]> => {
  return new Promise((resolve, reject) => {
    console.debug('start to get tasks', offset, limit, createdAtMax, createdAtMin);
    const credential = state.credential;
    const token = credential?.token;
    if (mode === 'credits' && !token) return reject('no token');
    if (mode === 'x402' && !ids?.length) {
      commit('setTasksItems', []);
      commit('setTasksTotal', 0);
      return resolve([]);
    }
    producerOperator
      .tasks(
        mode === 'x402'
          ? { ids, createdAtMin, createdAtMax, type: 'audios' }
          : { userId: rootState?.user?.id, createdAtMin, createdAtMax, cursor, type: 'audios' },
        mode === 'x402' ? { mode: 'x402' } : { token }
      )
      .then((response) => {
        console.debug('get producer tasks success', response.data.items);
        // merge with existing tasks
        const existingItems = replace ? [] : state?.tasks?.items || [];
        console.debug('existing items', existingItems);
        const newItems = response.data.items || [];
        console.debug('new items', newItems);
        // sort and de-duplicate using created_at
        const mergedItems = mergeAndSortLists(existingItems, newItems);
        commitHistory(commit, state.tasks, mergedItems, response.data, { replace, cursor, createdAtMin, mode });
        commit('setTasksTotal', response.data.count);
        resolve(response.data.items);
      })
      .catch((error) => {
        return reject(error);
      });
  });
};

export const refreshPendingTasks = async (
  { commit, state }: ActionContext<IProducerState, IRootState>,
  args: { mode?: 'credits' | 'x402' } = {}
): Promise<IProducerTask[]> => {
  const token = state.credential?.token;
  const mode = args.mode || 'credits';
  if (mode === 'credits' && !token) throw new Error('no token');
  const requestOptions = mode === 'x402' ? { mode: 'x402' as const } : { token };
  return refreshPendingTaskItems({
    getItems: () => state.tasks?.items || [],
    isPending: pendingUntilResponse,
    fetch: async (ids) => (await producerOperator.tasks({ ids, type: 'audios' }, requestOptions)).data.items || [],
    commit: (items) => commit('setTasksItems', items)
  });
};

export default {
  refreshPendingTasks,
  setService,
  getService,
  resetAll,
  setCredential,
  setConfig,
  setApplication,
  setApplications,
  getApplications,
  setTasks,
  setTasksItems,
  setTasksTotal,
  setTasksActive,
  getTasks,
  setAudio,
  createCredential
};
