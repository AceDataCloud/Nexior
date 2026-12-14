import type { SavedAccount } from '@/utils/auth/accountSessions';
import { IApplication, IConfigResponse, ISite, IToken, IUser, Status } from '@/models';
import { IMidjourneyState } from '../midjourney/models';
import { IChatState } from '../chat/models';
import { IRealtimeState } from '../realtime/models';
import { IQrartState } from '../qrart/models';
import { ILumaState } from '../luma/models';
import { IPikaState } from '../pika/models';
import { IKlingState } from '../kling/models';
import { IVeoState } from '../veo/models';
import { ISoraState } from '../sora/models';
import { IMaestroState } from '../maestro/models';
import { IDigitalHumanState } from '../digitalhuman/models';
import { IPixverseState } from '../pixverse/models';
import { IFluxState } from '../flux/models';
import { IHailuoState } from '../hailuo/models';
import { IMinimaxState } from '../minimax/models';
import { ISunoState } from '../suno/models';
import { IProducerState } from '../producer/models';
import { IAcemusicState } from '../acemusic/models';
import { INanobananaState } from '../nanobanana/models';
import { IOpenAIImageState } from '../openaiimage/models';
import { ISeedreamState } from '../seedream/models';
import { IQwenImageState } from '../qwenimage/models';
import { ISeedanceState } from '../seedance/models';
import { IGrokVideoState } from '../grokvideo/models';
import { IOmniState } from '../omni/models';
import { IMagiState } from '../magi/models';
import { ISerpState } from '../serp/models';
import { IWanState } from '../wan/models';
import { IFishState } from '../fish/models';
import { IWebextratorState } from '../webextrator/models';
import { ICodingBridgeState } from '../codingBridge/models';

export interface ISetting {
  // Mobile-only: the bottom app dock is collapsed to a thin handle.
  dockCollapsed?: boolean;
}

export interface ICommonState {
  token: IToken;
  accounts: SavedAccount[];
  user?: IUser;
  setting?: ISetting;
  site?: ISite;
  config?: IConfigResponse;
  currency: string;
  fingerprint?: string;
  auth: {
    flow: 'popup' | 'redirect';
    visible: boolean;
    redirect?: string;
    action?: 'login' | 'logout';
    reauthenticate?: boolean;
  };
  exchange:
    | {
        [key: string]: number;
      }
    | undefined;
  applications: IApplication[] | undefined;
  status: {
    getSite?: Status;
    getService: Status | undefined;
    getApplications: Status | undefined;
    getTasks: Status | undefined;
  };
}

export interface IAppState {
  midjourney: IMidjourneyState;
  chat: IChatState;
  // Lazily registered only when the user opens the voice-call screen, so it's
  // absent from the initial root state — optional, accessed with `?.`.
  realtime?: IRealtimeState;
  qrart: IQrartState;
  luma: ILumaState;
  pika: IPikaState;
  kling: IKlingState;
  veo: IVeoState;
  sora: ISoraState;
  maestro: IMaestroState;
  digitalhuman: IDigitalHumanState;
  pixverse: IPixverseState;
  flux: IFluxState;
  hailuo: IHailuoState;
  minimax: IMinimaxState;
  suno: ISunoState;
  producer: IProducerState;
  acemusic: IAcemusicState;
  nanobanana: INanobananaState;
  openaiimage: IOpenAIImageState;
  seedream: ISeedreamState;
  qwenimage: IQwenImageState;
  seedance: ISeedanceState;
  grokvideo: IGrokVideoState;
  omni: IOmniState;
  magi: IMagiState;
  serp: ISerpState;
  wan: IWanState;
  fish: IFishState;
  webextrator: IWebextratorState;
  codingBridge: ICodingBridgeState;
}

export interface IRootState extends ICommonState, IAppState {}
