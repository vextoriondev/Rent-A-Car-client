"use client";
import React, { useEffect, useRef, useState } from 'react';
import { Save, RotateCcw, AlertTriangle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { previewSmsTemplate, saveSmsConfig } from '@/lib/api';
import type { SmsConfig } from './sms-types';

interface Preview { text: string; textNoDriver?: string; chars: number; encoding: string; segments: number; unknown: string[]; tooLong: boolean }

function Editor({ orgId, kind, title, value, setValue, defaultText, placeholders }: {
  orgId: number; kind: 'client' | 'driver'; title: string; value: string; setValue: (v: string) => void; defaultText: string; placeholders: string[];
}) {
  const [pv, setPv] = useState<Preview | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  // Live preview with demo data, computed by the server so the count matches what is really sent.
  useEffect(() => {
    const t = setTimeout(() => { previewSmsTemplate(orgId, kind, value).then(setPv).catch(() => setPv(null)); }, 300);
    return () => clearTimeout(t);
  }, [orgId, kind, value]);

  const insert = (name: string) => {
    const el = ref.current; const tag = `{${name}}`;
    if (!el) { setValue(value + tag); return; }
    const s = el.selectionStart ?? value.length; const e = el.selectionEnd ?? value.length;
    setValue(value.slice(0, s) + tag + value.slice(e));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + tag.length, s + tag.length); });
  };

  return (
    <div className="rounded-lg border border-slate-200 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-slate-900">{title}</h4>
        <Button variant="outline" size="sm" onClick={() => setValue(defaultText)}><RotateCcw size={12} className="mr-1" />Reset to default</Button>
      </div>
      <textarea
        ref={ref} value={value} onChange={(e) => setValue(e.target.value)} rows={4} spellCheck={false}
        className="w-full rounded-md border border-slate-200 p-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-200"
        aria-label={`${title} template`}
      />
      <div className="flex flex-wrap gap-1">
        {placeholders.map((p) => (
          <button key={p} type="button" onClick={() => insert(p)} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-200">{`{${p}}`}</button>
        ))}
      </div>
      <p className="text-[11px] text-slate-500">
        <code>{'{placeholder}'}</code> is filled from the database. Wrap optional text in <code>[ ... ]</code>: it disappears completely when any value inside is empty (for example no driver yet).
        English and Bangla are supported; Bangla messages use Unicode and fit fewer characters per SMS.
      </p>

      {pv && (
        <div className="space-y-2">
          {pv.unknown.length > 0 && (
            <div className="flex items-start gap-2 rounded-md bg-red-50 p-2 text-xs text-red-700">
              <AlertTriangle size={14} className="mt-0.5" /> Unsupported placeholder{pv.unknown.length > 1 ? 's' : ''}: {pv.unknown.map((u) => `{${u}}`).join(', ')}. Remove them to save.
            </div>
          )}
          <div className="rounded-md bg-slate-50 p-3 text-xs">
            <div className="text-[11px] font-semibold text-slate-500 mb-1">Preview (demo data)</div>
            <div className="whitespace-pre-wrap break-words" data-testid={`sms-preview-${kind}`}>{pv.text}</div>
            {pv.textNoDriver !== undefined && pv.textNoDriver !== pv.text && (
              <>
                <div className="text-[11px] font-semibold text-slate-500 mt-3 mb-1">Preview when no driver is assigned yet</div>
                <div className="whitespace-pre-wrap break-words" data-testid="sms-preview-client-nodriver">{pv.textNoDriver}</div>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-4 text-[11px] text-slate-600" data-testid={`sms-stats-${kind}`}>
            <span><b>{pv.chars}</b> characters</span>
            <span>Encoding: <b>{pv.encoding}</b></span>
            <span>Estimated segments: <b className={pv.segments > 2 ? 'text-amber-700' : ''}>{pv.segments}</b> {pv.segments > 1 && '(each segment uses SMS credit)'}</span>
            {pv.tooLong && <span className="text-red-600 font-semibold">Over 800 characters — Alpha will reject it</span>}
          </div>
        </div>
      )}
    </div>
  );
}

export function SmsTemplates({ orgId, cfg, onSaved, toast }: { orgId: number; cfg: SmsConfig; onSaved: (c: SmsConfig) => void; toast: (m: string) => void }) {
  const [client, setClient] = useState(cfg.clientTemplate);
  const [driver, setDriver] = useState(cfg.driverTemplate);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setClient(cfg.clientTemplate); setDriver(cfg.driverTemplate); }, [cfg.clientTemplate, cfg.driverTemplate]);
  const dirty = client !== cfg.clientTemplate || driver !== cfg.driverTemplate;

  return (
    <Card className="p-6 border-slate-200/80 shadow-sm rounded-xl space-y-4">
      <div>
        <h3 className="text-base font-bold text-slate-900">SMS Templates</h3>
        <p className="text-xs text-slate-500">Keep messages short: every segment is billed. Messages always start with the TASIN ENTERPRISE name.</p>
      </div>
      <Editor orgId={orgId} kind="client" title="Client Booking Confirmation" value={client} setValue={setClient} defaultText={cfg.defaultTemplates.client} placeholders={cfg.placeholders} />
      <Editor orgId={orgId} kind="driver" title="Driver Duty Assignment" value={driver} setValue={setDriver} defaultText={cfg.defaultTemplates.driver} placeholders={cfg.placeholders} />
      <Button disabled={busy || !dirty} onClick={async () => {
        setBusy(true);
        try {
          // a template equal to the built-in default is stored as empty, so future default improvements apply
          onSaved(await saveSmsConfig(orgId, {
            client_template: client === cfg.defaultTemplates.client ? '' : client,
            driver_template: driver === cfg.defaultTemplates.driver ? '' : driver,
          }));
          toast('✓ SMS templates saved');
        } catch (e) { toast(e instanceof Error ? e.message : 'Could not save templates'); } finally { setBusy(false); }
      }}><Save size={14} className="mr-1" />{busy ? 'Saving…' : 'Save Templates'}</Button>
    </Card>
  );
}
