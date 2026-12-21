"use client";
import {SmartSelect} from '@/components/shared/smart-select';
import {RecipientContact, emptyContact} from '@/components/features/notify/recipient-contact';
import {useCallback, useEffect, useState} from 'react';
import {Card} from '@/components/ui/card';
import {AttachmentPanel} from '@/components/features/files/attachment-panel';
import {fetchFinancialAccounts, fetchVehicles} from '@/lib/api';
import {Field, FormDialog, Input, NativeSelect, errText, taka, todayISO} from '@/components/features/finance/common';
import {adjustExpenseRequest, approveExpenseRequest, createExpenseRequest, deleteExpenseRequest, editExpenseRequest, getExpenseRequest, listExpenseRequests, payExpenseRequest,
  rejectExpenseRequest, reverseExpenseRequest, submitExpenseRequest, type ExpenseRequest, type ExpenseRequestBody} from '@/lib/expense-requests';

const CATEGORIES = ['Fuel', 'Driver Food/Allowance', 'Parking', 'Toll', 'Vehicle Repair', 'Maintenance', 'Office Rent', 'Staff Salary', 'Utilities', 'Transport', 'Other'];
const TONE: Record<string, string> = {draft: '#64748b', pending: '#b45309', approved: '#1d4ed8', rejected: '#b42318', paid: '#067647', reversed: '#6b7280'};
const FILTERS = ['all', 'draft', 'pending', 'approved', 'rejected', 'paid', 'reversed'];
const blank = () => ({...emptyContact, date: todayISO(), category: 'Fuel', title: '', amount: '', note: '', vehicle_reg: '', paid_to: '', payment_method: 'Cash', account_id: '', reference: ''});

