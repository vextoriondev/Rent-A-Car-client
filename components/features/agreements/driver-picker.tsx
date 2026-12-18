"use client";
import {t} from '@/lib/copy';
import {SmartSelect} from '@/components/shared/smart-select';

export type DriverOption = {id:number; name:string};

/** The agreement wizard accepts new names and resolves them during its own submission. */
export function DriverPicker({value,driverId,drivers,onChange}:{
  value:string; driverId:string; drivers:DriverOption[];
  onChange:(name:string,match:DriverOption|undefined)=>void;
}) {
  const selected = drivers.find(d=>String(d.id)===driverId);
  return <SmartSelect freeText value={selected ? 'driver-'+selected.id : value}
    aria-label={t('common.assignedDriver')} placeholder={t('agreements.driverPicker.clickToChooseA')}
    onCustom={name=>onChange(name,undefined)}
    onChange={key=>{
      const driver = drivers.find(d=>'driver-'+d.id===key);
      if (driver) onChange(driver.name,driver);
    }}>
    {drivers.map(d=><option key={d.id} value={'driver-'+d.id}>{d.name}</option>)}
  </SmartSelect>;
}
