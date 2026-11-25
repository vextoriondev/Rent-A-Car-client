"use client";
import React, { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, RefreshCw, Send, Save, PlugZap } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  fetchSmsConfig, saveSmsConfig, checkSmsConnection, sendTestSms, fetchSmsHistory, refreshSmsStatus,
} from '@/lib/api';

interface SmsConfig {
  provider: string; keyConfigured: boolean; keySource: 'environment' | 'database' | 'none';
  testRecipient: string; testMode: boolean; maxRequests: number; requestsUsed: number; remaining: number;
  connection: { status: 'not_checked' | 'connected' | 'failed'; checkedAt: string | null; message: string };
}
interface SmsRow {
  id: number; createdAt: string; event: string; dutyId: string; recipient: string; message: string; state: string;
  requestId: string; apiMsg: string; apiResponse: string; error: string; deliveryState: string; deliveryRaw: string;
}

// What the system knows is kept apart from what the provider has confirmed: "submitted" never means "delivered".
function statusOf(r: SmsRow): { label: string; cls: string } {
  if (r.state === 'skipped') return { label: 'Not sent', cls: 'bg-slate-100 text-slate-700' };
  if (r.state === 'rejected') return { label: 'Failed', cls: 'bg-red-100 text-red-700' };
  if (r.state === 'queued') return { label: 'Sending…', cls: 'bg-amber-100 text-amber-800' };
  if (r.deliveryState === 'delivered') return { label: 'Delivered', cls: 'bg-emerald-100 text-emerald-700' };
  if (r.deliveryState === 'failed') return { label: 'Delivery failed', cls: 'bg-red-100 text-red-700' };
  if (r.deliveryState === 'sent') return { label: 'Request submitted · handed to carrier, not confirmed delivered', cls: 'bg-blue-100 text-blue-700' };
  return { label: 'Request submitted · delivery status unknown', cls: 'bg-amber-100 text-amber-800' };
}

