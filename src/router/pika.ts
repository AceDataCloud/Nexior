import { ROUTE_PIKA_INDEX } from './constants';

export default {
  path: '/pika',
  meta: {
    auth: true
  },
  component: () => import('@/layouts/Main.vue'),
  children: [
    {
      path: '',
      name: ROUTE_PIKA_INDEX,
      component: () => import('@/pages/RetiredHistory.vue'),
      props: { service: 'pika' }
    }
  ]
};
