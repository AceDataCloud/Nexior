import { IApplication, ICredential, IService, Status } from '@/models';
import { IKlingConfig, IKlingMotionConfig, IKlingTalkingPhotoConfig, IKlingTask, IKlingTaskType } from '@/models';

export interface IKlingState {
  application: IApplication | undefined;
  applications: IApplication[] | undefined;
  service: IService | undefined;
  credential: ICredential | undefined;
  config: IKlingConfig | undefined;
  motionConfig: IKlingMotionConfig | undefined;
  talkingPhotoConfig: IKlingTalkingPhotoConfig | undefined;
  taskType: IKlingTaskType;
  tasks:
    | {
        items: IKlingTask[] | undefined;
        nextCursor?: string | null;
        active: IKlingTask | undefined;
      }
    | undefined;
  status: {
    getService: Status;
    getApplications: Status;
    getTasks: Status;
  };
}
