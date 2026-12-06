"use client";
import React, { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Send, Save, PlugZap, ShieldAlert } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fetchSmsConfig, saveSmsConfig, checkSmsConnection, sendTestSms } from '@/lib/api';
import type { SmsConfig } from './sms-types';

const MODES: { id: SmsConfig['mode']; title: string; text: string }[] = [
  { id: 'disabled', title: 'Disabled', text: 'No SMS or email is sent. Transactions are only recorded in the history as skipped.' },
  { id: 'test', title: 'Test Mode', text: 'Controlled testing. SMS go only to the test number or to numbers you approve below, and email only to the test address. SMS are limited to the request cap.' },
  { id: 'live', title: 'Live Recipient Mode', text: 'Drivers, owners, clients and garages receive their own messages on their registered contacts. Off by default; needs server unlock and admin confirmation.' },
];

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
  const conn = cfg.connection;
  const goingLive = mode === 'live' && cfg.mode !== 'live';

  return (
    <div className="space-y-6">
      <Card className="p-6 border-slate-200/80 shadow-sm rounded-xl space-y-5">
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
                placeholder={cfg.keySource === 'environment' ? 'Set by the server environment (ALPHA_SMS_API_KEY)' : cfg.keyConfigured ? '•••••••• saved — type to replace' : 'Paste your Alpha SMS API key'}
              />
              {cfg.keySource !== 'environment' && (
                <button type="button" aria-label={showKey ? 'Hide key' : 'Show key'} className="absolute right-2 top-2 text-slate-400" onClick={() => setShowKey(!showKey)}>
                  {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">Stored encrypted on the server; never shown again after saving.</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Sender ID (optional)</label>
            <Input value={senderId} onChange={(e) => setSenderId(e.target.value)} placeholder="Leave empty unless Alpha approved one" className="mt-1" maxLength={20} />
            <p className="text-[11px] text-slate-500 mt-1">Only an approved Sender ID works; empty means none is sent.</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">SMS notifications (master switch)</label>
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> {enabled ? 'ON' : 'OFF'} — when off, nothing is ever sent
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-slate-500">Connection status</div>
            <div className={`text-sm font-bold ${conn.status === 'connected' ? 'text-emerald-600' : conn.status === 'failed' ? 'text-red-600' : 'text-slate-600'}`}>
              {conn.status === 'connected' ? 'Connected' : conn.status === 'failed' ? 'Failed' : 'Not checked'}
            </div>
            {conn.message && <div className="text-[11px] text-slate-500">{conn.message}</div>}
          </div>
          <div className="rounded-lg bg-slate-50 p-3"><div className="text-slate-500">Available SMS balance</div><div className="text-lg font-bold">{cfg.balance || '—'}</div><div className="text-[11px] text-slate-500">from Alpha, after Check Connection</div></div>
          <div className="rounded-lg bg-slate-50 p-3"><div className="text-slate-500">Test requests used</div><div className="text-lg font-bold">{cfg.requestsUsed}/{cfg.maxRequests}</div></div>
          <div className="rounded-lg bg-slate-50 p-3"><div className="text-slate-500">Test requests remaining</div><div className="text-lg font-bold">{cfg.remaining}</div></div>
        </div>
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
                  {locked && <span className="block text-red-600 mt-1">Locked on this server. Live sending cannot be switched on until the server owner unlocks it.</span>}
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
