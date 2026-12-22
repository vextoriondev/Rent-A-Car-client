"use client";
import {useState, type ReactNode} from 'react';
import {apiRequest} from '@/lib/api';
import {uploadFiles,type EntityType} from '@/lib/files';
import {SmartSelect} from '@/components/shared/smart-select';
import {downloadCsv,printPdf,type Cell} from '@/lib/downloads';
import {downloadXlsx} from '@/lib/xlsx';
import {Button,Input,taka,errText} from '@/components/features/finance/common';
import {FileText,Plus,Trash2} from 'lucide-react';

export {Button,Input,taka,errText,SmartSelect};
export type Kind = 'owner'|'client'|'driver'|'employee'|'supplier'|'garage';
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Dhaka'}).format(new Date());
export const routes={employee:'/employees',supplier:'/accounts/suppliers',garage:'/maintenance/garages',owner:'/owners/balances',driver:'/drivers/balances',client:'/customers/balances'};
export const titles={employee:'Employee',supplier:'Supplier',garage:'Garage',owner:'Owner',driver:'Driver',client:'Client'};
export const office=(path:string,body?:unknown,method='POST')=>apiRequest('/orgs/1/office/'+path,
  body===undefined?undefined:{method,body:JSON.stringify(body),headers:{'Content-Type':'application/json'}});
export const panel="rounded-xl border border-slate-200 bg-white p-4 shadow-sm min-w-0";
export const grid="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3";
export const control="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900";
export const link="font-semibold text-blue-700 hover:underline";
export function Field({title,children}:{title:string;children:ReactNode}){
  return <label className="grid min-w-0 content-start gap-1 text-xs font-semibold text-slate-700">{title}{children}</label>
}
export function Pick({title,value,onChange,options,custom=false}:{title:string;value:string;onChange:(v:string)=>void;options:string[];custom?:boolean}){
  const choices=Array.from(new Set([...options,...(value?[value]:[])].filter(Boolean)));
  return <Field title={title}><SmartSelect aria-label={title} value={value} onChange={onChange} freeText={custom} placeholder={'Choose '+title.toLowerCase()}>
    {choices.map(c=><option key={c} value={c}>{c}</option>)}</SmartSelect></Field>
}
export function Notice({message}:{message:string}){
  return message?<div role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-slate-900">{message}</div>:null
}
export function Stats({items}:{items:[string,ReactNode][]}){
  const tones=['bg-blue-50 text-blue-900','bg-emerald-50 text-emerald-900','bg-slate-100 text-slate-800','bg-green-50 text-green-900','bg-rose-50 text-red-800','bg-indigo-50 text-indigo-900','bg-orange-50 text-orange-900'];
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:flex xl:flex-wrap">{items.map(([label,v],i)=>
    <div key={label} className={'min-w-0 flex-auto rounded-xl border border-black/5 p-3 '+tones[label==='Paid'?1:i%tones.length]}><div className="text-xs font-semibold">{label}</div><strong className="break-words text-lg tabular-nums">{v}</strong></div>)}</div>
}
export function Tabs({values,value,select}:{values:string[];value:string;select:(v:string)=>void}){
  return <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">{values.map(v=><button key={v} type="button" aria-pressed={value===v} onClick={()=>select(v)}
    className={'rounded-lg px-3 py-2 text-sm font-semibold '+(value===v?'bg-blue-600 text-white':'text-slate-700 hover:bg-white')}>{v}</button>)}</div>
}
export function Table({title,columns,rows,actions,first,allow=false,scope=''}:{title:string;columns:string[];rows:Cell[][];actions?:(i:number)=>ReactNode;first?:(i:number)=>ReactNode;allow?:boolean;scope?:string}){
  const table={title,columns,rows,scope};
  return <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-700 px-4 py-2 text-white">
      <strong className="text-sm">{title} ({rows.length})</strong>
      {allow&&<div className="flex gap-3 text-xs font-semibold">
        <button type="button" onClick={()=>downloadCsv(table,title+'.csv')}>CSV</button>
        <button type="button" onClick={()=>downloadXlsx([[title],[scope],columns,...rows],title+'.xlsx')}>Excel</button>
        <button type="button" onClick={()=>printPdf(table,title)}>Print</button>
      </div>}
    </div>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm">
      <thead className="bg-slate-50 text-xs text-slate-700"><tr>{columns.map(c=><th className="whitespace-nowrap p-3" key={c}>{c}</th>)}{actions&&<th className="p-3">Actions</th>}</tr></thead>
      <tbody>{rows.map((r,i)=><tr key={i} className="border-t border-slate-100 hover:bg-blue-50/50">{r.map((c,j)=><td key={j} className="max-w-xs min-w-28 break-words p-3 tabular-nums">{!j&&first?first(i):String(c??'')||'—'}</td>)}{actions&&<td className="p-3"><div className="flex items-center gap-3 whitespace-nowrap">{actions(i)}</div></td>}</tr>)}</tbody>
    </table>{!rows.length&&<p className="p-6 text-center text-sm text-slate-500">No matching entries.</p>}</div>
  </section>
}

