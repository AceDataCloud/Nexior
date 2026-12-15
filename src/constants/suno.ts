export const SUNO_SERVICE_ID = 'f2b646d8-3cfd-46ef-969a-1ea9eebde329';

export const SUNO_LOGO = 'https://cdn.acedata.cloud/l3ffw7.jpg';

export const SUNO_DEFAULT_QRW = 2;
export const SUNO_DEFAULT_STEPS = 20;
export const SUNO_DEFAULT_PRESET = '';
export const SUNO_DEFAULT_MODEL = 'chirp-v6';

export const SUNO_MODELS = [
  { value: SUNO_DEFAULT_MODEL, description: 'suno.model.v6desc' },
  { value: 'chirp-v6.1', description: 'suno.model.v61desc' },
  { value: 'chirp-v6.1-wild', description: 'suno.model.v61wilddesc' },
  { value: 'chirp-v6-wild', description: 'suno.model.v6wilddesc' },
  { value: 'chirp-v6-mini', description: 'suno.model.v6minidesc' }
] as const;
// Target track length in seconds; the API owns the valid range per model.
export const SUNO_DEFAULT_DURATION = 120;
export const SUNO_DEFAULT_ASPECT_RATIO = '1:1';
export const SUNO_DEFAULT_ADVANCED = false;
export const SUNO_DEFAULT_RAWURL = true;
export const SUNO_DEFAULT_PADDING_LEVEL = 5;
export const SUNO_DEFAULT_POSITION = 'center';
export const SUNO_DEFAULT_PIXEL_STYLE = 'square';
export const SUNO_DEFAULT_MARKER_SHAPE = 'square';
export const SUNO_DEFAULT_SUB_MARKER = 'square';
export const SUNO_DEFAULT_ROTATE = 0;
export const SUNO_DEFAULT_ECL = 'H';
export const SUNO_DEFAULT_PADDING_NOISE = 0;
