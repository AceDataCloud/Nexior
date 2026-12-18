import { IRootState } from './models';
import chatState from '../chat/state';
import midjourneyState from '../midjourney/state';
import qrartState from '../qrart/state';
import lumaState from '../luma/state';
import pikaState from '../pika/state';
import klingState from '../kling/state';
import veoState from '../veo/state';
import soraState from '../sora/state';
import maestroState from '../maestro/state';
import digitalhumanState from '../digitalhuman/state';
import pixverseState from '../pixverse/state';
import fluxState from '../flux/state';
import hailuoState from '../hailuo/state';
import minimaxState from '../minimax/state';
import sunoState from '../suno/state';
import producerState from '../producer/state';
import acemusicState from '../acemusic/state';
import nanobananaState from '../nanobanana/state';
import openaiimageState from '../openaiimage/state';
import seedreamState from '../seedream/state';
import qwenimageState from '../qwenimage/state';
import seedanceState from '../seedance/state';
import grokvideoState from '../grokvideo/state';
import omniState from '../omni/state';
import magiState from '../magi/state';
import serpState from '../serp/state';
import wanState from '../wan/state';
import fishState from '../fish/state';
import webextratorState from '../webextrator/state';
import codingBridgeState from '../codingBridge/state';

export default (): IRootState => {
  return {
    applications: [],
    accounts: [],
    fingerprint: undefined,
    currency: 'usd',
    exchange: undefined,
    user: {},
    auth: {
      flow: 'redirect',
      visible: false,
      action: 'login'
    },
    config: undefined,
    token: {
      access: undefined,
      refresh: undefined,
      expiration: undefined
    },
    status: {
      getSite: undefined,
      getService: undefined,
      getApplications: undefined,
      getTasks: undefined
    },
    setting: {},
    site: {},
    chat: chatState(),
    midjourney: midjourneyState(),
    qrart: qrartState(),
    luma: lumaState(),
    pika: pikaState(),
    kling: klingState(),
    sora: soraState(),
    maestro: maestroState(),
    digitalhuman: digitalhumanState(),
    veo: veoState(),
    pixverse: pixverseState(),
    flux: fluxState(),
    hailuo: hailuoState(),
    minimax: minimaxState(),
    suno: sunoState(),
    producer: producerState(),
    acemusic: acemusicState(),
    nanobanana: nanobananaState(),
    openaiimage: openaiimageState(),
    seedream: seedreamState(),
    qwenimage: qwenimageState(),
    seedance: seedanceState(),
    grokvideo: grokvideoState(),
    omni: omniState(),
    magi: magiState(),
    serp: serpState(),
    wan: wanState(),
    fish: fishState(),
    webextrator: webextratorState(),
    codingBridge: codingBridgeState()
  };
};
