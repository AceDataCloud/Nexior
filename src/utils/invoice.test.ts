import { afterEach, expect, it, vi } from 'vitest';
import { invoiceOperator } from '@/operators/invoice';
import { openInvoice } from './invoice';

vi.mock('@/operators/invoice', () => ({ invoiceOperator: { downloadLink: vi.fn() } }));
vi.mock('./surface', () => ({ isNative: () => false }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('opens a tab during the click and uses the owner download URL when it arrives', async () => {
  const tab = { location: { replace: vi.fn() }, close: vi.fn(), closed: false, opener: {} };
  const open = vi.fn().mockReturnValue(tab);
  vi.stubGlobal('window', { open });
  const doc = 'https://files.example/invoice.pdf';
  vi.mocked(invoiceOperator.downloadLink).mockResolvedValue(doc);
  const viewing = openInvoice('inv-1');
  expect(open).toHaveBeenCalledOnce();
  expect(tab.opener).toBeNull();
  expect(tab.location.replace).not.toHaveBeenCalled();
  await viewing;
  expect(invoiceOperator.downloadLink).toHaveBeenCalledWith('inv-1');
  expect(tab.location.replace).toHaveBeenCalledWith(doc);
});

it('uses the current tab if popups are blocked', async () => {
  const assign = vi.fn();
  vi.stubGlobal('window', { open: () => null, location: { assign } });
  const doc = 'https://invoice.example/hosted';
  vi.mocked(invoiceOperator.downloadLink).mockResolvedValue(doc);
  await openInvoice('inv-1');
  expect(assign).toHaveBeenCalledWith(doc);
});

it('closes the empty tab if the document is unavailable', async () => {
  const tab = { close: vi.fn() };
  vi.stubGlobal('window', { open: () => tab });
  vi.mocked(invoiceOperator.downloadLink).mockRejectedValue(new Error('File unavailable'));
  await expect(openInvoice('inv-1')).rejects.toThrow('File unavailable');
  expect(tab.close).toHaveBeenCalledOnce();
});
