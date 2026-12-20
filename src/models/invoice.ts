export type InvoiceRegion = 'china' | 'overseas';
export type InvoiceStatus = 'Pending' | 'Processing' | 'Issued' | 'Failed' | 'Rejected' | 'Cancelled' | 'Voided';
export type ChinaInvoiceType = 'general' | 'special';
export type InvoiceItemType = 'technical_service' | 'information_system_service';

export interface IOrderInvoice {
  id: string;
  status: InvoiceStatus;
  region: InvoiceRegion;
  red_state?: string | null;
}

export interface IInvoice extends IOrderInvoice {
  source: string;
  failure_reason?: string | null;
}

export interface IInvoicePreview {
  amount: string;
  currency: string;
  estimated: boolean;
}

export interface IBillingProfileBrief {
  id: string;
  region: InvoiceRegion;
  is_default: boolean;
  title: string;
  tax_number?: string | null;
  country?: string | null;
}
