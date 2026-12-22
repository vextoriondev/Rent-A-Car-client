"use client";
import {SmartSelect} from '@/components/shared/smart-select';
import {Kilometers} from '@/components/shared/kilometers';
import {TripTimes,todayDhaka,displayTime} from '@/components/shared/trip-fields';
import {useState,useMemo,useEffect,useContext} from 'react';
import * as Office from '@/components/features/office/shared';
import {SelectionPermissions as OfficeRights} from '@/components/shared/smart-select';

import Link from 'next/link';
import {AttachmentPanel} from '@/components/features/files/attachment-panel';
import {Avatar,ProfilePhoto} from '@/components/features/files/profile-photo';
import {uploadPendingPhoto} from '@/lib/files';
import {DriverFinancePanel} from '@/components/features/finance/driver-finance-panel';
import {ReplacementsPanel} from '@/components/features/finance/replacements-panel';
import {fetchDuties,fetchDrivers,createDriver,updateDriver,deleteDriver,fetchDriverAttendance,recordDriverAttendance,fetchVehicles} from '@/lib/api';
import {generateSalaries,generateAllowances} from '@/lib/finance-api';
import {
  UserRound,
  CheckCircle2,
  PauseCircle,
  CarFront,
  Search,
  RotateCcw,
  Plus,
  Eye,
  Edit2,
  Trash2,
  Star,
  Clock,
  Trophy,
  ChevronLeft,
  ChevronRight,
  X,
  Wallet,
  CalendarDays,
  FileCheck2
} from 'lucide-react';
import {Card} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogFooter,DialogDescription} from '@/components/ui/dialog';

const fmt=(n:number)=>'৳ '+(Number(n)||0).toLocaleString('en-US');

interface DriverRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  licenseNo: string;
  licenseType: string;
  experience: string;
  salary: number;
  dailyAllowance?: number;
  assignedVehicleId?: string;
  advanceDue: number;
  fuelGasDue: number;
  status: 'Active' | 'On Leave' | 'Inactive';
  address: string;
  joiningDate: string;
  trips: number;
  rating: string;
  onTime: string;
  workingDays: number;
  earnings: number;
  photoUrl?: string;
  thumbUrl?: string;
}

