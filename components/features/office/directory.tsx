"use client";
import {useState,useCallback,useEffect} from 'react';
import Link from 'next/link';
import {UsersRound,Plus,Building2,ChevronLeft,ChevronRight,FileCheck2} from 'lucide-react';
import {Card} from '@/components/ui/card';
import {FormDialog} from '@/components/features/finance/common';
import {fileUrl,uploadPendingPhoto} from '@/lib/files';
import {office,Field,Input,Button,Pick,Table,Tabs,Stats,Notice,today,panel,grid,control,link,errText,taka,attach,Openings,blankPapers,PapersInput,linkOpenings,payloadFor,routes,type Opening,SmartSelect} from './shared';

export type RecordKind='employee'|'supplier';
export type Rights={create:boolean;edit:boolean;approve:boolean;export:boolean;delete:boolean};
export type Person={id:number;code:string;name:string;phone:string;email:string;address:string;department:string;designation:string;emergency_contact:string;active:boolean;joining_date:string;monthly_salary?:string;thumbUrl?:string;attendance:string;payable?:string;receivable?:string;posted?:string;paid?:string};
type Day={employee:number;date:string;status:string;check_in:string|null;check_out:string|null};
type Leave={id:number;employee:number;dates:string[];category:string;status:string;decision:string;reason:string};
type Rule={name:string;id:number;entitlement:number|null;start:string|null;end:string|null};
type Data={items:Person[];rights:Rights;attendance:Day[];leaves:Leave[];types:Rule[]};
const statuses=['Present','Absent','Late','Half-day','Leave','Holiday'];
const stamp=(value:string|null)=>value?.slice(0,16)||'';
const amount=(v?:string)=>Number(v||0);
const fullname=(person:Person)=>person.code+' · '+person.name;

export function PersonForm({kind,items,person,rights,finish,close}:{kind:RecordKind;items:Person[];person?:Person;rights:Rights;finish:(message:string,id:number)=>void;close:()=>void}){
  const staff=kind==='employee';
  const [d,set]=useState({name:person?.name||'',phone:person?.phone||'',email:person?.email||'',address:person?.address||'',designation:person?.designation||'',department:person?.department||'',joining_date:person?.joining_date||'',monthly_salary:person?.monthly_salary||'',active:person?.active??true,emergency_contact:person?.emergency_contact||''});
  const [balances,setBalances]=useState<Opening[]>([]);
  const [papers,setPapers]=useState(blankPapers);
  const [photo,setPhoto]=useState<File|null>(null);
  const input=(k:Exclude<keyof typeof d,'active'>,title:string,type='text')=><Field title={title}><Input value={d[k]} type={type} step={type==='number'?'.01':undefined} onChange={e=>set({...d,[k]:e.target.value})}/></Field>;
  return <FormDialog wide open title={(person?'Edit ':'Add ')+(staff?'employee':'supplier or mechanic')} onOpenChange={()=>close()} submitLabel="Save record"
    onSubmit={async()=>{
      if(!d.name.trim()||!d.phone.trim()||(staff&&!d.joining_date))return 'Complete the required fields.';
      const payload={...d,monthly_salary:staff&&rights.approve?d.monthly_salary||'0':null,joining_date:d.joining_date||null,openings:payloadFor(balances)};
      const saved=await office('directory/'+kind+(person?'/'+person.id:''),payload,person?'PUT':'POST');
      const issues=[await linkOpenings(kind,saved,balances),await attach(kind,saved.id,papers)];
      if(photo)issues.push(await uploadPendingPhoto(kind,saved.id,photo));
      finish(issues.some(Boolean)?'Saved. Review documents in the profile. '+issues.filter(Boolean).join(' '):'Record saved.',saved.id);
      return null;
    }}>
    <div className="grid gap-3 sm:grid-cols-2">
      {input('name','Name *')}{input('phone','Mobile *','tel')}{input('email','Email','email')}{input('address','Address')}
      <Pick title={staff?'Designation':'Business type'} value={d.designation} custom options={[...(staff?[]:['Vendor','Supplier','Mechanic']),...items.map(p=>p.designation)]} onChange={designation=>set({...d,designation})}/>
      {staff&&<>
        <Pick title="Department" value={d.department} custom options={items.map(p=>p.department)} onChange={department=>set({...d,department})}/>
        {input('joining_date','Joining date *','date')}{input('emergency_contact','Emergency contact')}
        {rights.approve&&input('monthly_salary','Monthly salary (৳)','number')}
        <Field title="Profile photograph"><Input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setPhoto(e.target.files?.[0]||null)}/></Field>
      </>}
      <Field title="Status"><select className={control} value={d.active?'Active':'Inactive'} onChange={e=>set({...d,active:e.target.value==='Active'})}><option>Active</option><option>Inactive</option></select></Field>
      {!person&&rights.approve&&<Openings value={balances} onChange={setBalances}/>}
      {(!staff||rights.edit)&&<PapersInput value={papers} onChange={setPapers}/>}
    </div>
  </FormDialog>
}

