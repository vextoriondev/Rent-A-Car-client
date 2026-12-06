"use client";
import React, {useCallback, useEffect, useState} from 'react';
import {RefreshCw, Save, Send, ShieldAlert} from 'lucide-react';
import {Card} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {fetchNotifyOverview, fetchNotifySettings, saveNotifySettings, sendTestEmail, processQueuedNotifications} from '@/lib/notify-api';
import {SmsConfiguration} from './sms-configuration';
import {NotifyTemplates} from './notify-templates';
import {NotifyHistory} from './notify-history';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Toast = (m: string) => void;
const SECTIONS = [['overview', 'Overview'], ['sms', 'SMS'], ['email', 'Email'], ['contacts', 'Recipients & Contacts'], ['events', 'Financial Events'], ['templates', 'Templates'], ['history', 'History']] as const;
const err = (e: unknown) => (e instanceof Error ? e.message : 'Request failed');

export function NotificationCenter({toast}: {toast: Toast}) {
  const [section, setSection] = useState<string>('overview');
  const [settings, setSettings] = useState<any>(null);
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get('section');
    if (s && SECTIONS.some(([id]) => id === s)) setSection(s);
  }, []);
  const load = useCallback(() => { fetchNotifySettings().then(setSettings).catch((e) => toast(err(e))); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(load, [load, section]);

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Notification sections" className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {SECTIONS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={section === id} type="button" onClick={() => { if (id !== section) { setSettings(null); setSection(id); } }}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold ${section === id ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>{label}</button>
        ))}
      </div>
      {section === 'overview' && <Overview toast={toast} />}
      {section === 'sms' && <><SmsConfiguration toast={toast} />{settings && <MaskingCard s={settings} onSaved={setSettings} toast={toast} />}</>}
      {section === 'email' && settings && <EmailCard s={settings} onSaved={setSettings} toast={toast} />}
      {section === 'contacts' && settings && <ContactsCard s={settings} onSaved={setSettings} toast={toast} />}
      {section === 'events' && settings && <EventsCard s={settings} onSaved={setSettings} toast={toast} />}
      {section === 'templates' && <NotifyTemplates toast={toast} />}
      {section === 'history' && <NotifyHistory toast={toast} />}
    </div>
  );
}

function Tile({label, value, hint, tone}: {label: string; value: React.ReactNode; hint?: string; tone?: string}) {
  return <div className="rounded-lg bg-slate-50 p-3"><div className="text-[11px] text-slate-500">{label}</div><div className={`text-lg font-bold ${tone || ''}`}>{value}</div>{hint && <div className="text-[11px] text-slate-500">{hint}</div>}</div>;
}