export type Papers={files:File[];category:string;description:string};
export const blankPapers=():Papers=>({files:[],category:'',description:''});
export function PapersInput({value,onChange,categories=[]}:{value:Papers;onChange:(v:Papers)=>void;categories?:string[]}){
  return <div className="col-span-full grid min-w-0 gap-2 rounded-lg border border-dashed border-blue-300 bg-blue-50/40 p-3 sm:grid-cols-2">
    <div className="col-span-full flex items-center gap-2 text-sm font-semibold text-blue-800"><FileText size={16}/> Supporting documents</div>
    <Pick title="Document category" options={[...categories,'NID','Appointment letter','Joining letter','Employment agreement','Education','Salary','Invoice','Repair photo','Garage slip','Parts receipt','Payment voucher','Other']} custom value={value.category} onChange={category=>onChange({...value,category})}/>
    <Field title="Document name or note"><Input value={value.description} onChange={e=>onChange({...value,description:e.target.value})}/></Field>
    <input aria-label="Upload documents" className={'col-span-full '+control} multiple type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{onChange({...value,files:[...value.files,...Array.from(e.target.files||[])]});e.target.value=''}}/>
    {value.files.map((f,i)=><button className="text-left text-xs text-blue-700 break-all" type="button" key={i} onClick={()=>onChange({...value,files:value.files.filter((_,j)=>i!==j)})}>{f.name} ×</button>)}
  </div>
}
export async function attach(entity:EntityType,id:string|number,p:Papers,entryId?:number,kind:'profile'|'document'='document'){
  if (!p.files.length) return '';
  try{
    const r=await uploadFiles(entity,id,p.files,{kind,entryId,category:kind==='profile'?'':p.category||'other',description:p.description});
    return r.errors.map(e=>e.fileName+' — '+e.message).join(' ');
  }catch(e){return errText(e)}
}
export type Opening={side:string;amount:string;date:string;purpose:string;reference:string;notes:string;papers:Papers};
export const opening=():Opening=>({side:'payable',amount:'',date:today(),purpose:'',reference:'',notes:'',papers:blankPapers()});
export const payloadFor=(lines:Opening[])=>lines.map(({side,amount,date,purpose,reference,notes})=>({side,amount,date,purpose,reference,notes}));
export async function linkOpenings(entity:EntityType,record:{id:string|number;entryIds?:number[]},lines:Opening[]){
  const errors=[];
  for(const [i,row] of lines.entries()){
    const entry=record.entryIds?.[i];
    if (!entry){errors.push('Opening balance could not be confirmed. Review the statement.');continue}
    const error=await attach(entity,record.id,row.papers,entry);
    if(error) errors.push(error);
  }
  return errors.join(' ');
}
export function Sides({value,onChange,more=false}:{value:string;onChange:(v:string)=>void;more?:boolean}){
  return <Field title="Balance"><select aria-label="Balance" className={control} value={value} onChange={e=>onChange(e.target.value)}>
    <option value="payable">We owe them — Payable</option><option value="receivable">They owe us — Receivable</option>
    {more&&<><option value="other_payable">Other payable</option><option value="other_receivable">Other receivable</option></>}
  </select></Field>
}
export function Openings({value,onChange}:{value:Opening[];onChange:(v:Opening[])=>void}){
  return <div className="col-span-full grid gap-2">
    {value.map((v,i)=>{
      const change=(data:Partial<Opening>)=>onChange(value.map((v,j)=>j===i?{...v,...data}:v));
      return <div key={i} className="grid min-w-0 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
        <div className="col-span-full flex justify-between text-xs font-semibold">Opening balance {i+1} · No cash movement
          <button aria-label="Remove opening" type="button" onClick={()=>onChange(value.filter((_,j)=>j!==i))}><Trash2 size={15}/></button></div>
        <Sides value={v.side} onChange={side=>change({side})}/>
        {(['amount','date','reference','purpose','notes'] as const).map(k=><Field key={k} title={k==='notes'?'Notes (optional)':k[0].toUpperCase()+k.slice(1)+' *'}>
          <Input required={k!=='notes'} type={k==='amount'?'number':k==='date'?'date':'text'} min={k==='amount'?'0.01':undefined} step="0.01" value={v[k]} onChange={e=>change({[k]:e.target.value})}/></Field>)}
        <PapersInput value={v.papers} onChange={papers=>change({papers})}/>
      </div>
    })}
    <button type="button" className="flex items-center gap-1 text-sm font-semibold text-blue-700" onClick={()=>onChange([...value,opening()])}><Plus size={16}/>Add historical opening balance</button>
  </div>
}
export type Item={kind:'Part'|'Labour';name:string;quantity:string;rate:string};
export function RepairItems({value,onChange,names}:{value:Item[];onChange:(v:Item[])=>void;names:string[]}){
  return <div className="col-span-full grid gap-2 rounded-lg border border-slate-200 p-3">
    {value.map((row,i)=>{
      const change=(v:Partial<Item>)=>onChange(value.map((o,j)=>i===j?{...o,...v}:o));
      return <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-4" key={i}>
        <Field title="Type"><select className={control} value={row.kind} onChange={e=>change({kind:e.target.value as Item['kind']})}><option>Part</option><option>Labour</option></select></Field>
        <Pick title="Item" options={names} custom value={row.name} onChange={name=>change({name})}/>
        <Field title="Quantity"><Input type="number" value={row.quantity} min={1} onChange={e=>change({quantity:e.target.value})}/></Field>
        <Field title="Unit cost"><Input type="number" value={row.rate} step=".01" min={0} onChange={e=>change({rate:e.target.value})}/></Field>
        <button className="text-left text-xs text-red-700" type="button" onClick={()=>onChange(value.filter((_,j)=>i!==j))}>Remove item</button>
      </div>
    })}
    <div className="flex flex-wrap justify-between gap-2 text-sm"><button type="button" className={link} onClick={()=>onChange([...value,{kind:'Part',name:'',quantity:'1',rate:''}])}>+ Add part or labour</button>
      {!!value.length&&<strong>Item total {taka(value.reduce((n,r)=>n+Number(r.rate)*Number(r.quantity),0))}</strong>}</div>
    {!!value.length&&<small>Item totals replace the manual labour and parts amounts.</small>}
  </div>
}

