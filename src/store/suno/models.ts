import { IApplication, ICredential, IService, ISunoAudio, ISunoPersona, ISunoCustomModel, Status } from '@/models';
import { ISunoConfig, ISunoTask } from '@/models';

export interface ISunoState {
  application: IApplication | undefined;
  applications: IApplication[] | undefined;
  service: IService | undefined;
  credential: ICredential | undefined;
  config: ISunoConfig | undefined;
  tasks:
    | {
        items: ISunoTask[] | undefined;
        nextCursor?: string | null;
        total: number | undefined;
        active: ISunoTask | undefined;
      }
    | undefined;
  audio: ISunoAudio | undefined;
  personas: ISunoPersona[] | undefined;
  customModels: ISunoCustomModel[] | undefined;
  favoritePersonaIds: string[];
  status: {
    getService: Status;
    getApplications: Status;
    getTasks: Status;
  };
}