const marks:Record<string,[string,string,string]>={
  Present:['P','#dcfce7','#166534'], Absent:['A','#fee2e2','#991b1b'],
  Late:['L','#fef9c3','#854d0e'], 'Half-day':['½','#dbeafe','#1e40af'],
  Leave:['LV','#ede9fe','#6b21a8'], Holiday:['H','#ccfbf1','#115e59'],
  Unmarked:['–','#f8fafc','#94a3b8']
};

function Register({people,dates,day,select,edit,bulk}:{
  people:Person[];dates:Day[];day:string;select:(value:string)=>void;edit?:(row:Day)=>void;bulk:()=>void
}){
  const [year,month]=day.slice(0,7).split('-').map(Number);
  const first=new Date(year,month-1,1);
  const days=Array.from({length:new Date(year,month,0).getDate()},(_,i)=>day.slice(0,8)+String(i+1).padStart(2,'0'));
  const records=new Map(dates.map(row=>[row.employee+'-'+row.date,row]));
  const shift=(delta:number)=>{
    const next=new Date(year,month-1+delta,1);
    select([next.getFullYear(),String(next.getMonth()+1).padStart(2,'0'),'01'].join('-'));
  };
  return <Card style={{padding:16,minWidth:0}}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 style={{fontSize:15,fontWeight:750,color:'#0f172a'}}>Monthly Attendance Register — {first.toLocaleString('default',{month:'long',year:'numeric'})}</h3>
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" aria-label="Previous month" onClick={()=>shift(-1)}><ChevronLeft size={14}/></Button>
          <Button size="sm" variant="outline" aria-label="Next month" onClick={()=>shift(1)}><ChevronRight size={14}/></Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" aria-label="Register date" value={day} style={{width:158}} onChange={e=>{if(e.target.value)select(e.target.value)}}/>
        {edit&&<Button onClick={bulk} style={{background:'#1677ff'}}><FileCheck2 size={15}/> Mark Attendance</Button>}
      </div>
    </div>
    <div style={{overflowX:'auto'}}>
      <table style={{width:'100%',borderCollapse:'collapse',fontSize:12,textAlign:'left'}}>
        <thead><tr className="h-[38px] border-b border-slate-200 bg-slate-50">
          <th className="sticky left-0 z-10 bg-slate-50 px-3">Employee</th>
          <th className="px-2">Department</th>
          {days.map((date,i)=><th key={date} className="min-w-7 text-center">
            <button type="button" aria-label={'Select '+date} aria-pressed={date===day} onClick={()=>select(date)}
              className={date===day?'size-6 rounded bg-blue-600 text-white':'size-6 hover:text-blue-600'}>{i+1}</button>
          </th>)}
          {['Present','Absent','Leave'].map(s=><th className="px-2 text-center" key={s}>{s}</th>)}
        </tr></thead>
        <tbody>{people.map(p=>{
          const totals:Record<string,number>={};
          return <tr key={p.id} className="h-10 border-b border-slate-100">
            <td className="sticky left-0 z-10 min-w-32 bg-white px-3 font-bold">{p.name}<span className="block text-[10px] text-slate-500">{p.phone}</span></td>
            <td className="px-2 text-[11px] text-slate-500">{p.department}</td>
            {days.map(date=>{
              const row=records.get(p.id+'-'+date);
              const status=row?.status||'Unmarked';
              totals[status]=(totals[status]||0)+1;
              const [letter,background,color]=marks[status];
              return <td key={date} className={'px-0.5 py-1.5 text-center '+(date===day?'bg-blue-50':'')}>
                <button type="button" disabled={!edit||date<p.joining_date}
                  aria-label={p.name+' '+date+' '+status}
                  title={[status,stamp(row?.check_in||null),stamp(row?.check_out||null)].join(' ')}
                  onClick={()=>edit?.(row||{employee:p.id,date,status:'Present',check_in:null,check_out:null})}
                  style={{width:22,height:22,lineHeight:'22px',borderRadius:4,fontSize:10,fontWeight:700,background,color}}>{letter}</button>
              </td>
            })}
            {['Present','Absent','Leave'].map(s=><td key={s} style={{color:marks[s][2]}} className="px-2 text-center font-bold">{totals[s]||0}</td>)}
          </tr>
        })}</tbody>
      </table>
    </div>
    {!people.length&&<p className="p-6 text-center text-sm text-slate-500">No employees match this filter.</p>}
    <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">{statuses.map(s=><span key={s}><b style={{background:marks[s][1],color:marks[s][2]}} className="mr-1 inline-block w-6 rounded py-1 text-center">{marks[s][0]}</b>{s}</span>)}</div>
  </Card>
}