export function BalanceFilter({value,onChange}:{value:string;onChange:(s:string)=>void}){
  return <select className="rounded-md border border-slate-200 bg-white p-2 text-sm" aria-label="Balance filter" value={value} onChange={e=>onChange(e.target.value)}>
    <option value="">All balances</option><option>Payable</option><option>Receivable</option><option>Zero balance</option>
  </select>
}
export function matches(filter:string,g:{due?:number;remaining?:number;receivable?:number}){
  const owed=Number(g.due??g.remaining??0),due=Number(g.receivable||0);
  return !filter||(filter==='Payable'?owed>0:filter==='Receivable'?due>0:!owed&&!due)
}
export function GarageLink({id,name}:{id:string|number;name:string}){
  return <a className={link} href={routes.garage+'/'+id}>{name}</a>
}
export function GarageExports({list}:{list:{name:string;mobile:string;totalBill:number;totalPaid:number;due:number;receivable:number}[]}){
  const title='Garage balances';
  const columns=['Garage','Mobile','Billed','Paid','Payable','Receivable'];
  const rows=list.map(g=>[g.name,g.mobile,g.totalBill,g.totalPaid,g.due,g.receivable]);
  return <div className="flex gap-3 text-xs">
    <button className={link} onClick={()=>downloadCsv({title,columns,rows,scope:today()},title+'.csv')}>CSV</button>
    <button className={link} onClick={()=>downloadXlsx([columns,...rows],title+'.xlsx')}>Excel</button>
    <button className={link} onClick={()=>printPdf({title,columns,rows,scope:today()},title)}>Print</button>
  </div>
}
