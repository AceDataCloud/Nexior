import { magiOperator } from '@/operators';
import { IMagiConfig, IMagiTask } from '@/models';
import { MAGI_SERVICE_ID } from '@/constants';
import { createTaskActions } from '@/store/factories/createTaskActions';
import { pendingByResponseState } from '@/store/factories/taskPolling';

const actions = createTaskActions<IMagiConfig, IMagiTask, Record<string, unknown>>({
  serviceId: MAGI_SERVICE_ID,
  operator: magiOperator,
  isPending: pendingByResponseState,
  buildFilter: (_state, args) => ({ ids: args.ids })
});

export default actions;
