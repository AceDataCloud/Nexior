import { IApplication, ICredential, IMagiConfig, IMagiTask, IService } from '@/models';
import initialState from './state';
import { IMagiState } from './models';

const defaultTasks = {
  items: undefined,
  total: undefined,
  active: undefined
};

export const resetAll = (state: IMagiState): void => {
  Object.assign(state, initialState());
};

export const setService = (state: IMagiState, payload: IService): void => {
  state.service = payload;
};

export const setCredential = (state: IMagiState, payload: ICredential): void => {
  state.credential = payload;
};

export const setApplication = (state: IMagiState, payload: IApplication): void => {
  state.application = payload;
};

export const setApplications = (state: IMagiState, payload: IApplication[]): void => {
  state.applications = payload;
};

export const setConfig = (state: IMagiState, payload: IMagiConfig): void => {
  state.config = payload;
};

export const setTasksItems = (state: IMagiState, payload: IMagiTask[]): void => {
  const newPayload = {
    ...(state.tasks || defaultTasks),
    items: payload
  } as typeof state.tasks;
  state.tasks = newPayload;
};

export const setTasksTotal = (state: IMagiState, payload: number): void => {
  const newPayload = {
    ...(state.tasks || defaultTasks),
    total: payload
  } as typeof state.tasks;
  state.tasks = newPayload;
};

export const setTasksActive = (state: IMagiState, payload: IMagiTask): void => {
  const newPayload = {
    ...(state.tasks || defaultTasks),
    active: payload
  } as typeof state.tasks;
  state.tasks = newPayload;
};

export const setTasks = (state: IMagiState, payload: any): void => {
  state.tasks = payload;
};

export default {
  setTasks,
  setApplication,
  setApplications,
  setConfig,
  setCredential,
  setService,
  setTasksActive,
  setTasksItems,
  setTasksTotal,
  resetAll
};
