import type {Store} from './demo';
import {withBranch, setBranch} from './branch';
import {currentMonthRange} from './clock';
import {serverLanguage,t} from '@/lib/copy';

export const apiMode = process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_RENTFLOW_API_MODE !== '0';

// Apply the same rule to the switcher and any saved workspace selection.
export function visibleWorkspace(org: {name?: string}) {
  return process.env.NODE_ENV !== 'production' ||
    !/^(?:RentFlow Demo(?: \(old test data\))?|Tasin Enterprise \(Test\)|(?:Dummy|Demo|Sample) Data)$/i.test(org.name?.trim() || '');
}

export type LiveStore = Store & {
  backend: {
    orgId: number;
    periodIds: Record<string, number>;
    obligationIds: Record<string, { customer: number; owner: number; driver: number }>;
    expenseIds: Record<string, number>;
    userName?: string;
    role?: string;
    branch?: { id: number; name: string } | null;
    shownMonth?: string;
    orgName?: string;
  };
};

export class ApiError extends Error {
  status: number;
  code: string;
  params: Record<string, string>;
  constructor(message: string, status: number, code = '', params: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.params = params;
  }
}

export function csrf() {
  if (typeof document === 'undefined') return '';
  return document.cookie.split('; ').find(x => x.startsWith('csrftoken='))?.split('=')[1] || '';
}

export function getCurrentUsername(): string {
  if (typeof window === 'undefined') return 'admin';
  try {
    return window.localStorage.getItem('rentflow_user') || 'admin';
  } catch {
    return 'admin';
  }
}

let orgIdPromise: Promise<number> | null = null;
/** Screens were written against organization 1; the real id is the signed-in user's organization (from /me). Falls back to 1. */
export function currentOrgId(): Promise<number> {
  if (!orgIdPromise) {
    orgIdPromise = fetch('/backend/me', {credentials: 'same-origin'})
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(me => {
        const org = preferredOrg(me?.organizations);
        if (!org && me?.organizations?.length) throw new ApiError(t('api.noRole'), 403);
        return Number(org?.id) || 1;
      });
    orgIdPromise.then(id => { if (id === 1 && typeof window !== 'undefined') setTimeout(() => { orgIdPromise = null; }, 5000); }, () => { orgIdPromise = null; });
  }
  return orgIdPromise;
}
export function resetOrgId() { orgIdPromise = null; }

const ORG_KEY = 'tasin_org';
/** The company the user picked, if they still belong to it; otherwise their first one. */
function preferredOrg<T extends { id: number; name?: string }>(orgs: T[] = []): T | undefined {
  const available = orgs.filter(visibleWorkspace);
  let chosen = 0;
  try { chosen = Number(window.localStorage.getItem(ORG_KEY)) || 0; } catch {}
  return available.find(o => o.id === chosen) || available[0];
}
/** Switch company and reload, so no screen keeps figures (or a branch filter) from the previous one. */
export function chooseOrg(id: number) {
  try { window.localStorage.setItem(ORG_KEY, String(id)); } catch {}
  setBranch(null);
  window.location.assign('/');
}

// Duplicate protection for every screen: while a POST is in flight an identical one (double click, double submit) joins it instead
// of being sent again, and if the outcome is unknown (connection lost) the retry carries the same Idempotency-Key.
const inFlight = new Map<string, Promise<any>>();
const unsettledKeys = new Map<string, string>();

export function apiRequest(path: string, init?: RequestInit): Promise<any> {
  if (init?.method !== 'POST' || typeof window === 'undefined' || typeof init.body !== 'string') return send(path, init);
  const signature = `${path} ${init.body}`;
  const running = inFlight.get(signature);
  if (running) return running;
  const key = unsettledKeys.get(signature) || crypto.randomUUID();
  unsettledKeys.set(signature, key);
  const request = send(path, { ...init, headers: { 'Idempotency-Key': key, ...init.headers } })
    .then(
      result => { unsettledKeys.delete(signature); return result; },
      error => { if (error instanceof ApiError && error.status < 500) unsettledKeys.delete(signature); throw error; },
    )
    .finally(() => inFlight.delete(signature));
  inFlight.set(signature, request);
  return request;
}

