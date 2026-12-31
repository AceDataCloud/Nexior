export interface IConfigFeatures {
  'api-key-once'?: boolean;
  'scheduled-execution-grants'?: boolean;
  'scheduled-device-grants'?: boolean;
  DISCOUNT_FOR_X402?: number;
  ENABLE_PAYPAL?: boolean;
}

export interface IConfigResponse {
  features?: IConfigFeatures;
}