export default function DriversPage(){
  const [drivers,setDrivers]=useState<DriverRecord[]>([]);
  const [loading,setLoading]=useState(true);
  const [selectedDriver,setSelectedDriver]=useState<DriverRecord | null>(null);
  const [q,setQ]=useState('');
  const [statusF,setStatusF]=useState('All');
  const [licenseF,setLicenseF]=useState('All');
  const [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState(10);
  const [addOpen,setAddOpen]=useState(false);
  const [historyLines,setHistoryLines]=useState<Office.Opening[]>([]);
  const allowHistory=useContext(OfficeRights).includes('drivers:approve');
  const [editOpen,setEditOpen]=useState(false);
  const [editDriver,setEditDriver]=useState<any>(null);
  const [panelRequest,setPanelRequest]=useState<'salary'|null>(null);
  const [duties,setDuties]=useState<any[]>([]);
  const [vehicleList,setVehicleList]=useState<{id:string;regNo:string}[]>([]);
  useEffect(()=>{
    fetchVehicles(1).then((r:any)=>Array.isArray(r)&&setVehicleList(r.filter((v:any)=>v.status!=='Inactive').map((v:any)=>({id:String(v.id),regNo:v.registration})))).catch(()=>{});
  },[]);
  const [newDriver,setNewDriver]=useState({
    name:'',
    phone:'',
    email:'',
    licenseNo:'',
    licenseType:'Professional',
    experience:'',
    address:'',
    salary:'',
    advance:'',
    prevSalary:'',
    prevFuelGas:'',
    joiningDate:new Date().toISOString().slice(0,10)
  });
  const [toast,setToast]=useState('');
  const showToast=(msg:string)=>{setToast(msg);setTimeout(()=>setToast(''),3000)};

  // ─── Module 04: Attendance State ──────────────────────────────────────────
  const [mainTab, setMainTab] = useState<'directory' | 'attendance' | 'replacements'>('directory');
  const [attYear, setAttYear] = useState<number>(()=>Number(todayDhaka().slice(0,4)));
  const [attMonth, setAttMonth] = useState<number>(()=>Number(todayDhaka().slice(5,7)));
  const [attendanceData, setAttendanceData] = useState<any>(null);
  const [attLoading, setAttLoading] = useState(false);
  const [markAttOpen, setMarkAttOpen] = useState(false);
  const [attForm, setAttForm] = useState({
    driver_id: '',
    date:todayDhaka(), start:'', end:'',
    status: 'Present' as 'Present' | 'Absent' | 'On Duty' | 'Leave',
    notes: ''
  });

  const loadAttendance = () => {
    setAttLoading(true);
    fetchDriverAttendance(1, attYear, attMonth)
      .then(res => {
        if (res) setAttendanceData(res);
      })
      .catch(() => {})
      .finally(() => setAttLoading(false));
  };

  useEffect(() => {
    if (mainTab === 'attendance') {
      loadAttendance();
    }
  }, [mainTab, attYear, attMonth]);

  const handleSaveAttendance = async () => {
    if (!attForm.driver_id) {
      showToast('Please select a driver');
      return;
    }
    try {
      await recordDriverAttendance(1, {
        driver_id: Number(attForm.driver_id),
        date: attForm.date,
        started_at:attForm.start||null, ended_at:attForm.end||null,
        status: attForm.status,
        notes: attForm.notes
      });
      showToast('Attendance recorded successfully');
      setMarkAttOpen(false);
      const [year,month] = attForm.date.split('-').map(Number);
      if (year===attYear && month===attMonth) loadAttendance();
      else {setAttYear(year);setAttMonth(month);}
    } catch(e) {
      showToast((e as Error).message);
    }
  };

  const loadData = () => {
    setLoading(true);
    fetchDrivers(1)
      .then((data: any) => {
        if(Array.isArray(data)){
          const mapped: DriverRecord[] = data.map((d: any) => ({
            id: String(d.id),
            name: d.name,
            phone: d.mobile || d.phone || '—',
            email: d.email || '',
            licenseNo: d.licenseNo || '—',
            licenseType: d.licenseType || 'Professional',
            experience: d.joiningDate ? `${Math.max(0, Math.floor((Date.now() - new Date(d.joiningDate).getTime()) / 31557600000))} yr(s) with us` : '—',
            salary: Number(d.monthlySalary) || 0,
            dailyAllowance: Number(d.dailyAllowance) || 0,
            assignedVehicleId: d.assignedVehicleId || '',
            advanceDue: Number(d.advanceDue) || 0,
            fuelGasDue: Number(d.fuelGasDue) || 0,
            status: (d.status === 'Active' || d.status === 'On Leave' ? d.status : d.status === 'Inactive' ? 'Inactive' : 'Active') as DriverRecord['status'],
            address: d.presentAddress || '—',
            joiningDate: d.joiningDate || '—',
            trips: 0,
            rating: '',
            onTime: '',
            workingDays: 0,
            earnings: Number(d.totalPaid) || 0,
            photoUrl: d.photoUrl || '',
            thumbUrl: d.thumbUrl || '',
          }));
          setDrivers(mapped);
          if (mapped.length > 0) {
            setSelectedDriver(prev => prev ? (mapped.find(x => x.id === prev.id) || mapped[0]) : mapped[0]);
          }
        }
      })
      .catch(()=>{})
      .finally(()=>setLoading(false));
  };

  useEffect(()=>{
    loadData();
    fetchDuties(1).then((r:any)=>Array.isArray(r)&&setDuties(r)).catch(()=>{});
  }, []);

  const filtered=useMemo(()=>drivers.filter(d=>{
    const qLower=q.toLowerCase();
    const qMatch=!q||d.name.toLowerCase().includes(qLower)||d.phone.includes(q)||d.licenseNo.toLowerCase().includes(qLower);
    const sMatch=statusF==='All'||d.status===statusF;
    const lMatch=licenseF==='All'||d.licenseType===licenseF;
    return qMatch&&sMatch&&lMatch;
  }),[drivers,q,statusF,licenseF]);

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const startIdx = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIdx = Math.min(currentPage * pageSize, totalItems);
  const paged = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const activeDriver = (selectedDriver && filtered.find(d => d.id === selectedDriver.id)) || filtered[0] || null;
  const driverDuties = activeDriver ? duties.filter((x:any)=>x.driverId===activeDriver.id) : [];
  const dutyDays = new Set(driverDuties.map((x:any)=>x.date)).size;

  // Real-time aggregates directly from database records
  const totalDriversCount = drivers.length;
  const activeDriversCount = drivers.filter(d => d.status === 'Active').length;
  const inactiveDriversCount = drivers.filter(d => d.status !== 'Active').length;
  const totalTripsCount = duties.filter((x:any)=>x.driverId).length;

  function handleReset(){
    setQ('');
    setStatusF('All');
    setLicenseF('All');
    setPage(1);
  }

  const [newPhoto,setNewPhoto]=useState<File|null>(null);

  async function handleAddDriver(){
    if(!newDriver.name.trim()||!newDriver.phone.trim())return;
    const payload = {
      name: newDriver.name.trim(),
      phone: newDriver.phone.trim(),
      email: newDriver.email.trim(),
      license_no: newDriver.licenseNo.trim(),
      license_type: newDriver.licenseType,
      present_address: newDriver.address,
      monthly_salary: newDriver.salary || '0',
      advance: newDriver.advance || '0',
      previous_salary_due: newDriver.prevSalary || '0',
      previous_fuel_gas_due: newDriver.prevFuelGas || '0',
      openings: Office.payloadFor(historyLines),
    };
    try {
      const created: any = await createDriver(1, payload);
      const evidenceError=await Office.linkOpenings('driver',created,historyLines);
      setHistoryLines([]);
      const photoErr = await uploadPendingPhoto('driver', created?.id, newPhoto);
      setNewPhoto(null);
      loadData();
      setAddOpen(false);
      setNewDriver({name:'',phone:'',email:'',licenseNo:'',licenseType:'Professional',experience:'',address:'',salary:'',advance:'',prevSalary:'',prevFuelGas:'',joiningDate:new Date().toISOString().slice(0,10)});
      showToast(evidenceError ? 'Saved. Review documents. '+evidenceError : photoErr ? `Driver ${payload.name} saved, but the picture failed: ${photoErr}` : `Driver ${payload.name} saved`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error saving driver');
    }
  }

  // Shows what would be posted first; the server never posts a driver's month twice.
  async function handleGenerateSalaries(){
    const period = window.prompt('Generate salaries for which month? (YYYY-MM)', new Date().toISOString().slice(0,7));
    if(!period) return;
    try {
      const plan: any = await generateSalaries(period, true);
      if(!plan.created.length){ showToast(`Nothing to generate for ${plan.period}: ${plan.alreadyPosted.length} already posted`); return; }
      const midMonth = plan.created.filter((r:any)=>r.joinedMidMonth).map((r:any)=>r.name);
      const note = midMonth.length ? `

Joined during this month, full salary will be posted: ${midMonth.join(', ')}` : '';
      if(!window.confirm(`Post ${plan.period} salary for ${plan.created.length} driver(s), total ৳${Number(plan.total).toLocaleString('en-US')}?${note}`)) return;
      const done: any = await generateSalaries(period, false);
      loadData();
      showToast(`Salary posted for ${done.created.length} driver(s)`);
    } catch (e:any) {
      showToast(e?.message||'Salaries could not be generated');
    }
  }

  // Daily allowance for one month (per duty or per attendance day, set in Settings). Preview first; repeating adds only new eligible records.
  async function handleGenerateAllowances(){
    const period = window.prompt('Generate daily allowances for which month? (YYYY-MM)', new Date().toISOString().slice(0,7));
    if(!period) return;
    try {
      const plan: any = await generateAllowances(period, true);
      const missing = plan.missingRate?.length ? ` No allowance rate set for: ${plan.missingRate.map((r:any)=>r.name).join(', ')}.` : '';
      const cancelled = plan.cancelledAfterPosting?.length ? ` ${plan.cancelledAfterPosting.length} already-added allowance(s) belong to duties cancelled later; correct them by reversing that allowance entry.` : '';
      if(!plan.created.length){ showToast(`No new eligible duties/days for ${plan.period}.${missing}${cancelled}`); return; }
      if(!window.confirm(`Add ${plan.mode==='per_duty'?'duty':'attendance'} allowance for ${plan.created.length} driver(s), total ৳${Number(plan.total).toLocaleString('en-US')}? It joins their salary payable.${missing}${cancelled}`)) return;
      const done: any = await generateAllowances(period, false);
      loadData();
      showToast(`Allowance added for ${done.created.length} driver(s)`);
    } catch (e:any) {
      showToast(e?.message||'Allowances could not be generated');
    }
  }

  async function handleUpdateDriver(){
    if(!editDriver || !editDriver.name.trim() || !editDriver.phone.trim()) return;
    try {
      await updateDriver(1, editDriver.id, {
        name: editDriver.name.trim(),
        phone: editDriver.phone.trim(),
        email: editDriver.email.trim(),
        license_no: editDriver.licenseNo === '—' ? '' : (editDriver.licenseNo || ''),
        license_type: editDriver.licenseType || 'Professional',
        present_address: editDriver.address === '—' ? '' : (editDriver.address || ''),
        status: editDriver.status || 'Active',
        monthly_salary: String(editDriver.salary || 0),
        daily_allowance: String(editDriver.dailyAllowance || 0),
        ...(editDriver.assignedVehicleId ? {assigned_vehicle_id: Number(editDriver.assignedVehicleId)} : {})
      });
      loadData();
      setEditOpen(false);
      setEditDriver(null);
      showToast(`Driver ${editDriver.name} updated successfully`);
    } catch (e:any) {
      showToast(e?.message||'Error updating driver');
    }
  }

  async function handleDeleteDriver(id: string, name: string){
    if(!confirm(`Are you sure you want to mark driver "${name}" as Inactive?`)) return;
    try {
      await deleteDriver(1, id);
      loadData();
      showToast(`Driver ${name} deactivated`);
    } catch {
      showToast('Error deactivating driver');
    }
  }

  return (
    <div style={{display:'flex',flexDirection:'column',gap:16}}>
      {/* ─── Page Title Header ─── */}
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:12}}>
        <div style={{display:'flex',alignItems:'center',gap:12}}>
          <div style={{width:46,height:46,borderRadius:12,background:'#e6f0ff',display:'grid',placeItems:'center',color:'#1677ff'}}>
            <UserRound size={26}/>
          </div>
          <div>
            <h1 style={{fontSize:22,fontWeight:800,color:'#0f172a',margin:0,lineHeight:1.2}}>Drivers Management</h1>
            <p style={{fontSize:12.5,color:'#64748b',margin:'2px 0 0'}}>Manage drivers, licenses, performance and duties</p>
          </div>
        </div>

        <button className="btn-reset" onClick={handleGenerateSalaries} style={{height:40,marginLeft:'auto'}}>Generate monthly salaries</button>
        <button className="btn-reset" onClick={handleGenerateAllowances} style={{height:40}}>Generate daily allowances</button>

        <button
          onClick={()=>setAddOpen(true)}
          className="btn-primary-blue"
          style={{height:40,borderRadius:8,padding:'0 20px',fontSize:13,fontWeight:700}}
        >
          <Plus size={16}/> Add New Driver
        </button>
      </div>

      {/* ─── Module 04 Sub-Tabs: Directory vs Attendance Register ─── */}
      <div style={{display:'flex',gap:12,borderBottom:'1px solid #e2e8f0'}}>
        <button
          onClick={()=>setMainTab('directory')}
          style={{
            padding:'10px 16px',
            borderBottom: mainTab==='directory'?'2px solid #1677ff':'2px solid transparent',
            fontWeight: mainTab==='directory'?700:500,
            color: mainTab==='directory'?'#1677ff':'#64748b',
            background:'none',
            borderTop:0,borderLeft:0,borderRight:0,
            cursor:'pointer',
            fontSize:13,
            display:'flex',
            alignItems:'center',
            gap:6
          }}
        >
          <UserRound size={16}/> Drivers Directory ({drivers.length})
        </button>
        <button
          onClick={()=>setMainTab('attendance')}
          style={{
            padding:'10px 16px',
            borderBottom: mainTab==='attendance'?'2px solid #1677ff':'2px solid transparent',
            fontWeight: mainTab==='attendance'?700:500,
            color: mainTab==='attendance'?'#1677ff':'#64748b',
            background:'none',
            borderTop:0,borderLeft:0,borderRight:0,
            cursor:'pointer',
            fontSize:13,
            display:'flex',
            alignItems:'center',
            gap:6
          }}
        >
          <CalendarDays size={16}/> Daily Attendance Register
        </button>
        <button
          onClick={()=>setMainTab('replacements')}
          style={{
            padding:'10px 16px',
            borderBottom: mainTab==='replacements'?'2px solid #1677ff':'2px solid transparent',
            fontWeight: mainTab==='replacements'?700:500,
            color: mainTab==='replacements'?'#1677ff':'#64748b',
            background:'none',
            borderTop:0,borderLeft:0,borderRight:0,
            cursor:'pointer',
            fontSize:13,
            display:'flex',
            alignItems:'center',
            gap:6
          }}
        >
          <UserRound size={16}/> Replacement Drivers
        </button>
      </div>

      {mainTab === 'replacements' ? (
        <ReplacementsPanel/>
      ) : mainTab === 'attendance' ? (
        <Card style={{padding:16}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16,flexWrap:'wrap',gap:12}}>
            <div style={{display:'flex',alignItems:'center',gap:12}}>
              <h3 style={{fontSize:15,fontWeight:750,color:'#0f172a',margin:0}}>
                Monthly Attendance Register — {new Date(attYear, attMonth - 1).toLocaleString('default', { month: 'long', year: 'numeric' })}
              </h3>
              <div style={{display:'flex',gap:6}}>
                <Button size="sm" variant="outline" onClick={()=>{
                  if (attMonth === 1) { setAttYear(y => y - 1); setAttMonth(12); }
                  else setAttMonth(m => m - 1);
                }}><ChevronLeft size={14}/></Button>
                <Button size="sm" variant="outline" onClick={()=>{
                  if (attMonth === 12) { setAttYear(y => y + 1); setAttMonth(1); }
                  else setAttMonth(m => m + 1);
                }}><ChevronRight size={14}/></Button>
              </div>
            </div>

            <Button onClick={()=>{setAttForm({driver_id:'',date:todayDhaka(),start:'',end:'',notes:'',status:'Present'});setMarkAttOpen(true)}} style={{background:'#1677ff'}}>
              <FileCheck2 size={15}/> Mark Attendance
            </Button>
          </div>

          <div style={{overflowX:'auto'}}>
            <table style={{width:'100%',borderCollapse:'collapse',fontSize:12,textAlign:'left'}}>
              <thead>
                <tr style={{borderBottom:'1px solid #e2e8f0',background:'#f8fafc',height:38}}>
                  <th style={{padding:'6px 12px',position:'sticky',left:0,background:'#f8fafc',zIndex:1}}>Driver</th>
                  <th style={{padding:'6px 8px'}}>Vehicle</th>
                  {Array.from({length: attendanceData?.days_in_month || 30}, (_, i) => i + 1).map(d => (
                    <th key={d} style={{padding:'6px 4px',textAlign:'center',minWidth:28}}>{d}</th>
                  ))}
                  <th style={{padding:'6px 8px',textAlign:'center'}}>Present</th>
                  <th style={{padding:'6px 8px',textAlign:'center'}}>Absent</th>
                  <th style={{padding:'6px 8px',textAlign:'center'}}>On Duty</th>
                </tr>
              </thead>
              <tbody>
                {(attendanceData?.drivers || []).map((d: any) => (
                  <tr key={d.driver_id} style={{borderBottom:'1px solid #f1f5f9',height:40}}>
                    <td style={{padding:'6px 12px',fontWeight:700,position:'sticky',left:0,background:'#fff',zIndex:1}}>
                      {d.name}
                      <span style={{fontSize:10,color:'#64748b',display:'block'}}>{d.phone}</span>
                    </td>
                    <td style={{padding:'6px 8px',color:'#64748b',fontSize:11}}>{d.vehicle}</td>
                    {(d.daily_records || []).map((r: any) => {
                      const bg = r.status === 'Not recorded' ? '#f8fafc' : r.status === 'Present' ? '#dcfce7' : r.status === 'On Duty' ? '#dbeafe' : r.status === 'Absent' ? '#fee2e2' : '#fef9c3';
                      const fg = r.status === 'Not recorded' ? '#94a3b8' : r.status === 'Present' ? '#166534' : r.status === 'On Duty' ? '#1e40af' : r.status === 'Absent' ? '#991b1b' : '#854d0e';
                      const letter = r.status === 'Not recorded' ? '–' : r.status === 'Present' ? 'P' : r.status === 'On Duty' ? 'OD' : r.status === 'Absent' ? 'A' : 'L';
                      return (
                        <td key={r.day} style={{padding:'6px 2px',textAlign:'center'}}>
                          <button type="button" title={r.status+' '+displayTime(r.startedAt)+' '+displayTime(r.endedAt)} onClick={()=>{
                            setAttForm({driver_id:String(d.driver_id),date:[attYear,String(attMonth).padStart(2,'0'),String(r.day).padStart(2,'0')].join('-'),
                              start:r.startedAt?.slice(0,16)||'',end:r.endedAt?.slice(0,16)||'',status:r.status==='Not recorded'?'Present':r.status,notes:r.notes||''});
                            setMarkAttOpen(true);
                          }} style={{display:'inline-block',width:22,height:22,lineHeight:'22px',borderRadius:4,fontSize:10,fontWeight:700,background:bg,color:fg}}>
                            {letter}
                          </button>
                        </td>
                      );
                    })}
                    <td style={{padding:'6px 8px',textAlign:'center',fontWeight:700,color:'#16a34a'}}>{d.summary?.Present || 0}</td>
                    <td style={{padding:'6px 8px',textAlign:'center',fontWeight:700,color:'#ef4444'}}>{d.summary?.Absent || 0}</td>
                    <td style={{padding:'6px 8px',textAlign:'center',fontWeight:700,color:'#2563eb'}}>{d.summary?.['On Duty'] || 0}</td>
                  </tr>
                ))}
                {(!attendanceData?.drivers || attendanceData.drivers.length === 0) && (
                  <tr>
                    <td colSpan={35} style={{padding:24,textAlign:'center',color:'#94a3b8'}}>
                      {attLoading ? 'Loading attendance register...' : 'No attendance records for this month.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
      <>

      {/* ─── Top 4 Metric Cards (Dynamic from Neon DB) ─── */}
      <div className="kpi-grid-4">
        {/* 1. Total Drivers */}
        <Card style={{padding:'14px 18px',background:'#fff',borderRadius:12,border:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:48,height:48,borderRadius:10,background:'#e6f0ff',display:'grid',placeItems:'center',color:'#1677ff',flexShrink:0}}>
            <UserRound size={26}/>
          </div>
          <div>
            <span style={{fontSize:11.5,color:'#64748b',fontWeight:600,display:'block'}}>Total Drivers</span>
            <strong style={{fontSize:26,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{totalDriversCount}</strong>
          </div>
        </Card>

        {/* 2. Active Drivers */}
        <Card style={{padding:'14px 18px',background:'#fff',borderRadius:12,border:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:48,height:48,borderRadius:10,background:'#e6f9f0',display:'grid',placeItems:'center',color:'#12b76a',flexShrink:0}}>
            <CheckCircle2 size={26}/>
          </div>
          <div>
            <span style={{fontSize:11.5,color:'#64748b',fontWeight:600,display:'block'}}>Active Drivers</span>
            <strong style={{fontSize:26,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{activeDriversCount}</strong>
          </div>
        </Card>

        {/* 3. Inactive Drivers */}
        <Card style={{padding:'14px 18px',background:'#fff',borderRadius:12,border:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:48,height:48,borderRadius:10,background:'#fff3e6',display:'grid',placeItems:'center',color:'#f79009',flexShrink:0}}>
            <PauseCircle size={26}/>
          </div>
          <div>
            <span style={{fontSize:11.5,color:'#64748b',fontWeight:600,display:'block'}}>Inactive / Leave</span>
            <strong style={{fontSize:26,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{inactiveDriversCount}</strong>
          </div>
        </Card>

        {/* 4. Total Trips */}
        <Card style={{padding:'14px 18px',background:'#fff',borderRadius:12,border:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:48,height:48,borderRadius:10,background:'#f3e8ff',display:'grid',placeItems:'center',color:'#9333ea',flexShrink:0}}>
            <CarFront size={26}/>
          </div>
          <div>
            <span style={{fontSize:11.5,color:'#64748b',fontWeight:600,display:'block'}}>Total Trips</span>
            <strong style={{fontSize:26,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{totalTripsCount}</strong>
          </div>
        </Card>
      </div>

      {/* ─── Search & Filter Bar ─── */}
      <div className="search-filter-responsive">
        <div data-search="true" style={{position:'relative',flex:1,minWidth:200}}>
          <Search size={16} color="#94a3b8" style={{position:'absolute',left:12,top:11}}/>
          <input
            placeholder="Search by Name, Phone or License..."
            value={q}
            onChange={e=>{setQ(e.target.value);setPage(1)}}
            style={{width:'100%',paddingLeft:36,height:38,borderRadius:8,border:'1px solid #cbd5e1',outline:'none',fontSize:12.5}}
          />
        </div>

        <Select value={statusF} onValueChange={v=>{setStatusF(v);setPage(1)}}>
          <SelectTrigger style={{minWidth:130,height:38}}><SelectValue placeholder="All Status"/></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Status</SelectItem>
            <SelectItem value="Active">Active</SelectItem>
            <SelectItem value="On Leave">On Leave</SelectItem>
            <SelectItem value="Inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>

        <Select value={licenseF} onValueChange={v=>{setLicenseF(v);setPage(1)}}>
          <SelectTrigger style={{minWidth:140,height:38}}><SelectValue placeholder="License Type"/></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All License Types</SelectItem>
            <SelectItem value="Professional">Professional</SelectItem>
            <SelectItem value="Commercial">Commercial</SelectItem>
            <SelectItem value="Non-Professional">Non-Professional</SelectItem>
          </SelectContent>
        </Select>

        <button onClick={handleReset} className="btn-reset" style={{height:38}}>
          <RotateCcw size={15}/> Reset
        </button>
      </div>

      {/* ─── Data Table ─── */}
      <Card style={{padding:0,borderRadius:12,overflow:'hidden',background:'#fff',border:'1px solid #e2e8f0'}}>
        <div className="table-responsive-container">
          <table style={{width:'100%',borderCollapse:'collapse',fontSize:12.5,textAlign:'left'}}>
            <thead>
              <tr style={{background:'#f8fafc',borderBottom:'1px solid #e2e8f0',color:'#475569',fontWeight:700,height:42}}>
                <th style={{padding:'0 16px',width:50}}>#</th>
                <th style={{padding:'0 16px'}}>Name</th>
                <th style={{padding:'0 16px'}}>Phone</th>
                <th style={{padding:'0 16px'}}>License No.</th>
                <th style={{padding:'0 16px'}}>License Type</th>
                <th style={{padding:'0 16px'}}>Experience</th>
                <th style={{padding:'0 16px',textAlign:'right'}}>Monthly Salary</th>
                <th style={{padding:'0 16px'}}>Status</th>
                <th style={{padding:'0 16px',textAlign:'center'}}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{padding:'32px 16px',textAlign:'center',color:'#64748b'}}>
                    {loading ? 'Loading drivers...' : 'No drivers found.'}
                  </td>
                </tr>
              ) : (
                paged.map((d,idx)=>{
                  const isSelected=activeDriver?.id===d.id;
                  return (
                    <tr
                      key={d.id}
                      onClick={()=>setSelectedDriver(d)}
                      style={{
                        borderBottom:'1px solid #f1f5f9',
                        height:48,
                        background:isSelected?'#eff6ff':'transparent',
                        cursor:'pointer',
                        transition:'background .1s'
                      }}
                    >
                      <td style={{padding:'0 16px',color:'#64748b'}}>{startIdx + idx}</td>
                      <td style={{padding:'0 16px',fontWeight:700,color:'#0f172a'}}><span style={{display:'inline-flex',alignItems:'center',gap:10}}><Avatar name={d.name} url={d.thumbUrl} size={30}/>{d.name}</span></td>
                      <td style={{padding:'0 16px',color:'#475569'}}>{d.phone}</td>
                      <td style={{padding:'0 16px',color:'#475569'}}>{d.licenseNo}</td>
                      <td style={{padding:'0 16px',color:'#475569'}}>{d.licenseType}</td>
                      <td style={{padding:'0 16px',color:'#475569'}}>{d.experience}</td>
                      <td className="nums" style={{padding:'0 16px',color:'#0f172a',fontWeight:600,textAlign:'right',whiteSpace:'nowrap'}}>{fmt(d.salary)}</td>
                      <td style={{padding:'0 16px'}}>
                        <span style={{
                          background:d.status==='Active'?'#e6f9f0':d.status==='On Leave'?'#fff3e6':'#fee2e2',
                          color:d.status==='Active'?'#12b76a':d.status==='On Leave'?'#f79009':'#ef4444',
                          padding:'4px 12px',
                          borderRadius:999,
                          fontSize:11.5,
                          fontWeight:700
                        }}>
                          {d.status}
                        </span>
                      </td>
                      <td style={{padding:'0 16px'}}>
                        <div style={{display:'flex',justifyContent:'center',gap:6}}>
                          <button className="action-btn action-btn-blue" title="View Details" onClick={(e)=>{e.stopPropagation();setSelectedDriver(d)}}>
                            <Eye size={14}/>
                          </button>
                          <button className="action-btn action-btn-blue" title="Edit Driver" onClick={(e)=>{e.stopPropagation();setEditDriver({...d});setEditOpen(true);}}>
                            <Edit2 size={14}/>
                          </button>
                          <button className="action-btn action-btn-green" title="Pay Salary" onClick={(e)=>{e.stopPropagation();setSelectedDriver(d);setPanelRequest('salary');setTimeout(()=>document.getElementById('driver-finance')?.scrollIntoView({behavior:'smooth'}),50);}} style={{background:'#dcfce7',color:'#16a34a',border:'none',borderRadius:4,padding:4,cursor:'pointer'}}>
                            <Wallet size={14}/>
                          </button>
                          <button className="action-btn action-btn-red" title="Deactivate" onClick={(e)=>{e.stopPropagation();handleDeleteDriver(d.id, d.name);}}>
                            <Trash2 size={14}/>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Dynamic & Clickable Table Footer Pagination */}
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 18px',borderTop:'1px solid #e2e8f0',fontSize:12,color:'#64748b',flexWrap:'wrap',gap:8}}>
          <span>Showing {startIdx} to {endIdx} of {totalItems} entries</span>
          <div style={{display:'flex',alignItems:'center',gap:4}}>
            <button
              onClick={()=>setPage(p=>Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              style={{
                border:'1px solid #cbd5e1',
                borderRadius:6,
                background:currentPage <= 1 ? '#f8fafc' : '#fff',
                padding:'4px 10px',
                fontSize:12,
                cursor:currentPage <= 1 ? 'not-allowed' : 'pointer',
                color:currentPage <= 1 ? '#94a3b8' : '#475569',
                display:'flex',
                alignItems:'center',
                gap:2
              }}
            >
              <ChevronLeft size={14}/> ‹
            </button>
            {Array.from({length: totalPages}, (_, i) => i + 1).map(p => (
              <button
                key={p}
                onClick={()=>setPage(p)}
                style={{
                  border: p === currentPage ? 0 : '1px solid #cbd5e1',
                  borderRadius:6,
                  background: p === currentPage ? '#1677ff' : '#fff',
                  color: p === currentPage ? '#fff' : '#475569',
                  padding:'4px 10px',
                  fontSize:12,
                  fontWeight: p === currentPage ? 700 : 500,
                  cursor:'pointer'
                }}
              >
                {p}
              </button>
            ))}
            <button
              onClick={()=>setPage(p=>Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              style={{
                border:'1px solid #cbd5e1',
                borderRadius:6,
                background:currentPage >= totalPages ? '#f8fafc' : '#fff',
                padding:'4px 10px',
                fontSize:12,
                cursor:currentPage >= totalPages ? 'not-allowed' : 'pointer',
                color:currentPage >= totalPages ? '#94a3b8' : '#475569',
                display:'flex',
                alignItems:'center',
                gap:2
              }}
            >
              › <ChevronRight size={14}/>
            </button>
          </div>
        </div>
      </Card>

      {/* ─── Bottom Split Section ─── */}
      <div className="split-grid-owners-3">
        {/* Left: Driver Details */}
        <Card style={{padding:0,borderRadius:12,overflow:'hidden',background:'#fff',border:'1px solid #e2e8f0'}}>
          <div className="panel-header-blue">
            <UserRound size={17}/> Driver Details
          </div>

          {activeDriver ? (
            <div className="detail-card-layout" style={{padding:16}}>
              {/* Driver photo + badge */}
              <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:8}}>
                <ProfilePhoto entity="driver" id={activeDriver.id} name={activeDriver.name} url={activeDriver.photoUrl} size={72} compact label="Photo" onChanged={()=>loadData()}/>
                <span style={{
                  background:activeDriver.status==='Active'?'#16a34a':activeDriver.status==='On Leave'?'#f59e0b':'#ef4444',
                  color:'#fff',
                  padding:'2px 14px',
                  borderRadius:999,
                  fontSize:11,
                  fontWeight:700
                }}>
                  ● {activeDriver.status}
                </span>
              </div>

              {/* Details Grid */}
              <div style={{flex:1,display:'grid',gridTemplateColumns:'85px 10px 1fr',gap:'6px 0',fontSize:12,alignItems:'center'}}>
                <span style={{color:'#64748b'}}>Name</span><span>:</span><b style={{color:'#0f172a'}}>{activeDriver.name}</b>
                <span style={{color:'#64748b'}}>Phone</span><span>:</span><span style={{color:'#0f172a'}}>{activeDriver.phone}</span>
                <span style={{color:'#64748b'}}>License No.</span><span>:</span><span style={{color:'#0f172a'}}>{activeDriver.licenseNo}</span>
                <span style={{color:'#64748b'}}>License Type</span><span>:</span><span style={{color:'#0f172a'}}>{activeDriver.licenseType}</span>
                <span style={{color:'#64748b'}}>Experience</span><span>:</span><span style={{color:'#0f172a'}}>{activeDriver.experience}</span>
                <span style={{color:'#64748b'}}>Address</span><span>:</span><span style={{color:'#0f172a'}}>{activeDriver.address}</span>
                <span style={{color:'#64748b'}}>Joining Date</span><span>:</span><span style={{color:'#0f172a'}}>{activeDriver.joiningDate}</span>
              </div>
            </div>
          ) : (
            <div style={{padding:24,textAlign:'center',color:'#64748b',fontSize:13}}>No driver selected</div>
          )}
        </Card>

        {/* Middle: Performance Stats + Recent Duties */}
        <div style={{display:'flex',flexDirection:'column',gap:12}}>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(110px, 1fr))',gap:8}}>
            <div style={{background:'#eff6ff',border:'1px solid #dbeafe',borderRadius:8,padding:'10px 8px',textAlign:'center'}}>
              <CarFront size={18} color="#1677ff" style={{margin:'0 auto 4px'}}/>
              <span style={{fontSize:10,color:'#64748b',display:'block'}}>Total Duties</span>
              <strong style={{fontSize:18,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{driverDuties.length}</strong>
            </div>
            <div style={{background:'#faf5ff',border:'1px solid #f3e8ff',borderRadius:8,padding:'10px 8px',textAlign:'center'}}>
              <Trophy size={18} color="#9333ea" style={{margin:'0 auto 4px'}}/>
              <span style={{fontSize:10,color:'#64748b',display:'block'}}>Days on Duty</span>
              <strong style={{fontSize:18,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{dutyDays}</strong>
            </div>
          </div>

          <Card style={{padding:'12px 16px',borderRadius:10,background:'#fff',border:'1px solid #e2e8f0',flex:1}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
              <h4 style={{fontSize:13,fontWeight:750,color:'#0f172a',margin:0}}>Recent Duties</h4>
              <Link href="/duties" style={{fontSize:11.5,color:'#1677ff',fontWeight:600,textDecoration:'none'}}>View All →</Link>
            </div>
            <div style={{display:'flex',flexDirection:'column',gap:6}}>
              <div style={{display:'grid',gridTemplateColumns:'90px 1fr 100px auto',fontSize:11,fontWeight:700,color:'#64748b',borderBottom:'1px solid #f1f5f9',paddingBottom:4}}>
                <span>Date</span><span>Route / Destination</span><span>Vehicle</span><span>Amount</span>
              </div>
              {driverDuties.length===0 && <span style={{fontSize:12,color:'#64748b'}}>No duties recorded for this driver.</span>}
              {driverDuties.slice(0,5).map((x:any)=>(
                <div key={x.id} style={{display:'grid',gridTemplateColumns:'90px 1fr 100px auto',fontSize:12,color:'#334155',alignItems:'center'}}>
                  <span style={{color:'#64748b',fontSize:11}}>{x.date}</span>
                  <span>{x.pickupLocation} → {x.destination}</span>
                  <span style={{color:'#1677ff',fontSize:11}}>{x.vehicleReg}</span>
                  <strong style={{color:'#0f172a',fontWeight:700}}>{fmt(x.totalAmount)}</strong>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Right: Action Buttons */}
        <Card style={{padding:16,borderRadius:12,background:'#fff',border:'1px solid #e2e8f0',display:'flex',flexDirection:'column',gap:10,justifyContent:'center'}}>
          <Link href="/duties" style={{textDecoration:'none'}}>
            <button style={{width:'100%',background:'#1677ff',color:'#fff',border:0,borderRadius:8,padding:'11px 16px',display:'flex',alignItems:'center',gap:10,fontWeight:700,fontSize:13,cursor:'pointer'}}>
              <CarFront size={18}/> Assign New Duty
            </button>
          </Link>

          <button onClick={()=>{ if(activeDriver) { setPanelRequest('salary'); setTimeout(()=>document.getElementById('driver-finance')?.scrollIntoView({behavior:'smooth'}),50); } }} style={{width:'100%',background:'#10b981',color:'#fff',border:0,borderRadius:8,padding:'11px 16px',display:'flex',alignItems:'center',gap:10,fontWeight:700,fontSize:13,cursor:'pointer'}}>
            <Wallet size={18}/> Pay Driver Salary
          </button>

          <button onClick={()=>{ if(activeDriver) { setEditDriver({...activeDriver}); setEditOpen(true); } }} style={{width:'100%',background:'#f97316',color:'#fff',border:0,borderRadius:8,padding:'11px 16px',display:'flex',alignItems:'center',gap:10,fontWeight:700,fontSize:13,cursor:'pointer'}}>
            <Edit2 size={18}/> Edit Driver
          </button>
        </Card>
      </div>

      {activeDriver && <Kilometers key={'km'+activeDriver.id} driverId={String(activeDriver.id)}/>}
      {activeDriver && (
        <AttachmentPanel key={activeDriver.id} entity="driver" id={activeDriver.id} title="Documents & Photos" canMakeMain documentCategories={['nid','license','passport','other']} photoCategories={['other']} />
      )}

      {activeDriver && (
        <><a className={Office.link} href={'/drivers/balances/'+activeDriver.id}>Balances, payments &amp; documents</a>
        <DriverFinancePanel driverId={activeDriver.id} driverName={activeDriver.name} request={panelRequest} onRequestHandled={()=>setPanelRequest(null)} onChanged={loadData}/></>
      )}
      </>
      )}

      {/* Edit Driver Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent style={{maxWidth:560}}>
          <DialogHeader>
            <DialogTitle>Edit Driver Particulars</DialogTitle>
            <DialogDescription>Update contact information, license, and employment status for {editDriver?.name}.</DialogDescription>
          </DialogHeader>

          {editDriver && (
            <div className="entry-form">
              <div style={{marginBottom:12}}><ProfilePhoto entity="driver" id={editDriver.id} name={editDriver.name} url={editDriver.photoUrl} label="Photo" onChanged={()=>loadData()}/></div>
              <div className="form-grid">
                <label>
                  <span className="field-label">Driver Name *</span>
                  <Input value={editDriver.name} onChange={e=>setEditDriver((f: any)=>({...f,name:e.target.value}))}/>
                </label>

                <label>
                  <span className="field-label">Phone Number *</span>
                  <Input value={editDriver.phone} onChange={e=>setEditDriver((f: any)=>({...f,phone:e.target.value}))}/>
                </label>
                <label>
                  <span className="field-label">Email for payment receipts</span>
                  <Input type="email" maxLength={254} placeholder="Optional" value={editDriver.email} onChange={e=>setEditDriver({...editDriver,email:e.target.value})}/>
                </label>

                <label>
                  <span className="field-label">Driving License No.</span>
                  <Input value={editDriver.licenseNo} onChange={e=>setEditDriver((f: any)=>({...f,licenseNo:e.target.value}))}/>
                </label>

                <label>
                  <span className="field-label">License Type</span>
                  <Select value={editDriver.licenseType || 'Professional'} onValueChange={v=>setEditDriver((f: any)=>({...f,licenseType:v}))}>
                    <SelectTrigger><SelectValue/></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Professional">Professional</SelectItem>
                      <SelectItem value="Commercial">Commercial</SelectItem>
                      <SelectItem value="Non-Professional">Non-Professional</SelectItem>
                    </SelectContent>
                  </Select>
                </label>

                <label>
                  <span className="field-label">Status</span>
                  <Select value={editDriver.status || 'Active'} onValueChange={v=>setEditDriver((f: any)=>({...f,status:v}))}>
                    <SelectTrigger><SelectValue/></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Active">Active</SelectItem>
                      <SelectItem value="On Leave">On Leave</SelectItem>
                      <SelectItem value="Inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
              </div>

              <div className="form-grid">
                <label><span className="field-label">Monthly salary (৳)</span><Input type="number" min="0" value={editDriver.salary ?? 0} onChange={e=>setEditDriver((f: any)=>({...f,salary:e.target.value}))}/></label>
                <label><span className="field-label">Daily allowance (৳)</span><Input type="number" min="0" value={editDriver.dailyAllowance ?? 0} onChange={e=>setEditDriver((f: any)=>({...f,dailyAllowance:e.target.value}))}/></label>
                <label>
                  <span className="field-label">Assigned vehicle</span>
                  <SmartSelect entity="vehicle" onCreated={row=>setVehicleList(list=>[...list,{id:row.id,regNo:row.registration}])} value={editDriver.assignedVehicleId || ''} onChange={v=>setEditDriver((f: any)=>({...f,assignedVehicleId:v}))} placeholder="No vehicle">{vehicleList.map(v=><option key={v.id} value={v.id}>{v.regNo}</option>)}</SmartSelect>
                </label>
              </div>

              <label>
                <span className="field-label">Present Address</span>
                <Input value={editDriver.address} onChange={e=>setEditDriver((f: any)=>({...f,address:e.target.value}))}/>
              </label>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={()=>setEditOpen(false)}>Cancel</Button>
            <Button onClick={handleUpdateDriver} disabled={!editDriver?.name||!editDriver?.phone}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Driver Modal */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent style={{maxWidth:640,maxHeight:'92dvh',overflowY:'auto'}}>
          <DialogHeader>
            <DialogTitle>Add New Driver</DialogTitle>
            <DialogDescription>Register a new driver into TASIN ENTERPRISE fleet management.</DialogDescription>
          </DialogHeader>

          <div className="entry-form">
            <div style={{marginBottom:12}}><ProfilePhoto entity="driver" id={null} name={newDriver.name} pending={newPhoto} onPick={setNewPhoto} label="Photo"/></div>
            <div className="form-grid">
              <label>
                <span className="field-label">Driver Name *</span>
                <Input placeholder="e.g. Rahim Uddin" value={newDriver.name} onChange={e=>setNewDriver(f=>({...f,name:e.target.value}))}/>
              </label>

              <label>
                <span className="field-label">Phone Number *</span>
                <Input placeholder="01712-XXXXXX" value={newDriver.phone} onChange={e=>setNewDriver(f=>({...f,phone:e.target.value}))}/>
              </label>
              <label>
                <span className="field-label">Email for payment receipts</span>
                <Input type="email" maxLength={254} placeholder="Optional" value={newDriver.email} onChange={e=>setNewDriver(f=>({...f,email:e.target.value}))}/>
              </label>

              <label>
                <span className="field-label">Driving License No. *</span>
                <Input placeholder="DHA-2021-XXXXX" value={newDriver.licenseNo} onChange={e=>setNewDriver(f=>({...f,licenseNo:e.target.value}))}/>
              </label>

              <label>
                <span className="field-label">License Type</span>
                <Select value={newDriver.licenseType} onValueChange={(v: string)=>setNewDriver(f=>({...f,licenseType:v}))}>
                  <SelectTrigger><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Professional">Professional</SelectItem>
                    <SelectItem value="Commercial">Commercial</SelectItem>
                    <SelectItem value="Non-Professional">Non-Professional</SelectItem>
                  </SelectContent>
                </Select>
              </label>

              <label>
                <span className="field-label">Experience</span>
                <Input placeholder="e.g. 5 Years" value={newDriver.experience} onChange={e=>setNewDriver(f=>({...f,experience:e.target.value}))}/>
              </label>
            </div>

            <label>
              <span className="field-label">Present Address</span>
              <Input placeholder="Mirpur, Dhaka" value={newDriver.address} onChange={e=>setNewDriver(f=>({...f,address:e.target.value}))}/>
            </label>

            <label>
              <span className="field-label">Monthly Salary (৳)</span>
              <Input type="number" min="0" step="0.01" placeholder="e.g. 20000" value={newDriver.salary} onChange={e=>setNewDriver(f=>({...f,salary:e.target.value}))}/>
            </label>

            <fieldset style={{border:'1px dashed #cbd5e1',borderRadius:10,padding:12}}>
              <legend style={{fontSize:12,fontWeight:700,color:'#475569',padding:'0 6px'}}>Previous dues (optional)</legend>
              <div className="form-grid">
                {!historyLines.length&&<>
                <label><span className="field-label">Previous advance due (৳)</span><Input type="number" min="0" step="0.01" value={newDriver.advance} onChange={e=>setNewDriver(f=>({...f,advance:e.target.value}))}/></label>
                <label><span className="field-label">Previous salary due (৳)</span><Input type="number" min="0" step="0.01" value={newDriver.prevSalary} onChange={e=>setNewDriver(f=>({...f,prevSalary:e.target.value}))}/></label>
                </>}
                <label><span className="field-label">Previous fuel/gas due (৳)</span><Input type="number" min="0" step="0.01" value={newDriver.prevFuelGas} onChange={e=>setNewDriver(f=>({...f,prevFuelGas:e.target.value}))}/></label>
              </div>
            </fieldset>
            {allowHistory&&!Number(newDriver.advance)&&!Number(newDriver.prevSalary)&&<Office.Openings value={historyLines} onChange={setHistoryLines}/>}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={()=>setAddOpen(false)}>Cancel</Button>
            <Button onClick={handleAddDriver} disabled={!newDriver.name.trim()||!newDriver.phone.trim()}>Save Driver</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark Attendance Modal */}
      <Dialog open={markAttOpen} onOpenChange={setMarkAttOpen}>
        <DialogContent style={{maxWidth:480}}>
          <DialogHeader>
            <DialogTitle>Mark Driver Attendance</DialogTitle>
            <DialogDescription>Record daily status (Present, Absent, On Duty, Leave).</DialogDescription>
          </DialogHeader>

          <div className="entry-form">
            <label>
              <span className="field-label">Select Driver *</span>
              <SmartSelect entity="driver" onCreated={loadData} value={attForm.driver_id} onChange={v => setAttForm(f => ({ ...f, driver_id: v }))} placeholder="Choose a driver...">
                  {drivers.map(d => (
                    <option key={d.id} value={d.id}>{d.name} ({d.phone})</option>
                  ))}
                </SmartSelect>
            </label>

            <div className="form-grid">
              <label>
                <span className="field-label">Date *</span>
                <Input type="date" value={attForm.date} onChange={e => setAttForm(f => ({ ...f, date:e.target.value,start:"",end:"" }))}/>
              </label>

              <label>
                <span className="field-label">Status *</span>
                <Select value={attForm.status} onValueChange={(v: any) => setAttForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Present">Present</SelectItem>
                    <SelectItem value="On Duty">On Duty</SelectItem>
                    <SelectItem value="Leave">Leave</SelectItem>
                    <SelectItem value="Absent">Absent</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </div>

            <TripTimes start={attForm.start} end={attForm.end} change={(start,end)=>setAttForm(f=>({...f,start,end,date:start.slice(0,10)||f.date}))}/>
            <label>
              <span className="field-label">Notes (Optional)</span>
              <Input placeholder="e.g. Approved leave or assigned outstation trip" value={attForm.notes} onChange={e => setAttForm(f => ({ ...f, notes: e.target.value }))}/>
            </label>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setMarkAttOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveAttendance} disabled={!attForm.driver_id} style={{background:'#1677ff'}}>Save Attendance</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Toast notification */}
      {toast&&<div className="toast" role="status"><CheckCircle2 size={18}/>{toast}<button onClick={()=>setToast('')} aria-label="Dismiss"><X size={16}/></button></div>}
    </div>
  );
}