async function send(path: string, init?: RequestInit) {
  const method = init?.method || 'GET';
  if (typeof window !== 'undefined' && /^\/?orgs\/1(\/|$)/.test(path)) {
    const id = await currentOrgId();
    path = path.replace(/^(\/?orgs\/)1(?=\/|$)/, `$1${id}`);
  }
  if (method !== 'GET' && typeof window !== 'undefined') {
    try {
      await fetch('/backend/csrf', { credentials: 'same-origin' });
    } catch {}
  }
  const token = csrf();
  const urlPath = method === 'GET' ? withBranch(path) : path;
  const username = getCurrentUsername();
  const res = await fetch('/backend' + (urlPath.startsWith('/') ? urlPath : '/' + urlPath), {
    ...init,
    credentials: 'same-origin',
    headers: {
      ...(method !== 'GET' && token ? { 'X-CSRFToken': decodeURIComponent(token) } : {}),
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      'X-Username': username,
      'Accept-Language': serverLanguage(),
      ...init?.headers,
    },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    throw new ApiError(
      error.detail || error.message || t('api.error', { status: res.status }),
      res.status,
      error.code,
      error.params
    );
  }
  const events = method !== 'GET' && typeof window !== 'undefined' ? res.headers.get('x-financial-events') : null;
  if (events) window.dispatchEvent(new CustomEvent('tasin:financial', { detail: events }));
  return res.status === 204 ? null : res.json();
}

export async function login(username: string, password: string) {
  const cleanUsername = username.trim();
  const res = await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify({ username: cleanUsername, password }) });
  resetOrgId();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem('rentflow_user', cleanUsername);
    } catch {}
  }
  return res;
}

export async function register(payload: { organizationName: string; username: string; email: string; password: string }) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      organization_name: payload.organizationName,
      username: payload.username,
      email: payload.email,
      password: payload.password,
    }),
  });
}

export async function logout() {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem('rentflow_user');
    } catch {}
  }
  return apiRequest('/auth/logout', { method: 'POST' });
}

export async function liveSnapshot(month = currentMonthRange().from, range?: { from: string; to: string }): Promise<LiveStore> {
  const me = await apiRequest('/me');
  if (typeof window !== 'undefined' && me?.username) {
    try {
      window.localStorage.setItem('rentflow_user', me.username);
    } catch {}
  }
  const org: any = preferredOrg<any>(me.organizations?.filter((x: { role: string }) =>
    ['admin', 'accountant', 'operations', 'viewer', 'mechanic','driver'].includes(x.role)
  ));
  if (!org) throw new Error(t('api.noRole'));
  if (org.role === 'mechanic' || org.role === 'driver') {
    return {
      agreements: [],
      entries: [],
      notices: [],
      closed: [],
      rangeEntries: [],
      backend: {
        orgId: org.id,
        periodIds: {},
        obligationIds: {},
        expenseIds: {},
        userName: me.username,
        role: org.role,
        branch: org.branch ?? null,
        orgName: org.name,
      },
    };
  }
  const wide = range ? await apiRequest(`/orgs/${org.id}/snapshot?from=${range.from}&to=${range.to}`) : null;
  const issued: string[] = wide
    ? Object.values<{ month: string }[]>(wide.backend.periods || {})
        .flat()
        .map(p => p.month)
        .sort()
    : [];
  const shown = issued.length ? issued[issued.length - 1] : month;
  const snapshot = await apiRequest(`/orgs/${org.id}/snapshot?month=${shown}`);
  snapshot.backend.userName = me.username;
  snapshot.backend.role = org.role;
  snapshot.backend.branch = org.branch ?? null;
  snapshot.backend.shownMonth = shown;
  snapshot.backend.orgName = org.name;
  snapshot.agreements = snapshot.agreements.map((a: { driver: string | null }) => ({
    ...a,
    driver: a.driver ?? '',
    noDriver: a.driver == null,
  }));
  snapshot.rangeEntries = wide ? wide.entries : snapshot.entries;
  return snapshot;
}