/** Approval workflow for expenses: draft -> pending -> approved -> paid. Cash and bank balances change only at "Pay", never at submission or approval. */
export function ExpenseRequests({onMoney}: {onMoney?: () => void}) {
  const [rows, setRows] = useState<ExpenseRequest[] | null>(null);
  const [filter, setFilter] = useState('all');
  const [err, setErr] = useState(''); const [msg, setMsg] = useState('');
  const [accounts, setAccounts] = useState<any[]>([]); const [vehicles, setVehicles] = useState<any[]>([]);
  const [form, setForm] = useState<ReturnType<typeof blank> | null>(null);
  const [editing, setEditing] = useState<ExpenseRequest | null>(null);     // edit (before payment) or adjust (after payment)
  const [detail, setDetail] = useState<ExpenseRequest | null>(null);
  const [payFor, setPayFor] = useState<ExpenseRequest | null>(null); const [payAccount, setPayAccount] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(() => { listExpenseRequests(filter === 'all' ? undefined : filter).then(setRows).catch(e => setErr(errText(e))); }, [filter]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    fetchFinancialAccounts(1).then((a: any) => Array.isArray(a) && setAccounts(a)).catch(() => {});
    fetchVehicles(1).then((v: any) => Array.isArray(v) && setVehicles(v)).catch(() => {});
  }, []);
  const done = (m: string, money = false) => { setMsg(m); setErr(''); setTimeout(() => setMsg(''), 4000); load(); if (money) onMoney?.(); };
  const run = async (fn: () => Promise<unknown>, m: string, money = false) => { try { await fn(); done(m, money); } catch (e) { setErr(errText(e)); } };

  const toBody = (f: ReturnType<typeof blank>, submit?: boolean): ExpenseRequestBody => ({date: f.date, category: f.category, title: f.title.trim(), amount: Number(f.amount), note: f.note,
    recipient_phone: f.recipient_phone, recipient_email: f.recipient_email,
    vehicle_reg: f.vehicle_reg, paid_to: f.paid_to, payment_method: f.payment_method, account_id: f.account_id ? Number(f.account_id) : null, reference: f.reference, submit});
  const fromReq = (r: ExpenseRequest) => ({date: r.date, category: r.category, title: r.title, amount: String(Number(r.amount)), note: r.note, vehicle_reg: r.vehicleReg, paid_to: r.paidTo,
    recipient_phone: r.recipientPhone ?? '', recipient_email: r.recipientEmail ?? '',
    payment_method: r.paymentMethod, account_id: r.accountId ? String(r.accountId) : '', reference: r.reference});
  const open = form !== null || editing !== null;
  const f = form ?? (editing ? fromReq(editing) : blank());
  const [edits, setEdits] = useState<ReturnType<typeof blank> | null>(null);
  const cur = edits ?? f;
  const set = (k: string, v: string) => setEdits({...cur, [k]: v});
  const adjusting = editing?.status === 'paid';
  const close = () => { setForm(null); setEditing(null); setEdits(null); setReason(''); };
  const invalid = !cur.title.trim() || !(Number(cur.amount) > 0) || (adjusting && !reason.trim());

  const btn: React.CSSProperties = {height: 28, fontSize: 11.5, padding: '0 10px'};
  return (
    <Card style={{padding: 16, borderRadius: 12, background: '#fff', border: '1px solid #e2e8f0', marginTop: 16}} id="expense-approvals">
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8}}>
        <h3 style={{margin: 0, fontSize: 15, fontWeight: 750, flex: 1}}>Expense approvals</h3>
        <select aria-label="Status filter" value={filter} onChange={e => setFilter(e.target.value)} style={{height: 34, border: '1px solid #cbd5e1', borderRadius: 8, padding: '0 8px', fontSize: 12.5}}>
          {FILTERS.map(s => <option key={s} value={s}>{s === 'all' ? 'All statuses' : s[0].toUpperCase() + s.slice(1)}</option>)}</select>
        <button className="btn-primary-blue" style={{height: 34, padding: '0 14px', borderRadius: 8}} onClick={() => { setEdits(null); setForm(blank()); }}>New expense request</button>
      </div>
      <p style={{fontSize: 12, color: '#64748b', margin: '0 0 8px'}}>A request does not change any cash or bank balance until it is approved and then paid from a chosen account.</p>
      {err && <div role="alert" style={{color: '#b42318', fontSize: 12.5, marginBottom: 6}}>{err}</div>}
      {msg && <div role="status" style={{color: '#067647', fontSize: 12.5, marginBottom: 6}}>{msg}</div>}
      <div style={{overflowX: 'auto'}}><table style={{width: '100%', fontSize: 12, borderCollapse: 'collapse'}}>
        <thead><tr style={{background: '#f8fafc', textAlign: 'left'}}>{['Request', 'Date', 'Category', 'Title', 'Vehicle', 'Amount', 'Status', 'Actions'].map(h => <th key={h} style={{padding: '6px 8px', whiteSpace: 'nowrap'}}>{h}</th>)}</tr></thead>
        <tbody>
          {rows === null && <tr><td colSpan={8} style={{padding: 12, color: '#64748b'}}>Loading…</td></tr>}
          {rows?.length === 0 && <tr><td colSpan={8} style={{padding: 12, color: '#64748b', textAlign: 'center'}}>No expense requests.</td></tr>}
          {rows?.map(r => (
            <tr key={r.id} style={{borderTop: '1px solid #f1f5f9'}}>
              <td style={{padding: '6px 8px'}}>{r.requestNo}</td><td style={{padding: '6px 8px'}}>{r.date}</td><td style={{padding: '6px 8px'}}>{r.category}</td>
              <td style={{padding: '6px 8px'}}>{r.title}{r.rejectionReason && <div style={{color: '#b42318', fontSize: 11}}>Rejected: {r.rejectionReason}</div>}</td>
              <td style={{padding: '6px 8px'}}>{r.vehicleReg || '—'}</td><td className="nums" style={{padding: '6px 8px'}}>{taka(r.amount)}</td>
              <td style={{padding: '6px 8px'}}><b style={{color: TONE[r.status]}}>{r.statusLabel}</b></td>
              <td style={{padding: '6px 8px', whiteSpace: 'nowrap', display: 'flex', gap: 4, flexWrap: 'wrap'}}>
                <button className="btn-reset" style={btn} onClick={async () => setDetail(await getExpenseRequest(r.id))}>Details</button>
                {['draft', 'rejected'].includes(r.status) && <button className="btn-reset" style={btn} onClick={() => run(() => submitExpenseRequest(r.id), 'Submitted for approval')}>Submit</button>}
                {['draft', 'pending', 'rejected', 'approved'].includes(r.status) && <button className="btn-reset" style={btn} onClick={() => { setEdits(null); setEditing(r); }}>Edit</button>}
                {r.status === 'pending' && <button className="btn-reset" style={btn} onClick={() => run(() => approveExpenseRequest(r.id), 'Approved')}>Approve</button>}
                {r.status === 'pending' && <button className="btn-reset" style={btn} onClick={() => { const why = window.prompt('Reason for rejecting this expense?'); if (why?.trim()) run(() => rejectExpenseRequest(r.id, why.trim()), 'Rejected'); }}>Reject</button>}
                {r.status === 'approved' && <button className="btn-primary-blue" style={{...btn, borderRadius: 6}} onClick={() => { setPayAccount(r.accountId ? String(r.accountId) : ''); setPayFor(r); }}>Pay</button>}
                {r.status === 'paid' && <button className="btn-reset" style={btn} onClick={() => { setEdits(null); setEditing(r); }}>Adjust</button>}
                {r.status === 'paid' && <button className="btn-reset" style={btn} onClick={() => { const why = window.prompt('Reason for reversing this paid expense? The money returns to the account and both entries are kept.'); if (why?.trim()) run(() => reverseExpenseRequest(r.id, why.trim()), 'Expense reversed', true); }}>Reverse</button>}
                {r.status === 'draft' && <button className="btn-reset" style={btn} onClick={() => { if (window.confirm('Delete this draft?')) run(() => deleteExpenseRequest(r.id), 'Draft deleted'); }}>Delete</button>}
              </td>
            </tr>))}
        </tbody></table></div>

      <FormDialog open={open} onOpenChange={o => !o && close()} wide title={editing ? (adjusting ? `Adjust paid expense ${editing.requestNo}` : `Edit ${editing.requestNo}`) : 'New expense request'}
        description={adjusting ? 'The original payment is reversed and the corrected payment is posted; both stay in the books.' : editing ? (editing.status === 'approved' ? 'Changing an approved request sends it back for approval.' : undefined) : 'Save as a draft, or submit it for approval.'}
        submitLabel={adjusting ? 'Post adjustment' : editing ? 'Save changes' : 'Submit for approval'} disabled={invalid}
        confirmText={adjusting ? `Reverse ${taka(editing?.amount)} and pay ${taka(cur.amount)} instead?` : undefined}
        onSubmit={async () => {
          try {
            if (adjusting && editing) await adjustExpenseRequest(editing.id, toBody(cur), reason.trim());
            else if (editing) await editExpenseRequest(editing.id, toBody(cur));
            else await createExpenseRequest(toBody(cur, true));
            done(adjusting ? 'Expense adjusted' : editing ? 'Saved' : 'Submitted for approval', adjusting); close(); return null;
          } catch (e) { return errText(e); }
        }}>
        <Field label="Date"><Input type="date" value={cur.date} onChange={e => set('date', e.target.value)} /></Field>
        <Field label="Category"><NativeSelect value={cur.category} onChange={v => set('category', v)}>{[...new Set([cur.category, ...CATEGORIES])].map(c => <option key={c} value={c}>{c}</option>)}</NativeSelect></Field>
        <Field label="Title *"><Input value={cur.title} onChange={e => set('title', e.target.value)} /></Field>
        <Field label="Amount (৳) *"><Input type="number" min="0" step="0.01" value={cur.amount} onChange={e => set('amount', e.target.value)} /></Field>
        <Field label="Vehicle"><SmartSelect entity="vehicle" valueKey="registration" value={cur.vehicle_reg} onChange={v => set('vehicle_reg', v)}><option value="">General / office</option>{vehicles.map((v: any) => <option key={v.id} value={v.registration}>{v.registration}</option>)}</SmartSelect></Field>
        <Field label="Paid to"><Input value={cur.paid_to} onChange={e => setEdits({...cur, ...emptyContact, paid_to: e.target.value})} /></Field>
        <RecipientContact value={cur} onChange={c => setEdits({...cur, ...c})} />
        <Field label="Payment method"><NativeSelect value={cur.payment_method} onChange={v => set('payment_method', v)}><option>Cash</option><option>Bank Transfer</option><option>Mobile Banking</option></NativeSelect></Field>
        <Field label="Pay from account"><SmartSelect value={cur.account_id} onChange={v => set('account_id', v)}><option value="">Choose at payment time</option>{accounts.map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}</SmartSelect></Field>
        <Field label="Reference"><Input value={cur.reference} onChange={e => set('reference', e.target.value)} /></Field>
        <Field label="Note"><Input value={cur.note} onChange={e => set('note', e.target.value)} /></Field>
        {adjusting && <Field label="Reason for the correction *"><Input value={reason} onChange={e => setReason(e.target.value)} /></Field>}
        {editing && <AttachmentPanel key={editing.id} entity="expense_request" id={editing.id} title="Receipts & bills" documentCategories={['receipt', 'bill', 'voucher', 'other']} showPhotos={false} />}
        {!editing && <p style={{fontSize: 12, color: '#64748b'}}>You can attach receipts after saving (open Edit).</p>}
      </FormDialog>

      <FormDialog open={!!payFor} onOpenChange={o => !o && setPayFor(null)} title={`Pay ${payFor?.requestNo ?? ''}`} submitLabel="Pay now" disabled={!payAccount}
        description="This is the only step that reduces the cash or bank balance." confirmText={`Pay ${taka(payFor?.amount)} from the selected account?`}
        onSubmit={async () => { try { await payExpenseRequest(payFor!.id, Number(payAccount)); done('Expense paid', true); setPayFor(null); return null; } catch (e) { return errText(e); } }}>
        <Field label="Pay from account *"><SmartSelect value={payAccount} onChange={setPayAccount}><option value="">Select…</option>{accounts.map((a: any) => <option key={a.id} value={a.id}>{a.name} ({taka(a.currentBalance ?? a.balance)})</option>)}</SmartSelect></Field>
      </FormDialog>

      <FormDialog open={!!detail} onOpenChange={o => !o && setDetail(null)} wide title={`${detail?.requestNo ?? ''} – approval history`} submitLabel="Close" onSubmit={async () => { setDetail(null); return null; }}>
        {detail && <>
          <div style={{fontSize: 12.5}}>Requested by <b>{detail.requestedBy || '—'}</b>{detail.approvedBy && <> · approved by <b>{detail.approvedBy}</b> on {detail.approvedAt?.slice(0, 10)}</>}{detail.transactionId && <> · transaction <b>{detail.transactionId}</b></>}</div>
          <ol style={{margin: '8px 0', paddingLeft: 18, fontSize: 12.5}}>{(detail.history || []).map((h, i) => <li key={i}><b>{h.action}</b> by {h.by || 'system'} · {h.at.slice(0, 16).replace('T', ' ')}{h.note && <> — {h.note}</>}</li>)}</ol>
        </>}
      </FormDialog>
    </Card>
  );
}