function DayForm({row,person,eligible=[],refresh,close}:{row:Day;person?:Person;eligible?:Person[];refresh:()=>void;close:()=>void}){
  const [chosen,setChosen]=useState<number[]>([]);
  const [status,setStatus]=useState(row.status);
  const [start,setStart]=useState(stamp(row.check_in));
  const [end,setEnd]=useState(stamp(row.check_out));
  const worked=['Present','Late','Half-day'].includes(status);
  return <FormDialog open title={person?'Attendance · '+person.name:'Mark Employee Attendance'} description={row.date} submitLabel="Save attendance" onOpenChange={close} disabled={!status||(!person&&!chosen.length)} onSubmit={async()=>{
    const entry={date:row.date,status,check_in:worked&&start||null,check_out:worked&&end||null};
    if(person)await office('attendance/'+person.id,entry,'PUT');
    else await office('attendance-batch',{...entry,employees:chosen},'PUT');
    refresh();return null;
  }}>
    {!person&&<fieldset className="col-span-full text-sm">
      <legend className="mb-2 font-semibold">Unmarked active employees ({eligible.length})</legend>
      {!eligible.length?<p>Everyone eligible is marked. Select a day in the register to edit it.</p>:<>
        <label className="flex items-center gap-2 py-2 font-medium"><input type="checkbox" checked={chosen.length===eligible.length}
          onChange={e=>setChosen(e.target.checked?eligible.map(p=>p.id):[])}/>Select all ({chosen.length} selected)</label>
        <div className="max-h-44 overflow-y-auto rounded border border-slate-200">
          {eligible.map(p=><label key={p.id} className="flex items-center gap-2 px-3 py-2">
            <input type="checkbox" checked={chosen.includes(p.id)} onChange={e=>setChosen(e.target.checked?[...chosen,p.id]:chosen.filter(id=>id!==p.id))}/>{fullname(p)}
          </label>)}
        </div>
      </>}
    </fieldset>}
    <Pick title="Attendance status" value={status} onChange={setStatus} options={statuses}/>
    {worked&&<><Field title="Check-in"><Input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)}/></Field>
      <Field title="Check-out"><Input type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)}/></Field></>}
  </FormDialog>
}

