"use client";
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { fetchSmsHistory, refreshSmsStatus } from '@/lib/api';
import { EVENT_LABEL, STATUS_LABEL, type SmsRow } from './sms-types';

const sel = 'h-9 rounded-md border border-slate-200 bg-white px-2 text-xs';

export function SmsHistory({ orgId, reloadKey, toast }: { orgId: number; reloadKey: number; toast: (m: string) => void }) {
  const [rows, setRows] = useState<SmsRow[]>([]);
  const [recipientType, setRecipientType] = useState('');
  const [event, setEvent] = useState('');
  const [status, setStatus] = useState('');
  const [booking, setBooking] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await fetchSmsHistory(orgId, { recipient_type: recipientType, event, status, booking, date_from: from, date_to: to, q }));
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not load SMS history'); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, recipientType, event, status, booking, from, to, q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load, reloadKey]);

  const clear = () => { setRecipientType(''); setEvent(''); setStatus(''); setBooking(''); setFrom(''); setTo(''); setQ(''); };

  return (
    <Card className="p-6 border-slate-200/80 shadow-sm rounded-xl">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-base font-bold text-slate-900">SMS History</h3>
        <Button variant="outline" size="sm" onClick={() => load()}><RefreshCw size={13} className={`mr-1 ${loading ? 'animate-spin' : ''}`} />Reload</Button>
      </div>

      <div className="flex flex-wrap items-end gap-2 mb-4 text-xs" data-testid="sms-filters">
        <label className="flex flex-col gap-1">Recipient
          <select className={sel} value={recipientType} onChange={(e) => setRecipientType(e.target.value)} aria-label="Recipient type">
            <option value="">All</option><option value="client">Client</option><option value="driver">Driver</option><option value="test">Test</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">Notification type
          <select className={sel} value={event} onChange={(e) => setEvent(e.target.value)} aria-label="Notification type">
            <option value="">All</option><option value="client_booking">Client Booking Confirmation</option><option value="driver_assignment">Driver Duty Assignment</option><option value="test">Test SMS</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">Status
          <select className={sel} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">All</option><option value="delivered">Delivered</option><option value="submitted">Submitted (carrier)</option><option value="unknown">Submitted, delivery unknown</option><option value="failed">Failed</option><option value="skipped">Skipped</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">Booking / duty
          <input className={`${sel} w-28`} value={booking} onChange={(e) => setBooking(e.target.value)} placeholder="DTY-001" aria-label="Booking reference" />
        </label>
        <label className="flex flex-col gap-1">From
          <input type="date" className={sel} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Date from" />
        </label>
        <label className="flex flex-col gap-1">To
          <input type="date" className={sel} value={to} onChange={(e) => setTo(e.target.value)} aria-label="Date to" />
        </label>
        <label className="flex flex-col gap-1 grow min-w-[10rem]">Search
          <span className="relative"><Search size={13} className="absolute left-2 top-2.5 text-slate-400" />
            <input className={`${sel} w-full pl-7`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="name, number, text, request ID" aria-label="Search SMS history" />
          </span>
        </label>
        <Button variant="outline" size="sm" onClick={clear}>Clear</Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs" data-testid="sms-history">
          <thead><tr className="text-slate-500 border-b">
            <th className="py-2 pr-3">ID</th><th className="pr-3">Date / time</th><th className="pr-3">Type</th><th className="pr-3">Booking / duty</th>
            <th className="pr-3">Recipient</th><th className="pr-3">Intended number</th><th className="pr-3">Sent to</th><th className="pr-3">Mode</th>
            <th className="pr-3">Message</th><th className="pr-3">Alpha request ID</th><th className="pr-3">Status</th><th className="pr-3">Failure / skip reason</th><th />
          </tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={13} className="py-6 text-center text-slate-400">{loading ? 'Loading…' : 'No SMS records match.'}</td></tr>}
            {rows.map((r) => {
              const s = STATUS_LABEL[r.status];
              return (
                <tr key={r.id} className="border-b align-top">
                  <td className="py-2 pr-3">#{r.id}</td>
                  <td className="pr-3 whitespace-nowrap">{new Date(r.createdAt).toLocaleString()}</td>
                  <td className="pr-3">{EVENT_LABEL[r.event] || r.event}</td>
                  <td className="pr-3">{r.dutyId || '—'}</td>
                  <td className="pr-3"><span className="capitalize">{r.recipientType || '—'}</span>{r.recipientName && <div className="text-slate-500">{r.recipientName}</div>}</td>
                  <td className="pr-3 whitespace-nowrap">{r.intendedNumber || '—'}</td>
                  <td className="pr-3 whitespace-nowrap">{r.recipient || <span className="text-slate-400">not sent</span>}</td>
                  <td className="pr-3"><span className={`rounded px-1.5 py-0.5 ${r.mode === 'live' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'}`}>{r.mode ? r.mode.toUpperCase() : '—'}</span></td>
                  <td className="pr-3 min-w-[18rem] max-w-md break-words">{r.message}</td>
                  <td className="pr-3">{r.requestId || '—'}</td>
                  <td className="pr-3"><span className={`inline-block rounded px-2 py-0.5 ${s.cls}`}>{s.label}</span>{r.deliveryRaw && <div className="text-[11px] text-slate-500">Provider: {r.deliveryRaw}</div>}</td>
                  <td className="pr-3 text-red-600 max-w-[14rem] break-words">{r.error || ''}</td>
                  <td>{r.requestId && (
                    <Button variant="outline" size="sm" disabled={busy === r.id} onClick={async () => {
                      setBusy(r.id);
                      try { const u = await refreshSmsStatus(orgId, r.id); setRows((p) => p.map((x) => (x.id === r.id ? u : x))); }
                      catch (e) { toast(e instanceof Error ? e.message : 'Could not check delivery'); } finally { setBusy(0); }
                    }}>Check delivery</Button>
                  )}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
