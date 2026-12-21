"use client";
import React, {useCallback, useEffect, useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {Card} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {checkNotification, fetchNotifyHistory, retryNotification, ROLE_TEXT, STATUS_TEXT} from '@/lib/notify-api';

/* eslint-disable @typescript-eslint/no-explicit-any */
const sel = 'h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs';
const EMPTY = {date_from: '', date_to: '', module: '', type: '', reference: '', role: '', recipient: '', channel: '', status: '', mode: ''};
const opts = (list: [string, string][]) => [<option key="" value="">All</option>, ...list.map(([v, l]) => <option key={v} value={v}>{l}</option>)];

export function NotifyHistory({toast}: {toast: (m: string) => void}) {
  const [f, setF] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try { setData(await fetchNotifyHistory({...f, page, page_size: 25})); }
    catch (e) { toast(e instanceof Error ? e.message : 'Could not load history'); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, page]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const set = (k: keyof typeof EMPTY, v: string) => { setPage(1); setF((p) => ({...p, [k]: v})); };
  const act = (fn: () => Promise<any>) => fn().then(() => load()).catch((e) => toast(e.message));
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const Select = ({k, label, list}: {k: keyof typeof EMPTY; label: string; list: [string, string][]}) => (
    <label className="text-[11px] text-slate-600">{label}<select aria-label={label} className={sel} value={f[k]} onChange={(e) => set(k, e.target.value)}>{opts(list)}</select></label>
  );
  const text = (k: keyof typeof EMPTY, label: string, type = 'text') => (
    <label className="text-[11px] text-slate-600">{label}<input aria-label={label} type={type} className={sel} value={f[k]} onChange={(e) => set(k, e.target.value)} /></label>
  );

  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold">Notification History</h3>
        <Button variant="outline" size="sm" onClick={() => load()}><RefreshCw size={13} className={`mr-1 ${loading ? 'animate-spin' : ''}`} />Reload</Button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {text('date_from', 'From', 'date')}{text('date_to', 'To', 'date')}
        <Select k="module" label="Module" list={[['drivers', 'Drivers'], ['owners', 'Owners'], ['clients', 'Clients'], ['maintenance', 'Garage'], ['expenses', 'Expenses'], ['accounts', 'Accounts'], ['billing', 'Billing']]} />
        <Select k="type" label="Transaction type" list={(data?.kinds || []).map((k: string) => [k, k.replace(/_/g, ' ')])} />
        {text('reference', 'Reference')}
        <Select k="role" label="Recipient role" list={Object.entries(ROLE_TEXT)} />
        {text('recipient', 'Recipient')}
        <Select k="channel" label="Channel" list={[['sms', 'SMS'], ['email', 'Email']]} />
        <Select k="status" label="Status" list={Object.entries(STATUS_TEXT).map(([v, s]) => [v, s.label])} />
        <Select k="mode" label="Mode" list={[['test', 'Test'], ['live', 'Live']]} />
      </div>
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span data-testid="history-total">{data ? `${data.total} record(s)` : 'Loading…'}</span>
        <button type="button" className="underline" onClick={() => { setF(EMPTY); setPage(1); }}>Clear filters</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-xs" data-testid="notify-history">
          <thead><tr className="border-b text-slate-500"><th className="py-2 pr-2">ID</th><th>Created</th><th>Reference</th><th>Transaction</th><th>Recipient</th><th>Channel</th><th>Mode</th><th>Status</th><th /></tr></thead>
          <tbody>
            {data && data.rows.length === 0 && <tr><td colSpan={9} className="py-6 text-center text-slate-400">No notifications match.</td></tr>}
            {data?.rows.map((r: any) => (
              <React.Fragment key={r.id}>
                <tr className="border-b align-top">
                  <td className="py-2 pr-2">#{r.id}</td>
                  <td className="pr-2 whitespace-nowrap">{new Date(r.createdAt).toLocaleString()}</td>
                  <td className="pr-2">{r.reference}{r.originalReference && <div className="text-[11px] text-slate-500">reverses {r.originalReference}</div>}</td>
                  <td className="pr-2">{r.title}<div className="text-slate-500">৳ {r.amount} · {r.module}</div></td>
                  <td className="pr-2">{ROLE_TEXT[r.role] || r.role}{r.audience === 'party' && <div className="text-slate-500">{r.recipientName}</div>}</td>
                  <td className="pr-2 uppercase">{r.channel}</td>
                  <td className="pr-2"><span className={`rounded px-1.5 py-0.5 ${r.mode === 'live' ? 'bg-red-100 text-red-700' : 'bg-slate-100'}`}>{r.mode ? r.mode.toUpperCase() : '—'}</span></td>
                  <td className="pr-2 max-w-[15rem]"><span className={`inline-block rounded px-2 py-0.5 ${STATUS_TEXT[r.status]?.cls}`}>{STATUS_TEXT[r.status]?.label}</span>{r.reason && <div className="mt-1 text-[11px] text-slate-600 break-words">{r.reason}</div>}</td>
                  <td className="whitespace-nowrap">
                    <Button variant="outline" size="sm" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>Details</Button>{' '}
                    {r.canCheckDelivery && <Button variant="outline" size="sm" onClick={() => act(() => checkNotification(r.id))}>Check delivery</Button>}{' '}
                    {r.retryable && <Button size="sm" onClick={() => { if (window.confirm('The provider refused this message. Send it again?')) act(() => retryNotification(r.id)); }}>Retry</Button>}
                  </td>
                </tr>
                {open === r.id && (
                  <tr className="border-b bg-slate-50"><td colSpan={9} className="p-3">
                    <dl className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
                      <div><dt className="text-slate-500">Intended contact</dt><dd>{r.intended || '—'}</dd></div>
                      <div><dt className="text-slate-500">Sent to</dt><dd>{r.destination || 'not sent'}</dd></div>
                      <div><dt className="text-slate-500">Template</dt><dd>{r.templateKey} · {r.templateVersion ? `v${r.templateVersion}` : 'built-in'}</dd></div>
                      <div><dt className="text-slate-500">Provider request ID</dt><dd>{r.providerId || '—'}</dd></div>
                      <div><dt className="text-slate-500">Provider response</dt><dd>{[r.provider, r.providerCode].filter(Boolean).join(' · ') || '—'}</dd></div>
                      {r.retryAt && <div><dt className="text-slate-500">Next attempt</dt><dd>{new Date(r.retryAt).toLocaleString()}</dd></div>}
                      <div><dt className="text-slate-500">Attempts / segments</dt><dd>{r.attempts}{r.segments ? ` / ${r.segments}` : ''}</dd></div>
                      <div><dt className="text-slate-500">Accepted / delivered</dt><dd>{r.submittedAt ? new Date(r.submittedAt).toLocaleString() : '—'} / {r.deliveredAt ? new Date(r.deliveredAt).toLocaleString() : 'not confirmed'}</dd></div>
                      <div><dt className="text-slate-500">Recorded by</dt><dd>{r.initiatedBy || '—'}</dd></div>
                      {r.subject && <div className="md:col-span-2"><dt className="text-slate-500">Email subject</dt><dd>{r.subject}</dd></div>}
                      <div className="md:col-span-3"><dt className="text-slate-500">Message</dt><dd className="whitespace-pre-wrap break-words">{r.message}</dd></div>
                    </dl>
                  </td></tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-end gap-2 text-xs">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>Page {page} of {pages}</span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
      </div>
    </Card>
  );
}
