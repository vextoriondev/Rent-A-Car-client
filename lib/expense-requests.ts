import {apiRequest} from './api';

/** Expense approval workflow (backend: rentals/services/expense_workflow.py). Approval never moves money; only pay / adjust / reverse do. */
export type ExpenseRequest = {
  id: number; requestNo: string; date: string; category: string; title: string; note: string; amount: string; vehicleReg: string; paidTo: string;
  recipientPhone?: string; recipientEmail?: string;
  paymentMethod: string; accountId: number | null; account: string; reference: string; status: 'draft' | 'pending' | 'approved' | 'rejected' | 'paid' | 'reversed';
  statusLabel: string; requestedBy: string; approvedBy: string; approvedAt: string | null; rejectionReason: string; paidAt: string | null; transactionId: string;
  history?: {action: string; by: string; at: string; note: string; detail: Record<string, any>}[];
};
export type ExpenseRequestBody = {date: string; category: string; title: string; amount: number; note?: string; vehicle_reg?: string; paid_to?: string; recipient_phone?: string; recipient_email?: string; payment_method?: string; account_id?: number | null; reference?: string; submit?: boolean};

const base = '/orgs/1/expense-requests';
const post = (path: string, body: unknown = {}) => apiRequest(base + path, {method: 'POST', body: JSON.stringify(body)});
export const listExpenseRequests = (status?: string): Promise<ExpenseRequest[]> => apiRequest(base + (status ? `?status=${status}` : ''));
export const getExpenseRequest = (id: number): Promise<ExpenseRequest> => apiRequest(`${base}/${id}`);
export const createExpenseRequest = (b: ExpenseRequestBody): Promise<ExpenseRequest> => post('', b);
export const editExpenseRequest = (id: number, b: ExpenseRequestBody): Promise<ExpenseRequest> => apiRequest(`${base}/${id}`, {method: 'PUT', body: JSON.stringify(b)});
export const deleteExpenseRequest = (id: number) => apiRequest(`${base}/${id}`, {method: 'DELETE'});
export const submitExpenseRequest = (id: number) => post(`/${id}/submit`);
export const approveExpenseRequest = (id: number) => post(`/${id}/approve`);
export const rejectExpenseRequest = (id: number, reason: string) => post(`/${id}/reject`, {reason});
export const payExpenseRequest = (id: number, accountId?: number | null) => post(`/${id}/pay`, {account_id: accountId});
export const reverseExpenseRequest = (id: number, reason: string) => post(`/${id}/reverse`, {reason});
export const adjustExpenseRequest = (id: number, b: ExpenseRequestBody, reason: string) => post(`/${id}/adjust`, {...b, reason});
export const adjustDailyExpense = (id: number | string, b: Record<string, unknown>, reason: string) =>
  apiRequest(`/orgs/1/tasin-expenses/${id}/adjust`, {method: 'POST', body: JSON.stringify({...b, reason})});
