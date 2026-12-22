'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ArrowLeft,Plus} from 'lucide-react';
import {apiRequest} from '@/lib/api';
import {fileUrl,deleteFile,type AttachmentItem} from '@/lib/files';
import {FormDialog} from '@/components/features/finance/common';
import {PersonForm,Directory,type Person,type Rights} from './directory';
import {office,Field,Input,Button,Pick,Table,Tabs,Stats,Notice,today,panel,grid,control,link,errText,taka,attach,blankPapers,PapersInput,routes,titles,SmartSelect,Sides,type Kind,type Item} from './shared';

type Row={id:number;account:string;date:string;period:string;description:string;reference:string;method:string;type:string;source:string;balance:string;delta:string;amount:string|null;transaction:string;vehicle:string;evidence:string[];reversed:boolean;canReverse:boolean};
type Job={id:number;vehicleId?:number;number:string;date:string;vehicle:string;mechanic:string;service:string;description:string;parts:string;items:Item[];status:string;cost:string;labour:string;partsCost:string};
type Statement={info:Person & {mechanic:string;contact_person:string};rights:Rights;history:Row[];jobs:Job[];
  documents:(AttachmentItem & {job?:number})[];accounts:{id:number;name:string;account_type:string}[];
  balances:Record<string,string>;payable:string|null;receivable:string|null;changes:{at:string;actor:string;values:Record<string,unknown>}[]};
type Finish=(message:string)=>void;
const plain=(s:string)=>(s||'').replace(/^office_/,'').replaceAll('_',' ');
const category=(r:Row)=>r.source?.startsWith('office_')?plain(r.source):plain(r.type);
const standard={opening:'Opening balance',pay:'Pay outstanding',collect:'Collect outstanding',custom_payment:'Custom payment',custom_receipt:'Custom receipt',refund_sent:'Send refund',refund_received:'Receive refund',increase:'Increase balance',decrease:'Reduce balance'};
const payroll={salary:'Post monthly salary',advance:'Issue advance',recover:'Recover advance from salary',bonus:'Bonus',allowance:'Allowance',overtime:'Overtime',deduction:'Deduction'};

