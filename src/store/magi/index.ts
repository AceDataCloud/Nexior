import { Module } from 'vuex';
import { IMagiState } from './models';
import actions from './actions';
import mutations from './mutations';
import state from './state';

export const magi: Module<IMagiState, any> = {
  namespaced: true,
  state,
  mutations,
  actions
};

export default magi;