function Overview({toast}: {toast: Toast}) {
  const [o, setO] = useState<any>(null);
  const load = useCallback(() => { fetchNotifyOverview().then(setO).catch((e) => toast(err(e))); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(load, [load]);
  if (!o) return <Card className="p-6 text-xs text-slate-500">Loading overview…</Card>;
  const conn = o.sms.connection.status;
  const mode = o.mode === 'live' ? 'LIVE to real recipients' : o.mode === 'test' ? (o.sms.testRouting === 'approved' ? 'Test Mode: real SMS to approved numbers only' : 'Test Mode (your test contacts only)') : 'Disabled — nothing is sent';
  return (
    <Card className="p-5 space-y-4">
      <div className={`rounded-lg p-3 text-sm font-bold ${o.mode === 'live' ? 'bg-red-50 text-red-700' : o.mode === 'test' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-700'}`} data-testid="mode-banner">Current sending mode: {mode}</div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile label="SMS provider (Alpha)" value={conn === 'connected' ? 'Connected' : conn === 'failed' ? 'Failed' : 'Not checked'} tone={conn === 'connected' ? 'text-emerald-600' : conn === 'failed' ? 'text-red-600' : ''} />
        <Tile label="Email provider (Resend)" value={o.email.configured ? 'Configured' : 'Not configured'} tone={o.email.configured ? 'text-emerald-600' : 'text-slate-600'} hint={o.email.configured ? '' : 'Server credentials missing'} />
        <Tile label="SMS balance" value={o.sms.balance || '—'} hint="from the last connection check" />
        <Tile label="Test SMS requests" value={`${o.sms.requestsUsed}/${o.sms.maxRequests}`} hint={`${o.sms.remaining} remaining`} />
        <Tile label="Submitted today" value={o.today.submitted} />
        <Tile label="SMS delivered today" value={o.today.deliveredSms} hint="only when a delivery check confirms it" />
        <Tile label="Failed today" value={o.today.failed} tone={o.today.failed ? 'text-red-600' : ''} />
        <Tile label="Delivery unknown today" value={o.today.unknown} />
        <Tile label="Pending now" value={o.pendingAll} />
        <Tile label="Skipped today" value={o.today.skipped} />
        <Tile label="SMS segments today" value={o.estimatedSegments.today} hint="estimated credit use" />
        <Tile label="SMS segments this month" value={o.estimatedSegments.month} hint="estimated credit use" />
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={load}><RefreshCw size={13} className="mr-1" />Refresh</Button>
        {o.pendingAll > 0 && <Button size="sm" onClick={() => processQueuedNotifications().then(() => load()).catch((e) => toast(err(e)))}>Send queued now</Button>}
      </div>
    </Card>
  );
}

interface CardProps { s: any; onSaved: (s: any) => void; toast: Toast }
function useSave(onSaved: (s: any) => void, toast: Toast) {
  const [busy, setBusy] = useState(false);
  return {busy, save: async (body: Record<string, unknown>) => {
    setBusy(true);
    try { onSaved(await saveNotifySettings(body)); toast('✓ Notification settings saved'); } catch (e) { toast(err(e)); } finally { setBusy(false); }
  }};
}
function Field({label, value, onChange, hint, placeholder, type = 'text'}: {label: string; value: string; onChange: (v: string) => void; hint?: string; placeholder?: string; type?: string}) {
  return <label className="block text-xs font-semibold text-slate-600">{label}<Input type={type} className="mt-1" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />{hint && <span className="block mt-1 text-[11px] font-normal text-slate-500">{hint}</span>}</label>;
}
function useDraft<T extends Record<string, any>>(s: any, keys: string[]) {
  const pick = () => Object.fromEntries(keys.map((k) => [k, s[k]])) as T;
  const [d, setD] = useState<T>(pick);
  useEffect(() => { setD(pick()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [s]);
  return [d, (k: string, v: unknown) => setD((p) => ({...p, [k]: v}))] as const;
}

function MaskingCard({s, onSaved, toast}: CardProps) {
  const [d, set] = useDraft<any>(s, ['maskingRequired', 'senderIdApproved', 'contentId', 'liveDailyLimit', 'liveMonthlyLimit']);
  const {busy, save} = useSave(onSaved, toast);
  return (
    <Card className="p-5 space-y-3">
      <h3 className="text-base font-bold">Masking Sender ID and live limits</h3>
      {s.warnings.map((w: string) => <div key={w} className="flex gap-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800"><ShieldAlert size={14} />{w}</div>)}
      <p className="text-[11px] text-slate-500">The requested Sender ID is “TASIN”. Alpha&apos;s API cannot tell this app whether a Sender ID is approved: confirm approval with Alpha before ticking the box.</p>
      <label className="flex gap-2 text-xs"><input type="checkbox" checked={d.maskingRequired} onChange={(e) => set('maskingRequired', e.target.checked)} /> Require Masking SMS (never fall back to non-masking)</label>
      <label className="flex gap-2 text-xs"><input type="checkbox" checked={d.senderIdApproved} onChange={(e) => set('senderIdApproved', e.target.checked)} /> Alpha has approved the saved Sender ID</label>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Field label="Approved content ID (only if Alpha requires it)" value={d.contentId} onChange={(v) => set('contentId', v)} />
        <Field label="Live: SMS per day" type="number" value={String(d.liveDailyLimit)} onChange={(v) => set('liveDailyLimit', Number(v))} />
        <Field label="Live: SMS per month" type="number" value={String(d.liveMonthlyLimit)} onChange={(v) => set('liveMonthlyLimit', Number(v))} />
      </div>
      <Button disabled={busy} onClick={() => save({masking_required: d.maskingRequired, sender_id_approved: d.senderIdApproved, content_id: d.contentId, live_daily_limit: d.liveDailyLimit, live_monthly_limit: d.liveMonthlyLimit})}><Save size={14} className="mr-1" />Save masking and limits</Button>
    </Card>
  );
}

function EmailCard({s, onSaved, toast}: CardProps) {
  const [d, set] = useDraft<any>(s, ['emailEnabled', 'emailSenderName', 'emailReplyTo', 'testEmail']);
  const {busy, save} = useSave(onSaved, toast);
  const p = s.emailProvider;
  return (
    <Card className="p-5 space-y-3">
      <h3 className="text-base font-bold">Email Configuration</h3>
      <div className={`rounded-md p-2 text-xs ${p.configured ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
        {p.configured ? 'Resend is configured on the server. The sender address comes from EMAIL_FROM_ADDRESS.' : 'No email provider credentials are set on the server (RESEND_API_KEY and EMAIL_FROM_ADDRESS). Emails are recorded as skipped; nothing is sent.'}
        {p.lastTestMessage && <div className="mt-1">Last test: {p.lastTestMessage}</div>}
      </div>
      <label className="flex gap-2 text-xs"><input type="checkbox" checked={d.emailEnabled} onChange={(e) => set('emailEnabled', e.target.checked)} /> Email notifications on</label>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Field label="Sender display name" value={d.emailSenderName} onChange={(v) => set('emailSenderName', v)} placeholder="TASIN ENTERPRISE" />
        <Field label="Reply-to address" value={d.emailReplyTo} onChange={(v) => set('emailReplyTo', v)} />
        <Field label="Test recipient email" value={d.testEmail} onChange={(v) => set('testEmail', v)} hint="In Test Mode every email goes here." />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => save({email_enabled: d.emailEnabled, email_sender_name: d.emailSenderName, email_reply_to: d.emailReplyTo, test_email: d.testEmail})}><Save size={14} className="mr-1" />Save email settings</Button>
        <Button variant="outline" disabled={!p.configured} onClick={() => { if (window.confirm(`Send one test email to ${s.testEmail}?`)) sendTestEmail().then(onSaved).catch((e) => toast(err(e))); }}><Send size={14} className="mr-1" />Send test email</Button>
      </div>
    </Card>
  );
}

function ContactsCard({s, onSaved, toast}: CardProps) {
  const keys = ['adminPhone', 'adminEmail', 'driverContact', 'ownerContact', 'clientContact', 'vendorContact'];
  const [d, set] = useDraft<any>(s, keys);
  const {busy, save} = useSave(onSaved, toast);
  return (
    <Card className="p-5 space-y-3">
      <h3 className="text-base font-bold">Recipient and Contact Settings</h3>
      <p className="text-xs text-slate-500">Drivers, owners, clients and garages receive messages on the contact saved on their own record. The numbers below are different things.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Field label="Admin financial alert number" value={d.adminPhone} onChange={(v) => set('adminPhone', v)} placeholder="01XXXXXXXXX" hint="Receives an alert for each financial transaction." />
        <Field label="Admin notification email" value={d.adminEmail} onChange={(v) => set('adminEmail', v)} />
        <Field label="Driver accounts contact" value={d.driverContact} onChange={(v) => set('driverContact', v)} hint="Printed inside driver messages (“Help:”)." />
        <Field label="Owner accounts contact" value={d.ownerContact} onChange={(v) => set('ownerContact', v)} />
        <Field label="Client billing contact" value={d.clientContact} onChange={(v) => set('clientContact', v)} />
        <Field label="Garage / vendor accounts contact" value={d.vendorContact} onChange={(v) => set('vendorContact', v)} />
      </div>
      <p className="text-[11px] text-slate-500">If the Admin number is the same as a party&apos;s number, both messages are sent: one is the party&apos;s receipt and one is the Admin alert (2 SMS).</p>
      <Button disabled={busy} onClick={() => save({admin_phone: d.adminPhone, admin_email: d.adminEmail, driver_contact: d.driverContact, owner_contact: d.ownerContact, client_contact: d.clientContact, vendor_contact: d.vendorContact})}><Save size={14} className="mr-1" />Save contacts</Button>
    </Card>
  );
}

const ROLE_ROWS: [string, string][] = [['driver', 'Driver'], ['owner', 'Owner'], ['client', 'Client'], ['vendor', 'Garage / vendor'], ['admin', 'Admin']];
const CATEGORY_ROWS: [string, string, string][] = [
  ['fuel', 'Fuel and gas transactions', 'Petrol, diesel, gas and CNG payments.'],
  ['custom', 'Custom transactions', 'Custom debit and credit entries.'],
  ['reversal', 'Reversals', 'A correction message when a payment is reversed.'],
  ['noncash', 'Non-cash postings', 'Rent accrual, invoice raised, garage bill, payable adjustments, internal transfers. These say that no money moved. Off by default.'],
];

function EventsCard({s, onSaved, toast}: CardProps) {
  const [channels, setChannels] = useState<any>(s.channels);
  const [cats, setCats] = useState<any>(s.categories);
  useEffect(() => { setChannels(s.channels); setCats(s.categories); }, [s]);
  const {busy, save} = useSave(onSaved, toast);
  return (
    <Card className="p-5 space-y-4">
      <h3 className="text-base font-bold">Financial Event Controls</h3>
      <table className="w-full max-w-lg text-xs">
        <thead><tr className="border-b text-slate-500"><th className="py-1 text-left">Recipient</th><th>SMS</th><th>Email</th></tr></thead>
        <tbody>{ROLE_ROWS.map(([id, label]) => (
          <tr key={id} className="border-b"><td className="py-2">{label} notifications</td>
            {['sms', 'email'].map((c) => <td key={c} className="text-center"><input type="checkbox" aria-label={`${label} ${c}`} checked={channels[id][c]} onChange={(e) => setChannels({...channels, [id]: {...channels[id], [c]: e.target.checked}})} /></td>)}
          </tr>))}</tbody>
      </table>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {CATEGORY_ROWS.map(([id, label, hint]) => (
          <label key={id} className="flex gap-2 rounded-lg border border-slate-200 p-3 text-xs">
            <input type="checkbox" aria-label={label} checked={cats[id]} onChange={(e) => setCats({...cats, [id]: e.target.checked})} />
            <span><b>{label}</b><br /><span className="text-slate-500">{hint}</span></span>
          </label>))}
      </div>
      <p className="text-[11px] text-slate-500">Booking and driver-assignment messages have been removed: only financial transactions send notifications.</p>
      <Button disabled={busy} onClick={() => save({channels, categories: cats})}><Save size={14} className="mr-1" />Save event controls</Button>
    </Card>
  );
}
