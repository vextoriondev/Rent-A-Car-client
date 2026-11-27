"use client";
import React, {useEffect, useRef, useState} from 'react';
import {Plus, Trash2} from 'lucide-react';
import {Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {postCombinedPayment} from '@/lib/notify-api';
import {newIdemKey} from '@/lib/finance-api';
import {NotifyPreview} from './payment-notify';

const TYPES: Record<'driver' | 'owner', {id: string; label: string}[]> = {
  driver: [{id: 'salary_payout', label: 'Salary payment'}, {id: 'advance', label: 'Advance'}, {id: 'fuel_gas', label: 'Fuel / gas money'}, {id: 'other_expense', label: 'Other payment (allowance, expense…)'}],
  owner: [{id: 'owner_payment', label: 'Rent / payable payment'}, {id: 'other_expense', label: 'Other payment (expense…)'}],
};
const sel = 'h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs';
interface Item { type: string; label: string; amount: string }
const cents = (v: string) => (/^\d+(\.\d{1,2})?$/.test(v) ? Math.round(Number(v) * 100) : 0);   // integer paisa: no floating drift in the total

export function CombinedPaymentDialog({open, onOpenChange, role, partyId, partyName, onDone}: {
  open: boolean; onOpenChange: (o: boolean) => void; role: 'driver' | 'owner'; partyId: string; partyName: string; onDone: () => void;
}) {
  const first = (): Item[] => TYPES[role].slice(0, 2).map((t) => ({type: t.id, label: '', amount: ''}));
  const [items, setItems] = useState<Item[]>(first);
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [method, setMethod] = useState('Cash');
  const [ref, setRef] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useRef(newIdemKey());
  useEffect(() => { if (open) { setItems(first()); setError(''); setRef(''); key.current = newIdemKey(); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);

  const total = items.reduce((s, i) => s + cents(i.amount), 0) / 100;
  const valid = items.length >= 2 && items.every((i) => cents(i.amount) > 0 && (i.type !== 'other_expense' || i.label.trim()));
  const set = (n: number, patch: Partial<Item>) => setItems((p) => p.map((x, k) => (k === n ? {...x, ...patch} : x)));

  const submit = async () => {
    if (!window.confirm(`Pay ৳ ${total.toLocaleString()} to ${partyName} as one combined payment?`)) return;
    setBusy(true); setError('');
    try {
      await postCombinedPayment({role, party_id: Number(partyId), date, method, reference: ref, items: items.map((i) => ({type: i.type, label: i.label.trim(), amount: i.amount}))}, key.current);
      onOpenChange(false); onDone();
    } catch (e) { setError(e instanceof Error ? e.message : 'The payment could not be recorded'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent style={{maxWidth: 620, maxHeight: '90vh', overflowY: 'auto'}}>
        <DialogHeader>
          <DialogTitle>Combined payment – {partyName}</DialogTitle>
          <DialogDescription>All items are posted together or not at all, with one reference and one notification per recipient.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-xs">
          {items.map((it, n) => (
            <div key={n} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_7rem_2rem] gap-2 items-start">
              <select className={sel} value={it.type} aria-label={`Item ${n + 1} type`} onChange={(e) => set(n, {type: e.target.value})}>
                {TYPES[role].map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <Input aria-label={`Item ${n + 1} label`} placeholder={it.type === 'other_expense' ? 'Description *' : 'Label (optional)'} value={it.label} onChange={(e) => set(n, {label: e.target.value})} />
              <Input aria-label={`Item ${n + 1} amount`} type="number" min="0" step="0.01" placeholder="Amount" value={it.amount} onChange={(e) => set(n, {amount: e.target.value})} />
              <button type="button" aria-label={`Remove item ${n + 1}`} disabled={items.length <= 2} onClick={() => setItems((p) => p.filter((_, k) => k !== n))} className="h-9 text-slate-400 disabled:opacity-30"><Trash2 size={15} /></button>
            </div>
          ))}
          <Button variant="outline" size="sm" disabled={items.length >= 8} onClick={() => setItems((p) => [...p, {type: 'other_expense', label: '', amount: ''}])}><Plus size={13} className="mr-1" />Add item</Button>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label>Date<Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label>Payment method<select className={sel} value={method} onChange={(e) => setMethod(e.target.value)}><option>Cash</option><option>Bank Transfer</option><option>Mobile Banking</option></select></label>
            <label>Reference<Input value={ref} onChange={(e) => setRef(e.target.value)} /></label>
          </div>
          <div className="flex justify-between rounded-md bg-slate-100 p-2 text-sm font-bold"><span>Total to pay</span><span data-testid="batch-total">৳ {total.toLocaleString()}</span></div>
          <NotifyPreview role={role} id={open ? partyId : null} />
          {error && <div role="alert" className="text-red-600">{error}</div>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!valid || busy} onClick={submit}>{busy ? 'Recording…' : 'Record combined payment'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