function LeaveForm({data,people,policy,close,refresh}:{data:Data;people:Person[];policy:boolean;close:()=>void;refresh:()=>void}){
  const [person,setPerson]=useState(people.length===1?String(people[0].id):'');
  const [name,setName]=useState(''), [count,setCount]=useState(''), [start,setStart]=useState(''), [end,setEnd]=useState('');
  const [dates,setDates]=useState<string[]>([]), [reason,setReason]=useState('');
  function pick(value:string){
    setName(value);
    const rule=data.types.find(t=>t.name===value);
    setCount(String(rule?.entitlement??''));setStart(rule?.start||'');setEnd(rule?.end||'');
  }
  return <FormDialog open title={policy?'Configure leave type':'Request leave'} submitLabel={policy?'Save entitlement':'Submit request'} onOpenChange={close} onSubmit={async()=>{
    if(!name)return 'Choose a leave type.';
    if(policy)await office('leave-types',{name,entitlement:count===''?null:count,start:start||null,end:end||null});
    else{
      if(!person||!dates.length||!reason.trim())return 'Select an employee, dates and a reason.';
      await office('leave/'+person,{dates,reason,category_id:data.types.find(t=>t.name===name)?.id});
    }
    refresh();return null;
  }}>
    {!policy&&<Field title="Employee"><SmartSelect value={person} onChange={setPerson}>{people.map(p=><option key={p.id} value={p.id}>{fullname(p)}</option>)}</SmartSelect></Field>}
    <Pick title="Leave type" custom={policy} options={data.types.map(t=>t.name)} value={name} onChange={pick}/>
    {policy?<><Field title="Allowed days per employee (optional)"><Input type="number" min="0" value={count} onChange={e=>setCount(e.target.value)}/></Field>
      <Field title="Period start"><Input type="date" value={start} onChange={e=>setStart(e.target.value)}/></Field>
      <Field title="Period end"><Input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></Field></>:<>
      {!data.types.length&&<p>Configure a leave type before requesting leave.</p>}
      <Field title="Add each day of leave"><Input type="date" value="" onChange={e=>{if(e.target.value)setDates(Array.from(new Set([...dates,e.target.value])).sort())}}/></Field>
      <div className="flex flex-wrap gap-2">{dates.map(d=><button type="button" className="bg-blue-50 p-2 text-blue-800" key={d} onClick={()=>setDates(dates.filter(x=>x!==d))}>{d} ×</button>)}</div>
      <Field title="Reason"><Input value={reason} onChange={e=>setReason(e.target.value)}/></Field>
    </>}
  </FormDialog>
}

