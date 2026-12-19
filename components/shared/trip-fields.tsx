"use client";
import {SmartSelect} from './smart-select';
import {Input} from '@/components/ui/input';

export const todayDhaka = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Dhaka'}).format(new Date());
export const displayTime = (v:string) => v?.slice(0,16).replace('T',' ') || '';
export const duration = (a:string,b:string) => {
  if(!a || !b)return '';
  const minutes=Math.round((Date.parse(b.slice(0,16)+'+06:00')-Date.parse(a.slice(0,16)+'+06:00'))/60000);
  return minutes>=0 ? Math.floor(minutes/60)+'h '+minutes%60+'m' : 'End precedes start';
};

export function TripTimes({start,end,change}:{start:string;end:string;change:(start:string,end:string)=>void}){
  return <div className="form-grid col-span-full">
    <label>Start Date &amp; Time<Input type="datetime-local" value={start} onChange={e=>change(e.target.value,end)}/></label>
    <label>End Date &amp; Time<Input type="datetime-local" value={end} min={start} onChange={e=>change(start,e.target.value)}/></label>
    <small className="col-span-full text-slate-600">Dhaka time · {duration(start,end)||'End not recorded'}</small>
  </div>;
}

export function ReusableText({value,values,onChange,placeholder}:{value:string;values:string[];onChange:(value:string)=>void;placeholder:string}){
  const choices=[...new Set(values.map(s=>s?.trim()).filter(Boolean))];
  return <SmartSelect freeText aria-label={placeholder} value={value} placeholder={placeholder} onChange={onChange}>
    {value && <option value="">Clear selection</option>}
    {choices.map(v=><option key={v} value={v}>{v}</option>)}
  </SmartSelect>;
}
