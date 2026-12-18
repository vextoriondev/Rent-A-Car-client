"use client";
import {SmartSelect} from '@/components/shared/smart-select';
import {Filter} from 'lucide-react';
import {Select} from '@/components/ui/select';
import {useQueryParam} from '@/lib/use-list-filters';
import {t} from '@/lib/copy';

export interface ToolbarFilter{
 /** Query-string key the selection is stored under. */
 param:string;
 /** Accessible name for the select. */
 label:string;
 /** The "no filter" value; also the fallback when the param is absent, and it is never written to the URL. */
 allValue:string;
 options:(string|{value:string;label:string})[];
 /** What the "no filter" choice says on screen (defaults to "All"). */
 allLabel?:string;
}

export function FilterToolbar({filters}:{filters:ToolbarFilter[]}){
 return <div className="toolbar"><div className="filter-icon"><Filter size={16}/></div>{filters.map(f=><FilterSelect key={f.param} {...f}/>)}</div>;
}

export function FilterSelect({param,label,allValue,options,allLabel}:ToolbarFilter){
 const [value,setValue]=useQueryParam(param,allValue);
 return <SmartSelect value={value} onChange={setValue} aria-label={label}><option value={allValue}>{allLabel??t('common.all')}</option>{options.map(o=>{const v=typeof o==='string'?o:o.value;return <option key={v} value={v}>{typeof o==='string'?o:o.label}</option>})}</SmartSelect>;
}
