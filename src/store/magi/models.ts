import { IApplication, ICredential, IMagiConfig, IMagiTask, IService, Status } from '@/models';

export interface IMagiState {
  service: IService | undefined;
  application: IApplication | undefined;
  applications: IApplication[] | undefined;
  tasks:
    | {
        items: IMagiTask[] | undefined;
        total: number | undefined;
        active: IMagiTask | undefined;
      }
    | undefined;
  credential: ICredential | undefined;
  config: IMagiConfig | undefined;
  status: {
    getService: Status;
    getApplications: Status;
    getTasks: Status;
  };
}
