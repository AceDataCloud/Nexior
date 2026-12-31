import { commitHistory } from '@/store/factories/historyCursor';
import { setApplication } from '@/utils/tokenExchange';
import { applicationOperator, sunoOperator, serviceOperator, credentialOperator } from '@/operators';
import { ISunoState } from './models';
import { ActionContext } from 'vuex';
import { IRootState } from '../common/models';
import { IApplication, ICredential, ISunoConfig, ISunoPersona, ISunoCustomModel, ISunoTask, IService } from '@/models';
import { Status } from '@/models/common';
import { SUNO_SERVICE_ID } from '@/constants';
import { mergeAndSortLists } from '@/utils/merge';
import { pendingUntilResponse, refreshPendingTaskItems } from '@/store/factories/taskPolling';
import { createTaskActions } from '@/store/factories/createTaskActions';
import type { ITaskListFilter } from '@/operators/baseTaskOperator';

export const { deleteTask } = createTaskActions<ISunoConfig, ISunoTask, ITaskListFilter>({
  serviceId: SUNO_SERVICE_ID,
  operator: sunoOperator
});

export const resetAll = ({ commit }: ActionContext<ISunoState, IRootState>): void => {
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
}: ActionContext<ISunoState, IRootState>): Promise<IService | undefined> => {
  state.status.getService = Status.Request;
  try {
    const { data: service } = await serviceOperator.get(SUNO_SERVICE_ID);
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
}: ActionContext<ISunoState, IRootState>): Promise<IApplication[] | undefined> => {
  state.status.getApplications = Status.Request;
  try {
    const { data: applications } = await applicationOperator.getAll({
      user_id: 'me',
      service_id: SUNO_SERVICE_ID,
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

export const setConfig = ({ commit }: any, payload: ISunoConfig) => {
  commit('setConfig', payload);
};

export const setTasks = ({ commit }: any, payload: any) => {
  commit('setTasks', payload);
};

export const setTasksItems = ({ commit }: any, payload: ISunoTask[]) => {
  commit('setTasksItems', payload);
};

export const setTasksTotal = ({ commit }: any, payload: number) => {
  commit('setTasksTotal', payload);
};

export const setTasksActive = ({ commit }: any, payload: ISunoTask) => {
  commit('setTasksActive', payload);
};

export const setAudio = ({ commit }: any, payload: any) => {
  commit('setAudio', payload);
};

export const getTasks = async (
  { commit, state, rootState }: ActionContext<ISunoState, IRootState>,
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
): Promise<ISunoTask[]> => {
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
    sunoOperator
      .tasks(
        mode === 'x402'
          ? { ids, createdAtMin, createdAtMax, type: 'audios' }
          : { userId: rootState?.user?.id, createdAtMin, createdAtMax, cursor, type: 'audios' },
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

export const getPersonas = async ({
  commit,
  state,
  rootState
}: ActionContext<ISunoState, IRootState>): Promise<ISunoPersona[]> => {
  const credential = state.credential;
  const token = credential?.token;
  if (!token) {
    return [];
  }
  const userId = rootState?.user?.id;
  if (!userId) {
    return [];
  }
  try {
    const { data } = await sunoOperator.personasList({ user_id: userId }, { token });
    commit('setPersonas', data.items || []);
    return data.items || [];
  } catch (error) {
    console.error('get personas failed', error);
    return [];
  }
};

export const deletePersona = async (
  { state, dispatch, rootState }: ActionContext<ISunoState, IRootState>,
  personaId: string
): Promise<boolean> => {
  const credential = state.credential;
  const token = credential?.token;
  if (!token) {
    return false;
  }
  try {
    await sunoOperator.personasDelete({ persona_id: personaId, user_id: rootState?.user?.id }, { token });
    await dispatch('getPersonas');
    return true;
  } catch (error) {
    console.error('delete persona failed', error);
    return false;
  }
};

export const getCustomModels = async ({
  commit,
  state
}: ActionContext<ISunoState, IRootState>): Promise<ISunoCustomModel[]> => {
  const token = state.credential?.token;
  if (!token) return [];
  try {
    const { data } = await sunoOperator.customModelsList({}, { token });
    commit('setCustomModels', data.data.items || []);
    return data.data.items || [];
  } catch (error) {
    console.error('get custom models failed', error);
    return [];
  }
};

export const archiveCustomModel = async (
  { state, dispatch }: ActionContext<ISunoState, IRootState>,
  id: string
): Promise<boolean> => {
  const token = state.credential?.token;
  if (!token) return false;
  try {
    await sunoOperator.customModelArchive(id, { token });
    await dispatch('getCustomModels');
    return true;
  } catch (error) {
    console.error('archive custom model failed', error);
    return false;
  }
};

export const refreshPendingTasks = async (
  { commit, state }: ActionContext<ISunoState, IRootState>,
  args: { mode?: 'credits' | 'x402' } = {}
): Promise<ISunoTask[]> => {
  const token = state.credential?.token;
  const mode = args.mode || 'credits';
  if (mode === 'credits' && !token) throw new Error('no token');
  const requestOptions = mode === 'x402' ? { mode: 'x402' as const } : { token };
  return refreshPendingTaskItems({
    getItems: () => state.tasks?.items || [],
    isPending: pendingUntilResponse,
    fetch: async (ids) => (await sunoOperator.tasks({ ids, type: 'audios' }, requestOptions)).data.items || [],
    commit: (items) => commit('setTasksItems', items)
  });
};

export default {
  deleteTask,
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
  getPersonas,
  getCustomModels,
  archiveCustomModel,
  deletePersona,
  createCredential
};
