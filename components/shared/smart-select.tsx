"use client";

import {Children, createContext, isValidElement, useContext, useEffect, useId, useRef, useState, type ReactNode, type CSSProperties} from 'react';
import {Popover} from 'radix-ui';
import {Check, ChevronDown, Plus, Search} from 'lucide-react';
import {QuickAdd} from './quick-add';
import {normalize, type Entity, type Created, modules} from './selection-entities';

export const SelectionPermissions = createContext<string[]>([]);

function text(node: ReactNode): string {
  if (isValidElement<{children?: ReactNode}>(node)) return text(node.props.children);
  return Array.isArray(node) ? node.map(text).join('') : String(node ?? '');
}

type Props = {
  value: string | number;
  onChange: (value: string) => void;
  onCustom?: (value: string) => void;
  children: ReactNode;
  placeholder?: string;
  'aria-label'?: string;
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  style?: CSSProperties;
  className?: string;
  disabled?: boolean;
  loading?: boolean;
  ownerId?: string;
  clientType?: string;
  onCreated?: (record: Created) => void;
} & (
  | {entity: Entity; valueKey?: 'id' | 'registration' | 'name'; freeText?: never}
  | {entity?: never; valueKey?: never; freeText?: boolean}
);

/** Option values follow the parent field's contract. Only explicit free-text fields accept search text. */
export function SmartSelect({value, onChange, onCustom, children, placeholder = 'Select...', 'aria-label': label,
  disabled, loading, style, className, entity, clientType, ownerId, onCreated, valueKey = 'id', freeText, ...accessibility}: Props) {
  const permissions = useContext(SelectionPermissions);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState('');
  const [active, setActive] = useState(0);
  const [created, setCreated] = useState<Created[]>([]);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const options = Children.toArray(children).flatMap(child => {
    if (!isValidElement<{children: ReactNode; value?: string | number; disabled?: boolean}>(child)) return [];
    const name = text(child.props.children).trim();
    return [{name, value: String(child.props.value ?? name), disabled: !!child.props.disabled}];
  });
  for (const row of created) {
    if (row.entity !== entity || (ownerId && ownerId !== row.ownerId)) continue;
    const key = row[valueKey];
    if (!options.some(o => o.value === key)) options.push({value: key, name: row.registration || row.name, disabled:false});
  }
  const selected = options.find(o => o.value === String(value));
  const term = normalize(query);
  const filtered = options.filter(o => normalize(o.name).includes(term));
  const canAdd = freeText || (entity && permissions.includes(modules[entity]+':create') && permissions.includes(modules[entity]+':view'));
  const add = canAdd && term && !options.some(o => normalize(o.name) === term || normalize(o.name).startsWith(term+' ('));
  if (add) filtered.push({name: 'Add new: "'+query.trim()+'"', value:'', disabled:false});
  const index = Math.min(active, filtered.length-1);
  const current = filtered[index];
  useEffect(() => {
    if (open) document.getElementById(id+'-'+index)?.scrollIntoView({block:'nearest'});
  }, [open, id, index, query]);
  function choose(i: number) {
    if (!filtered[i] || filtered[i].disabled || loading) return;
    setOpen(false);
    if (add && i === filtered.length-1) {
      if (entity) setAdding(query.trim());
      else if (freeText) (onCustom || onChange)(query.trim());
    } else onChange(filtered[i].value);
  }
  return <>
    <Popover.Root modal open={open} onOpenChange={next => {
      setOpen(next);
      if (next) {setQuery(''); setActive(selected ? options.indexOf(selected) : 0);}
    }}>
      <Popover.Trigger asChild>
        <button {...accessibility} ref={trigger} type="button" className={'smart-trigger '+(className || '')} style={style}
          data-slot="select-trigger" aria-label={label} disabled={disabled} title={selected?.name}>
          <span>{selected?.name ?? (freeText && value ? value : placeholder)}</span><ChevronDown size={15}/>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="smart-popup" sideOffset={4} collisionPadding={10} align="start"
          aria-label={label || 'Choose an option'} onCloseAutoFocus={e => {if (adding) e.preventDefault();}}
          onClick={e => e.stopPropagation()}>
          <div className="smart-search"><Search size={16}/>
            <input type="search" autoComplete="off" role="combobox" aria-expanded="true" aria-autocomplete="list"
              placeholder="Search..." aria-label={label ? 'Search '+label : 'Search options'} aria-controls={id}
              aria-activedescendant={current ? id+'-'+index : undefined} value={query}
              onChange={e => {setQuery(e.target.value); setActive(0);}}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter') {e.preventDefault(); e.stopPropagation(); choose(index);}
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  const step = e.key === 'ArrowDown' ? 1 : -1;
                  for (let n=1;n<=filtered.length;n++) {
                    const i = (index+step*n+filtered.length)%filtered.length;
                    if (!filtered[i].disabled) {setActive(i);break;}
                  }
                }
              }}/>
          </div>
          <div role="listbox" id={id} aria-busy={loading} className="smart-options">
            {!loading && filtered.map((o,i) => {
              const isAdd = add && i === filtered.length-1;
              const checked = !isAdd && o.value === String(value);
              return <div role="option" key={i} id={id+'-'+i} aria-selected={checked} aria-disabled={o.disabled}
                data-active={i===index} onMouseMove={()=>setActive(i)} onClick={()=>choose(i)}>
                {isAdd && <Plus size={16}/>}<span>{o.name}</span>{checked && <Check size={16}/>}
              </div>;
            })}
          </div>
          {(loading || !filtered.length) && <div role="status">{loading ? 'Loading...' : 'No matches found'}</div>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    {adding && entity && canAdd && <QuickAdd clientType={clientType} entity={entity} initial={adding} ownerId={ownerId}
      close={()=>{setAdding('');trigger.current?.focus();}}
      saved={row=>{
        setCreated(prev=>[...prev,row]);
        onCreated?.(row);
        onChange(row[valueKey]);
      }}/>}
  </>;
}
