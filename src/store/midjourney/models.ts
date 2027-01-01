import { IApplication, ICredential, IMidjourneyConfig, IMidjourneyTask, IService, Status } from '@/models';

export interface IMidjourneyState {
  service: IService | undefined;
  application: IApplication | undefined;
  applications: IApplication[] | undefined;
  tasks:
    | {
        items: IMidjourneyTask[] | undefined;
        nextCursor?: string | null;
      }
    | undefined;
  credential: ICredential | undefined;
  config: IMidjourneyConfig;
  status: {
    getService: Status;
    getApplications: Status;
    getTasks: Status;
  };
}
