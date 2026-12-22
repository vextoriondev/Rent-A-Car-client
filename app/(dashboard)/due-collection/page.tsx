"use client";
import Link from 'next/link';
import {NotifyPreview} from '@/components/features/notify/payment-notify';
import * as Office from '@/components/features/office/shared';
import {useState, useMemo, useEffect} from 'react';
import {CircleDollarSign, AlertCircle, TrendingDown, Wrench, UserRound, CheckCircle2, ChevronUp, ChevronDown, ChevronsUpDown, ArrowUpRight, PhoneCall, History} from 'lucide-react';
import {fetchDueCollection, recordClientCollection, recordOwnerPayment, recordDriverPayment, recordGaragePayment, fetchDueFollowUps, createDueFollowUp, updateDueFollowUpStatus} from '@/lib/api';
import {Card} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter} from '@/components/ui/dialog';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {SectionHeading} from '@/components/shared/section-heading';
import {Money} from '@/components/shared/money';

// ─── Types ───────────────────────────────────────────────────────────────────

interface ClientDue {
  id: string;
  name: string;
  contactPerson: string;
  mobile: string;
  totalInvoice: number;
  paid: number;
  remaining: number;
  overdueDays: number;
  aging?: Record<string, number>;
  status: 'overdue' | 'partial' | 'paid';
}

interface OwnerDue {
  id: string;
  name: string;
  mobile: string;
  vehicleCount: number;
  totalPayable: number;
  paid: number;
  remaining: number;
}

interface DriverDue {
  id: string;
  name: string;
  mobile: string;
  vehicleReg: string;
  salary: number;
  allowance: number;
  advance: number;
  totalPaid: number;
  remaining: number;
}

interface GarageDue {
  receivable:number;
  id: string;
  name: string;
  contactPerson: string;
  mobile: string;
  garageType: string;
  totalBill: number;
  paid: number;
  remaining: number;
}

interface PaymentForm {
  date: string;
  amount: string;
  method: string;
  reference: string;
  note: string;
}

type ModalTarget =
  | {kind: 'client'; row: ClientDue}
  | {kind: 'owner'; row: OwnerDue}
  | {kind: 'driver'; row: DriverDue}
  | {kind: 'garage'; row: GarageDue}
  | null;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatusBadge({status, days}: {status: 'overdue' | 'partial' | 'paid'; days?: number}) {
  if (status === 'paid') return <span className="badge badge-good">Paid</span>;
  if (status === 'overdue') return <span className="badge badge-bad">Overdue {days ? `${days}d` : ''}</span>;
  return <span className="badge badge-warn">Partial</span>;
}

function SortIcon({dir}: {dir: 'asc' | 'desc' | null}) {
  if (dir === 'asc') return <ChevronUp size={12}/>;
  if (dir === 'desc') return <ChevronDown size={12}/>;
  return <ChevronsUpDown size={12} className="sort-idle"/>;
}

function useSortState(initial: string) {
  const [col, setCol] = useState(initial);
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');
  function toggle(c: string) {
    if (c === col) setDir(d => d === 'asc' ? 'desc' : 'asc');
    else {setCol(c); setDir('asc');}
  }
  return {col, dir, toggle};
}

function Th({label, sortKey, sort}: {label: string; sortKey: string; sort: ReturnType<typeof useSortState>}) {
  return (
    <th data-slot="table-head">
      <button className="sort-button" onClick={() => sort.toggle(sortKey)}>
        {label} <SortIcon dir={sort.col === sortKey ? sort.dir : null}/>
      </button>
    </th>
  );
}

// ─── Payment Modal ────────────────────────────────────────────────────────────