export async function livePost(orgId: number, path: string, body: unknown, key?: string) {
  return apiRequest(`/orgs/${orgId}${path}`, {
    method: 'POST',
    headers: key ? { 'Idempotency-Key': key } : {},
    body: JSON.stringify(body),
  });
}

export async function apiUpload(path: string, form: FormData) {
  await fetch('/backend/csrf', { credentials: 'same-origin' });
  const res = await fetch('/backend' + path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'X-CSRFToken': decodeURIComponent(csrf()),
      'Accept-Language': serverLanguage(),
    },
    body: form,
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    throw new ApiError(
      error.detail || error.message || t('api.uploadFailed', { status: res.status }),
      res.status,
      error.code,
      error.params
    );
  }
  return res.json();
}

export const branchLocked = (role?: string, branch?: { id: number } | null) => !!branch && role !== 'admin';

// ─── TASIN ENTERPRISE MODULE API HELPERS ────────────────────────────────
export async function fetchConnectionStatus() {
  return apiRequest('/connection/status');
}

export async function fetchTasinOverview() {
  return apiRequest('/tasin/overview');
}

export async function fetchDashboardKpis(orgId: number = 1, dateFilter?: string) {
  return apiRequest(`/orgs/${orgId}/dashboard/kpis${dateFilter ? `?date_filter=${dateFilter}` : ''}`);
}

export async function fetchOwners(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-owners`);
}

export async function createOwner(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-owners`, { method: 'POST', body: JSON.stringify(data) });
}

export async function updateOwner(orgId: number = 1, ownerId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-owners/${ownerId}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function recordOwnerPayment(orgId: number = 1, ownerId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-owners/${ownerId}/payments`, { method: 'POST', body: JSON.stringify(data) });
}

export async function deleteOwner(orgId: number = 1, ownerId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-owners/${ownerId}`, { method: 'DELETE' });
}

export async function fetchVehicles(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-vehicles`);
}

export async function createVehicle(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-vehicles`, { method: 'POST', body: JSON.stringify(data) });
}

export async function updateVehicle(orgId: number = 1, vehicleId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-vehicles/${vehicleId}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function deleteVehicle(orgId: number = 1, vehicleId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-vehicles/${vehicleId}`, { method: 'DELETE' });
}

export async function fetchVehiclePapers(orgId: number = 1, vehicleId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-vehicles/${vehicleId}/papers`);
}

export async function uploadVehiclePaper(orgId: number = 1, vehicleId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-vehicles/${vehicleId}/papers`, { method: 'POST', body: JSON.stringify(data) });
}

export async function fetchDrivers(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-drivers`);
}

export async function createDriver(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-drivers`, { method: 'POST', body: JSON.stringify(data) });
}

export async function updateDriver(orgId: number = 1, driverId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-drivers/${driverId}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function recordDriverPayment(orgId: number = 1, driverId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-drivers/${driverId}/payments`, { method: 'POST', body: JSON.stringify(data) });
}

export async function deleteDriver(orgId: number = 1, driverId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-drivers/${driverId}`, { method: 'DELETE' });
}

export async function fetchClients(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-clients`);
}

export async function createClient(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-clients`, { method: 'POST', body: JSON.stringify(data) });
}

export async function updateClient(orgId: number = 1, clientId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-clients/${clientId}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function deleteClient(orgId: number = 1, clientId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-clients/${clientId}`, { method: 'DELETE' });
}

export async function recordClientCollection(orgId: number = 1, clientId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-clients/${clientId}/collections`, { method: 'POST', body: JSON.stringify(data) });
}

export async function fetchDuties(orgId: number = 1, dateVal?: string, status?: string) {
  const p = new URLSearchParams();
  if (dateVal) p.set('date_val', dateVal);
  if (status) p.set('status', status);
  const q = p.toString();
  return apiRequest(`/orgs/${orgId}/tasin-duties${q ? `?${q}` : ''}`);
}

export async function createDuty(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-duties`, { method: 'POST', body: JSON.stringify(data) });
}

