"use client";
import {useEffect, useState} from 'react';
import {apiRequest} from '@/lib/api';
import {downloadCsv,printPdf,type DownloadTable} from '@/lib/downloads';
import {downloadXlsx} from '@/lib/xlsx';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {SmartSelect} from './smart-select';
import {TripTimes,displayTime,todayDhaka} from './trip-fields';

type Trip = {id:number;driver:string;vehicle:string;driverId:number|null;vehicleId:number|null;start:string;end:string};
type Row = Trip & {dutyId:number|null;fromKm:string;toKm:string;distance:string;notes:string;reset:string;rate:string;amount:string;approved:string;billed:string};
type Data = {drivers:{id:number;name:string}[];vehicles:{id:number;registration:string}[];duties:(Trip & {code:string})[];rows:Row[];
  create:boolean;edit:boolean;approve:boolean;bill:boolean;own:boolean;export:boolean};
type Scope = {driverId?:string;vehicleId?:string;dutyId?:string;initialDate?:string;expanded?:boolean};
const monthRange=(month:string)=>({start:month+'-01',end:new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10)});
// Match the server's half-up rounding after multiplying hundredths of km by paisa.
function billPreview(km:string,rate:string){
  if(!/^\d+(\.\d{0,2})?$/.test(rate))return '—';
  const scaled=(n:string)=>BigInt(Math.round(Number(n)*100));
  const paisa=(scaled(km)*scaled(rate)+BigInt(50))/BigInt(100);
  return String(paisa/BigInt(100))+'.'+String(paisa%BigInt(100)).padStart(2,'0');
}

const sum=(rows:Row[],field:'amount'|'distance'='distance')=>
  (rows.reduce((n,r)=>n+Math.round(Number(r[field])*100),0)/100).toFixed(2);

export function Kilometers(props:Scope){
  const [show,setShow]=useState(!!props.expanded);
  return <section className="card soft-shadow my-3 min-w-0">
    <button type="button" className="flex w-full justify-between font-bold text-blue-700" aria-expanded={show} onClick={()=>setShow(!show)}>
      Kilometer Log <span>{show?'−':'+'}</span>
    </button>
    {show && <Log {...props}/>}
  </section>;
}