function Entry({kind,data,initial,finish,close}:{kind:Kind;data:Statement;initial:string;finish:Finish;close:()=>void}){
  const staff=kind==='employee';
  const actions:Record<string,string>=staff?{...payroll,...standard}:standard;
  const [action,choose]=useState(initial);
  const [period,setMonth]=useState(new URLSearchParams(window.location.search).get('month')||today().slice(0,7));
  const [side,setSide]=useState(initial==='collect'?'receivable':'payable');
  const [date,setDate]=useState(today),[purpose,setPurpose]=useState(actions[action]),[notes,setNotes]=useState('');
  const [reference,setRef]=useState(''),[amount,setAmount]=useState(''),[recovery,setRecovery]=useState('');
  const [method,setMethod]=useState('Cash'),[account,setAccount]=useState('');
  const [vehicle,setVehicle]=useState('');
  const vehicles=new Map(data.jobs.filter(j=>j.vehicleId).map(j=>[j.vehicleId,j.vehicle]));
  const [papers,setPapers]=useState(blankPapers);
  const cash=['advance','pay','collect','custom_payment','custom_receipt','refund_received','refund_sent'].includes(action);
  const adjusting=['opening','increase','decrease'].includes(action);
  const salary=action==='salary',pay=action==='pay',collect=action==='collect';
  const other=['owner','driver','client'].includes(kind);
  const recover=staff&&pay;
  return <FormDialog wide open title={data.info.name+' · Financial entry'} onOpenChange={close} submitLabel="Post entry"
    onSubmit={async()=>{
      if(!purpose.trim()||!date||(!salary&&!(Number(amount)>0))||(staff&&!period))return 'Enter the amount, date and purpose.';
      if((cash||action==='opening')&&!reference.trim())return 'Enter a unique reference.';
      const saved=await office(kind+'/'+data.info.id+'/entries',{date,purpose,notes,reference,action,side,amount:salary?'0':amount,
        period:staff?period:'',recovery:recover&&recovery?recovery:'0',method,vehicle_id:vehicle?Number(vehicle):null,account_id:cash&&account?Number(account):null});
      const warning=await attach(kind,data.info.id,papers,saved.entryId);
      finish(warning?'Posted. Review supporting files. '+warning:'Entry recorded.');
      return null;
    }}>
    <div className={grid}>
      <Field title="Action"><SmartSelect aria-label="Action" value={action} onChange={a=>{
        choose(a);setPurpose(actions[a]);setSide(a==='collect'?'receivable':'payable');setAmount('');setRecovery('');setAccount('');
      }}>{Object.entries(actions).map(([k,v])=><option key={k} value={k}>{v}</option>)}</SmartSelect></Field>
      <Field title="Effective date"><Input type="date" value={date} onChange={e=>setDate(e.target.value)}/></Field>
      {staff&&<Field title="Month"><Input type="month" value={period} onChange={e=>setMonth(e.target.value)}/></Field>}
      {adjusting&&<Sides value={side} onChange={setSide} more={other}/>}
      {other&&(pay||collect)&&<Field title="Balance"><select className={control} value={side} onChange={e=>setSide(e.target.value)}>
        <option value={pay?'payable':'receivable'}>{pay?'Payable':'Receivable'}</option><option value={pay?'other_payable':'other_receivable'}>Other balance</option></select></Field>}
      {salary?<p className="text-sm">Monthly salary {taka(Number(data.info.monthly_salary))}</p>:
        <Field title={cash?'Cash amount (৳)':'Amount (৳)'}><Input type="number" min="0.01" step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></Field>}
      {recover&&<Field title="Advance recovery from salary (৳)"><Input type="number" min="0" step=".01" value={recovery} onChange={e=>setRecovery(e.target.value)}/></Field>}
      <Pick title="Purpose" options={[...Object.values(actions),...data.history.map(r=>r.description)]} value={purpose} onChange={setPurpose} custom/>
      <Field title="Reference"><Input value={reference} onChange={e=>setRef(e.target.value)}/></Field>
      {kind==='garage'&&vehicles.size>0&&<Field title="Vehicle (optional)"><SmartSelect aria-label="Service vehicle" value={vehicle} onChange={setVehicle}>
        <option value="">All vehicles</option>{Array.from(vehicles).map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </SmartSelect></Field>}
      {cash&&<><Pick title="Method" options={['Cash','Bank Transfer','Mobile Banking']} value={method} onChange={v=>{setMethod(v);setAccount('')}}/>
        <Field title="Account"><SmartSelect aria-label="Account" value={account} onChange={setAccount}><option value="">Default account</option>{data.accounts.map(a=><option key={a.id} value={a.id}>{a.name} · {a.account_type}</option>)}</SmartSelect></Field></>}
      <Field title="Notes"><textarea className={control} value={notes} onChange={e=>setNotes(e.target.value)}/></Field>
      <p className="col-span-full rounded-md bg-blue-50 p-3 text-sm text-blue-900">{!cash?'This changes the balance only. No money moves.':pay||collect?'This settles an existing balance.':action==='advance'?'This increases the outstanding advance.':'This records a separate cash transaction and leaves existing balances unchanged.'}
        {recover&&' Total salary reduction '+taka(Number(amount)+Number(recovery))}</p>
      {data.rights.edit&&<PapersInput value={papers} onChange={setPapers} categories={data.documents.map(d=>d.category)}/>}
    </div>
  </FormDialog>
}

function GarageContact({data,finish,close}:{data:Statement;finish:Finish;close:()=>void}){
  const p=data.info;
  const [form,set]=useState({mobile:p.phone,email:p.email,contact_person:p.contact_person,mechanic:p.mechanic,address:p.address});
  return <FormDialog open title="Garage contacts" onOpenChange={close} submitLabel="Save changes" onSubmit={async()=>{
    await apiRequest('/orgs/1/tasin-garages/'+p.id+'/contact',{method:'PUT',body:JSON.stringify(form)});
    finish('Contacts saved.');return null;
  }}><div className="grid gap-3">{(Object.keys(form) as (keyof typeof form)[]).map(k=>k==='mechanic'?
    <Pick key={k} title="Mechanic" value={form[k]} options={data.jobs.map(j=>j.mechanic)} custom onChange={mechanic=>set({...form,mechanic})}/>:
    <Field key={k} title={plain(k)}><Input value={form[k]||''} onChange={e=>set({...form,[k]:e.target.value})}/></Field>)}</div></FormDialog>
}

export function Profile({kind,id}:{kind:Kind;id:string}){
  const path=kind+'/'+encodeURIComponent(id);
  const [data,set]=useState<Statement|null>(null),[version,reload]=useState(0);
  const [message,notify]=useState(''),[modal,show]=useState(''),[tab,select]=useState('Overview');
  const [vehicle,setVehicle]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[filter,search]=useState('');
  const [reason,setReason]=useState(''),[target,pick]=useState<number>(),[papers,setPapers]=useState(blankPapers);
  const [remove,mark]=useState('');
  useEffect(()=>{
    let active=true;
    office(path+'/statement').then(s=>{if(active)set(s)}).catch(e=>{if(active){notify(errText(e));set(null)}});
    return ()=>{active=false}
  },[version,path]);
  useEffect(()=>{
    const action=new URLSearchParams(location.search).get('action');
    if(kind==='employee'&&(action==='salary'||action==='pay'))show(action);
  },[kind,id]);
  const close=()=>{show('');setReason('');pick(undefined);mark('');setPapers(blankPapers())};
  const finish=(msg:string)=>{close();notify(msg);reload(n=>n+1)};
  if(!data)return <Notice message={message||'Loading profile…'}/>;
  const {info:p,documents,rights,history,jobs,changes}=data;
  const garage=kind==='garage',staff=kind==='employee',financial=data.payable!==null;
  const tabs=['Overview',...(financial?['Financial history']:[]),'Documents',...(garage?['Maintenance history']:staff?['Attendance & leave']:[])];
  const showRow=(r:Job|Row)=>(!vehicle||vehicle===r.vehicle)&&(!from||r.date>=from)&&(!to||r.date<=to)&&JSON.stringify(r).toLowerCase().includes(filter.toLowerCase().trim());
  const work=jobs.filter(showRow),ledger=history.filter(showRow);
  const scope=p.code+' · '+p.name+' · '+[vehicle,from,to,filter].filter(Boolean).join(' · ');
  const filesFor=(id:number)=>documents.filter(d=>d.job===id);
  const fileLinks=(ids:string[])=>documents.filter(d=>ids.includes(d.id)).map(d=><a className={link} key={d.id} href={fileUrl(d.urls.view)} target="_blank" rel="noopener noreferrer">{d.description||d.fileName}</a>);
  const fileBtn=(entry?:number)=><button className={link} onClick={()=>{pick(entry);show('upload')}}>Attach</button>;
  const counted=jobs.filter(j=>!['Cancelled','Canceled'].includes(j.status));
  const paid=history.filter(r=>r.type==='payment'&&!r.reversed).reduce((n,r)=>n+Number(r.amount||-Number(r.delta)),0);
  const back=garage?'/maintenance':routes[kind].replace('/balances','');
  const details={Phone:p.phone,Email:p.email,Address:p.address,'Contact person':p.contact_person,Mechanic:p.mechanic,Department:p.department,Designation:p.designation,'Joining date':p.joining_date,'Emergency contact':p.emergency_contact};
  return <main className="grid min-w-0 grid-cols-1 gap-4 text-slate-900">
    <header className="flex flex-wrap items-center gap-3">
      <Link className={link} href={back} aria-label="Back to list"><ArrowLeft/></Link>
      {p.thumbUrl&&<img className="size-16 rounded-xl object-cover" src={fileUrl(p.thumbUrl)} alt=""/>}
      <div className="min-w-0 flex-1"><h1 className="break-words text-xl font-bold">{p.name}</h1><p className="text-sm">{p.code} {typeof p.active==='boolean'&&(p.active?' · Active':' · Inactive')}</p></div>
      {rights.edit&&(staff||garage||kind==='supplier')&&<button className={link} onClick={()=>show('edit')}>Edit profile</button>}
      {rights.approve&&<Button onClick={()=>show('opening')}><Plus size={16}/> Financial entry</Button>}
    </header>
    <Notice message={message}/>
    {financial&&<Stats items={[[staff?'Salary payable':'We owe them',taka(Number(data.payable))],[staff?'Outstanding advance':'They owe us',taka(Number(data.receivable))],
      ...(staff?[['Monthly salary',taka(Number(p.monthly_salary))] as [string,string]]:[]),
      ...(garage?([['Vehicles serviced',new Set(counted.map(j=>j.vehicle).filter(Boolean)).size],['Service cost',taka(counted.reduce((n,j)=>n+Number(j.cost),0))],['Paid',taka(paid)]] as [string,string|number][]):[])]}/>}
    <Tabs values={tabs} value={tab} select={v=>{select(v);search('');setVehicle('')}}/>
    {tab==='Overview'&&<>
      <dl className={panel+' '+grid}>{Object.entries(details).map(([label,value])=>value&&<div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="break-words text-sm font-semibold">{value}</dd></div>)}</dl>
      {financial&&<Table title="Current balances" scope={scope} columns={['Account','Outstanding (৳)']} rows={Object.entries(data.balances).map(([a,b])=>[plain(a),b])} allow={rights.export}/>}
      {changes.length>0&&<Table title={staff?'Employment history':'Changes'} scope={scope} allow={rights.export} columns={['Date','Updated by','Details']}
        rows={changes.map(c=>[c.at,c.actor,Object.entries(c.values).filter(([k,v])=>v!=null&&v!==''&&k!=='id').map(([k,v])=>plain(k)+' · '+v).join(' / ')])}/>}
    </>}
    {tab==='Attendance & leave'&&<Directory kind="employee" only={p.id}/>}
    {(tab==='Financial history'||tab==='Maintenance history')&&<div className={panel+' flex flex-wrap items-end gap-3'}>
      <Field title="From"><Input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></Field>
      <Field title="To"><Input type="date" value={to} onChange={e=>setTo(e.target.value)}/></Field>
      {garage&&<Field title="Vehicle"><SmartSelect aria-label="Vehicle" value={vehicle} onChange={setVehicle}><option value="">All vehicles</option>{Array.from(new Set([...jobs,...history].map(j=>j.vehicle).filter(Boolean))).map(v=><option key={v}>{v}</option>)}</SmartSelect></Field>}
      <Field title="Search"><Input value={filter} placeholder="Purpose, type or reference" onChange={e=>search(e.target.value)}/></Field>
      <button className={link} onClick={()=>{setFrom('');setTo('');search('');setVehicle('')}}>Reset</button>
    </div>}
    {tab==='Financial history'&&<Table title={titles[kind]+' statement'} scope={scope} allow={rights.export}
      columns={['Date','Account','Type','Purpose','Change (৳)','Balance (৳)','Cash (৳)','Method','Reference','Transaction','Month','Vehicle','Entry']}
      rows={ledger.map(r=>[r.date,plain(r.account),category(r)+(r.reversed?' (reversed)':''),r.description,r.delta,r.balance,r.amount||'',r.method,r.reference,r.transaction,r.period,r.vehicle,r.id])}
      actions={i=><div className="grid gap-1 text-xs">{fileLinks(ledger[i].evidence)}{rights.edit&&fileBtn(ledger[i].id)}
        {ledger[i].canReverse&&<button className="text-red-700" onClick={()=>{pick(ledger[i].id);show('reverse')}}>Reverse</button>}</div>}/>}
    {tab==='Maintenance history'&&<Table title="Vehicle service report" scope={scope} allow={rights.export}
      columns={['Date','Vehicle','Job','Service','Mechanic','Details','Items','Parts (৳)','Labour (৳)','Total (৳)','Status']}
      rows={work.map(j=>[j.date,j.vehicle,j.number,j.service,j.mechanic,j.description,[j.parts,...(j.items||[]).map(r=>r.kind+' · '+r.name+' '+r.quantity+' × '+r.rate)].filter(Boolean).join(', '),j.partsCost,j.labour,j.cost,j.status])}
      actions={i=><div className="grid gap-2">{fileLinks(filesFor(work[i].id).map(d=>d.id))}</div>}/>}
    {tab==='Documents'&&<>
      {rights.edit&&<div>{fileBtn()}</div>}
      <Table title="Documents" columns={['Document','Category','Job or entry','Uploaded','By']} rows={documents.map(d=>[d.description||d.fileName,d.category,jobs.find(j=>j.id===d.job)?.number||history.filter(r=>r.evidence.includes(d.id)).map(r=>r.reference||'#'+r.id).join(', '),d.uploadedAt,d.uploadedBy])}
        actions={i=>{const d=documents[i];return <div className="flex gap-2 text-xs">
          <a className={link} href={fileUrl(d.urls.view)} target="_blank" rel="noopener noreferrer">Preview</a><a className={link} href={fileUrl(d.urls.download)}>Download</a>
          {rights.delete&&<button className="text-red-700" onClick={()=>{mark(d.id);show('delete')}}>Delete</button>}</div>}}/>
    </>}
    {modal==='edit'&&(kind==='employee'||kind==='supplier')&&<PersonForm kind={kind} items={[p]} person={p} rights={rights} finish={finish} close={close}/>}
    {modal==='edit'&&garage&&<GarageContact data={data} finish={finish} close={close}/>}
    {rights.approve&&['opening','salary','pay'].includes(modal)&&<Entry kind={kind} data={data} initial={modal} finish={finish} close={close}/>}
    {modal==='upload'&&<FormDialog open title={'Upload documents'+(target?' for entry #'+target:'')} onOpenChange={close} submitLabel="Upload" onSubmit={async()=>{
      if(!papers.files.length)return 'Select a document.';
      const warning=await attach(kind,p.id,papers,target);finish(warning||'Documents uploaded.');return null;
    }}><PapersInput value={papers} onChange={setPapers} categories={documents.map(d=>d.category)}/></FormDialog>}
    {modal==='delete'&&<FormDialog open title="Delete document?" onOpenChange={close} submitLabel="Delete" onSubmit={async()=>{
      await deleteFile(remove);finish('Document deleted.');return null;
    }}>This removes {documents.find(d=>d.id===remove)?.fileName}.</FormDialog>}
    {modal==='reverse'&&<FormDialog open title={'Reverse entry #'+target} onOpenChange={close} submitLabel="Reverse entry" onSubmit={async()=>{
      if(!reason.trim())return 'Enter a reason.';
      await office(path+'/entries/'+target+'/reverse',{reason});finish('Reversal posted.');return null;
    }}><Field title="Reason for reversal"><Input value={reason} onChange={e=>setReason(e.target.value)}/></Field></FormDialog>}
  </main>
}