export async function updateDuty(orgId: number = 1, dutyId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-duties/${dutyId}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function updateDutyStatus(orgId: number = 1, dutyId: number | string, status: string) {
  return apiRequest(`/orgs/${orgId}/tasin-duties/${dutyId}/status`, { method: 'POST', body: JSON.stringify({ status }) });
}

export async function fetchExpenses(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-expenses`);
}

export async function createExpense(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-expenses`, { method: 'POST', body: JSON.stringify(data) });
}

export async function reverseExpense(orgId: number = 1, expenseId: number | string, reason: string) {
  return apiRequest(`/orgs/${orgId}/tasin-expenses/${expenseId}/reverse`, { method: 'POST', body: JSON.stringify({ reason }) });
}

export async function fetchGarages(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-garages`);
}

export async function createGarage(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-garages`, { method: 'POST', body: JSON.stringify(data) });
}

export async function recordGaragePayment(orgId: number = 1, garageId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-garages/${garageId}/payments`, { method: 'POST', body: JSON.stringify(data) });
}

export async function updateGarageContact(orgId: number = 1, garageId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-garages/${garageId}/contact`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function deleteGarage(orgId: number = 1, garageId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-garages/${garageId}`, { method: 'DELETE' });
}

export async function fetchMaintenance(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-maintenance`);
}

export async function createMaintenance(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-maintenance`, { method: 'POST', body: JSON.stringify(data) });
}

export async function updateMaintenance(orgId: number = 1, mntId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-maintenance/${mntId}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function deleteMaintenance(orgId: number = 1, mntId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-maintenance/${mntId}`, { method: 'DELETE' });
}

export async function fetchFinancialAccounts(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-accounts`);
}

export async function createFinancialAccount(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-accounts`, { method: 'POST', body: JSON.stringify(data) });
}

export async function fetchFinancialTransactions(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-transactions`);
}

export async function transferAccountFunds(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-accounts/transfer`, { method: 'POST', body: JSON.stringify(data) });
}

export async function fetchDueCollection(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-due-collection`);
}

export async function searchVehicles(orgId: number = 1, q = '') {
  return apiRequest(`/orgs/${orgId}/tasin-vehicle-search?q=${encodeURIComponent(q)}`);
}

export async function fetchVehicleStatement(orgId: number = 1, vehicleId: number | string, dateFrom = '', dateTo = '') {
  const q = new URLSearchParams({...(dateFrom ? {date_from: dateFrom} : {}), ...(dateTo ? {date_to: dateTo} : {})}).toString();
  return apiRequest(`/orgs/${orgId}/tasin-vehicle-search/${vehicleId}/statement${q ? `?${q}` : ''}`);
}

export async function fetchSystemAlerts(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-alerts`);
}

export async function markAlertRead(orgId: number = 1, alertId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-alerts/${alertId}/read`, { method: 'POST' });
}

export async function fetchCompanyProfile(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/company`);
}

export async function updateCompanyProfile(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/company`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function fetchUsers(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/users`);
}

export async function createUser(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/users`, { method: 'POST', body: JSON.stringify(data) });
}

export async function updateUserProfile(orgId: number = 1, userId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/users/${userId}/profile`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function resetUserPassword(orgId: number = 1, userId: number | string, newPassword: string) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/users/${userId}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ new_password: newPassword })
  });
}

export async function deleteUser(orgId: number = 1, userId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/users/${userId}`, { method: 'DELETE' });
}

export async function fetchUserPermissionsMatrix(orgId: number = 1, userId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/users/${userId}/permissions`);
}