export function Directory({kind,only}:{kind:RecordKind;only?:number}){
  const staff=kind==='employee';
  const [day,setDay]=useState(today),[month,setMonth]=useState(today().slice(0,7));
  const [data,setData]=useState<Data|null>(null);
  const [tab,setTab]=useState(only?'Attendance':staff?'Employees':'Suppliers');
  const [search,setSearch]=useState(''),[filter,setFilter]=useState('All'),[dept,setDept]=useState('');
  const [msg,setMsg]=useState(''),[fail,setFail]=useState(''),[modal,setModal]=useState('');
  const [mark,setMark]=useState<Day|null>(null);
  const [version,reload]=useState(0);
  const refresh=useCallback(()=>reload(i=>i+1),[]);
  useEffect(()=>{
    let active=true;
    setFail('');
    office('directory/'+kind+'?day='+day+'&month='+month).then(r=>{if(active)setData(r)}).catch(e=>{if(active)setFail(errText(e))});
    return ()=>{active=false};
  },[day,month,version,kind]);
  if(fail)return <Notice message={fail}/>;
  if(!data)return <p className={panel}>Loading records…</p>;
  const perm=data.rights;
  const all=data.items.filter(p=>!only||p.id===only);
  const people=all.filter(p=>(filter==='All'||p.active===(filter==='Active'))&&(!dept||p.department===dept)&&[p.name,p.code,p.phone,p.designation,p.email,p.department].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const person=(id:number)=>all.find(p=>p.id===id);
  const selected=new Set(people.map(p=>p.id));
  const dates=data.attendance.filter(a=>a.date.startsWith(month)&&selected.has(a.employee));
  const leaves=data.leaves.filter(r=>selected.has(r.employee));
  const total=(key:'payable'|'receivable')=>taka(all.reduce((n,p)=>n+amount(p[key]),0));
  const stats:[string,React.ReactNode][]=[['Total',all.length],['Active',all.filter(p=>p.active).length],['Inactive',all.filter(p=>!p.active).length]];
  if(staff)stats.push(['Present · '+day,all.filter(p=>p.attendance==='Present').length],['Absent · '+day,all.filter(p=>p.attendance==='Absent').length]);
  if(perm.approve||!staff)stats.push([staff?'Salary payable':'Payable',total('payable')],[staff?'Advances':'Receivable',total('receivable')]);
  const open=(i:number)=><Link className={link} href={routes[kind]+'/'+people[i].id}>{fullname(people[i])}</Link>;
  async function decide(row:Leave,status:string){
    const reason=window.prompt(status+' · Enter a decision note (optional)','');
    if(reason===null)return;
    try{await office('leave/'+row.id+'/decision',{status,reason});refresh()}catch(e){setMsg(errText(e))}
  }
  return <div className="min-w-0 space-y-4">
    {!only&&<>
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3">
        {staff?<UsersRound size={35} className="text-blue-600"/>:<Building2 size={35} className="text-blue-600"/>}
        <div><h1 className="text-xl font-bold text-slate-950">{staff?'Employee Management':'Suppliers & Mechanics'}</h1>
        <p className="text-sm text-slate-600">{staff?'Office staff, attendance and monthly payroll':'Business contacts, payments and balances'}</p></div>
      </div>{perm.create&&<Button onClick={()=>setModal('add')}><Plus size={16}/>{staff?'Add employee':'Add supplier'}</Button>}</div>
      <Stats items={stats}/>
      <div className={grid}><Input placeholder="Search name, ID, phone or email" value={search} onChange={e=>setSearch(e.target.value)}/>
        <select aria-label="Employment status" className={control} value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option><option>Active</option><option>Inactive</option></select>
        {staff&&<SmartSelect aria-label="Department filter" value={dept} onChange={setDept}><option value="">All departments</option>{Array.from(new Set(all.map(p=>p.department).filter(Boolean))).map(d=><option key={d} value={d}>{d}</option>)}</SmartSelect>}
      </div>
    </>}
    <Notice message={msg}/>
    {staff&&<Tabs values={[...(!only?['Employees',...(perm.approve?['Monthly payroll']:[])]:[]),'Attendance','Monthly summary','Leave']} value={tab} select={value=>{if(value==='Attendance')setMonth(day.slice(0,7));setTab(value)}}/>}
    {['Monthly payroll','Monthly summary'].includes(tab)&&<div className="max-w-xs"><Field title="Report month"><Input type="month" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value)}}/></Field></div>}
    {['Employees','Suppliers'].includes(tab)&&<Table title={tab} allow={perm.export} scope={filter} columns={['Name','Phone',staff?'Designation':'Type',...(staff?['Department']:[]),'Status',...(perm.approve||!staff?['Payable','Receivable']:[])]}
      rows={people.map(p=>[fullname(p),p.phone,p.designation,...(staff?[p.department]:[]),p.active?'Active':'Inactive',...(perm.approve||!staff?[amount(p.payable),amount(p.receivable)]:[])])}
      first={i=><div className="flex items-center gap-2">{people[i].thumbUrl&&<img className="size-9 rounded-full object-cover" alt="" src={fileUrl(people[i].thumbUrl!)}/>}{open(i)}</div>}/>}
    {tab==='Monthly payroll'&&<Table title={'Payroll · '+month} scope="Balances include prior months" allow={perm.export} columns={['Employee','Monthly rate','Salary posted','Salary paid','Total due','Advance due']}
      rows={people.map(p=>[fullname(p),amount(p.monthly_salary),amount(p.posted),amount(p.paid),amount(p.payable),amount(p.receivable)])} first={open}
      actions={i=><Link className={link} href={routes.employee+'/'+people[i].id+'?month='+month+'&action='+(amount(people[i].posted)?'pay':'salary')}>{amount(people[i].posted)?'Payment':'Post salary'}</Link>}/>}
    {tab==='Attendance'&&<>
      <Register people={people} dates={data.attendance.filter(a=>a.date.startsWith(day.slice(0,7)))}
        day={day} select={value=>{setDay(value);setMonth(value.slice(0,7))}} edit={perm.edit?setMark:undefined} bulk={()=>setModal('bulk')}/>
      <Table title={'Attendance · '+day} allow={perm.export} columns={['Employee','Status','Check-in','Check-out']} rows={people.map(p=>{
        const a=data.attendance.find(r=>r.employee===p.id&&r.date===day);
        return [fullname(p),p.attendance,stamp(a?.check_in||null),stamp(a?.check_out||null)]
      })} first={open} actions={perm.edit?i=><button type="button" className={link} onClick={()=>setMark(data.attendance.find(r=>r.employee===people[i].id&&r.date===day)||{employee:people[i].id,date:day,status:'',check_in:null,check_out:null})}>Record attendance</button>:undefined}/>
    </>}
    {tab==='Monthly summary'&&<>
      <Table title={'Attendance summary · '+month} allow={perm.export} columns={['Employee',...statuses]} rows={people.map(p=>[fullname(p),...statuses.map(s=>dates.filter(d=>d.employee===p.id&&d.status===s).length)])} first={open}/>
      <Table title={'Shift history · '+month} allow={perm.export} columns={['Employee','Date','Status','In','Out']} rows={dates.map(d=>[person(d.employee)!.name,d.date,d.status,stamp(d.check_in),stamp(d.check_out)])}/>
    </>}
    {tab==='Leave'&&<>
      <div className="flex flex-wrap gap-2">{perm.create&&<Button onClick={()=>setModal('leave')}>Request leave</Button>}{perm.approve&&<Button variant="outline" onClick={()=>setModal('policy')}>Configure leave types</Button>}</div>
      <Table title="Leave history" allow={perm.export} columns={['Name','Leave type','Dates','Days','Reason','Status','Decision']} rows={leaves.map(l=>[person(l.employee)!.name,l.category,l.dates.join(', '),l.dates.length,l.reason,l.status,l.decision])}
        actions={perm.approve?i=>leaves[i].status==='Pending'&&<><button type="button" className={link} onClick={()=>decide(leaves[i],'Approved')}>Approve</button><button type="button" className="text-red-700" onClick={()=>decide(leaves[i],'Rejected')}>Reject</button></>:undefined}/>
      <Table title="Leave entitlements" columns={['Type','Days per employee','Start','End']} rows={data.types.map(t=>[t.name,t.entitlement??'Unspecified',t.start||'',t.end||''])}/>
    </>}
    {modal==='add'&&<PersonForm kind={kind} rights={perm} items={all} close={()=>setModal('')} finish={message=>{setMsg(message);refresh()}}/>}
    {['policy','leave'].includes(modal)&&<LeaveForm people={people} data={data} policy={modal==='policy'} close={()=>setModal('')} refresh={refresh}/>}
    {modal==='bulk'&&<DayForm row={{date:day,employee:0,status:'Present',check_in:null,check_out:null}}
      eligible={people.filter(p=>p.active&&p.joining_date<=day&&!data.attendance.some(d=>d.employee===p.id&&d.date===day))}
      refresh={refresh} close={()=>setModal('')}/>}
    {mark&&<DayForm row={mark} person={person(mark.employee)!} close={()=>setMark(null)} refresh={refresh}/>}
  </div>
}
