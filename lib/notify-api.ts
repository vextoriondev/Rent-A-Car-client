import {apiRequest} from './api';

/** Financial notification API. Credentials are write-only: the server never sends them back. */
const base = '/orgs/1/tasin-settings/notify';
const j = (v: unknown) => JSON.stringify(v);
const qs = (o: Record<string, string | number>) => {
  const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v !== 0).map(([k, v]) => [k, String(v)])).toString();
  return s ? `?${s}` : '';
};

export const fetchNotifySettings = () => apiRequest(base);
export const saveNotifySettings = (body: Record<string, unknown>) => apiRequest(base, {method: 'PUT', body: j(body)});
export const fetchNotifyOverview = () => apiRequest(`${base}/overview`);
export const sendTestEmail = () => apiRequest(`${base}/email-test`, {method: 'POST'});
export const fetchNotifyTemplates = () => apiRequest(`${base}/templates`);
export const previewNotifyTemplate = (key: string, body: unknown) => apiRequest(`${base}/templates/${key}/preview`, {method: 'POST', body: j(body)});
export const saveNotifyTemplate = (key: string, body: unknown) => apiRequest(`${base}/templates/${key}`, {method: 'PUT', body: j(body)});
export const fetchNotifyHistory = (filters: Record<string, string | number>) => apiRequest(`${base}/history${qs(filters)}`);
export const retryNotification = (id: number) => apiRequest(`${base}/history/${id}/retry`, {method: 'POST'});
export const checkNotification = (id: number) => apiRequest(`${base}/history/${id}/check`, {method: 'POST'});
export const processQueuedNotifications = () => apiRequest(`${base}/process`, {method: 'POST'});

export const fetchPaymentNotifyStatus = (ids: string) => apiRequest(`/orgs/1/notify-status?ids=${ids}`);
export const fetchNotifyRecipientPreview = (role: string, id: string | number) =>
  apiRequest(`/orgs/1/notify-preview?role=${role}&${role === 'vendor' ? 'garage_id' : 'party_id'}=${id}`);
export const postCombinedPayment = (body: unknown, key: string) =>
  apiRequest('/orgs/1/payment-batches', {method: 'POST', body: j(body), headers: {'Idempotency-Key': key}});

export const FINANCIAL_EVENT = 'tasin:financial';

export const STATUS_TEXT: Record<string, {label: string; cls: string}> = {
  pending: {label: 'Pending', cls: 'bg-amber-100 text-amber-800'},
  processing: {label: 'Processing', cls: 'bg-amber-100 text-amber-800'},
  submitted: {label: 'Provider accepted · delivery unconfirmed', cls: 'bg-blue-100 text-blue-700'},
  delivered: {label: 'Delivered', cls: 'bg-emerald-100 text-emerald-700'},
  failed: {label: 'Failed', cls: 'bg-red-100 text-red-700'},
  skipped: {label: 'Not sent', cls: 'bg-slate-100 text-slate-700'},
  unknown: {label: 'Delivery unknown', cls: 'bg-orange-100 text-orange-800'},
  cancelled: {label: 'Cancelled before sending', cls: 'bg-slate-100 text-slate-700'},
};
export const ROLE_TEXT: Record<string, string> = {driver: 'Driver', owner: 'Owner', client: 'Client', vendor: 'Garage / vendor', employee: 'Employee', admin: 'Admin'};