export async function saveUserPermissionsMatrix(orgId: number = 1, userId: number | string, modules: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/users/${userId}/permissions`, {
    method: 'PUT',
    body: JSON.stringify({ modules })
  });
}

export async function fetchAccessRequests(orgId: number = 1, status?: string, myOnly?: boolean) {
  let url = `/orgs/${orgId}/access-requests`;
  const params: string[] = [];
  if (status && status !== 'All') params.push(`status=${encodeURIComponent(status)}`);
  if (myOnly) params.push(`my_only=true`);
  if (params.length) url += `?${params.join('&')}`;
  return apiRequest(url);
}

export async function fetchAccessRequestsSummary(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/access-requests/summary`);
}

export async function fetchAccessRequestReviewDetails(orgId: number = 1, requestId: number | string) {
  return apiRequest(`/orgs/${orgId}/access-requests/${requestId}/review`);
}

export async function submitAccessRequest(orgId: number = 1, data: {
  module: string;
  can_view?: boolean;
  can_create?: boolean;
  can_edit?: boolean;
  can_delete?: boolean;
  can_export?: boolean;
  can_approve?: boolean;
  reason: string;
  user_id?: number | string;
  username?: string;
}) {
  return apiRequest(`/orgs/${orgId}/access-requests`, { method: 'POST', body: JSON.stringify(data) });
}

export async function approveAccessRequest(orgId: number = 1, requestId: number | string, modifiedData?: unknown) {
  const reviewer = getCurrentUsername();
  const payloadObj = (modifiedData && typeof modifiedData === 'object') ? { ...modifiedData } : {};
  const body = {
    reviewer_username: reviewer,
    ...payloadObj,
  };
  return apiRequest(`/orgs/${orgId}/access-requests/${requestId}/approve`, {
    method: 'POST',
    headers: {
      'X-Username': reviewer,
    },
    body: JSON.stringify(body)
  });
}

export async function rejectAccessRequest(orgId: number = 1, requestId: number | string, rejectionReason: string) {
  const reviewer = getCurrentUsername();
  return apiRequest(`/orgs/${orgId}/access-requests/${requestId}/reject`, {
    method: 'POST',
    headers: {
      'X-Username': reviewer,
    },
    body: JSON.stringify({
      rejection_reason: rejectionReason,
      reviewer_username: reviewer,
    })
  });
}

export async function fetchUserPermissions(orgId: number = 1, userId?: number | string) {
  let url = `/orgs/${orgId}/rbac/permissions`;
  if (userId) url += `?user_id=${userId}`;
  const res = await apiRequest(url);
  if (typeof window !== 'undefined' && res?.username && res.username !== 'guest') {
    try {
      window.localStorage.setItem('rentflow_user', res.username);
    } catch {}
  }
  return res;
}

// ─── MODULE 05 & 06: INVOICING & CLIENT PROFILES ─────────────────────────────

export async function fetchClientProfile(orgId: number = 1, clientId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-clients/${clientId}/profile`);
}

export async function fetchInvoices(orgId: number = 1, clientId?: number | string, status?: string) {
  let url = `/orgs/${orgId}/tasin-invoices`;
  const params: string[] = [];
  if (clientId) params.push(`client_id=${clientId}`);
  if (status) params.push(`status=${encodeURIComponent(status)}`);
  if (params.length) url += `?${params.join('&')}`;
  return apiRequest(url);
}

export async function createInvoice(orgId: number = 1, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-invoices`, { method: 'POST', body: JSON.stringify(data) });
}

export async function fetchInvoice(orgId: number = 1, invoiceId: number | string) {
  return apiRequest(`/orgs/${orgId}/tasin-invoices/${invoiceId}`);
}

export async function recordInvoicePayment(orgId: number = 1, invoiceId: number | string, data: unknown) {
  return apiRequest(`/orgs/${orgId}/tasin-invoices/${invoiceId}/payments`, { method: 'POST', body: JSON.stringify(data) });
}

export async function voidInvoice(orgId: number = 1, invoiceId: number | string, reason: string) {
  return apiRequest(`/orgs/${orgId}/tasin-invoices/${invoiceId}/void`, { method: 'POST', body: JSON.stringify({ reason }) });
}

