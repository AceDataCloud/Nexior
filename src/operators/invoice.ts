import { httpClient } from './common';
import type {
  ChinaInvoiceType,
  IBillingProfileBrief,
  IInvoice,
  IInvoicePreview,
  InvoiceItemType,
  InvoiceRegion
} from '@/models/invoice';

export const invoiceOperator = {
  forOrder(orderId: string) {
    return httpClient.get<IInvoice>(`/orders/${orderId}/invoice/`);
  },
  getBillingProfiles(region: InvoiceRegion) {
    return httpClient.get<IBillingProfileBrief[]>('/billing-profiles/', { params: { region } });
  },
  preview(region: InvoiceRegion, orderIds: string[]) {
    return httpClient.post<IInvoicePreview>('/invoices/preview/', { region, order_ids: orderIds });
  },
  apply(data: {
    region: InvoiceRegion;
    billing_profile_id: string;
    order_ids: string[];
    invoice_type?: ChinaInvoiceType;
    item_type?: InvoiceItemType;
  }) {
    return httpClient.post<IInvoice>('/invoices/', data);
  },
  cancel(id: string) {
    return httpClient.post<IInvoice>(`/invoices/${id}/cancel/`);
  },
  async downloadLink(id: string) {
    const { data } = await httpClient.get<{ url: string }>(`/invoices/${id}/download/`, {
      params: { response: 'json' }
    });
    return data.url;
  }
};