export function SmsConfiguration({ orgId = 1, toast }: { orgId?: number; toast: (m: string) => void }) {
  const [cfg, setCfg] = useState<SmsConfig | null>(null);
  const [rows, setRows] = useState<SmsRow[]>([]);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [testMode, setTestMode] = useState(true);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const [c, h] = await Promise.all([fetchSmsConfig(orgId), fetchSmsHistory(orgId)]);
      setCfg(c); setRows(h); setRecipient(c.testRecipient || ''); setTestMode(c.testMode);
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not load SMS settings'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);
  useEffect(() => { load(); }, [load]);

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try { await fn(); } catch (e) { toast(e instanceof Error ? e.message : 'Request failed'); } finally { setBusy(''); }
  };

  if (!cfg) return <Card className="p-6 text-xs text-slate-500">Loading SMS settings…</Card>;
  const conn = cfg.connection;

  return (
    <div className="space-y-6">
      <Card className="p-6 border-slate-200/80 shadow-sm rounded-xl space-y-5">
        <div>
          <h3 className="text-base font-bold text-slate-900">SMS Configuration</h3>
          <p className="text-xs text-slate-500">Notification Settings · test phase: one SMS is sent to the test number below when a new duty is created. Nothing is ever sent to clients, owners or drivers.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-600">SMS Provider</label>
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
            <p className="text-[11px] text-slate-500 mt-1">The key is stored on the server only and is never shown again after saving.</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Test Recipient Mobile Number</label>
            <Input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="01XXXXXXXXX" inputMode="tel" className="mt-1" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Test Mode</label>
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={testMode} onChange={(e) => setTestMode(e.target.checked)} /> ON — sends only to the test recipient
            </label>
            {!testMode && <p className="text-[11px] text-red-600 mt-1">With Test Mode off the server blocks all sending in this phase.</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg bg-slate-50 p-3"><div className="text-slate-500">Maximum SMS API requests</div><div className="text-lg font-bold">{cfg.maxRequests}</div></div>
          <div className="rounded-lg bg-slate-50 p-3"><div className="text-slate-500">Requests used</div><div className="text-lg font-bold">{cfg.requestsUsed}/{cfg.maxRequests}</div></div>
          <div className="rounded-lg bg-slate-50 p-3"><div className="text-slate-500">Remaining</div><div className="text-lg font-bold">{cfg.remaining}</div></div>
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-slate-500">Connection status</div>
            <div className={`text-sm font-bold ${conn.status === 'connected' ? 'text-emerald-600' : conn.status === 'failed' ? 'text-red-600' : 'text-slate-600'}`}>
              {conn.status === 'connected' ? 'Connected' : conn.status === 'failed' ? 'Failed' : 'Not checked'}
            </div>
            {conn.message && <div className="text-[11px] text-slate-500">{conn.message}</div>}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button disabled={!!busy} onClick={() => run('save', async () => {
            const c = await saveSmsConfig(orgId, { api_key: apiKey, test_recipient: recipient, test_mode: testMode });
            setCfg(c); setApiKey(''); setRecipient(c.testRecipient || ''); toast('✓ SMS configuration saved');
          })}><Save size={14} className="mr-1" />{busy === 'save' ? 'Saving…' : 'Save Configuration'}</Button>
          <Button variant="outline" disabled={!!busy || !cfg.keyConfigured} onClick={() => run('check', async () => {
            setCfg(await checkSmsConnection(orgId)); toast('Connection checked (no SMS sent)');
          })}><PlugZap size={14} className="mr-1" />{busy === 'check' ? 'Checking…' : 'Check Connection'}</Button>
          <Button variant="outline" disabled={!!busy || cfg.remaining === 0 || !cfg.testRecipient || !cfg.keyConfigured} onClick={() => {
            if (!window.confirm(`Send one test SMS to ${cfg.testRecipient}? This uses 1 of your ${cfg.remaining} remaining requests.`)) return;
            run('test', async () => { await sendTestSms(orgId); await load(); toast('Test SMS request submitted — see history for its status'); });
          }}><Send size={14} className="mr-1" />{busy === 'test' ? 'Sending…' : 'Send Test SMS'}</Button>
        </div>
      </Card>

      <Card className="p-6 border-slate-200/80 shadow-sm rounded-xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-bold text-slate-900">SMS History</h3>
          <Button variant="outline" size="sm" onClick={() => load()}><RefreshCw size={13} className="mr-1" />Reload</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead><tr className="text-slate-500 border-b">
              <th className="py-2 pr-3">Date / time</th><th className="pr-3">Duty</th><th className="pr-3">Recipient</th><th className="pr-3">Message</th>
              <th className="pr-3">Alpha request ID</th><th className="pr-3">API response</th><th className="pr-3">Status</th><th className="pr-3">Error</th><th />
            </tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={9} className="py-6 text-center text-slate-400">No SMS requests yet.</td></tr>}
              {rows.map((r) => {
                const s = statusOf(r);
                return (
                  <tr key={r.id} className="border-b align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{new Date(r.createdAt).toLocaleString()}</td>
                    <td className="pr-3">{r.dutyId || (r.event === 'test' ? 'Test SMS' : '—')}</td>
                    <td className="pr-3">{r.recipient || '—'}</td>
                    <td className="pr-3 max-w-xs">{r.message}</td>
                    <td className="pr-3">{r.requestId || '—'}</td>
                    <td className="pr-3 max-w-[14rem] break-words">{r.apiMsg || '—'}</td>
                    <td className="pr-3"><span className={`inline-block rounded px-2 py-0.5 ${s.cls}`}>{s.label}</span>{r.deliveryRaw && <div className="text-[11px] text-slate-500">Provider: {r.deliveryRaw}</div>}</td>
                    <td className="pr-3 text-red-600 max-w-[14rem] break-words">{r.error || ''}</td>
                    <td>{r.requestId && (
                      <Button variant="outline" size="sm" disabled={!!busy} onClick={() => run('r' + r.id, async () => {
                        const u = await refreshSmsStatus(orgId, r.id); setRows((p) => p.map((x) => (x.id === r.id ? u : x)));
                      })}>Check delivery</Button>
                    )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
