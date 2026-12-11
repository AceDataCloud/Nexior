export const NANOBANANA_SERVICE_ID = '44fa6ed2-1ad1-4c7e-a8bd-30002728c0d1';

export const NANOBANANA_LOGO = 'https://cdn.acedata.cloud/859plc.jpg';

export const NANOBANANA_DEFAULT_ACTION: 'generate' | 'edit' = 'generate';

export const NANOBANANA_RESOLUTION_1K = '1K';
export const NANOBANANA_RESOLUTION_2K = '2K';
export const NANOBANANA_RESOLUTION_4K = '4K';
export const NANOBANANA_RESOLUTION_8K = '8K';
export const NANOBANANA_DEFAULT_RESOLUTION = NANOBANANA_RESOLUTION_1K;

export const NANOBANANA_MODEL_NANO_BANANA = 'nano-banana';
export const NANOBANANA_MODEL_NANO_BANANA_2_LITE = 'nano-banana-2-lite';
export const NANOBANANA_MODEL_NANO_BANANA_2 = 'nano-banana-2';
export const NANOBANANA_MODEL_NANO_BANANA_2_1 = 'nano-banana-2.1';
export const NANOBANANA_MODEL_NANO_BANANA_3 = 'nano-banana-3';
export const NANOBANANA_MODEL_NANO_BANANA_PRO = 'nano-banana-pro';

export const NANOBANANA_DEFAULT_MODEL = NANOBANANA_MODEL_NANO_BANANA;

const STANDARD_RESOLUTIONS = [NANOBANANA_RESOLUTION_1K, NANOBANANA_RESOLUTION_2K, NANOBANANA_RESOLUTION_4K];
const NANO_BANANA_3_RESOLUTIONS = [...STANDARD_RESOLUTIONS, NANOBANANA_RESOLUTION_8K];
const FIXED_RESOLUTION = [NANOBANANA_RESOLUTION_1K];

export function getNanobananaResolutions(model?: string): readonly string[] {
  switch (model) {
    case NANOBANANA_MODEL_NANO_BANANA_3:
      return NANO_BANANA_3_RESOLUTIONS;
    case NANOBANANA_MODEL_NANO_BANANA_2:
    case NANOBANANA_MODEL_NANO_BANANA_2_1:
    case NANOBANANA_MODEL_NANO_BANANA_PRO:
      return STANDARD_RESOLUTIONS;
    default:
      return FIXED_RESOLUTION;
  }
}
