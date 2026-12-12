export const WAN_SERVICE_ID = 'f35a16da-726b-425f-96ba-bec7436cfc23';

export const WAN_LOGO = 'https://cdn.acedata.cloud/a033884259.png';

export const WAN_DEFAULT_MODEL = 'wan2.6-t2v';

export const WAN_MODEL_3 = 'wan3.0-video';

export const HAPPYWAN_MODEL = 'happywan';
export const isWanAllInOne = (model?: string) => model === WAN_MODEL_3 || model === HAPPYWAN_MODEL;
