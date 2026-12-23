"use client";
import React, { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Send, Save, PlugZap, ShieldAlert } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiRequest, fetchSmsConfig, saveSmsConfig, checkSmsConnection, sendTestSms } from '@/lib/api';
import type { SmsConfig } from './sms-types';

const MODES: { id: SmsConfig['mode']; title: string; text: string }[] = [
  { id: 'disabled', title: 'Disabled', text: 'No SMS or email is sent. History records why each message was not sent.' },
  { id: 'test', title: 'Test Mode', text: 'Controlled testing. SMS go only to the test number or to numbers you approve below, and email only to the test address. SMS are limited to the request cap.' },
  { id: 'live', title: 'Live Recipient Mode', text: 'Drivers, owners, clients and garages receive their own messages on their registered contacts. An administrator must enable and confirm live delivery.' },
];

type Totals = { sent: number; delivered: number; segments: number; cost: string; estimated: number };
type Usage = {
  balance: string | null; balanceSource: 'verified' | 'cached' | 'estimated' | 'unavailable';
  verifiedAt: string | null; rate: string | null; masking: 'masking' | 'non-masking' | 'pending';
  today: Totals; month: Totals; total: Totals;
};

const bdt = (amount: string | null) => amount == null ? '—' :
  '৳' + Number(amount).toLocaleString('en-BD', {minimumFractionDigits: 2, maximumFractionDigits: 4});

function SmsUsagePanel({orgId, cfg}: {orgId: number; cfg: SmsConfig}) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true, loading = false;
    async function update(refresh: boolean) {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const data: Usage = await apiRequest(`/orgs/${orgId}/tasin-settings/sms/usage?refresh=${refresh}`);
        if (active) { setUsage(data); setFailed(false); }
      } catch {
        if (active) setFailed(true);
      } finally { loading = false; }
    }
    const opened = () => void update(true);
    opened();
    const timer = window.setInterval(() => void update(false), 30000);
    document.addEventListener('visibilitychange', opened);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', opened);
    };
  }, [orgId, cfg]);

  const conn = cfg.connection;
  const timestamp = usage?.verifiedAt && new Date(usage.verifiedAt).toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
  const balanceLabel = {verified: 'Verified by Alpha', cached: 'Last verified', estimated: 'Estimated from', unavailable: 'Unavailable'};
  const modeLabel = {masking: 'Masking', 'non-masking': 'Non-Masking', pending: 'Masking approval required'};

  return <section aria-label="SMS usage" className="space-y-3 border-t border-slate-100 pt-4 text-xs">
    {failed && <p role="alert" className="text-amber-800">SMS statistics could not be refreshed.{usage && ' Showing the last available figures.'}</p>}
    {!usage && !failed && <p role="status" className="text-slate-500">Checking balance and SMS usage…</p>}
    {usage && <div className="grid gap-3 xl:grid-cols-[minmax(15rem,1fr)_2.5fr]">
      <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
        <p className="font-medium text-slate-600">Available SMS balance (BDT)</p>
        <div className="mt-1 text-2xl font-bold tabular-nums text-blue-800">{bdt(usage.balance)}</div>
        <p className={usage.balanceSource === 'estimated' ? 'text-amber-800' : 'text-slate-500'}>
          {balanceLabel[usage.balanceSource]}{timestamp && ` · ${timestamp}`}
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-1 border-t border-blue-100 pt-3">
          <span className="font-semibold text-slate-700">{modeLabel[usage.masking]}</span>
          {usage.rate && <span className="font-semibold text-blue-800">{bdt(usage.rate)} / segment</span>}
        </div>
      </div>
      <div className="min-w-0 rounded-xl border border-slate-200">
        <div className="hidden grid-cols-5 rounded-t-xl bg-slate-50 px-3 py-2.5 text-right font-semibold text-slate-600 sm:grid">
          <span className="text-left">Period</span><span>SMS sent</span><span>Delivered</span><span>Segments</span><span>Cost (BDT)</span>
        </div>
        {([['Today', usage.today], ['This month', usage.month], ['Total', usage.total]] as const).map(([label, row]) =>
          <div key={label} className="grid grid-cols-2 gap-y-2 border-t border-slate-100 px-3 py-2.5 font-semibold tabular-nums text-slate-800 sm:grid-cols-5 sm:text-right">
            <div className="col-span-2 text-left sm:col-span-1">{label}</div>
            <div className="text-blue-700"><span className="font-normal text-slate-500 sm:hidden">Sent </span>{row.sent}</div>
            <div className="text-emerald-700"><span className="font-normal text-slate-500 sm:hidden">Delivered </span>{row.delivered}</div>
            <div><span className="font-normal text-slate-500 sm:hidden">Segments </span>{row.segments}</div>
            <div><span className="font-normal text-slate-500 sm:hidden">Cost </span>{row.estimated > 0 && '≈ '}{bdt(row.cost)}</div>
          </div>)}
      </div>
    </div>}
    <p className="text-[11px] leading-4 text-slate-500">Sent counts messages accepted by Alpha. Delivered requires confirmation. Costs marked ≈ include estimates based on billable segments. Dates use Dhaka time.</p>
    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
      <span>
        <span className={conn.status === 'connected' ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-700'}>
          {conn.status === 'connected' ? 'Last check connected' : conn.status === 'failed' ? 'Connection check failed' : 'Connection not checked'}
        </span>{conn.message && ` · ${conn.message}`}
      </span>
      <span>Test requests used <b>{cfg.requestsUsed}/{cfg.maxRequests}</b> · Remaining <b>{cfg.remaining}</b></span>
    </div>
  </section>;
}

