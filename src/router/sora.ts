import { ROUTE_SORA_INDEX } from './constants';

export default {
  path: '/sora',
  meta: {
    auth: true
  },
  component: () => import('@/layouts/Main.vue'),
  children: [
    {
      path: '',
      name: ROUTE_SORA_INDEX,
      component: () => import('@/pages/RetiredHistory.vue'),
      props: { service: 'sora' }
    }
  ]
};
