"use client";
import {SmartSelect} from '@/components/shared/smart-select';
import {useCallback, useEffect, useRef, useState} from 'react';
import {FileSpreadsheet, Printer, Receipt} from 'lucide-react';
import {Card} from '@/components/ui/card';
import {printDoc} from '@/lib/print-doc';
import {downloadXlsx} from '@/lib/xlsx';
import {fetchOwnerReceipt, fetchOwnerStatement} from '@/lib/finance-api';
import {Input, Stat, errText, taka, thisMonth} from './common';

const num = (v: string | number) => Number(v).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});

/** Owner statement from the party ledger: opening balance, monthly rent, payments, reversals, running balance, per-vehicle breakdown. */
export function OwnerStatement({ownerId, ownerName, refreshKey = 0}: {ownerId: string; ownerName: string; refreshKey?: number}) {
  const [mode, setMode] = useState<'all' | 'month' | 'range'>('all');
  const [month, setMonth] = useState(thisMonth());
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [s, setS] = useState<any>(null);
  const [err, setErr] = useState('');
  const latest = useRef(0);

  const load = useCallback(() => {
    const t = ++latest.current;
    setErr('');
    fetchOwnerStatement(ownerId, {month: mode === 'month' ? month : undefined, date_from: mode === 'range' ? from : undefined, date_to: mode === 'range' ? to : undefined, vehicle_id: vehicle || undefined})
      .then(x => { if (t === latest.current) setS(x); }).catch(e => { if (t === latest.current) setErr(errText(e)); });
  }, [ownerId, mode, month, from, to, vehicle]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const scope = mode === 'month' ? month : mode === 'range' ? `${from || 'start'} to ${to || 'today'}` : 'All dates';
  const head = ['Date', 'Type', 'Vehicle', 'Month', 'Description', 'Method', 'Financial account', 'Reference', 'Charged', 'Paid', 'Balance'];
  const row = (l: any) => [l.date, l.label + (l.reversed ? ' (reversed)' : ''), l.vehicle || '', l.period || '', l.description || '', l.method || '', l.account || '', l.reference || '', l.charged, l.paid, l.balance];

  function excel() {
    if (!s) return;
    const n = (v: string) => Number(v);
    downloadXlsx([
      ['Owner statement', ownerName], ['Period', scope], ['Opening balance', n(s.openingBalance)], [],
      head,
      ...s.lines.map((l: any) => { const r = row(l); return [...r.slice(0, 8), n(l.charged), n(l.paid), n(l.balance)]; }),
      [], ['Total charged', n(s.totalCharged)], ['Total paid', n(s.totalPaid)], ['Closing balance', n(s.closingBalance)], ['Remaining payable', n(s.remainingPayable)], [],
      ['Vehicle', 'Monthly rent', 'Charged', 'Paid', 'Net'], ...s.vehicles.map((v: any) => [v.vehicle, n(v.monthlyRent), n(v.charged), n(v.paid), n(v.net)]),
    ], `owner-statement-${ownerName}-${scope.replace(/\s+/g, '_')}.xlsx`, 'Statement');
  }

  function print() {
    if (!s) return;
    const ok = printDoc({
      title: `Owner Statement – ${ownerName}`, subtitle: scope, meta: [['Owner', `${s.owner.ownerId} ${s.owner.name}`], ['Opening balance', taka(s.openingBalance)]],
      columns: head.map((h, i) => ({label: h, align: i >= 8 ? 'right' as const : 'left' as const})),
      rows: s.lines.map((l: any) => { const r = row(l); return [...r.slice(0, 8), num(l.charged), num(l.paid), num(l.balance)]; }),
      totals: [['Total charged', taka(s.totalCharged)], ['Total paid', taka(s.totalPaid)], ['Closing balance', taka(s.closingBalance)], ['Remaining payable', taka(s.remainingPayable)]],
      sections: [{heading: 'Vehicle-wise breakdown', columns: [{label: 'Vehicle'}, {label: 'Monthly rent', align: 'right'}, {label: 'Charged', align: 'right'}, {label: 'Paid', align: 'right'}, {label: 'Net', align: 'right'}],
        rows: s.vehicles.map((v: any) => [v.vehicle, num(v.monthlyRent), num(v.charged), num(v.paid), num(v.net)])}],
    });
    if (!ok) setErr('Allow pop-ups to print the statement');
  }

  async function receipt(entryId: number) {
    try {
      const r: any = await fetchOwnerReceipt(ownerId, entryId);
      printDoc({
        title: `Payment Receipt ${r.receiptNo}`, subtitle: r.reversed ? 'This payment has been reversed' : undefined,
        meta: [['Date', r.date], ['Owner', `${r.ownerId} ${r.owner}`], ['Method', r.method || '—'], ['Account', r.account || '—'], ['Reference', r.reference || '—']],
        columns: [{label: 'Description'}, {label: 'Amount (৳)', align: 'right'}],
        rows: [[r.note || 'Payment to owner', num(r.amount)]],
        totals: [['Amount paid', taka(r.amount)], ['Payable after this payment', taka(r.payableAfterPayment)]],
      });
    } catch (e) { setErr(errText(e)); }
  }

  const sel: React.CSSProperties = {height: 34, border: '1px solid #cbd5e1', borderRadius: 8, padding: '0 8px', fontSize: 12.5, background: '#fff'};
  return (
    <Card style={{padding: 16, borderRadius: 12, background: '#fff', border: '1px solid #e2e8f0'}}>
      <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end', marginBottom: 10}}>
        <h3 style={{margin: 0, fontSize: 14, fontWeight: 800, flex: 1}}>Owner statement</h3>
        <select aria-label="Period type" value={mode} onChange={e => setMode(e.target.value as any)} style={sel}><option value="all">All dates</option><option value="month">Month</option><option value="range">Custom dates</option></select>
        {mode === 'month' && <Input type="month" value={month} onChange={e => setMonth(e.target.value)} />}
        {mode === 'range' && <><Input type="date" value={from} onChange={e => setFrom(e.target.value)} /><Input type="date" value={to} onChange={e => setTo(e.target.value)} /></>}
        {s && s.vehicles.filter((v: any) => v.vehicleId).length > 1 && <SmartSelect aria-label="Vehicle" value={vehicle} onChange={v => setVehicle(v)} style={sel}><option value="">All vehicles (consolidated)</option>{s.vehicles.filter((v: any) => v.vehicleId).map((v: any) => <option key={v.vehicle} value={v.vehicleId ?? ''}>{v.vehicle}</option>)}</SmartSelect>}
        <button className="btn-reset" onClick={excel} disabled={!s}><FileSpreadsheet size={14} /> Excel</button>
        <button className="btn-reset" onClick={print} disabled={!s}><Printer size={14} /> PDF / Print A4</button>
      </div>
      {err && <div role="alert" style={{color: '#b42318', fontSize: 12.5}}>{err}</div>}
      {!s && !err && <div style={{color: '#64748b', fontSize: 12.5}}>Loading statement…</div>}
      {s && (<>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 8}}>
          <Stat label="Opening balance" value={taka(s.openingBalance)} /><Stat label="Charged (rent + dues)" value={taka(s.totalCharged)} />
          <Stat label="Paid" value={taka(s.totalPaid)} /><Stat label="Closing balance" value={taka(s.closingBalance)} tone={Number(s.closingBalance) > 0 ? 'warn' : 'good'} />
          <Stat label="Remaining payable" value={taka(s.remainingPayable)} tone={Number(s.remainingPayable) > 0 ? 'warn' : 'good'} />
        </div>
        <h4 style={{fontSize: 13, margin: '14px 0 6px'}}>Vehicle-wise rent and payments</h4>
        <div style={{overflowX: 'auto'}}><table style={{width: '100%', fontSize: 12, borderCollapse: 'collapse'}}>
          <thead><tr style={{background: '#f8fafc', textAlign: 'left'}}>{['Vehicle', 'Monthly rent', 'Charged', 'Paid', 'Net'].map(h => <th key={h} style={{padding: '6px 8px'}}>{h}</th>)}</tr></thead>
          <tbody>{s.vehicles.map((v: any) => <tr key={v.vehicle} style={{borderTop: '1px solid #f1f5f9'}}><td style={{padding: '6px 8px'}}>{v.vehicle}</td><td className="nums" style={{padding: '6px 8px'}}>{taka(v.monthlyRent)}</td><td className="nums" style={{padding: '6px 8px'}}>{taka(v.charged)}</td><td className="nums" style={{padding: '6px 8px'}}>{taka(v.paid)}</td><td className="nums" style={{padding: '6px 8px'}}>{taka(v.net)}</td></tr>)}</tbody>
        </table></div>
        <h4 style={{fontSize: 13, margin: '14px 0 6px'}}>Transactions</h4>
        <div style={{overflowX: 'auto'}}><table style={{width: '100%', fontSize: 12, borderCollapse: 'collapse'}}>
          <thead><tr style={{background: '#f8fafc', textAlign: 'left'}}>{[...head, ''].map(h => <th key={h} style={{padding: '6px 8px', whiteSpace: 'nowrap'}}>{h}</th>)}</tr></thead>
          <tbody>
            {s.lines.length === 0 && <tr><td colSpan={12} style={{padding: 12, textAlign: 'center', color: '#64748b'}}>No transactions in this period.</td></tr>}
            {s.lines.map((l: any) => <tr key={l.id} style={{borderTop: '1px solid #f1f5f9', opacity: l.reversed ? 0.6 : 1}}>
              {row(l).map((c: any, i: number) => <td key={i} className={i >= 8 ? 'nums' : ''} style={{padding: '6px 8px', whiteSpace: i >= 8 ? 'nowrap' : undefined, textDecoration: l.reversed && i === 9 ? 'line-through' : undefined}}>{i >= 8 ? num(c) : c}</td>)}
              <td style={{padding: '6px 8px'}}>{l.receipt && <button className="btn-reset" style={{height: 26, fontSize: 11}} onClick={() => receipt(l.id)}><Receipt size={12} /> Receipt</button>}</td>
            </tr>)}
          </tbody>
        </table></div>
      </>)}
    </Card>
  );
}
