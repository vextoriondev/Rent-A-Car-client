"use client";
import React, {useEffect, useState} from 'react';
import Link from 'next/link';
import {Bell, CheckCircle2, X} from 'lucide-react';
import {FINANCIAL_EVENT, ROLE_TEXT, STATUS_TEXT, fetchNotifyRecipientPreview, fetchPaymentNotifyStatus} from '@/lib/notify-api';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Inside a payment form, before submitting: who will be told, on which channel, and why not. No numbers are shown. */
export function NotifyPreview({role, id}: {role: 'driver' | 'owner' | 'client' | 'vendor'; id: string | number | undefined | null}) {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    setData(null);
    if (!id) return;
    let live = true;
    fetchNotifyRecipientPreview(role, id).then((d: any) => live && setData(d)).catch(() => {});
    return () => { live = false; };
  }, [role, id]);
  if (!data) return null;
  return (
    <div data-testid="notify-preview" style={{border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px', fontSize: 12, background: '#f8fafc'}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600}}>
        <Bell size={13} /> Notifications for {data.name}
        {data.mode === 'test' && <span style={{color: '#92400e'}}>{data.testRouting === 'approved' ? '(Test Mode: real SMS, approved numbers only)' : '(Test Mode: sent to your test contacts only)'}</span>}
        {data.mode === 'disabled' && <span style={{color: '#64748b'}}>(switched off)</span>}
      </div>
      <ul style={{margin: '4px 0 0', padding: 0, listStyle: 'none'}}>
        {data.rows.map((r: any) => (
          <li key={r.audience + r.channel}>
            <b>{r.audience === 'admin' ? 'Admin' : ROLE_TEXT[role]} {r.channel === 'sms' ? 'SMS' : 'Email'}:</b>{' '}
            {r.willSend ? <span style={{color: '#067647'}}>ready to send</span> : <span style={{color: '#64748b'}}>{r.reason || "Not sent"}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** After any request that recorded money: the transaction is shown as recorded, and message status separately. */
export function PaymentNotifyStatus() {
  const [ids, setIds] = useState('');
  const [events, setEvents] = useState<any[]>([]);
  useEffect(() => {
    const on = (e: Event) => { setEvents([]); setIds((e as CustomEvent<string>).detail); };
    window.addEventListener(FINANCIAL_EVENT, on);
    return () => window.removeEventListener(FINANCIAL_EVENT, on);
  }, []);
  useEffect(() => {
    if (!ids || ids === 'unavailable') return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const delays = [2500, 6000, 10000, 15000];
    const load = async () => {
      try {
        const data = await fetchPaymentNotifyStatus(ids);
        if (!live || !Array.isArray(data)) return;
        setEvents(data);
        const pending = data.some(ev => ev.notifications.some((n: {status: string}) => ['pending', 'processing'].includes(n.status)));
        if (pending && delays.length) timer = setTimeout(load, delays.shift());
      } catch { /* Payment is already recorded. History remains available. */ }
    };
    timer = setTimeout(load, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [ids]);
  if (!ids || (events.length === 0 && ids !== 'unavailable')) return null;
  return (
    <div role="status" data-testid="payment-notify-status"
      style={{position: 'fixed', right: 12, bottom: 12, zIndex: 80, width: 'min(380px, calc(100vw - 24px))', maxHeight: '60vh', overflowY: 'auto', background: '#fff', border: '1px solid #cbd5e1', borderRadius: 10, boxShadow: '0 10px 30px rgba(15,23,42,.18)', padding: 12, fontSize: 12}}>
      <div style={{display: 'flex', justifyContent: 'space-between', gap: 8}}>
        <span style={{display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#067647'}}><CheckCircle2 size={15} /> Transaction recorded</span>
        <button type="button" aria-label="Close notification status" onClick={() => { setIds(''); setEvents([]); }}><X size={15} /></button>
      </div>
      {ids === 'unavailable' && <p role="alert" className="mt-2 text-amber-800">
        Some notifications could not be queued. Contact an administrator. Please do not submit the transaction again.
      </p>}
      {events.map((ev) => (
        <div key={ev.eventId} style={{marginTop: 8, borderTop: '1px solid #e2e8f0', paddingTop: 6}}>
          <div style={{fontWeight: 600}}>{ev.title} · ৳ {ev.amount}</div>
          <div style={{color: '#475569'}}>Reference: <b data-testid="notify-ref">{ev.reference}</b></div>
          <ul style={{margin: '4px 0 0', padding: 0, listStyle: 'none'}}>
            {ev.notifications.map((n: any) => (
              <li key={n.audience + n.channel} style={{marginTop: 3}}>
                <b>{ROLE_TEXT[n.role] || n.role} {n.channel === 'sms' ? 'SMS' : 'Email'}:</b>{' '}
                <span className={`rounded px-1.5 py-0.5 ${STATUS_TEXT[n.status]?.cls || ''}`}>{STATUS_TEXT[n.status]?.label || n.status}</span>
                {n.reason && <span style={{color: '#64748b'}}> — {n.reason}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {events[0]?.canViewHistory && <Link href="/settings?tab=notifications&section=history" style={{display: 'inline-block', marginTop: 8, color: '#1d4ed8', fontWeight: 600}}>View notification history</Link>}
    </div>
  );
}