export async function reverseInvoicePayment(orgId: number = 1, invoiceId: number | string, paymentId: number | string, reason: string) {
  return apiRequest(`/orgs/${orgId}/tasin-invoices/${invoiceId}/payments/${paymentId}/reverse`, { method: 'POST', body: JSON.stringify({ reason }) });
}

// ─── MODULE 14: ADVANCED REPORTS ─────────────────────────────────────────────

export async function fetchVehicleProfitability(orgId: number = 1, startDate?: string, endDate?: string) {
  let url = `/orgs/${orgId}/tasin-reports/vehicle-profitability`;
  const params: string[] = [];
  if (startDate) params.push(`start_date=${startDate}`);
  if (endDate) params.push(`end_date=${endDate}`);
  if (params.length) url += `?${params.join('&')}`;
  return apiRequest(url);
}

export async function fetchDocumentExpiriesReport(orgId: number = 1, filter?: string) {
  let url = `/orgs/${orgId}/tasin-reports/document-expiries`;
  if (filter) url += `?filter=${encodeURIComponent(filter)}`;
  return apiRequest(url);
}

export async function fetchAccountLedgerReport(orgId: number = 1, accountId?: number | string, startDate?: string, endDate?: string) {
  let url = `/orgs/${orgId}/tasin-reports/account-ledger`;
  const params: string[] = [];
  if (accountId) params.push(`account_id=${accountId}`);
  if (startDate) params.push(`start_date=${startDate}`);
  if (endDate) params.push(`end_date=${endDate}`);
  if (params.length) url += `?${params.join('&')}`;
  return apiRequest(url);
}


// ─── MODULE 04: DRIVER ATTENDANCE ─────────────────────────────────────────────

export async function fetchDriverAttendance(orgId: number = 1, year?: number, month?: number) {
  let url = `/orgs/${orgId}/driver-attendance`;
  const params: string[] = [];
  if (year) params.push(`year=${year}`);
  if (month) params.push(`month=${month}`);
  if (params.length) url += `?${params.join('&')}`;
  return apiRequest(url);
}

