"use client";
import {SmartSelect} from '@/components/shared/smart-select';
import {useState} from 'react';
import {matchBankReconciliation} from '@/lib/api';
import {Field, FormDialog, errText, taka} from './common';

/** Paste bank statement lines and match them against one account. Read only: nothing is posted or changed. */
export function BankReconciliation({accounts}: {accounts: any[]}) {
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState('');
  const [text, setText] = useState('');
  const [result, setResult] = useState<any>(null);

  async function run() {
    const rows = [];
    for (const [i, line] of text.split('\n').entries()) {
      if (!line.trim()) continue;
      const [date, amount, direction = 'in', reference = ''] = line.split(',').map(x => x.trim());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(Number(amount) > 0)) return `Line ${i + 1}: write date (YYYY-MM-DD), amount, in or out, reference`;
      rows.push({date, amount: Number(amount), type: direction.toLowerCase().startsWith('o') ? 'Debit' : 'Credit', reference});
    }
    if (!rows.length) return 'Paste at least one statement line';
    try {
      setResult(await matchBankReconciliation(1, account, rows));
      return null;
    } catch (e) {
      return errText(e);
    }
  }

  return <>
    <button className="btn-reset" style={{height: 34, padding: '0 12px', alignSelf: 'flex-start'}} onClick={() => { setResult(null); setOpen(true); }}>Bank reconciliation</button>
    {open && <FormDialog open wide onOpenChange={o => !o && setOpen(false)} title="Bank reconciliation" description="Compare a bank statement with the transactions of one account." submitLabel="Match" disabled={!account} onSubmit={run}>
      <Field label="Account *"><SmartSelect value={account} onChange={v => { setAccount(v); setResult(null); }}><option value="">Select…</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</SmartSelect></Field>
      <Field label="Statement lines: date, amount, in/out, reference">
        <textarea rows={6} value={text} onChange={e => setText(e.target.value)} placeholder={'2026-12-01, 5000, in, TRX123\n2026-12-02, 1200, out'} style={{width: '100%', border: '1px solid #cbd5e1', borderRadius: 8, padding: 8, fontSize: 12.5, fontFamily: 'monospace'}} />
      </Field>
      {result && <div role="status" style={{fontSize: 12.5}}>
        <b>{result.matched_count} matched, {result.unmatched_count} not matched</b>
        <ul style={{margin: '6px 0 0', paddingLeft: 18, maxHeight: 220, overflow: 'auto'}}>
          {result.matched.map((m: any, i: number) => <li key={`m${i}`}>{m.bank_row.date} · {taka(m.bank_row.amount)} → {m.system_txn.id} ({m.system_txn.category}, {m.system_txn.date})</li>)}
          {result.unmatched.map((u: any, i: number) => <li key={`u${i}`} style={{color: '#b42318'}}>{u.bank_row.date} · {taka(u.bank_row.amount)} — not found</li>)}
        </ul>
      </div>}
    </FormDialog>}
  </>;
}
