import { commitHistory } from '@/store/factories/historyCursor';
import { setApplication } from '@/utils/tokenExchange';
import { applicationOperator, credentialOperator, midjourneyOperator, serviceOperator } from '@/operators';
import { IMidjourneyState } from './models';
import { ActionContext } from 'vuex';
import { IRootState } from '../common/models';
import { IApplication, ICredential, IMidjourneyConfig, IMidjourneyTask, IService } from '@/models';
import { Status } from '@/models/common';
import { MIDJOURNEY_SERVICE_ID } from '@/constants';
import { mergeAndSortLists } from '@/utils/merge';
import { pendingUntilResponseOrTerminalStatus, refreshPendingTaskItems } from '@/store/factories/taskPolling';

export const resetAll = ({ commit }: ActionContext<IMidjourneyState, IRootState>): void => {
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
}: ActionContext<IMidjourneyState, IRootState>): Promise<IService | undefined> => {
  state.status.getService = Status.Request;
  try {
    const { data: service } = await serviceOperator.get(MIDJOURNEY_SERVICE_ID);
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
}: ActionContext<IMidjourneyState, IRootState>): Promise<IApplication[] | undefined> => {
  state.status.getApplications = Status.Request;
  try {
    const { data: applications } = await applicationOperator.getAll({
      user_id: 'me',
      service_id: MIDJOURNEY_SERVICE_ID,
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

export const setTasksItems = ({ commit }: any, payload: IMidjourneyTask[]) => {
  commit('setTasksItems', payload);
};

export const setTasksTotal = ({ commit }: any, payload: number) => {
  commit('setTasksTotal', payload);
};

export const setConfig = ({ commit }: any, payload: IMidjourneyConfig) => {
  commit('setConfig', payload);
};

export const setMode = ({ commit }: any, payload: string) => {
  commit('setMode', payload);
};

export const setTasks = ({ commit }: any, payload: IMidjourneyTask[]) => {
  commit('setTasks', payload);
};

export const getTasks = async (
  { commit, state, rootState }: ActionContext<IMidjourneyState, IRootState>,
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
): Promise<IMidjourneyTask[]> => {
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
    midjourneyOperator
      .tasks(
        mode === 'x402'
          ? { ids, createdAtMin, createdAtMax }
          : { userId: rootState?.user?.id, createdAtMin, createdAtMax, cursor },
        mode === 'x402' ? { mode: 'x402' } : { token }
      )
      .then((response) => {
        console.debug('get imagine tasks success', response.data.items);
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
  { commit, state }: ActionContext<IMidjourneyState, IRootState>,
  args: { mode?: 'credits' | 'x402' } = {}
): Promise<IMidjourneyTask[]> => {
  const token = state.credential?.token;
  const mode = args.mode || 'credits';
  if (mode === 'credits' && !token) throw new Error('no token');
  const requestOptions = mode === 'x402' ? { mode: 'x402' as const } : { token };
  return refreshPendingTaskItems({
    getItems: () => state.tasks?.items || [],
    isPending: pendingUntilResponseOrTerminalStatus,
    fetch: async (ids) => (await midjourneyOperator.tasks({ ids }, requestOptions)).data.items || [],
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
  setMode,
  setApplication,
  setApplications,
  getApplications,
  setTasks,
  getTasks,
  createCredential
};