export async function recordDriverAttendance(orgId: number = 1, payload: { driver_id: number; date: string; status: string; duty_id?: number; started_at?:string|null; ended_at?:string|null; notes?: string }) {
  return apiRequest(`/orgs/${orgId}/driver-attendance`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

// ─── MODULE 06: TRIP DISPATCH (SMS/WHATSAPP) ─────────────────────────────────

export async function dispatchTripSheet(orgId: number = 1, dutyId: number | string, channelOrPayload: 'SMS' | 'WhatsApp' | any = 'SMS') {
  const body = typeof channelOrPayload === 'string' ? { channel: channelOrPayload } : channelOrPayload;
  return apiRequest(`/orgs/${orgId}/duties/${dutyId}/dispatch`, {
    method: 'POST',
    body: JSON.stringify(body || {})
  });
}

export async function fetchDutyDispatches(orgId: number = 1, dutyId: number | string) {
  return apiRequest(`/orgs/${orgId}/duties/${dutyId}/dispatches`);
}

// ─── MODULE 08: SPARE PARTS INVENTORY ─────────────────────────────────────────

export async function fetchSpareParts(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/spare-parts`);
}

export async function saveSparePart(orgId: number = 1, payload: any) {
  return apiRequest(`/orgs/${orgId}/spare-parts`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}
export const createSparePart = saveSparePart;

export async function consumeSparePart(orgId: number = 1, partIdOrPayload: any, payload?: any) {
  let targetPartId = partIdOrPayload;
  let bodyPayload = payload;
  if (typeof partIdOrPayload === 'object' && partIdOrPayload !== null) {
    targetPartId = partIdOrPayload.part_id || 1;
    bodyPayload = partIdOrPayload;
  }
  return apiRequest(`/orgs/${orgId}/spare-parts/${targetPartId}/consume`, {
    method: 'POST',
    body: JSON.stringify(bodyPayload || {})
  });
}

// ─── MODULE 11: DEBTOR FOLLOW-UP MANAGEMENT ───────────────────────────────────

export async function fetchDueFollowUps(orgId: number = 1, partyId?: number | string, status?: string) {
  let url = `/orgs/${orgId}/due-followups`;
  const params: string[] = [];
  if (partyId) params.push(`party_id=${partyId}`);
  if (status) params.push(`status=${status}`);
  if (params.length) url += `?${params.join('&')}`;
  return apiRequest(url);
}

export async function createDueFollowUp(orgId: number = 1, payload: any) {
  return apiRequest(`/orgs/${orgId}/due-followups`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function updateDueFollowUpStatus(orgId: number = 1, followupId: number | string, status: string) {
  return apiRequest(`/orgs/${orgId}/due-followups/${followupId}?status=${encodeURIComponent(status)}`, {
    method: 'PATCH'
  });
}

// ─── MODULE 14: CUSTOM REMINDERS ─────────────────────────────────────────────

export async function fetchCustomReminders(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/custom-reminders`);
}

export async function createCustomReminder(orgId: number = 1, payload: any) {
  return apiRequest(`/orgs/${orgId}/custom-reminders`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function updateCustomReminderStatus(orgId: number = 1, reminderId: number | string, status: string) {
  return apiRequest(`/orgs/${orgId}/custom-reminders/${reminderId}?status=${encodeURIComponent(status)}`, {
    method: 'PATCH'
  });
}

export async function deleteCustomReminder(orgId: number = 1, reminderId: number | string) {
  return apiRequest(`/orgs/${orgId}/custom-reminders/${reminderId}`, {
    method: 'DELETE'
  });
}

// ─── MODULE 09: AGREEMENT RENEWAL ────────────────────────────────────────────

export async function renewAgreement(orgId: number = 1, agreementId: number | string, payload: { new_start_date: string; new_end_date: string; new_monthly_rent: number }) {
  return apiRequest(`/orgs/${orgId}/agreements/${agreementId}/renew`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

// ─── MODULE 10: BANK RECONCILIATION ──────────────────────────────────────────

export async function matchBankReconciliation(orgId: number = 1, accountId: number | string, rows: any[]) {
  return apiRequest(`/orgs/${orgId}/bank-reconciliation/match`, {
    method: 'POST',
    body: JSON.stringify({ account_id: Number(accountId), rows })
  });
}

// ─── MODULE 13: AD-HOC CUSTOM REPORT BUILDER ─────────────────────────────────

export async function buildCustomReport(orgId: number = 1, payload: { module: string; fields?: string[]; start_date?: string; end_date?: string; status_filter?: string; filters?: any }) {
  return apiRequest(`/orgs/${orgId}/custom-report-builder`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

// ─── SECURE FILE UPLOAD & DOCUMENTS ──────────────────────────────────────────

export async function uploadDocument(orgId: number = 1, payload: { entity_type: string; entity_id: string; document_type: string; file_name: string; file_base64: string; mime_type?: string }) {
  return apiRequest(`/orgs/${orgId}/private-documents/upload`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function fetchDocuments(orgId: number = 1, entityType: string, entityId: string) {
  return apiRequest(`/orgs/${orgId}/private-documents?entity_type=${encodeURIComponent(entityType)}&entity_id=${encodeURIComponent(entityId)}`);
}

export async function downloadDatabaseBackup(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/backup/download`);
}



// SMS (Alpha SMS, test-only phase). The API key is write-only: the server never sends it back.
export async function fetchSmsConfig(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/sms`);
}
export async function saveSmsConfig(orgId: number = 1, data: Record<string, unknown>) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/sms`, { method: 'PUT', body: JSON.stringify(data) });
}
export async function checkSmsConnection(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/sms/check`, { method: 'POST' });
}
export async function sendTestSms(orgId: number = 1) {
  return apiRequest(`/orgs/${orgId}/tasin-settings/sms/test`, { method: 'POST' });
}