export function SmsConfiguration({ orgId = 1, toast }: { orgId?: number; toast: (m: string) => void }) {
  const [cfg, setCfg] = useState<SmsConfig | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [senderId, setSenderId] = useState('');
  const [recipient, setRecipient] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<SmsConfig['mode']>('disabled');
  const [confirmLive, setConfirmLive] = useState('');
  const [routing, setRouting] = useState<SmsConfig['testRouting']>('redirect');
  const [approved, setApproved] = useState('');
  const [busy, setBusy] = useState('');

  const apply = (c: SmsConfig) => {
    setCfg(c); setSenderId(c.senderId); setRecipient(c.testRecipient || ''); setEnabled(c.enabled); setMode(c.mode);
    setConfirmLive(''); setRouting(c.testRouting); setApproved((c.approvedNumbers || []).join('\n'));
  };
  const load = useCallback(async () => {
    try { apply(await fetchSmsConfig(orgId)); } catch (e) { toast(e instanceof Error ? e.message : 'Could not load SMS settings'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);
  useEffect(() => { load(); }, [load]);

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try { await fn(); } catch (e) { toast(e instanceof Error ? e.message : 'Request failed'); } finally { setBusy(''); }
  };

  if (!cfg) return <Card className="p-6 text-xs text-slate-500">Loading SMS settings…</Card>;
  const goingLive = mode === 'live' && cfg.mode !== 'live';

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-5 border-slate-200/80 shadow-sm rounded-xl space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">SMS Provider Configuration</h3>
          <p className="text-xs text-slate-500">Notification Settings · financial transaction messages are sent through Alpha SMS.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-600">Provider</label>
            <Input value="Alpha SMS" disabled className="mt-1" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">API Key</label>
            <div className="relative mt-1">
              <Input
                type={showKey ? 'text' : 'password'} autoComplete="new-password" value={apiKey} onChange={(e) => setApiKey(e.target.value)}
                disabled={cfg.keySource === 'environment'}
                placeholder={cfg.keySource === 'environment' ? 'Configured by your administrator' : cfg.keyConfigured ? '•••••••• saved — type to replace' : 'Paste your Alpha SMS API key'}
              />
              {cfg.keySource !== 'environment' && (
                <button type="button" aria-label={showKey ? 'Hide key' : 'Show key'} className="absolute right-2 top-2 text-slate-400" onClick={() => setShowKey(!showKey)}>
                  {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">Saved securely and hidden after saving.</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Sender ID (optional)</label>
            <Input value={senderId} onChange={(e) => setSenderId(e.target.value)} placeholder="Leave empty unless Alpha approved one" className="mt-1" maxLength={20} />
            <p className="text-[11px] text-slate-500 mt-1">Leave blank to use the sender assigned by Alpha.</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">SMS notifications (master switch)</label>
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> {enabled ? 'ON' : 'OFF'} — controls SMS only. Email has a separate switch.
            </label>
          </div>
        </div>

        <SmsUsagePanel key={orgId} orgId={orgId} cfg={cfg} />
      </Card>

      <Card className="p-6 border-slate-200/80 shadow-sm rounded-xl space-y-5">
        <div>
          <h4 className="text-sm font-bold text-slate-900 mb-2">Sending Mode</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {MODES.map((m) => {
              const locked = m.id === 'live' && !cfg.liveAllowedByServer;
              return (
                <label key={m.id} className={`rounded-lg border p-3 text-xs cursor-pointer ${mode === m.id ? (m.id === 'live' ? 'border-red-400 bg-red-50' : 'border-blue-400 bg-blue-50') : 'border-slate-200'} ${locked ? 'opacity-60 cursor-not-allowed' : ''}`}>
                  <span className="flex items-center gap-2 font-bold">
                    <input type="radio" name="sms-mode" disabled={locked} checked={mode === m.id} onChange={() => setMode(m.id)} />
                    {m.title}{cfg.mode === m.id && <span className="text-[10px] font-semibold text-slate-500">(current)</span>}
                  </span>
                  <span className="block text-slate-600 mt-1">{m.text}</span>
                  {locked && <span className="block text-red-600 mt-1">Live delivery is locked. Contact your administrator to enable it.</span>}
                </label>
              );
            })}
          </div>
          {mode === 'test' && (
            <div className="mt-3 max-w-md">
              <label className="text-xs font-semibold text-slate-600">Test Recipient Mobile Number</label>
              <Input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="01XXXXXXXXX" inputMode="tel" className="mt-1" />
              <p className="text-[11px] text-slate-500 mt-1">{routing === 'redirect' ? 'All test SMS go here.' : 'Used by the Send Test SMS button.'} The request counter is never reset by changing settings.</p>
              <fieldset className="mt-3 space-y-1 text-xs">
                <legend className="font-semibold text-slate-600">Where payment SMS go in Test Mode</legend>
                <label className="flex items-start gap-2"><input type="radio" name="sms-routing" checked={routing === 'redirect'} onChange={() => setRouting('redirect')} /> Everything to the test number above</label>
                <label className="flex items-start gap-2"><input type="radio" name="sms-routing" checked={routing === 'approved'} onChange={() => setRouting('approved')} /> To the number saved on the Driver, Owner, Client or Admin record, only if it is approved below</label>
              </fieldset>
              {routing === 'approved' && (
                <div className="mt-3">
                  <label htmlFor="approved-numbers" className="text-xs font-semibold text-slate-600">Approved test mobile numbers (one per line, up to 10)</label>
                  <textarea id="approved-numbers" value={approved} onChange={(e) => setApproved(e.target.value)} rows={4} inputMode="tel" placeholder="01XXXXXXXXX"
                    className="mt-1 w-full rounded-md border border-slate-200 p-2 text-sm" />
                  <p className="text-[11px] text-slate-500 mt-1">Real SMS are sent to these phones. Any other number gets nothing. Only a Super Admin can change this list.</p>
                </div>
              )}
            </div>
          )}
          {goingLive && (
            <div className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-red-700"><ShieldAlert size={14} /> Real drivers, owners, clients and garages will receive messages</div>
              <p className="text-red-700">Type <b>{cfg.livePhrase}</b> to confirm. Only a Super Admin can do this.</p>
              <Input value={confirmLive} onChange={(e) => setConfirmLive(e.target.value)} placeholder={cfg.livePhrase} />
            </div>
          )}
          <p className="text-[11px] text-slate-500 mt-2">
            Effective right now: <b>{cfg.effectiveMode === 'disabled' ? 'nothing is sent' : cfg.effectiveMode === 'test' ? (cfg.testRouting === 'approved' ? `test mode: real SMS to approved numbers only (${cfg.approvedNumbers.length} approved)` : 'test mode (your test number only)') : 'LIVE to registered numbers'}</b>.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button disabled={!!busy} onClick={() => run('save', async () => {
            const c = await saveSmsConfig(orgId, {
              api_key: apiKey, sender_id: senderId, test_recipient: recipient, test_routing: routing, approved_numbers: approved.split(/[\n,;]+/), enabled, mode, confirm_live: confirmLive,
            });
            apply(c); setApiKey(''); toast('✓ SMS configuration saved');
          })}><Save size={14} className="mr-1" />{busy === 'save' ? 'Saving…' : 'Save Configuration'}</Button>
          <Button variant="outline" disabled={!!busy || !cfg.keyConfigured} onClick={() => run('check', async () => {
            apply(await checkSmsConnection(orgId)); toast('Connection checked (no SMS sent)');
          })}><PlugZap size={14} className="mr-1" />{busy === 'check' ? 'Checking…' : 'Check Connection'}</Button>
          <Button variant="outline" disabled={!!busy || cfg.mode !== 'test' || !cfg.enabled || cfg.remaining === 0 || !cfg.testRecipient || !cfg.keyConfigured} onClick={() => {
            if (!window.confirm(`Send one test SMS to ${cfg.testRecipient}? This uses 1 of your ${cfg.remaining} remaining requests.`)) return;
            run('test', async () => { const r = await sendTestSms(orgId); await load(); toast(r.sms.state === 'submitted' ? 'Test SMS submitted to Alpha (request ' + r.sms.requestId + ') — delivery not yet confirmed' : 'Test SMS failed: ' + r.sms.error); });
          }}><Send size={14} className="mr-1" />{busy === 'test' ? 'Sending…' : 'Send Test SMS'}</Button>
        </div>
      </Card>

    </div>
  );
}
