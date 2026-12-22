"use client";
import {SmartSelect} from '@/components/shared/smart-select';
import {useEffect, useState} from 'react';
import {apiRequest, currentOrgId, chooseOrg, visibleWorkspace} from '@/lib/api';

/** Lets a person who belongs to several companies (for example a demo and the real one) choose which one the screens show.
 *  Hidden for everyone else. The server still checks membership on every request. */
export function OrgSwitcher() {
  const [orgs, setOrgs] = useState<{id: number; name: string}[]>([]);
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    apiRequest('/me').then((me: any) => setOrgs((me?.organizations || []).filter((o: any) => !o.actor && visibleWorkspace(o)))).catch(() => {});
    currentOrgId().then(setCurrent).catch(() => setCurrent(0));
  }, []);
  if (orgs.length < 2) return null;
  return (
    <SmartSelect aria-label="Company" value={current} onChange={v => chooseOrg(Number(v))}
      style={{border: '1px solid #cbd5e1', borderRadius: 8, padding: '6px 8px', fontSize: 12, background: '#fff', maxWidth: 190}}>
      {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
    </SmartSelect>
  );
}
