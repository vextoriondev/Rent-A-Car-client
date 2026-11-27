"use client";
import React, {useEffect, useState} from 'react';
import {AlertTriangle, RotateCcw, Save} from 'lucide-react';
import {Card} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {fetchNotifyTemplates, previewNotifyTemplate, saveNotifyTemplate, ROLE_TEXT} from '@/lib/notify-api';

/* eslint-disable @typescript-eslint/no-explicit-any */
const area = 'w-full rounded-md border border-slate-200 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-200';

export function NotifyTemplates({toast}: {toast: (m: string) => void}) {
  const [list, setList] = useState<any[]>([]);
  const [placeholders, setPlaceholders] = useState<string[]>([]);
  const [key, setKey] = useState('driver.salary');
  const [sms, setSms] = useState('');
  const [subject, setSubject] = useState('');
  const [intro, setIntro] = useState('');
  const [pv, setPv] = useState<any>(null);
  const current = list.find((t) => t.key === key);

  useEffect(() => {
    fetchNotifyTemplates().then((d: any) => { setList(d.templates); setPlaceholders(d.placeholders); }).catch((e) => toast(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (current) { setSms(current.sms); setSubject(current.emailSubject); setIntro(current.emailIntro); } }, [current]);
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => { previewNotifyTemplate(key, {sms, email_subject: subject, email_intro: intro}).then(setPv).catch(() => setPv(null)); }, 300);
    return () => clearTimeout(t);
  }, [key, sms, subject, intro, current]);

  if (!current) return <Card className="p-6 text-xs text-slate-500">Loading templates…</Card>;
  return (
    <Card className="p-5 space-y-3">
      <h3 className="text-base font-bold">Template Management</h3>
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-2 items-end">
        <label className="text-xs font-semibold text-slate-600">Event and recipient role
          <select aria-label="Template" className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs" value={key} onChange={(e) => setKey(e.target.value)}>
            {list.map((t) => <option key={t.key} value={t.key}>{t.label}{t.role ? ` — ${ROLE_TEXT[t.role] || t.role}` : ' — any party'}</option>)}
          </select>
        </label>
        <span className="text-[11px] text-slate-500 pb-2">Version {current.version || 'built-in'}</span>
      </div>
      <label className="block text-xs font-semibold text-slate-600">SMS template<textarea aria-label="SMS template" rows={3} className={`${area} mt-1 font-mono`} value={sms} onChange={(e) => setSms(e.target.value)} /></label>
      <label className="block text-xs font-semibold text-slate-600">Email subject<Input aria-label="Email subject" className="mt-1" value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
      <label className="block text-xs font-semibold text-slate-600">Email text (the transaction table is added automatically)<textarea aria-label="Email text" rows={2} className={`${area} mt-1`} value={intro} onChange={(e) => setIntro(e.target.value)} /></label>
      <div className="flex flex-wrap gap-1">{placeholders.map((p) => <button key={p} type="button" className="rounded bg-slate-100 px-2 py-0.5 text-[11px] hover:bg-slate-200" onClick={() => setSms((v) => `${v}{${p}}`)}>{`{${p}}`}</button>)}</div>
      <p className="text-[11px] text-slate-500">Text in <code>[ ... ]</code> disappears when a value inside it is empty. The SMS must keep {'{amount}'} and {'{reference}'}. Alpha content and Sender ID approval rules still apply.</p>
      {pv && (
        <div className="space-y-2">
          {pv.unknown.length > 0 && <div className="flex gap-2 rounded-md bg-red-50 p-2 text-xs text-red-700"><AlertTriangle size={14} />Unsupported placeholders: {pv.unknown.map((u: string) => `{${u}}`).join(', ')}</div>}
          <div className="rounded-md bg-slate-50 p-3 text-xs"><div className="mb-1 text-[11px] font-semibold text-slate-500">SMS preview (synthetic data)</div><div data-testid="tpl-preview" className="break-words">{pv.text}</div></div>
          <div data-testid="tpl-stats" className="flex flex-wrap gap-4 text-[11px] text-slate-600">
            <span><b>{pv.chars}</b> characters</span><span>Encoding: <b>{pv.encoding}</b></span><span>Estimated SMS segments: <b>{pv.segments}</b></span>
            {pv.segments > 1 && <span className="text-amber-700">Long message: each segment uses SMS credit. Nothing is truncated.</span>}
            {pv.tooLong && <span className="font-semibold text-red-600">Over 800 characters: Alpha will reject it</span>}
          </div>
          <div className="text-[11px] text-slate-500">Email subject: <b>{pv.subject}</b></div>
          <iframe title="Email preview" sandbox="" srcDoc={pv.html} className="h-96 w-full rounded-md border border-slate-200 bg-white" />
        </div>
      )}
      <div className="flex gap-2">
        <Button onClick={async () => {
          try {
            const saved = await saveNotifyTemplate(key, {sms, email_subject: subject, email_intro: intro});
            setList((l) => l.map((t) => (t.key === key ? saved : t))); toast('✓ Template saved');
          } catch (e) { toast(e instanceof Error ? e.message : 'Could not save'); }
        }}><Save size={14} className="mr-1" />Save template</Button>
        <Button variant="outline" onClick={() => { setSms(current.defaults.sms); setSubject(current.defaults.emailSubject); setIntro(current.defaults.emailIntro); }}><RotateCcw size={13} className="mr-1" />Reset to default</Button>
      </div>
    </Card>
  );
}