function Log({driverId='',vehicleId='',dutyId='',initialDate=todayDhaka()}:Scope){
  const [range,setRange]=useState(()=>monthRange(initialDate.slice(0,7)));
  const [driver,setDriver]=useState(driverId);
  const [vehicle,setVehicle]=useState(vehicleId);
  const [data,setData]=useState<Data>();
  const [revision,refresh]=useState(0);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [draft,setDraft]=useState<Row|null>(null);
  const [billing,setBilling]=useState<Row|null>(null);
  const base='/orgs/1/kilometers';
  useEffect(()=>{
    let active=true;
    setData(undefined);
    if(!range.start || !range.end || range.end<range.start){setError('Check the report dates.');return;}
    setError('');
    apiRequest(base+'?start='+range.start+'&end='+range.end)
      .then(r=>{if(active)setData(r)}).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[range,revision]);

  async function submit(path:string,body:object,method='POST'){
    setBusy(true);setError('');
    try{
      await apiRequest(base+path,{method,body:JSON.stringify(body)});
      if(draft && (draft.start.slice(0,10)<range.start || draft.start.slice(0,10)>range.end))setRange(monthRange(draft.start.slice(0,7)));
      setDraft(null);setBilling(null);refresh(i=>i+1);
    }catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }
  const message=error && <p className="my-2 text-red-700" role="alert">{error}</p>;
  const dates=<div className="mt-3 flex flex-wrap items-end gap-3">
    <label>Month<Input type="month" value={range.start.slice(0,7)} onChange={e=>{if(e.target.value)setRange(monthRange(e.target.value))}}/></label>
    <label>From<Input type="date" value={range.start} onChange={e=>setRange({...range,start:e.target.value})}/></label>
    <label>Through<Input type="date" value={range.end} onChange={e=>setRange({...range,end:e.target.value})}/></label>
  </div>;
  if(!data)return <>{dates}{message||<p role="status">Loading mileage…</p>}</>;
  const rows=data.rows.filter(r=>(!driver||String(r.driverId)===driver)&&(!vehicle||String(r.vehicleId)===vehicle)&&(!dutyId||String(r.dutyId)===dutyId));
  const days=new Map<string,Row[]>();
  const groups=new Map<string,Row[]>();
  for(const r of rows){
    const day=r.start.slice(0,10);
    if(!days.has(day))days.set(day,[]);
    days.get(day)!.push(r);
    for(const label of ['Driver · '+r.driver+' #'+(r.driverId||'external'),'Vehicle · '+r.vehicle]){
      if(!groups.has(label))groups.set(label,[]);
      groups.get(label)!.push(r);
    }
  }
  const daily:string[][]=[];
  for(let d=Date.parse(range.start);d<=Date.parse(range.end);d+=86400000){
    const day=new Date(d).toISOString().slice(0,10), entries=days.get(day)||[];
    daily.push([day,String(entries.length),entries.length?sum(entries):'Missing',entries.some(r=>r.approved)?sum(entries.filter(r=>r.approved)):'—']);
  }
  const summaries=[...groups].map(([key,items])=>[key,String(items.length),sum(items),sum(items.filter(r=>r.approved))]);
  const status=(r:Row)=>r.billed?'Billed':r.approved?'Approved':'Pending';
  const columns=['Driver','Vehicle','Duty','Start (Dhaka)','End (Dhaka)','Start KM','End KM','KM','Status','Rate','Bill','Notes'];
  const details=rows.map(r=>[r.driver,r.vehicle,data.duties.find(d=>d.id===r.dutyId)?.code||'',displayTime(r.start),displayTime(r.end),r.fromKm,r.toKm,r.distance,status(r),r.rate,r.amount,[r.notes,r.reset&&'Reset: '+r.reset].filter(Boolean).join(' · ')]);
  const totals=['Total',String(rows.length),sum(rows),sum(rows.filter(r=>r.approved))];
  const report:DownloadTable={title:'Kilometer log',scope:range.start+' to '+range.end+' · Dhaka start dates · Bills BDT '+sum(rows,'amount'),columns,
    rows:[...details,...[['Day / Group','Trips','KM','Approved KM'],...daily,...summaries,totals].map(values=>columns.map((_,i)=>values[i]||''))]};
  const file='kilometers-'+range.start+'-'+range.end;
  const assigned=(id:string)=>{
    const d=data.duties.find(x=>String(x.id)===id);
    return {dutyId:d?.id||null,driverId:d?d.driverId:Number(driver)||(data.drivers.length===1?data.drivers[0].id:null)||null,
      vehicleId:d?d.vehicleId:Number(vehicle)||null,driver:d?.driver||'',vehicle:d?.vehicle||'',start:d?.start.slice(0,16)||'',end:d?.end.slice(0,16)||''};
  };
  const field=(key:'fromKm'|'toKm'|'rate',label:string)=><label>{label}<Input type="number" min={0} step="0.01" value={draft![key]} onChange={e=>setDraft({...draft!,[key]:e.target.value})}/></label>;
  return <div className="grid min-w-0 gap-3 text-sm">
    {dates}
    <div className="grid gap-2 sm:grid-cols-2">
      <SmartSelect aria-label="Filter by driver" disabled={!!driverId} value={driver} onChange={setDriver}><option value="">All drivers</option>{data.drivers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</SmartSelect>
      <SmartSelect aria-label="Filter by vehicle" disabled={!!vehicleId} value={vehicle} onChange={setVehicle}><option value="">All vehicles</option>{data.vehicles.map(v=><option key={v.id} value={v.id}>{v.registration}</option>)}</SmartSelect>
    </div>
    <div className="flex flex-wrap gap-2">
      {data.create && <Button onClick={()=>{setError('');setDraft({id:0,...assigned(dutyId),fromKm:'',toKm:'',distance:'',notes:'',reset:'',rate:'',amount:'',approved:'',billed:''})}}>Add mileage</Button>}
      {data.export && <>
        <Button variant="outline" onClick={()=>printPdf(report,file)}>Print log</Button>
        <Button variant="outline" onClick={()=>downloadCsv(report,file+'.csv')}>CSV</Button>
        <Button variant="outline" onClick={()=>downloadXlsx([[report.title,report.scope],columns,...report.rows],file+'.xlsx')}>Excel</Button>
      </>}
    </div>
    {!draft&&!billing&&message}
    <div className="rounded-lg bg-blue-50 p-3 font-semibold">Recorded {totals[2]} km · Approved {totals[3]} km · Billed ৳{sum(rows,'amount')}</div>
    <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-xs">
      <thead className="bg-slate-100"><tr>{[...columns,'Actions'].map(c=><th className="p-2" key={c}>{c}</th>)}</tr></thead>
      <tbody>{rows.map((r,i)=><tr className="border-b" key={r.id}>{details[i].map((cell,j)=><td key={j} className={'p-2 '+(j===8?(r.approved?'text-green-700':'text-amber-700'):'')}>{cell}</td>)}
        <td className="flex gap-2 p-2">
          {!r.billed&&data.edit&&<button className="text-button" onClick={()=>{setError('');setDraft({...r,start:r.start.slice(0,16),end:r.end.slice(0,16)})}}>Correct</button>}
          {!r.approved&&data.approve&&<button disabled={busy} className="font-semibold text-green-700" onClick={()=>submit('/'+r.id+'/approve',{})}>Approve</button>}
          {r.approved&&!r.billed&&data.bill&&Number(r.distance)>0&&r.rate!=='0.00'&&<button className="text-button" onClick={()=>{setError('');setBilling(r)}}>Bill</button>}
        </td></tr>)}</tbody>
    </table>{!rows.length&&<p className="p-2">No trips in this period.</p>}</div>
    <details><summary className="cursor-pointer font-semibold">Daily and monthly breakdown · by trip start date</summary>
      <div className="max-h-80 overflow-auto"><table className="w-full text-left text-xs"><thead><tr>{['Day / Group','Trips','KM','Approved KM'].map(c=><th key={c}>{c}</th>)}</tr></thead>
        <tbody>{[...summaries,...daily,totals].map(v=><tr key={v[0]} className="border-b">{v.map((s,i)=><td key={i} className="p-2">{s}</td>)}</tr>)}</tbody>
      </table></div>
    </details>
    <Dialog open={!!draft} onOpenChange={v=>{if(!v&&!busy){setDraft(null);setError('')}}}>
      {draft&&<DialogContent className="max-h-[90dvh] overflow-auto">
        <DialogTitle>{draft.id?'Correct mileage':'Add mileage'}</DialogTitle>
        <DialogDescription>{draft.id?'Corrections require fresh approval.':'Enter one trip per record. The start date determines the reporting month.'}</DialogDescription>
        <div className="form-grid">
          <label className="col-span-full">Associated duty<SmartSelect disabled={!!dutyId} value={draft.dutyId||''} onChange={id=>setDraft({...draft,...assigned(id)})}>
            <option value="">Standalone trip</option>{data.duties.filter(d=>(!driverId||String(d.driverId)===driverId)&&(!vehicleId||String(d.vehicleId)===vehicleId)).map(d=><option key={d.id} value={d.id}>{d.code} · {d.driver} · {d.vehicle}</option>)}
          </SmartSelect></label>
          {draft.dutyId?<p className="col-span-full">{draft.driver} · {draft.vehicle}</p>:<>
            <label>Driver<SmartSelect disabled={!!driverId} value={draft.driverId||''} onChange={id=>setDraft({...draft,driverId:Number(id)})}>
              {data.drivers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</SmartSelect></label>
            <label>Vehicle<SmartSelect disabled={!!vehicleId} value={draft.vehicleId||''} onChange={id=>setDraft({...draft,vehicleId:Number(id)})}>
              {data.vehicles.map(v=><option key={v.id} value={v.id}>{v.registration}</option>)}</SmartSelect></label>
          </>}
          <TripTimes start={draft.start} end={draft.end} change={(start,end)=>setDraft({...draft,start,end})}/>
          {field('fromKm','Starting odometer (KM)')}{field('toKm','Ending odometer (KM)')}
          <strong className="col-span-full">Distance: {draft.toKm&&draft.fromKm?(+draft.toKm- +draft.fromKm).toFixed(2):'—'} km</strong>
          <label>Notes<Input value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></label>
          {!data.own&&field('rate','Optional rate (৳/km)')}
          {data.approve&&<label className="col-span-full">Odometer reset or replacement reason (only after a reset)<Input value={draft.reset} onChange={e=>setDraft({...draft,reset:e.target.value})}/></label>}
        </div>
        {message}
        <Button disabled={busy||!draft.start||!draft.end||!draft.fromKm||!draft.toKm||(!draft.dutyId&&(!draft.driverId||!draft.vehicleId))}
          onClick={()=>submit(draft.id?'/'+draft.id:'',{driver_id:draft.driverId,vehicle_id:draft.vehicleId,duty_id:draft.dutyId,started_at:draft.start,ended_at:draft.end,
            start_km:draft.fromKm,end_km:draft.toKm,notes:draft.notes,reset_reason:draft.reset,rate:draft.rate||null},draft.id?'PUT':'POST')}>Save mileage</Button>
      </DialogContent>}
    </Dialog>
    <Dialog open={!!billing} onOpenChange={v=>{if(!v&&!busy){setBilling(null);setError('')}}}>
      {billing&&<DialogContent><DialogTitle>Confirm mileage bill</DialogTitle>
        <DialogDescription>This locks the trip and rate. No payment or payroll entry will be posted.</DialogDescription>
        <label>Rate per KM<Input type="number" min="0.01" step="0.01" disabled={!!rows.find(r=>r.id===billing.id)?.rate} value={billing.rate} onChange={e=>setBilling({...billing,rate:e.target.value})}/></label>
        <strong>{billing.distance} km × {billing.rate || '—'} = ৳{billPreview(billing.distance,billing.rate)}</strong>
        {message}<Button disabled={busy||!(Number(billing.rate)>0)} onClick={()=>submit('/'+billing.id+'/bill',{rate:billing.rate})}>Confirm bill</Button>
      </DialogContent>}
    </Dialog>
  </div>;
}