function PaymentModal({
  target, onClose, onConfirm,
}: {
  target: ModalTarget;
  onClose: () => void;
  onConfirm: (form: PaymentForm, amount: number, files:Office.Papers) => Promise<string | null>;
}) {
  const [files,setFiles]=useState(Office.blankPapers);
  const [form, setForm] = useState<PaymentForm>({
    date: today(),
    amount: target
      ? String(
          target.kind === 'client' ? target.row.remaining :
          target.kind === 'owner'  ? target.row.remaining :
          target.kind === 'driver' ? target.row.remaining :
          target.kind === 'garage' ? target.row.remaining : 0
        )
      : '',
    method: 'Cash',
    reference: '',
    note: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!target) return null;

  const maxAmount =
    target.kind === 'client' ? target.row.remaining :
    target.kind === 'owner'  ? target.row.remaining :
    target.kind === 'driver' ? target.row.remaining :
    target.kind === 'garage' ? target.row.remaining : 0;

  const modalTitle =
    target.kind === 'client' ? 'Receive Payment' :
    target.kind === 'owner'  ? 'Make Owner Payment' :
    target.kind === 'driver' ? 'Pay Driver Salary' :
    'Pay Garage Bill';

  const partyName =
    target.kind === 'client' ? target.row.name :
    target.kind === 'owner'  ? target.row.name :
    target.kind === 'driver' ? target.row.name :
    target.row.name;

  async function handleSubmit() {
    if (busy) return;
    const amt = parseFloat(form.amount);
    if (isNaN(amt) || amt <= 0) {setError('Enter a valid amount.'); return;}
    if (amt > maxAmount) {setError(`Amount cannot exceed remaining due of ৳${maxAmount.toLocaleString('en-US')}.`); return;}
    if (!form.date) {setError('Collection date is required.'); return;}
    setError('');
    setBusy(true);
    const err = await onConfirm(form, amt, files);   // success is shown only after the server accepted the payment
    setBusy(false);
    if (err) {setError(err); return;}
    setSuccess(true);
    setTimeout(onClose, 900);
  }

  if (success) {
    return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent className="sm:max-w-sm">
          <div style={{textAlign: 'center', padding: '20px 0 10px'}}>
            <CheckCircle2 size={48} style={{color: '#328562', margin: '0 auto 12px'}}/>
            <strong style={{display:'block', fontSize:16, color:'#1e3947'}}>Payment Recorded!</strong>
            <small style={{color:'#78898e', marginTop:6, display:'block'}}>
              ৳{parseFloat(form.amount).toLocaleString('en-US')} recorded for {partyName}.
            </small>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{modalTitle}</DialogTitle>
          <p style={{fontSize:12, color:'#78898e', margin:0}}>{partyName}</p>
        </DialogHeader>

        <div className="entry-form" style={{paddingTop:4}}>
          {/* Remaining badge */}
          <div style={{background:'#eaf3f4', borderRadius:8, padding:'10px 14px', display:'flex', justifyContent:'space-between', alignItems:'center'}}>
            <span style={{fontSize:11, color:'#4c8391', fontWeight:700}}>Remaining Due</span>
            <strong style={{fontSize:18, color:'#1e5c6e', fontVariantNumeric:'tabular-nums'}}>
              ৳{maxAmount.toLocaleString('en-US')}
            </strong>
          </div>

          <div className="form-grid">
            <label>
              Collection Date
              <Input type="date" value={form.date} onChange={e => setForm(f => ({...f, date: e.target.value}))}/>
            </label>
            <label>
              Amount (৳)
              <Input
                type="number"
                min={1}
                max={maxAmount}
                value={form.amount}
                onChange={e => setForm(f => ({...f, amount: e.target.value}))}
                placeholder="Enter amount"
              />
            </label>
          </div>

          <label>
            Payment Method
            <Select value={form.method} onValueChange={v => setForm(f => ({...f, method: v}))}>
              <SelectTrigger><SelectValue/></SelectTrigger>
              <SelectContent>
                <SelectItem value="Cash">Cash</SelectItem>
                <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                <SelectItem value="Mobile Banking">Mobile Banking (bKash/Nagad)</SelectItem>
              </SelectContent>
            </Select>
          </label>

          <label>
            Transaction Reference
            <Input
              value={form.reference}
              onChange={e => setForm(f => ({...f, reference: e.target.value}))}
              placeholder="e.g. BEFTN-12345 or bKash TxID"
            />
          </label>

          <label>
            Note (optional)
            <Input
              value={form.note}
              onChange={e => setForm(f => ({...f, note: e.target.value}))}
              placeholder="e.g. Partial payment for November"
            />
          </label>

          {error && (
            <div className="form-error">
              <AlertCircle size={14}/> {error}
            </div>
          )}
        </div>

        {target.kind==='garage'&&<Office.PapersInput value={files} onChange={setFiles}/>}
        {target && <NotifyPreview role={target.kind === 'garage' ? 'vendor' : target.kind === 'client' ? 'client' : target.kind} id={target.row.id}/>}
        <DialogFooter showCloseButton>
          <Button onClick={handleSubmit} style={{background:'#215b70'}}>
            <CheckCircle2 size={14}/> Confirm Payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Aging Card ───────────────────────────────────────────────────────────────

function AgingSummary({clients}: {clients: ClientDue[]}) {
  const buckets = [
    {label: '0–30 days',  color: '#badge-warn', bg: '#fcf1dc', fg: '#a57a2b', amount: 0},
    {label: '31–60 days', color: '',            bg: '#fde8e6', fg: '#a05048', amount: 0},
    {label: '61–90 days', color: '',            bg: '#fbe0de', fg: '#923830', amount: 0},
    {label: '90+ days',   color: '',            bg: '#f7d2ce', fg: '#7a2920', amount: 0},
  ];
  const keys = ['0-30', '31-60', '61-90', '90+'];
  keys.forEach((k, i) => { buckets[i].amount = clients.reduce((sum, c) => sum + (c.aging?.[k] || 0), 0); });
  const undated = clients.reduce((sum, c) => sum + (c.aging?.undated || 0), 0);

  return (
    <Card style={{padding:'18px 20px', marginTop:16}}>
      <SectionHeading title="Due Aging Summary" subtitle={`Customer receivables by age past the due date${undated > 0 ? ` · ৳${undated.toLocaleString('en-US')} has no date on record` : ''}`}/>
      <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(130px, 1fr))', gap:12}}>
        {buckets.map((b, i) => (
          <div key={b.label} style={{background:b.bg, borderRadius:9, padding:'13px 15px'}}>
            <span style={{fontSize:10, fontWeight:700, color:b.fg, letterSpacing:'.06em', display:'block'}}>{b.label}</span>
            <strong style={{fontSize:20, color:b.fg, display:'block', marginTop:7, fontVariantNumeric:'tabular-nums'}}>
              ৳{b.amount.toLocaleString('en-US')}
            </strong>
            <small style={{fontSize:10, color:b.fg, opacity:.8}}>
              {clients.filter(c => (c.aging?.[keys[i]] || 0) > 0).length} client(s)
            </small>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ─── Tab 1: Customer Receivable ───────────────────────────────────────────────

function CustomerTab({
  rows, onAction, onFollowUp,
}: {
  rows: ClientDue[];
  onAction: (row: ClientDue) => void;
  onFollowUp?: (row: ClientDue, kind: string) => void;
}) {
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const sort = useSortState('name');

  const filtered = useMemo(() => {
    let r = rows.filter(c =>
      c.name.toLowerCase().includes(q.toLowerCase()) ||
      c.contactPerson.toLowerCase().includes(q.toLowerCase()) ||
      c.mobile.includes(q)
    );
    if (statusFilter !== 'all') r = r.filter(c => c.status === statusFilter);
    r = [...r].sort((a, b) => {
      const mult = sort.dir === 'asc' ? 1 : -1;
      if (sort.col === 'name')      return mult * a.name.localeCompare(b.name);
      if (sort.col === 'invoice')   return mult * (a.totalInvoice - b.totalInvoice);
      if (sort.col === 'paid')      return mult * (a.paid - b.paid);
      if (sort.col === 'remaining') return mult * (a.remaining - b.remaining);
      if (sort.col === 'days')      return mult * (a.overdueDays - b.overdueDays);
      return 0;
    });
    return r;
  }, [rows, q, statusFilter, sort.col, sort.dir]);

  return (
    <>
      <div className="toolbar">
        <Input placeholder="Search client, contact, mobile…" value={q} onChange={e => setQ(e.target.value)} style={{maxWidth:280}}/>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger><SelectValue placeholder="All Status"/></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
            <SelectItem value="partial">Partial</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
          </SelectContent>
        </Select>
        <span style={{marginLeft:'auto', fontSize:12, color:'#78898e'}}>
          {filtered.length} record{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      <Card style={{overflowX:'auto'}}>
        <table style={{width:'100%', borderCollapse:'collapse'}}>
          <thead>
            <tr>
              <Th label="Client Name"    sortKey="name"      sort={sort}/>
              <Th label="Contact"        sortKey="contact"   sort={sort}/>
              <Th label="Total Invoice"  sortKey="invoice"   sort={sort}/>
              <Th label="Paid"           sortKey="paid"      sort={sort}/>
              <Th label="Remaining Due"  sortKey="remaining" sort={sort}/>
              <Th label="Overdue Days"   sortKey="days"      sort={sort}/>
              <th data-slot="table-head">Status</th>
              <th data-slot="table-head" style={{textAlign:'right'}}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td data-slot="table-cell" colSpan={8} style={{textAlign:'center', padding:'40px 0', color:'#91a3a9'}}>
                No records found.
              </td></tr>
            )}
            {filtered.map(row => (
              <tr key={row.id} className="click-row">
                <td data-slot="table-cell">
                  <b>{row.name}</b>
                  <small>{row.id}</small>
                </td>
                <td data-slot="table-cell">
                  {row.contactPerson}
                  <small>{row.mobile}</small>
                </td>
                <td data-slot="table-cell" className="nums">৳{row.totalInvoice.toLocaleString('en-US')}</td>
                <td data-slot="table-cell" className="nums" style={{color:'#328562'}}>৳{row.paid.toLocaleString('en-US')}</td>
                <td data-slot="table-cell" className="nums due">
                  {row.remaining > 0 ? `৳${row.remaining.toLocaleString('en-US')}` : '—'}
                </td>
                <td data-slot="table-cell">
                  {row.overdueDays > 0
                    ? <span style={{color: row.overdueDays > 30 ? '#a85851' : '#a57a2b', fontWeight:700}}>{row.overdueDays}d</span>
                    : <span style={{color:'#9aa6a9'}}>—</span>
                  }
                </td>
                <td data-slot="table-cell">
                  <StatusBadge status={row.status} days={row.overdueDays}/>
                </td>
                <td data-slot="table-cell" style={{textAlign:'right'}}>
                  <div style={{display:'flex',justifyContent:'flex-end',gap:6}}>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onFollowUp?.(row, 'client')}
                      style={{fontSize:11, height:28}}
                      title="Follow-up Call / Notes"
                    >
                      <PhoneCall size={12}/> Follow-up
                    </Button>
                    <Button
                      size="sm"
                      disabled={row.remaining === 0}
                      onClick={() => onAction(row)}
                      style={{fontSize:11, height:28, background: row.remaining > 0 ? '#215b70' : undefined}}
                    >
                      <ArrowUpRight size={12}/> Receive Payment
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

// ─── Tab 2: Owner Payable ─────────────────────────────────────────────────────

function OwnerTab({rows, onAction, onFollowUp}: {rows: OwnerDue[]; onAction: (row: OwnerDue) => void; onFollowUp?: (row: OwnerDue, kind: string) => void}) {
  const [q, setQ] = useState('');
  const sort = useSortState('name');

  const filtered = useMemo(() => {
    let r = rows.filter(o => o.name.toLowerCase().includes(q.toLowerCase()) || o.mobile.includes(q));
    return [...r].sort((a, b) => {
      const mult = sort.dir === 'asc' ? 1 : -1;
      if (sort.col === 'name')      return mult * a.name.localeCompare(b.name);
      if (sort.col === 'vehicles')  return mult * (a.vehicleCount - b.vehicleCount);
      if (sort.col === 'payable')   return mult * (a.totalPayable - b.totalPayable);
      if (sort.col === 'paid')      return mult * (a.paid - b.paid);
      if (sort.col === 'remaining') return mult * (a.remaining - b.remaining);
      return 0;
    });
  }, [rows, q, sort.col, sort.dir]);

  return (
    <>
      <div className="toolbar">
        <Input placeholder="Search owner…" value={q} onChange={e => setQ(e.target.value)} style={{maxWidth:280}}/>
        <span style={{marginLeft:'auto', fontSize:12, color:'#78898e'}}>{filtered.length} owner(s)</span>
      </div>
      <Card style={{overflowX:'auto'}}>
        <table style={{width:'100%', borderCollapse:'collapse'}}>
          <thead>
            <tr>
              <Th label="Owner"          sortKey="name"      sort={sort}/>
              <Th label="Vehicles"       sortKey="vehicles"  sort={sort}/>
              <Th label="Total Payable"  sortKey="payable"   sort={sort}/>
              <Th label="Paid"           sortKey="paid"      sort={sort}/>
              <Th label="Remaining Due"  sortKey="remaining" sort={sort}/>
              <th data-slot="table-head">Status</th>
              <th data-slot="table-head" style={{textAlign:'right'}}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(row => (
              <tr key={row.id} className="click-row">
                <td data-slot="table-cell">
                  <b>{row.name}</b>
                  <small>{row.mobile}</small>
                </td>
                <td data-slot="table-cell">{row.vehicleCount} vehicle(s)</td>
                <td data-slot="table-cell" className="nums">৳{row.totalPayable.toLocaleString('en-US')}</td>
                <td data-slot="table-cell" className="nums" style={{color:'#328562'}}>৳{row.paid.toLocaleString('en-US')}</td>
                <td data-slot="table-cell" className="nums due">
                  {row.remaining > 0 ? `৳${row.remaining.toLocaleString('en-US')}` : <span style={{color:'#9aa6a9'}}>—</span>}
                </td>
                <td data-slot="table-cell">
                  {row.remaining === 0
                    ? <span className="badge badge-good">Cleared</span>
                    : <span className="badge badge-warn">Pending</span>
                  }
                </td>
                <td data-slot="table-cell" style={{textAlign:'right'}}>
                  <div style={{display:'flex',justifyContent:'flex-end',gap:6}}>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onFollowUp?.(row, 'owner')}
                      style={{fontSize:11, height:28}}
                      title="Follow-up Call / Notes"
                    >
                      <PhoneCall size={12}/> Follow-up
                    </Button>
                    <Button
                      size="sm"
                      disabled={row.remaining === 0}
                      onClick={() => onAction(row)}
                      style={{fontSize:11, height:28, background: row.remaining > 0 ? '#215b70' : undefined}}
                    >
                      Make Payment
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

// ─── Tab 3: Driver Payable ────────────────────────────────────────────────────

function DriverTab({rows, onAction, onFollowUp}: {rows: DriverDue[]; onAction: (row: DriverDue) => void; onFollowUp?: (row: DriverDue, kind: string) => void}) {
  const [q, setQ] = useState('');
  const sort = useSortState('name');

  const filtered = useMemo(() => {
    let r = rows.filter(d => d.name.toLowerCase().includes(q.toLowerCase()) || d.vehicleReg.includes(q));
    return [...r].sort((a, b) => {
      const mult = sort.dir === 'asc' ? 1 : -1;
      if (sort.col === 'name')      return mult * a.name.localeCompare(b.name);
      if (sort.col === 'salary')    return mult * (a.salary - b.salary);
      if (sort.col === 'remaining') return mult * (a.remaining - b.remaining);
      return 0;
    });
  }, [rows, q, sort.col, sort.dir]);

  return (
    <>
      <div className="toolbar">
        <Input placeholder="Search driver or vehicle…" value={q} onChange={e => setQ(e.target.value)} style={{maxWidth:280}}/>
        <span style={{marginLeft:'auto', fontSize:12, color:'#78898e'}}>{filtered.length} driver(s)</span>
      </div>
      <Card style={{overflowX:'auto'}}>
        <table style={{width:'100%', borderCollapse:'collapse'}}>
          <thead>
            <tr>
              <Th label="Driver"        sortKey="name"      sort={sort}/>
              <th data-slot="table-head">Vehicle</th>
              <Th label="Salary"        sortKey="salary"    sort={sort}/>
              <th data-slot="table-head">Allowance/Day</th>
              <th data-slot="table-head">Advance</th>
              <th data-slot="table-head">Total Paid</th>
              <Th label="Remaining Due" sortKey="remaining" sort={sort}/>
              <th data-slot="table-head" style={{textAlign:'right'}}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(row => (
              <tr key={row.id} className="click-row">
                <td data-slot="table-cell">
                  <b>{row.name}</b>
                  <small>{row.mobile}</small>
                </td>
                <td data-slot="table-cell" style={{fontSize:11}}>{row.vehicleReg}</td>
                <td data-slot="table-cell" className="nums">৳{row.salary.toLocaleString('en-US')}</td>
                <td data-slot="table-cell" className="nums">৳{row.allowance.toLocaleString('en-US')}</td>
                <td data-slot="table-cell" className="nums">{row.advance > 0 ? `৳${row.advance.toLocaleString('en-US')}` : '—'}</td>
                <td data-slot="table-cell" className="nums" style={{color:'#328562'}}>৳{row.totalPaid.toLocaleString('en-US')}</td>
                <td data-slot="table-cell" className="nums due">
                  {row.remaining > 0 ? `৳${row.remaining.toLocaleString('en-US')}` : <span style={{color:'#9aa6a9'}}>—</span>}
                </td>
                <td data-slot="table-cell" style={{textAlign:'right'}}>
                  <div style={{display:'flex',justifyContent:'flex-end',gap:6}}>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onFollowUp?.(row, 'driver')}
                      style={{fontSize:11, height:28}}
                      title="Follow-up Call / Notes"
                    >
                      <PhoneCall size={12}/> Follow-up
                    </Button>
                    <Button
                      size="sm"
                      disabled={row.remaining === 0}
                      onClick={() => onAction(row)}
                      style={{fontSize:11, height:28, background: row.remaining > 0 ? '#215b70' : undefined}}
                    >
                      Pay Salary
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

// ─── Tab 4: Garage Payable ────────────────────────────────────────────────────

function GarageTab({rows, onAction, onFollowUp}: {rows: GarageDue[]; onAction: (row: GarageDue) => void; onFollowUp?: (row: GarageDue, kind: string) => void}) {
  const [balance,setBalance]=useState('');
  const [q, setQ] = useState('');
  const sort = useSortState('name');

  const filtered = useMemo(() => {
    let r = rows.filter(g => Office.matches(balance,g)&&(
      g.name.toLowerCase().includes(q.toLowerCase()) ||
      g.garageType.toLowerCase().includes(q.toLowerCase())
    ));
    return [...r].sort((a, b) => {
      const mult = sort.dir === 'asc' ? 1 : -1;
      if (sort.col === 'name')      return mult * a.name.localeCompare(b.name);
      if (sort.col === 'bill')      return mult * (a.totalBill - b.totalBill);
      if (sort.col === 'remaining') return mult * (a.remaining - b.remaining);
      return 0;
    });
  }, [balance, rows, q, sort.col, sort.dir]);

  return (
    <>
      <div className="toolbar">
        <Input placeholder="Search garage…" value={q} onChange={e => setQ(e.target.value)} style={{maxWidth:280}}/>
        <Office.BalanceFilter value={balance} onChange={setBalance}/>
        <span style={{marginLeft:'auto', fontSize:12, color:'#78898e'}}>{filtered.length} garage(s)</span>
      </div>
      <Card style={{overflowX:'auto'}}>
        <table style={{width:'100%', borderCollapse:'collapse'}}>
          <thead>
            <tr>
              <Th label="Garage"        sortKey="name"      sort={sort}/>
              <th data-slot="table-head">Type</th>
              <Th label="Total Bill"    sortKey="bill"      sort={sort}/>
              <th data-slot="table-head">Paid</th>
              <Th label="Remaining Due" sortKey="remaining" sort={sort}/>
              <th data-slot="table-head">Status</th>
              <th data-slot="table-head" style={{textAlign:'right'}}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(row => (
              <tr key={row.id} className="click-row">
                <td data-slot="table-cell">
                  <Office.GarageLink id={row.id} name={row.name}/>
                  <small>{row.contactPerson} · {row.mobile}</small>
                </td>
                <td data-slot="table-cell">
                  <span className="badge badge-blue">{row.garageType}</span>
                </td>
                <td data-slot="table-cell" className="nums">৳{row.totalBill.toLocaleString('en-US')}</td>
                <td data-slot="table-cell" className="nums" style={{color:'#328562'}}>৳{row.paid.toLocaleString('en-US')}</td>
                <td data-slot="table-cell" className="nums due">
                  {row.remaining > 0 ? `৳${row.remaining.toLocaleString('en-US')}` : <span style={{color:'#9aa6a9'}}>—</span>}
                  {row.receivable>0&&<small className="block text-green-700">Receivable ৳{row.receivable}</small>}
                </td>
                <td data-slot="table-cell">
                  {row.remaining === 0
                    ? <span className="badge badge-good">Cleared</span>
                    : <span className="badge badge-warn">Pending</span>
                  }
                </td>
                <td data-slot="table-cell" style={{textAlign:'right'}}>
                  <div style={{display:'flex',justifyContent:'flex-end',gap:6}}>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onFollowUp?.(row, 'garage')}
                      style={{fontSize:11, height:28}}
                      title="Follow-up Call / Notes"
                    >
                      <PhoneCall size={12}/> Follow-up
                    </Button>
                    <Button
                      size="sm"
                      disabled={row.remaining === 0}
                      onClick={() => onAction(row)}
                      style={{fontSize:11, height:28, background: row.remaining > 0 ? '#215b70' : undefined}}
                    >
                      Pay Garage
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function DueCollectionPage() {
  const [clients,  setClients]  = useState<ClientDue[]>([]);
  const [owners,   setOwners]   = useState<OwnerDue[]>([]);
  const [drivers,  setDrivers]  = useState<DriverDue[]>([]);
  const [garages,  setGarages]  = useState<GarageDue[]>([]);
  const [employees,setEmployees]=useState<{id:string;name:string;payable:number;receivable:number}[]|null>(null);
  const [loading,  setLoading]  = useState(true);
  const [modal,    setModal]    = useState<ModalTarget>(null);

  // ── Follow-up Modal State ──
  const [followUpTarget, setFollowUpTarget] = useState<{ id: string; name: string; kind: string } | null>(null);
  const [followUpsList, setFollowUpsList] = useState<any[]>([]);
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [nextReminder, setNextReminder] = useState('');
  const [followUpStatus, setFollowUpStatus] = useState('pending');
  const [followUpError, setFollowUpError] = useState('');
  const [submittingFollowUp, setSubmittingFollowUp] = useState(false);

  const loadDues = () => {
    setLoading(true);
    fetchDueCollection(1).then((data: any) => {
      if (data) {
        setClients(Array.isArray(data.clients) ? data.clients : []);
        setOwners(Array.isArray(data.owners) ? data.owners : []);
        setDrivers(Array.isArray(data.drivers) ? data.drivers : []);
        setGarages(Array.isArray(data.garages) ? data.garages : []);
        setEmployees(Array.isArray(data.employees)?data.employees:null);
      }
    }).catch((err) => {
      console.error('Failed to load dues:', err);
    }).finally(() => {
      setLoading(false);
    });
  };

  useEffect(() => {
    loadDues();
  }, []);

  // ── Summary KPIs ────────────────────────────────────────────────────────────
  const customerReceivable = clients.reduce((s, c) => s + c.remaining, 0);
  const ownerPayable       = owners.reduce((s, o) => s + o.remaining, 0);
  const driverPayable      = drivers.reduce((s, d) => s + d.remaining, 0);
  const garagePayable      = garages.reduce((s, g) => s + g.remaining, 0);
  const employeeDue=(employees||[]).reduce((sum,e)=>sum+e.payable+e.receivable,0);
  const garageReceivable=garages.reduce((sum,g)=>sum+(g.receivable||0),0);
  const totalOverdue=customerReceivable+ownerPayable+driverPayable+garagePayable+garageReceivable+employeeDue;

  // ── Payment handlers ────────────────────────────────────────────────────────
  async function handlePayment(form: PaymentForm, amount: number, files:Office.Papers): Promise<string | null> {
    if (!modal) return 'Nothing selected';
    const body = {amount, payment_method: form.method, reference: form.reference, note: form.note, date: form.date};
    try {
      if (modal.kind === 'client') await recordClientCollection(1, modal.row.id, body);
      else if (modal.kind === 'owner') await recordOwnerPayment(1, modal.row.id, body);
      else if (modal.kind === 'driver') await recordDriverPayment(1, modal.row.id, body);
      else {
        const saved=await recordGaragePayment(1,modal.row.id,body);
        const warning=await Office.attach('garage',modal.row.id,files,saved.entryId);
        if(warning)window.alert('Payment recorded. Review files. '+warning);
      }
      await loadDues();   // balances always come from the server
      return null;
    } catch (e: any) {
      return e?.message || 'The payment could not be recorded';
    }
  }

  // ── Follow-up Handlers ──────────────────────────────────────────────────────
  async function handleOpenFollowUp(row: any, kind: string) {
    setFollowUpTarget({ id: row.id, name: row.name, kind });
    setFollowUpError(kind === 'garage' ? 'Follow-ups are recorded against clients, owners and drivers; garages are not supported.' : '');
    setNewNote('');
    setNextReminder('');
    setFollowUpStatus('pending');
    setFollowUpLoading(true);
    try {
      if (kind === 'garage') { setFollowUpsList([]); return; }   // a garage id is not a party id: never show another party's follow-ups
      const partyNumericId = parseInt(String(row.id), 10);
      const res = await fetchDueFollowUps(1, partyNumericId);
      setFollowUpsList(Array.isArray(res) ? res : []);
    } catch {
      setFollowUpsList([]);
    } finally {
      setFollowUpLoading(false);
    }
  }

  async function handleCompleteFollowUp(id: string) {
    try {
      await updateDueFollowUpStatus(1, id, 'Completed');
      setFollowUpsList(list => list.map(f => f.id === id ? { ...f, status: 'Completed' } : f));
      setFollowUpError('');
    } catch (err: any) {
      setFollowUpError(err?.message || 'The follow-up could not be updated');
    }
  }

  async function handleSaveFollowUp() {
    if (!followUpTarget || !newNote.trim() || followUpTarget.kind === 'garage') return;
    setSubmittingFollowUp(true);
    try {
      const partyNumericId = parseInt(String(followUpTarget.id), 10);
      await createDueFollowUp(1, {
        party_id: partyNumericId,
        party_type: ({client: 'Customer', owner: 'Owner', driver: 'Driver'} as Record<string, string>)[followUpTarget.kind] || 'Customer',
        follow_up_date: new Date().toISOString().slice(0, 10),
        contact_method: 'Phone Call',
        notes: newNote,
        status: followUpStatus === 'completed' ? 'Completed' : followUpStatus === 'overdue' ? 'Overdue' : 'Pending',
        next_follow_up_date: nextReminder || null,
      });
      const res = await fetchDueFollowUps(1, partyNumericId);
      setFollowUpsList(Array.isArray(res) ? res : []);
      setNewNote('');
      setNextReminder('');
      setFollowUpError('');
    } catch (err: any) {
      setFollowUpError(err?.message || 'The follow-up could not be saved');
    } finally {
      setSubmittingFollowUp(false);
    }
  }

  return (
    <div className="content">
      {/* Page Header */}
      <div className="page-intro">
        <div>
          <p className="eyebrow">FINANCE</p>
          <h1>Due &amp; Collection</h1>
          <p>Track receivables from clients and payables to owners, drivers, and garages.</p>
        </div>
      </div>

      {/* ── Summary Metrics ───────────────────────────────────────────────── */}
      <div className="kpi-grid-5">
        <Card className="metric">
          <div className="metric-top">
            <span>Customer Receivable</span>
            <span className="metric-icon blue"><CircleDollarSign size={19}/></span>
          </div>
          <strong className="nums" style={{fontSize:22}}>৳{customerReceivable.toLocaleString('en-US')}</strong>
          <small>From {clients.filter(c => c.remaining > 0).length} client(s)</small>
        </Card>

        <Card className="metric">
          <div className="metric-top">
            <span>Owner Payable</span>
            <span className="metric-icon gold"><UserRound size={19}/></span>
          </div>
          <strong className="nums" style={{fontSize:22}}>৳{ownerPayable.toLocaleString('en-US')}</strong>
          <small>To {owners.filter(o => o.remaining > 0).length} owner(s)</small>
        </Card>

        <Card className="metric">
          <div className="metric-top">
            <span>Driver Payable</span>
            <span className="metric-icon purple"><UserRound size={19}/></span>
          </div>
          <strong className="nums" style={{fontSize:22}}>৳{driverPayable.toLocaleString('en-US')}</strong>
          <small>To {drivers.filter(d => d.remaining > 0).length} driver(s)</small>
        </Card>

        <Card className="metric">
          <div className="metric-top">
            <span>Garage Payable</span>
            <span className="metric-icon gray"><Wrench size={19}/></span>
          </div>
          <strong className="nums" style={{fontSize:22}}>৳{garagePayable.toLocaleString('en-US')}</strong>
          <small>To {garages.filter(g => g.remaining > 0).length} garage(s)</small>
        </Card>

        <Card className="metric" style={{borderColor: totalOverdue > 0 ? '#f1c9c4' : '#d4edda', background: totalOverdue > 0 ? '#fdf5f4' : '#f4fdf6'}}>
          <div className="metric-top">
            <span style={{color: totalOverdue > 0 ? '#a05048' : '#328562'}}>Total Outstanding</span>
            <span className="metric-icon" style={{background: totalOverdue > 0 ? '#fbe8e6' : '#e6f4ed', color: totalOverdue > 0 ? '#a85851' : '#328562'}}>
              <AlertCircle size={19}/>
            </span>
          </div>
          <strong className="nums" style={{fontSize:22, color: totalOverdue > 0 ? '#a05048' : '#328562'}}>
            ৳{totalOverdue.toLocaleString('en-US')}
          </strong>
          <small>Payables and receivables combined</small>
        </Card>
      </div>

      {/* ── Tabs ──────────────────────────────────────────────────────────── */}
      <Tabs defaultValue="customer">
        <TabsList style={{marginBottom:16, maxWidth:'100%', overflowX:'auto', whiteSpace:'nowrap', display:'flex', justifyContent:'flex-start'}}>
          <TabsTrigger value="customer">
            Customer Receivable
            {customerReceivable > 0 && (
              <span className="badge badge-bad" style={{marginLeft:6, fontSize:9}}>
                ৳{(customerReceivable/1000).toFixed(0)}K
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="owner">
            Owner Payable
            {ownerPayable > 0 && (
              <span className="badge badge-warn" style={{marginLeft:6, fontSize:9}}>
                ৳{(ownerPayable/1000).toFixed(0)}K
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="driver">
            Driver Payable
            {driverPayable > 0 && (
              <span className="badge badge-warn" style={{marginLeft:6, fontSize:9}}>
                ৳{(driverPayable/1000).toFixed(0)}K
              </span>
            )}
          </TabsTrigger>
          {employees&&<TabsTrigger value="employees">Employee balances</TabsTrigger>}
          <TabsTrigger value="garage">
            Garage Payable
            {garagePayable > 0 && (
              <span className="badge badge-warn" style={{marginLeft:6, fontSize:9}}>
                ৳{(garagePayable/1000).toFixed(0)}K
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="customer">
          <CustomerTab
            rows={clients}
            onAction={row => setModal({kind:'client', row})}
            onFollowUp={handleOpenFollowUp}
          />
          <AgingSummary clients={clients}/>
        </TabsContent>

        <TabsContent value="owner">
          <OwnerTab
            rows={owners}
            onAction={row => setModal({kind:'owner', row})}
            onFollowUp={handleOpenFollowUp}
          />
        </TabsContent>

        <TabsContent value="driver">
          <DriverTab
            rows={drivers}
            onAction={row => setModal({kind:'driver', row})}
            onFollowUp={handleOpenFollowUp}
          />
        </TabsContent>

        {employees&&<TabsContent value="employees">
          <Office.Table title="Employee balances" columns={['Employee','Salary payable','Advance due']}
            rows={employees.map(e=>[e.name,e.payable,e.receivable])}
            first={i=><Link className={Office.link} href={Office.routes.employee+'/'+employees[i].id}>{employees[i].name}</Link>}/>
        </TabsContent>}
        <TabsContent value="garage">
          <GarageTab
            rows={garages}
            onAction={row => setModal({kind:'garage', row})}
            onFollowUp={handleOpenFollowUp}
          />
        </TabsContent>
      </Tabs>

      {/* ── Payment Modal ──────────────────────────────────────────────────── */}
      <PaymentModal
        key={modal?modal.kind+modal.row.id:'closed'} target={modal}
        onClose={() => setModal(null)}
        onConfirm={handlePayment}
      />

      {/* ── Due Follow-up Dialog ───────────────────────────────────────────── */}
      <Dialog open={!!followUpTarget} onOpenChange={o => { if (!o) setFollowUpTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle style={{display:'flex',alignItems:'center',gap:8}}>
              <PhoneCall size={18} style={{color:'#1677ff'}}/> Due Follow-up & Call Log
            </DialogTitle>
            <p style={{fontSize:12,color:'#78898e',margin:0}}>
              {followUpTarget?.name} ({followUpTarget?.kind?.toUpperCase()})
            </p>
          </DialogHeader>

          <div style={{display:'flex',flexDirection:'column',gap:12,paddingTop:4}}>
            {/* History list */}
            <div>
              <span style={{fontSize:11,fontWeight:700,color:'#64748b',textTransform:'uppercase',letterSpacing:.5,display:'block',marginBottom:6}}>
                Previous Follow-ups & Notes ({followUpsList.length})
              </span>
              <div style={{maxHeight:160,overflowY:'auto',display:'flex',flexDirection:'column',gap:6,border:'1px solid #e2e8f0',borderRadius:8,padding:8,background:'#f8fafc'}}>
                {followUpLoading ? (
                  <div style={{padding:12,textAlign:'center',fontSize:12,color:'#94a3b8'}}>Loading follow-ups...</div>
                ) : followUpsList.length === 0 ? (
                  <div style={{padding:12,textAlign:'center',fontSize:12,color:'#94a3b8'}}>No follow-up notes logged yet.</div>
                ) : (
                  followUpsList.map((f: any, idx: number) => (
                    <div key={f.id || idx} style={{padding:8,borderRadius:6,background:'#fff',border:'1px solid #f1f5f9',fontSize:12}}>
                      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:3}}>
                        <span style={{fontWeight:700,color:'#0f172a'}}>{f.followUpDate || f.followup_date || 'Recent'}</span>
                        <span style={{
                          fontSize:10,fontWeight:700,padding:'1px 6px',borderRadius:4,
                          background: f.status === 'Completed' ? '#e6f9f0' : f.status === 'Overdue' ? '#fee4e2' : '#eff6ff',
                          color: f.status === 'Completed' ? '#10b981' : f.status === 'Overdue' ? '#ef4444' : '#1677ff',
                        }}>
                          {f.status?.toUpperCase()}
                        </span>
                      </div>
                      <p style={{margin:0,color:'#475569',fontSize:11.5}}>{f.notes}</p>
                      {(f.nextFollowUpDate || f.next_reminder_date) && (
                        <small style={{color:'#f79009',display:'block',marginTop:2}}>Next follow-up: {f.nextFollowUpDate || f.next_reminder_date}</small>
                      )}
                      {f.status !== 'Completed' && (
                        <Button variant="outline" size="sm" onClick={() => handleCompleteFollowUp(f.id)}>Mark completed</Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* New Follow-up entry form */}
            <div style={{display:'flex',flexDirection:'column',gap:8,borderTop:'1px solid #e2e8f0',paddingTop:10}}>
              <span style={{fontSize:11,fontWeight:700,color:'#0f172a'}}>Log New Follow-up Call / Visit</span>
              <textarea
                rows={2}
                placeholder="Client promised payment by Thursday..."
                value={newNote}
                onChange={e => setNewNote(e.target.value)}
                style={{
                  width:'100%',padding:'8px 10px',borderRadius:6,
                  border:'1px solid #cbd5e1',fontSize:12,fontFamily:'inherit',resize:'none'
                }}
              />

              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
                <label style={{fontSize:11,fontWeight:600,color:'#475569',display:'flex',flexDirection:'column',gap:3}}>
                  Status
                  <Select value={followUpStatus} onValueChange={setFollowUpStatus}>
                    <SelectTrigger><SelectValue/></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="overdue">Overdue</SelectItem>
                    </SelectContent>
                  </Select>
                </label>

                <label style={{fontSize:11,fontWeight:600,color:'#475569',display:'flex',flexDirection:'column',gap:3}}>
                  Next Reminder Date
                  <Input type="date" value={nextReminder} onChange={e => setNextReminder(e.target.value)}/>
                </label>
              </div>

              {followUpError && <div role="alert" style={{background:'#fef3f2',border:'1px solid #fecdca',color:'#b42318',borderRadius:8,padding:'8px 12px',fontSize:12.5,marginBottom:8}}>{followUpError}</div>}
              <Button
                size="sm"
                onClick={handleSaveFollowUp}
                disabled={submittingFollowUp || !newNote.trim()}
                style={{marginTop:4,background:'#1677ff'}}
              >
                {submittingFollowUp ? 'Saving...' : 'Save Follow-up'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
