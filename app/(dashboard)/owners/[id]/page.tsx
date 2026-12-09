"use client";
import {use, useCallback, useEffect, useState} from 'react';
import Link from 'next/link';
import {ArrowLeft, Edit2} from 'lucide-react';
import {Card} from '@/components/ui/card';
import {PartyFinancePanel} from '@/components/features/finance/party-finance-panel';
import {OwnerStatement} from '@/components/features/finance/owner-statement';
import {AttachmentPanel} from '@/components/features/files/attachment-panel';
import {ProfilePhoto} from '@/components/features/files/profile-photo';
import {Stat, errText, taka} from '@/components/features/finance/common';
import {fetchOwnerProfile} from '@/lib/finance-api';
import {fetchOwners} from '@/lib/api';

const th: React.CSSProperties = {padding: '6px 8px', textAlign: 'left', whiteSpace: 'nowrap'};
const td: React.CSSProperties = {padding: '6px 8px'};

function Row({k, v}: {k: string; v?: string}) {
  return <><span style={{color: '#64748b'}}>{k}</span><b style={{color: '#0f172a', fontWeight: 600, wordBreak: 'break-word'}}>{v || '—'}</b></>;
}

/** One owner: identity, bank, vehicles and rent, agreements, documents, ledger totals, statement. Everything comes from the database. */
export default function OwnerProfilePage({params}: {params: Promise<{id: string}>}) {
  const {id} = use(params);
  const [p, setP] = useState<any>(null);
  const [photo, setPhoto] = useState<any>({});
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);

  const load = useCallback(() => {
    fetchOwnerProfile(id).then(setP).catch(e => setErr(errText(e)));
    fetchOwners(1).then((rows: any) => { const o = Array.isArray(rows) ? rows.find((r: any) => String(r.id) === id) : null; if (o) setPhoto(o); }).catch(() => {});
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const changed = () => { load(); setTick(t => t + 1); };

  if (err) return <div role="alert" style={{padding: 24, color: '#b42318'}}>{err}</div>;
  if (!p) return <div style={{padding: 24, color: '#64748b'}}>Loading owner profile…</div>;
  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: 14}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap'}}>
        <Link href="/owners" className="btn-reset" style={{textDecoration: 'none'}}><ArrowLeft size={14} /> All owners</Link>
        <h2 style={{margin: 0, fontSize: 18, flex: 1}}>{p.ownerId} · {p.name}</h2>
        <Link href={`/owners?edit=${p.id}`} className="btn-primary-blue" style={{height: 34, padding: '0 14px', borderRadius: 8, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6}}><Edit2 size={14} /> Edit profile</Link>
      </div>

      <Card style={{padding: 16, borderRadius: 12, background: '#fff', border: '1px solid #e2e8f0'}}>
        <div style={{display: 'flex', gap: 18, flexWrap: 'wrap'}}>
          <ProfilePhoto entity="owner" id={String(p.id)} name={p.name} url={photo.photoUrl} size={96} label="Photo" onChanged={load} />
          <div style={{flex: 1, minWidth: 260, display: 'grid', gridTemplateColumns: '120px 1fr', gap: '6px 10px', fontSize: 12.5}}>
            <Row k="Status" v={p.status} /><Row k="Phone" v={p.phone} /><Row k="Alt. phone" v={p.altMobile} /><Row k="Email" v={p.email} />
            <Row k="NID" v={p.nid} /><Row k="Present address" v={p.presentAddress} /><Row k="Permanent address" v={p.permanentAddress} /><Row k="Joined" v={p.joiningDate} />
          </div>
          <div style={{flex: 1, minWidth: 260, display: 'grid', gridTemplateColumns: '120px 1fr', gap: '6px 10px', fontSize: 12.5, alignContent: 'start'}}>
            <b style={{gridColumn: '1 / -1'}}>Bank account</b>
            <Row k="Bank" v={p.bank.bankName} /><Row k="Account name" v={p.bank.accountName} /><Row k="Account number" v={p.bank.accountNumber} />
            <Row k="Branch" v={p.bank.branchName} /><Row k="Type" v={p.bank.accountType} />
          </div>
        </div>
      </Card>

      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8}}>
        <Stat label="Previous outstanding (opening)" value={taka(p.previousOutstanding)} /><Stat label="Total accrued rent" value={taka(p.totalAccruedRent)} />
        <Stat label="Total payments" value={taka(p.totalPayments)} /><Stat label="Remaining payable" value={taka(p.remainingPayable)} tone={Number(p.remainingPayable) > 0 ? 'warn' : 'good'} />
        <Stat label="Monthly rent (all vehicles)" value={taka(p.totalMonthlyRent)} />
      </div>

      <Card style={{padding: 16, borderRadius: 12, background: '#fff', border: '1px solid #e2e8f0'}}>
        <h3 style={{margin: '0 0 8px', fontSize: 14}}>Assigned vehicles ({p.vehicles.length})</h3>
        <div style={{overflowX: 'auto'}}><table style={{width: '100%', fontSize: 12, borderCollapse: 'collapse'}}>
          <thead><tr style={{background: '#f8fafc'}}>{['Vehicle', 'Model', 'Status', 'Monthly rent', 'Agreement start', 'Agreement end'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>
            {p.vehicles.length === 0 && <tr><td colSpan={6} style={{...td, color: '#64748b', textAlign: 'center'}}>No vehicles assigned.</td></tr>}
            {p.vehicles.map((v: any) => <tr key={v.id} style={{borderTop: '1px solid #f1f5f9'}}>
              <td style={td}><Link href="/vehicles">{v.registration}</Link></td><td style={td}>{v.model}</td><td style={td}>{v.status}</td>
              <td className="nums" style={td}>{taka(v.monthlyRent)}</td><td style={td}>{v.agreementStart || '—'}</td><td style={td}>{v.agreementEnd || '—'}</td></tr>)}
          </tbody></table></div>
        <h3 style={{margin: '14px 0 8px', fontSize: 14}}>Owner agreements</h3>
        {p.agreements.length === 0 ? <div style={{fontSize: 12.5, color: '#64748b'}}>No owner agreement recorded. <Link href="/agreements">Create one</Link></div> : (
          <div style={{overflowX: 'auto'}}><table style={{width: '100%', fontSize: 12, borderCollapse: 'collapse'}}>
            <thead><tr style={{background: '#f8fafc'}}>{['Title', 'Vehicle', 'Status', 'Start', 'End', 'Monthly amount'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{p.agreements.map((a: any) => <tr key={a.id} style={{borderTop: '1px solid #f1f5f9'}}><td style={td}><Link href="/agreements">{a.title}</Link></td><td style={td}>{a.vehicle || '—'}</td><td style={td}>{a.status}</td><td style={td}>{a.start}</td><td style={td}>{a.end || '—'}</td><td className="nums" style={td}>{taka(a.monthlyAmount)}</td></tr>)}</tbody></table></div>)}
        <h3 style={{margin: '14px 0 8px', fontSize: 14}}>Vehicle assignment history</h3>
        {p.ownershipHistory.length === 0 ? <div style={{fontSize: 12.5, color: '#64748b'}}>No ownership transfers recorded.</div> : (
          <ul style={{margin: 0, paddingLeft: 18, fontSize: 12.5}}>{p.ownershipHistory.map((h: any, i: number) => <li key={i}>{h.vehicle}: {h.from} → {h.to || 'present'}</li>)}</ul>)}
      </Card>

      <AttachmentPanel entity="owner" id={p.id} title="Documents (NID, ownership papers, agreement scans)" canMakeMain documentCategories={['nid', 'ownership', 'financial', 'other']} photoCategories={['other']} />
      <PartyFinancePanel kind="owner" partyId={String(p.id)} partyName={p.name} onChanged={changed} />
      <OwnerStatement ownerId={String(p.id)} ownerName={p.name} refreshKey={tick} />
    </div>
  );
}
