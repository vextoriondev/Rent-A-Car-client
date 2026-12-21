"use client";

import {useEffect, useState, type FormEvent} from 'react';
import {Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {fetchOwners} from '@/lib/api';
import {SmartSelect} from './smart-select';
import {saveEntity, type Created, type Entity} from './selection-entities';

export function QuickAdd({entity, initial, clientType, ownerId, close, saved}: {
  entity: Entity; initial:string; clientType?:string; ownerId?:string; close:()=>void; saved:(row:Created)=>void;
}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [owner,setOwner] = useState(ownerId || '');
  const [owners,setOwners] = useState<{id:string;name:string}[] | null>(null);
  useEffect(()=>{
    if (entity !== 'vehicle') return;
    let active = true;
    fetchOwners(1).then(rows=>{
      if (active) setOwners(rows.filter((o:{status:string})=>o.status !== 'Inactive'));
    }).catch(()=>{if(active) setError('Unable to load owners. Check your access and try again.');});
    return ()=>{active=false;};
  },[entity]);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const row = await saveEntity(entity, new FormData(e.currentTarget));
      saved(row);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save. Please try again.');
      setBusy(false);
    }
  }
  return <Dialog open onOpenChange={v=>{if(!v && !busy)close();}}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto" showCloseButton={!busy} onClick={e=>e.stopPropagation()}>
      <DialogHeader>
        <DialogTitle>Add {entity === 'client' ? 'client or company' : entity}</DialogTitle>
        <DialogDescription>Save this record to select it and continue.</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="quick-add">
        {entity === 'vehicle' ? <>
          <label>Registration<input name="registration" required defaultValue={initial}/></label>
          <label>Owner<SmartSelect entity="owner" value={owner} onChange={setOwner} loading={!owners && !error}
            disabled={!!ownerId || !owners} onCreated={row=>setOwners(list=>[...(list || []),row])}>
            {owners?.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
          </SmartSelect></label>
          <input type="hidden" name="owner_id" value={owner}/>
          <label>Brand<input name="brand" required/></label>
          <label>Model<input name="model" required/></label>
          <label>Year<input type="number" name="year" min="1900" max={new Date().getFullYear()+1} required/></label>
          <label>Color<input name="color" required/></label>
          <label>Category<input name="category" required placeholder="e.g. Sedan"/></label>
          <label>Monthly rent<input type="number" min="0" step="0.01" name="monthly_rent" required/></label>
        </> : <>
          <label>Name<input name="name" required defaultValue={initial}/></label>
          <label>Phone<input name="phone" required type="tel"/></label>
          <label>Email (optional)<input name="email" type="email" maxLength={254}/></label>
          {entity === 'client' && <label>Client type<select name="client_type" defaultValue={clientType}><option>Individual</option><option>Company</option><option>Government</option></select></label>}
          {(entity === 'client' || entity === 'garage') && <label>Contact person<input name="contact_person" required={entity === 'client'}/></label>}
          {entity === 'garage' && <label>Garage type<select name="garage_type">{['General','AC Specialist','Body Works','Engine','Electrical'].map(t=><option key={t}>{t}</option>)}</select></label>}
          {entity === 'driver' && <>
            <label>License number<input name="license_no" required/></label>
            <label>License type<select name="license_type"><option>Professional</option><option>Non-Professional</option></select></label>
            <label>Monthly salary<input name="monthly_salary" type="number" min="0" step="0.01" required/></label>
            <label>Daily allowance<input name="daily_allowance" type="number" min="0" step="0.01" required/></label>
          </>}
        </>}
        {error && <div role="alert" className="col-span-full text-red-700">{error}</div>}
        <div className="col-span-full flex flex-wrap justify-end gap-2">
          <Button type="button" disabled={busy} variant="outline" onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy || (entity==='vehicle' && !owners?.some(o=>String(o.id)===owner))}>{busy?'Saving...':'Save and select'}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
