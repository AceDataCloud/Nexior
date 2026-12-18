import { ROUTE_MAGI_INDEX } from './constants';

export default {
  path: '/magi',
  meta: {
    auth: true,
    appName: 'magi'
  },
  component: () => import('@/layouts/Main.vue'),
  children: [
    {
      path: '',
      name: ROUTE_MAGI_INDEX,
      component: () => import('@/pages/magi/Index.vue')
    }
  ]
};
