import { Browser } from '@capacitor/browser';
import { type IOrder, OrderState } from '@/models/order';
import type { InvoiceRegion, InvoiceStatus } from '@/models/invoice';
import { invoiceOperator } from '@/operators/invoice';
import { isNative } from './surface';

export function invoiceRegionForOrder(order: IOrder): InvoiceRegion | undefined {
  if (
    !order.id ||
    !(Number(order.price) > 0) ||
    order.invoice_automation?.automatic ||
    (order.state !== OrderState.PAID && order.state !== OrderState.FINISHED)
  )
    return;
  if (order.pay_way === 'WechatPay' || order.pay_way === 'AliPay') return 'china';
  if (order.pay_way === 'PayPal') return 'overseas';
}

export function isOpenInvoice(status: InvoiceStatus): boolean {
  return status === 'Pending' || status === 'Processing';
}

export async function openInvoice(id: string): Promise<void> {
  const native = isNative();
  // Keep the browser's user gesture while resolving the short-lived owner link.
  const tab = native ? null : window.open('about:blank', '_blank');
  if (tab) tab.opener = null;
  try {
    const url = new URL(await invoiceOperator.downloadLink(id));
    if (url.protocol !== 'https:') throw new Error('Invalid invoice URL');
    if (native) await Browser.open({ url: url.href });
    else if (!tab) window.location.assign(url.href);
    else if (!tab.closed) tab.location.replace(url.href);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
