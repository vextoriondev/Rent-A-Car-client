"use client";
import {SmartSelect} from '@/components/shared/smart-select';
import {RecipientContact, emptyContact} from '@/components/features/notify/recipient-contact';
import {useState} from 'react';
import {Field, FormDialog, Input, NativeSelect, errText, taka} from '@/components/features/finance/common';
import {adjustDailyExpense} from '@/lib/expense-requests';

const CATEGORIES = ['Fuel', 'Driver Food/Allowance', 'Parking', 'Toll', 'Vehicle Repair', 'Maintenance', 'Office Rent', 'Staff Salary', 'Utilities', 'Transport', 'Other'];

/** Correct a posted daily expense: the original is reversed and the corrected one is posted, so history is never rewritten. */
export function ExpenseCorrectDialog({exp, accounts, vehicles, onClose, onDone}: {exp: any; accounts: any[]; vehicles: any[]; onClose: () => void; onDone: () => void}) {
  const [title, note] = (() => { const s = String(exp.title || ''); const i = s.indexOf(': '); return i < 0 ? [s, exp.note || ''] : [s.slice(0, i), s.slice(i + 2)]; })();
  const [f, setF] = useState({...emptyContact, date: exp.date, category: exp.category, title, note, amount: String(exp.amount), paid_to: exp.paidTo || '', reference: exp.reference || '',
    vehicle_reg: exp.vehicleReg || '', payment_method: exp.paymentMethod || 'Cash', account_name: exp.account || accounts[0]?.name || ''});
  const [reason, setReason] = useState('');
  const set = (k: string, v: string) => setF(p => ({...p, [k]: v}));
  return (
    <FormDialog open onOpenChange={o => !o && onClose()} wide title={`Correct expense ${exp.id}`} submitLabel="Post correction" disabled={!f.title.trim() || !(Number(f.amount) > 0) || !reason.trim()}
      description="The original expense is reversed (the money returns to its account) and the corrected expense is posted. Both stay in the audit history."
      confirmText={`Reverse ${taka(exp.amount)} and post ${taka(f.amount)} instead?`}
      onSubmit={async () => { try { await adjustDailyExpense(exp.dbId, {...f, amount: Number(f.amount)}, reason.trim()); onDone(); return null; } catch (e) { return errText(e); } }}>
      <Field label="Date"><Input type="date" value={f.date} onChange={e => set('date', e.target.value)} /></Field>
      <Field label="Category"><NativeSelect value={f.category} onChange={v => set('category', v)}>{[...new Set([f.category, ...CATEGORIES])].map(c => <option key={c} value={c}>{c}</option>)}</NativeSelect></Field>
      <Field label="Title *"><Input value={f.title} onChange={e => set('title', e.target.value)} /></Field>
      <Field label="Amount (৳) *"><Input type="number" min="0" step="0.01" value={f.amount} onChange={e => set('amount', e.target.value)} /></Field>
      <Field label="Vehicle"><SmartSelect entity="vehicle" valueKey="registration" value={f.vehicle_reg} onChange={v => set('vehicle_reg', v)}><option value="">General / office</option>{vehicles.map((v: any) => <option key={v.id} value={v.registration}>{v.registration}</option>)}</SmartSelect></Field>
      <Field label="Paid to"><Input value={f.paid_to} onChange={e => setF({...f, ...emptyContact, paid_to: e.target.value})} /></Field>
      <RecipientContact value={f} onChange={c => setF({...f, ...c})} />
      <Field label="Payment method"><NativeSelect value={f.payment_method} onChange={v => set('payment_method', v)}><option>Cash</option><option>Bank Transfer</option><option>Mobile Banking</option></NativeSelect></Field>
      <Field label="Account"><SmartSelect value={f.account_name} onChange={v => set('account_name', v)}>{accounts.map((a: any) => <option key={a.id} value={a.name}>{a.name}</option>)}</SmartSelect></Field>
      <Field label="Reference"><Input value={f.reference} onChange={e => set('reference', e.target.value)} /></Field>
      <Field label="Note"><Input value={f.note} onChange={e => set('note', e.target.value)} /></Field>
      <Field label="Reason for the correction *"><Input value={reason} onChange={e => setReason(e.target.value)} /></Field>
    </FormDialog>
  );
}
