"use client";
import {useState,useMemo,useEffect} from 'react';
import Link from 'next/link';
import {VehiclePaymentsCard} from '@/components/features/finance/vehicle-payments';
import {AttachmentPanel} from '@/components/features/files/attachment-panel';
import {Avatar,ProfilePhoto} from '@/components/features/files/profile-photo';
import {uploadPendingPhoto} from '@/lib/files';
import {fetchOwners,fetchDrivers,fetchVehicles,createVehicle,updateVehicle,deleteVehicle,fetchVehicleStatement} from '@/lib/api';
import {
  CarFront,
  CheckCircle2,
  Wrench,
  Ban,
  Disc,
  Search,
  RotateCcw,
  Plus,
  Eye,
  Edit2,
  Trash2,
  FileSpreadsheet,
  Printer,
  ChevronLeft,
  ChevronRight,
  Receipt,
  UserCheck,
  Calendar,
  X,
  FileText
} from 'lucide-react';
import {Card} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogFooter,DialogDescription} from '@/components/ui/dialog';

const fmt=(n:number)=>'৳ '+(Number(n)||0).toLocaleString('en-US');

interface VehicleRecord {
  id: string;
  regNo: string;
  model: string;
  brand: string;
  year: number;
  owner: string;
  driver: string;
  status: 'On Duty' | 'Available' | 'In Garage' | 'Inactive';
  monthlyRent: number;
  joiningDate: string;
  mobilCount?: number;
  lastMobilDate?: string;
  photoUrl?: string;
  thumbUrl?: string;
  ownerId?: string;
  driverId?: string;
}

const BLANK_EXTRA = { category: 'Sedan', color: '', chassisNo: '', engineNo: '', agreementStart: '', agreementEnd: '' };
type ExtraVehicle = typeof BLANK_EXTRA;

// Blank dates are left out so the server keeps (or defaults) them instead of receiving an invalid date.
const extraPayload = (v: Partial<ExtraVehicle>) => ({
  category: v.category || 'Sedan', color: v.color || '', chassis_no: v.chassisNo || '', engine_no: v.engineNo || '',
  ...(v.agreementStart ? { agreement_start: v.agreementStart } : {}),
  ...(v.agreementEnd ? { agreement_end: v.agreementEnd } : {}),
});

function ExtraVehicleFields({ value, onChange }: { value: Partial<ExtraVehicle>; onChange: (patch: Partial<ExtraVehicle>) => void }) {
  const field = (key: keyof ExtraVehicle, label: string, type = 'text') => (
    <label>
      <span className="field-label">{label}</span>
      <Input type={type} value={value[key] || ''} onChange={e => onChange({ [key]: e.target.value })}/>
    </label>
  );
  return (
    <>
      {field('category', 'Category (Sedan, Microbus, SUV...)')}
      {field('color', 'Colour')}
      {field('chassisNo', 'Chassis No.')}
      {field('engineNo', 'Engine No.')}
      {field('agreementStart', 'Agreement start', 'date')}
      {field('agreementEnd', 'Agreement end', 'date')}
    </>
  );
}

export default function VehiclesPage(){
  const [vehicles,setVehicles]=useState<VehicleRecord[]>([]);
  const [loading,setLoading]=useState(true);
  const [selectedVeh,setSelectedVeh]=useState<VehicleRecord | null>(null);
  const [statement,setStatement]=useState<any>(null);
  const [q,setQ]=useState('');
  const [ownerF,setOwnerF]=useState('All');
  const [statusF,setStatusF]=useState('All');
  const [driverF,setDriverF]=useState('All');
  const [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState(10);
  const [addOpen,setAddOpen]=useState(false);
  const [editOpen,setEditOpen]=useState(false);
  const [editVeh,setEditVeh]=useState<any>(null);
  const [newVeh,setNewVeh]=useState({
    regNo:'',
    model:'',
    brand:'',
    year:0,
    owner:'',
    ownerId:'',
    driverId:'',
    driver:'Unassigned',
    status:'Available' as VehicleRecord['status'],
    monthlyRent:0,
    ...BLANK_EXTRA
  });
  const [ownerList,setOwnerList]=useState<{id:string;name:string}[]>([]);
  const [driverList,setDriverList]=useState<{id:string;name:string}[]>([]);
  const [addError,setAddError]=useState('');
  useEffect(()=>{
    fetchOwners(1).then((r:any)=>Array.isArray(r)&&setOwnerList(r.filter((o:any)=>o.status!=='Inactive').map((o:any)=>({id:String(o.id),name:o.name})))).catch(()=>{});
    fetchDrivers(1).then((r:any)=>Array.isArray(r)&&setDriverList(r.filter((d:any)=>d.status!=='Inactive').map((d:any)=>({id:String(d.id),name:d.name})))).catch(()=>{});
  },[]);
  const [toast,setToast]=useState('');
  const showToast=(msg:string)=>{setToast(msg);setTimeout(()=>setToast(''),3000)};

  const loadData = () => {
    setLoading(true);
    fetchVehicles(1)
      .then((data: any) => {
        if(Array.isArray(data)){
          const mapped: VehicleRecord[] = data.map((v: any) => ({
            id: String(v.id),
            regNo: v.registration || v.regNo || '',
            model: v.model || '',
            brand: v.brand || '',
            year: Number(v.year) || 0,
            owner: v.owner || '',
            driver: v.driver || 'Unassigned',
            status: (['On Duty','Available','In Garage','Inactive'].includes(v.status) ? v.status : 'Available') as VehicleRecord['status'],
            monthlyRent: Number(v.monthlyRent) || 0,
            joiningDate: v.registrationDate || '',
            mobilCount: Number(v.mobilCount) || 0,
            lastMobilDate: v.lastMobilDate || '',
            photoUrl: v.photoUrl || '',
            thumbUrl: v.thumbUrl || '',
            ownerId: v.ownerId ? String(v.ownerId) : '',
            category: v.category || '', color: v.color || '', chassisNo: v.chassisNo || '', engineNo: v.engineNo || '',
            agreementStart: v.agreementStart || '', agreementEnd: v.agreementEnd || '',
            driverId: v.driverId ? String(v.driverId) : '',
          }));
          setVehicles(mapped);
          if (mapped.length > 0) {
            setSelectedVeh(prev => prev ? (mapped.find(x => x.id === prev.id) || mapped[0]) : mapped[0]);
          }
        }
      })
      .catch(()=>{})
      .finally(()=>setLoading(false));
  };

  useEffect(()=>{
    loadData();
  }, []);

  const activeVeh = (selectedVeh && vehicles.find(v => v.id === selectedVeh.id)) || vehicles[0] || null;

  useEffect(()=>{
    if(activeVeh?.id){
      fetchVehicleStatement(1, activeVeh.id)
        .then(res => setStatement(res))
        .catch(() => setStatement(null));
    }
  }, [activeVeh?.id]);

  async function handleUpdateVehicle(){
    if(!editVeh || !editVeh.regNo.trim()) return;
    try {
      await updateVehicle(1, editVeh.id, {
        registration: editVeh.regNo.trim(),
        model: editVeh.model,
        brand: editVeh.brand,
        year: Number(editVeh.year) || 0,
        status: editVeh.status,
        ...extraPayload(editVeh),
        monthly_rent: Number(editVeh.monthlyRent) || 0,
        owner_id: editVeh.ownerId ? Number(editVeh.ownerId) : undefined,
        driver_id: editVeh.driverId ? Number(editVeh.driverId) : undefined
      });
      loadData();
      setEditOpen(false);
      setEditVeh(null);
      showToast(`Vehicle ${editVeh.regNo} updated successfully`);
    } catch (e:any) {
      showToast(e?.message||'Error updating vehicle in database');
    }
  }

  async function handleDeleteVehicle(id: string, reg: string){
    if(!confirm(`Are you sure you want to mark vehicle "${reg}" as Inactive?`)) return;
    try {
      await deleteVehicle(1, id);
      loadData();
      showToast(`Vehicle ${reg} deactivated`);
    } catch {
      showToast('Error deactivating vehicle');
    }
  }

  // Distinct options for filters
  const ownerOptions = useMemo(()=>{
    const set = new Set<string>();
    vehicles.forEach(v => { if(v.owner) set.add(v.owner); });
    return Array.from(set);
  }, [vehicles]);

  const driverOptions = useMemo(()=>{
    const set = new Set<string>();
    vehicles.forEach(v => { if(v.driver) set.add(v.driver); });
    return Array.from(set);
  }, [vehicles]);

  const filtered=useMemo(()=>vehicles.filter(v=>{
    const qLower=q.toLowerCase();
    const qMatch=!q||v.regNo.toLowerCase().includes(qLower)||v.model.toLowerCase().includes(qLower)||v.brand.toLowerCase().includes(qLower);
    const oMatch=ownerF==='All'||v.owner===ownerF;
    const sMatch=statusF==='All'||v.status===statusF;
    const dMatch=driverF==='All'||v.driver===driverF;
    return qMatch&&oMatch&&sMatch&&dMatch;
  }),[vehicles,q,ownerF,statusF,driverF]);

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const startIdx = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIdx = Math.min(currentPage * pageSize, totalItems);
  const paged = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Real-time aggregates directly from database vehicles
  const totalVehiclesCount = vehicles.length;
  const activeVehiclesCount = vehicles.filter(v => v.status !== 'Inactive').length;
  const inGarageVehiclesCount = vehicles.filter(v => v.status === 'In Garage').length;
  const inactiveVehiclesCount = vehicles.filter(v => v.status === 'Inactive').length;
  const onDutyVehiclesCount = vehicles.filter(v => v.status === 'On Duty').length;
  const availableVehiclesCount = vehicles.filter(v => v.status === 'Available').length;

  function handleReset(){
    setQ('');
    setOwnerF('All');
    setStatusF('All');
    setDriverF('All');
    setPage(1);
  }

  const [newPhoto,setNewPhoto]=useState<File|null>(null);

  async function handleAddVehicle(){
    if(!newVeh.regNo.trim())return;
    if(!newVeh.ownerId){setAddError('Choose the vehicle owner');return;}
    setAddError('');
    const payload = {
      owner_id: Number(newVeh.ownerId),
      driver_id: newVeh.driverId ? Number(newVeh.driverId) : undefined,
      registration: newVeh.regNo.trim(),
      reg_no: newVeh.regNo.trim(),
      model: newVeh.model,
      brand: newVeh.brand,
      year: Number(newVeh.year)||0,
      ...extraPayload(newVeh),
      status: newVeh.status,
      monthly_rent: Number(newVeh.monthlyRent)||0,
    };
    try {
      const created: any = await createVehicle(1, payload);
      const photoErr = await uploadPendingPhoto('vehicle', created?.id, newPhoto);
      setNewPhoto(null);
      loadData();
      setAddOpen(false);
      setNewVeh({regNo:'',model:'',brand:'',year:0,owner:'',ownerId:'',driverId:'',driver:'Unassigned',status:'Available',monthlyRent:0,...BLANK_EXTRA});
      showToast(photoErr ? `Vehicle ${payload.registration} saved, but the photo failed: ${photoErr}` : `Vehicle ${payload.registration} saved to database`);
    } catch (e:any) {
      setAddError(e?.message||'Error saving vehicle to database');
      showToast(e?.message||'Error saving vehicle to database');
    }
  }

  return (
    <div style={{display:'flex',flexDirection:'column',gap:16}}>
      {/* ─── Page Title Header ─── */}
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:12}}>
        <div style={{display:'flex',alignItems:'center',gap:12}}>
          <div style={{width:46,height:46,borderRadius:12,background:'#e6f0ff',display:'grid',placeItems:'center',color:'#1677ff'}}>
            <CarFront size={26}/>
          </div>
          <div>
            <h1 style={{fontSize:22,fontWeight:800,color:'#0f172a',margin:0,lineHeight:1.2}}>Vehicle Management</h1>
            <p style={{fontSize:12.5,color:'#64748b',margin:'2px 0 0'}}>Manage fleet cars, assignments and performance from Neon DB</p>
          </div>
        </div>

        <button
          onClick={()=>setAddOpen(true)}
          className="btn-primary-blue"
          style={{height:40,borderRadius:8,padding:'0 20px',fontSize:13,fontWeight:700}}
        >
          <Plus size={16}/> Add New Vehicle
        </button>
      </div>

      {/* ─── Top 6 Metric Cards (Dynamic from Neon DB) ─── */}
      <div className="kpi-grid-6">
        {/* 1. Total Vehicles */}
        <Card style={{padding:'14px 18px',background:'#fff',borderRadius:12,border:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:44,height:44,borderRadius:10,background:'#e6f0ff',display:'grid',placeItems:'center',color:'#1677ff',flexShrink:0}}>
            <CarFront size={24}/>
          </div>
          <div>
            <span style={{fontSize:11.5,color:'#64748b',fontWeight:600,display:'block'}}>Total Vehicles</span>
            <strong style={{fontSize:24,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{totalVehiclesCount}</strong>
          </div>
        </Card>

        {/* 2. Active Vehicles */}
        <Card style={{padding:'14px 18px',background:'#fff',borderRadius:12,border:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:44,height:44,borderRadius:10,background:'#e6f9f0',display:'grid',placeItems:'center',color:'#12b76a',flexShrink:0}}>
            <CheckCircle2 size={24}/>
          </div>
          <div>
            <span style={{fontSize:11.5,color:'#64748b',fontWeight:600,display:'block'}}>Active Vehicles</span>
            <strong style={{fontSize:24,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{activeVehiclesCount}</strong>
          </div>
        </Card>

        {/* 3. In Garage */}
        <Card style={{padding:'14px 18px',background:'#fff',borderRadius:12,border:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:44,height:44,borderRadius:10,background:'#fff3e6',display:'grid',placeItems:'center',color:'#f79009',flexShrink:0}}>
            <Wrench size={24}/>
          </div>
          <div>
            <span style={{fontSize:11.5,color:'#64748b',fontWeight:600,display:'block'}}>In Garage</span>
            <strong style={{fontSize:24,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{inGarageVehiclesCount}</strong>
          </div>
        </Card>

        {/* 4. Inactive */}
        <Card style={{padding:'14px 18px',background:'#fff',borderRadius:12,border:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:44,height:44,borderRadius:10,background:'#f3e8ff',display:'grid',placeItems:'center',color:'#9333ea',flexShrink:0}}>
            <Ban size={24}/>
          </div>
          <div>
            <span style={{fontSize:11.5,color:'#64748b',fontWeight:600,display:'block'}}>Inactive</span>
            <strong style={{fontSize:24,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{inactiveVehiclesCount}</strong>
          </div>
        </Card>

        {/* 5. On Duty */}
        <Card style={{padding:'14px 18px',background:'#fff',borderRadius:12,border:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:44,height:44,borderRadius:10,background:'#ecfeff',display:'grid',placeItems:'center',color:'#06b6d4',flexShrink:0}}>
            <Disc size={24}/>
          </div>
          <div>
            <span style={{fontSize:11.5,color:'#64748b',fontWeight:600,display:'block'}}>On Duty</span>
            <strong style={{fontSize:24,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{onDutyVehiclesCount}</strong>
          </div>
        </Card>

        {/* 6. Available */}
        <Card style={{padding:'14px 18px',background:'#fff',borderRadius:12,border:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:44,height:44,borderRadius:10,background:'#e6f0ff',display:'grid',placeItems:'center',color:'#1677ff',flexShrink:0}}>
            <CarFront size={24}/>
          </div>
          <div>
            <span style={{fontSize:11.5,color:'#64748b',fontWeight:600,display:'block'}}>Available</span>
            <strong style={{fontSize:24,fontWeight:800,color:'#0f172a',display:'block',marginTop:2}}>{availableVehiclesCount}</strong>
          </div>
        </Card>
      </div>

      {/* ─── Search & Filter Bar ─── */}
      <div className="search-filter-responsive">
        <div data-search="true" style={{position:'relative',flex:1,minWidth:200}}>
          <Search size={16} color="#94a3b8" style={{position:'absolute',left:12,top:11}}/>
          <input
            placeholder="Search by Vehicle Number, Model, Brand..."
            value={q}
            onChange={e=>{setQ(e.target.value);setPage(1)}}
            style={{width:'100%',paddingLeft:36,height:38,borderRadius:8,border:'1px solid #cbd5e1',outline:'none',fontSize:12.5}}
          />
        </div>

        <Select value={ownerF} onValueChange={v=>{setOwnerF(v);setPage(1)}}>
          <SelectTrigger style={{minWidth:140,height:38}}><SelectValue placeholder="All Owners"/></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Owners</SelectItem>
            {ownerOptions.map(o=><SelectItem key={o} value={o}>{o}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={statusF} onValueChange={v=>{setStatusF(v);setPage(1)}}>
          <SelectTrigger style={{minWidth:130,height:38}}><SelectValue placeholder="All Status"/></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Status</SelectItem>
            <SelectItem value="On Duty">On Duty</SelectItem>
            <SelectItem value="Available">Available</SelectItem>
            <SelectItem value="In Garage">In Garage</SelectItem>
            <SelectItem value="Inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>

        <Select value={driverF} onValueChange={v=>{setDriverF(v);setPage(1)}}>
          <SelectTrigger style={{minWidth:140,height:38}}><SelectValue placeholder="All Drivers"/></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Drivers</SelectItem>
            {driverOptions.map(d=><SelectItem key={d} value={d}>{d}</SelectItem>)}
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
                <th style={{padding:'0 16px'}}>Vehicle No</th>
                <th style={{padding:'0 16px'}}>Model</th>
                <th style={{padding:'0 16px'}}>Owner</th>
                <th style={{padding:'0 16px'}}>Driver</th>
                <th style={{padding:'0 16px'}}>Status</th>
                <th style={{padding:'0 16px'}}>Monthly Rent</th>
                <th style={{padding:'0 16px',textAlign:'center'}}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{padding:'32px 16px',textAlign:'center',color:'#64748b'}}>
                    {loading ? 'Loading vehicles from database...' : 'No vehicles found in database.'}
                  </td>
                </tr>
              ) : (
                paged.map((v,idx)=>{
                  const isSelected=activeVeh?.id===v.id;
                  const statusColors: Record<VehicleRecord['status'], {bg:string,color:string}> = {
                    'On Duty': {bg:'#dcfce7',color:'#15803d'},
                    'Available': {bg:'#e0f2fe',color:'#0284c7'},
                    'In Garage': {bg:'#fef3c7',color:'#b45309'},
                    'Inactive': {bg:'#fee2e2',color:'#b91c1c'},
                  };
                  const sc=statusColors[v.status] || {bg:'#f1f5f9',color:'#475569'};

                  return (
                    <tr
                      key={v.id}
                      onClick={()=>setSelectedVeh(v)}
                      style={{
                        borderBottom:'1px solid #f1f5f9',
                        height:48,
                        background:isSelected?'#eff6ff':'transparent',
                        cursor:'pointer',
                        transition:'background .1s'
                      }}
                    >
                      <td style={{padding:'0 16px',color:'#64748b'}}>{startIdx + idx}</td>
                      <td style={{padding:'0 16px',fontWeight:700,color:'#1677ff'}}><span style={{display:'inline-flex',alignItems:'center',gap:10}}><Avatar name={v.regNo} url={v.thumbUrl} size={30} square/>{v.regNo}</span></td>
                      <td style={{padding:'0 16px',color:'#334155'}}>{v.model}</td>
                      <td style={{padding:'0 16px',color:'#475569'}}>{v.owner}</td>
                      <td style={{padding:'0 16px',color:'#475569'}}>{v.driver}</td>
                      <td style={{padding:'0 16px'}}>
                        <span style={{background:sc.bg,color:sc.color,padding:'3px 10px',borderRadius:6,fontSize:11.5,fontWeight:700}}>
                          {v.status}
                        </span>
                      </td>
                      <td style={{padding:'0 16px',fontWeight:700,color:'#0f172a'}}>{fmt(v.monthlyRent)}</td>
                      <td style={{padding:'0 16px'}}>
                        <div style={{display:'flex',justifyContent:'center',gap:6}}>
                          <button className="action-btn action-btn-blue" title="View Details" onClick={(e)=>{e.stopPropagation();setSelectedVeh(v)}}>
                            <Eye size={14}/>
                          </button>
                          <button className="action-btn action-btn-blue" title="Edit Vehicle" onClick={(e)=>{e.stopPropagation();setEditVeh({...v});setEditOpen(true);}}>
                            <Edit2 size={14}/>
                          </button>
                          <button className="action-btn action-btn-red" title="Deactivate" onClick={(e)=>{e.stopPropagation();handleDeleteVehicle(v.id, v.regNo);}}>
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
      <div className="split-grid-bottom-3">
        {/* Left: Vehicle Details */}
        <Card style={{padding:0,borderRadius:12,overflow:'hidden',background:'#fff',border:'1px solid #e2e8f0'}}>
          <div className="panel-header-blue">
            <CarFront size={17}/> Vehicle Details
          </div>

          {activeVeh ? (
            <div className="detail-card-layout" style={{padding:16}}>
              {/* Vehicle image + badge */}
              <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:8}}>
                <ProfilePhoto entity="vehicle" id={activeVeh.id} name={activeVeh.regNo} url={activeVeh.photoUrl} size={72} compact square label="Main photo" onChanged={()=>loadData()}/>
                <span style={{background:'#16a34a',color:'#fff',padding:'2px 14px',borderRadius:999,fontSize:11,fontWeight:700}}>
                  ● {activeVeh.status}
                </span>
              </div>

              {/* Details Grid */}
              <div style={{flex:1,display:'grid',gridTemplateColumns:'85px 10px 1fr',gap:'5px 0',fontSize:12,alignItems:'center'}}>
                <span style={{color:'#64748b'}}>Vehicle No</span><span>:</span><b style={{color:'#0f172a'}}>{activeVeh.regNo}</b>
                <span style={{color:'#64748b'}}>Model</span><span>:</span><span style={{color:'#0f172a'}}>{activeVeh.model}</span>
                <span style={{color:'#64748b'}}>Brand</span><span>:</span><span style={{color:'#0f172a'}}>{activeVeh.brand}</span>
                <span style={{color:'#64748b'}}>Year</span><span>:</span><span style={{color:'#0f172a'}}>{activeVeh.year||'—'}</span>
                <span style={{color:'#64748b'}}>Owner</span><span>:</span><span style={{color:'#0f172a'}}>{activeVeh.owner}</span>
                <span style={{color:'#64748b'}}>Driver</span><span>:</span><span style={{color:'#0f172a'}}>{activeVeh.driver}</span>
                <span style={{color:'#64748b'}}>Monthly Rent</span><span>:</span><b style={{color:'#0f172a'}}>{fmt(activeVeh.monthlyRent)}</b>
                <span style={{color:'#64748b'}}>Mobil Count</span><span>:</span><b style={{color:'#1677ff'}}>{activeVeh.mobilCount ?? 0} Times</b>
                <span style={{color:'#64748b'}}>Last Mobil</span><span>:</span><span style={{color:'#0f172a'}}>{activeVeh.lastMobilDate || 'N/A'}</span>
                <span style={{color:'#64748b'}}>Joining Date</span><span>:</span><span style={{color:'#0f172a'}}>{activeVeh.joiningDate}</span>
              </div>
            </div>
          ) : (
            <div style={{padding:24,textAlign:'center',color:'#64748b',fontSize:13}}>No vehicle selected</div>
          )}
        </Card>

        {/* Middle: Financial Summary (Live from Neon DB Statement) */}
        <Card style={{padding:16,borderRadius:12,background:'#fff',border:'1px solid #e2e8f0'}}>
          <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:12,color:'#16a34a',fontWeight:750,fontSize:14}}>
            <span>💰</span> Financial Summary (Live)
          </div>

          <div style={{display:'flex',flexDirection:'column',gap:9,fontSize:12.5}}>
            <div style={{display:'flex',justifyContent:'space-between',borderBottom:'1px solid #f1f5f9',paddingBottom:5}}>
              <span style={{color:'#64748b'}}>Total Duty Income</span>
              <strong style={{color:'#16a34a',fontWeight:700}}>{fmt(statement?.financials?.totalIncome ?? 0)}</strong>
            </div>

            <div style={{display:'flex',justifyContent:'space-between',borderBottom:'1px solid #f1f5f9',paddingBottom:5}}>
              <span style={{color:'#64748b'}}>Owner Monthly Rent</span>
              <strong style={{color:'#0f172a'}}>{fmt(statement?.financials?.ownerRent ?? activeVeh?.monthlyRent ?? 0)}</strong>
            </div>

            <div style={{display:'flex',justifyContent:'space-between',borderBottom:'1px solid #f1f5f9',paddingBottom:5}}>
              <span style={{color:'#ef4444',fontWeight:700}}>Maintenance Cost</span>
              <strong style={{color:'#ef4444',fontWeight:800}}>{fmt(statement?.financials?.maintenanceCost ?? 0)}</strong>
            </div>

            <div style={{display:'flex',justifyContent:'space-between',paddingTop:3}}>
              <span style={{color:(statement?.financials?.netProfit ?? 0) >= 0 ? '#16a34a' : '#ef4444',fontWeight:700}}>Net Profit / Margin</span>
              <strong style={{color:(statement?.financials?.netProfit ?? 0) >= 0 ? '#16a34a' : '#ef4444',fontWeight:800,fontSize:14}}>{fmt(statement?.financials?.netProfit ?? 0)}</strong>
            </div>
          </div>
        </Card>

        {/* Right: Quick Actions */}
        <Card style={{padding:16,borderRadius:12,background:'#fff',border:'1px solid #e2e8f0'}}>
          <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:12,color:'#9333ea',fontWeight:750,fontSize:14}}>
            <span>⚡</span> Quick Actions
          </div>

          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:8}}>
            <Link href={activeVeh ? `/vehicle-search?reg=${encodeURIComponent(activeVeh.regNo)}` : '/vehicle-search'} style={{textDecoration:'none'}}>
              <div style={{background:'#eff6ff',border:'1px solid #dbeafe',borderRadius:8,padding:'10px 4px',textAlign:'center',cursor:'pointer'}}>
                <FileSpreadsheet size={18} color="#1677ff" style={{margin:'0 auto 4px'}}/>
                <span style={{fontSize:10.5,fontWeight:700,color:'#1e293b',display:'block'}}>Statement</span>
              </div>
            </Link>

            <button onClick={()=>{ if(activeVeh){ setEditVeh({...activeVeh}); setEditOpen(true); } }} style={{background:'#eff6ff',border:'1px solid #dbeafe',borderRadius:8,padding:'10px 4px',textAlign:'center',cursor:'pointer'}}>
              <Edit2 size={18} color="#1677ff" style={{margin:'0 auto 4px'}}/>
              <span style={{fontSize:10.5,fontWeight:700,color:'#1e293b',display:'block'}}>Edit Vehicle</span>
            </button>

            <Link href="/expenses" style={{textDecoration:'none'}}>
              <div style={{background:'#f0fdf4',border:'1px solid #dcfce7',borderRadius:8,padding:'10px 4px',textAlign:'center'}}>
                <Receipt size={18} color="#16a34a" style={{margin:'0 auto 4px'}}/>
                <span style={{fontSize:10.5,fontWeight:700,color:'#1e293b',display:'block'}}>Add Expense</span>
              </div>
            </Link>

            <Link href="/maintenance" style={{textDecoration:'none'}}>
              <div style={{background:'#fff7ed',border:'1px solid #ffedd5',borderRadius:8,padding:'10px 4px',textAlign:'center'}}>
                <Wrench size={18} color="#f97316" style={{margin:'0 auto 4px'}}/>
                <span style={{fontSize:10.5,fontWeight:700,color:'#1e293b',display:'block'}}>Maintenance</span>
              </div>
            </Link>

            <Link href="/drivers" style={{textDecoration:'none'}}>
              <div style={{background:'#faf5ff',border:'1px solid #f3e8ff',borderRadius:8,padding:'10px 4px',textAlign:'center'}}>
                <UserCheck size={18} color="#9333ea" style={{margin:'0 auto 4px'}}/>
                <span style={{fontSize:10.5,fontWeight:700,color:'#1e293b',display:'block'}}>Drivers</span>
              </div>
            </Link>

            <button onClick={()=>window.print()} style={{background:'#f0fdf4',border:'1px solid #dcfce7',borderRadius:8,padding:'10px 4px',textAlign:'center',cursor:'pointer'}}>
              <Printer size={18} color="#16a34a" style={{margin:'0 auto 4px'}}/>
              <span style={{fontSize:10.5,fontWeight:700,color:'#1e293b',display:'block'}}>Print Report</span>
            </button>
          </div>
        </Card>
      </div>

      {/* ─── Bottom Row ─── */}
      <div className="split-grid-bottom-3">
        {/* Vehicle History */}
        <Card style={{padding:16,borderRadius:12,background:'#fff',border:'1px solid #e2e8f0'}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
            <h4 style={{fontSize:13,fontWeight:750,color:'#0f172a',margin:0,display:'flex',alignItems:'center',gap:6}}>
              <Calendar size={15} color="#1677ff"/> Vehicle History (Live)
            </h4>
            <Link href="/duties" style={{fontSize:11.5,color:'#1677ff',fontWeight:600,textDecoration:'none'}}>View All →</Link>
          </div>

          <div style={{display:'flex',flexDirection:'column',gap:8,fontSize:11.5}}>
            <div style={{display:'grid',gridTemplateColumns:'85px 85px 1fr',fontWeight:700,color:'#64748b',borderBottom:'1px solid #f1f5f9',paddingBottom:4}}>
              <span>Date</span><span>Event</span><span>Details</span>
            </div>
            {statement?.dutyHistory && statement.dutyHistory.length > 0 ? (
              statement.dutyHistory.slice(0, 3).map((d: any, i: number) => (
                <div key={i} style={{display:'grid',gridTemplateColumns:'85px 85px 1fr',color:'#334155'}}>
                  <span style={{color:'#64748b'}}>{d.date}</span>
                  <span>Duty</span>
                  <span>{d.client} ({fmt(d.amount)})</span>
                </div>
              ))
            ) : (
              <div style={{color:'#94a3b8',padding:'4px 0'}}>No recent duty records for this car</div>
            )}
            {statement?.maintenanceHistory && statement.maintenanceHistory.length > 0 && (
              statement.maintenanceHistory.slice(0, 2).map((m: any, i: number) => (
                <div key={'m'+i} style={{display:'grid',gridTemplateColumns:'85px 85px 1fr',color:'#334155'}}>
                  <span style={{color:'#64748b'}}>{m.date}</span>
                  <span>Maintenance</span>
                  <span>{m.service} ({fmt(m.cost)})</span>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Upcoming Alerts */}
        <Card style={{padding:16,borderRadius:12,background:'#fff',border:'1px solid #e2e8f0'}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
            <h4 style={{fontSize:13,fontWeight:750,color:'#0f172a',margin:0,display:'flex',alignItems:'center',gap:6}}>
              <span style={{color:'#f59e0b'}}>🔔</span> Upcoming Expiry Alerts
            </h4>
            <Link href="/documents" style={{fontSize:11.5,color:'#1677ff',fontWeight:600,textDecoration:'none'}}>View All →</Link>
          </div>

          <div style={{display:'flex',flexDirection:'column',gap:8,fontSize:11.5}}>
            {statement?.papers && statement.papers.length > 0 ? (
              statement.papers.map((p: any, i: number) => (
                <div key={i} style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                  <span style={{display:'flex',alignItems:'center',gap:6,color:'#334155',textTransform:'capitalize'}}>
                    <span style={{width:7,height:7,borderRadius:'50%',background:p.status==='Valid'?'#16a34a':'#ef4444'}}/>
                    {p.title || p.type?.replace('_', ' ')}
                  </span>
                  <span style={{color:'#64748b',fontSize:11}}>{p.expiry || 'Active'}</span>
                </div>
              ))
            ) : (
              <span style={{color:'#64748b'}}>No documents recorded for this vehicle.</span>
            )}
          </div>
        </Card>

        {activeVeh && <AttachmentPanel key={activeVeh.id} entity="vehicle" id={activeVeh.id} title="Photos & Documents" canMakeMain
          photoCategories={['front','rear','side','interior','damage','other']} documentCategories={['registration','insurance','fitness','tax_token','inspection','route_permit','other']}/>}

        {/* Billing & Payments (real data) */}
        {activeVeh && <VehiclePaymentsCard vehicleId={String(activeVeh.id)} registration={activeVeh.regNo}/>}
      </div>

      {/* Add Vehicle Modal */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent style={{maxWidth:560,maxHeight:'90vh',overflowY:'auto'}}>
          <DialogHeader>
            <DialogTitle>Add New Fleet Vehicle</DialogTitle>
            <DialogDescription>Register a new car under TASIN ENTERPRISE operations into Neon DB.</DialogDescription>
          </DialogHeader>

          <div className="entry-form">
            <div style={{marginBottom:12}}><ProfilePhoto entity="vehicle" id={null} name={newVeh.regNo} square pending={newPhoto} onPick={setNewPhoto} label="Main photo"/></div>
            {addError&&<div role="alert" style={{color:'#b42318',fontSize:12.5,marginBottom:8}}>{addError}</div>}
            <div className="form-grid">
              <label>
                <span className="field-label">Registration No. *</span>
                <Input placeholder="e.g. DHA-METRO-GA-12-3456" value={newVeh.regNo} onChange={e=>setNewVeh(f=>({...f,regNo:e.target.value}))}/>
              </label>

              <label>
                <span className="field-label">Model Name</span>
                <Input placeholder="Axio, Premio, Hiace..." value={newVeh.model} onChange={e=>setNewVeh(f=>({...f,model:e.target.value}))}/>
              </label>

              <label>
                <span className="field-label">Brand</span>
                <Input placeholder="Toyota, Honda, Nissan..." value={newVeh.brand} onChange={e=>setNewVeh(f=>({...f,brand:e.target.value}))}/>
              </label>

              <label>
                <span className="field-label">Manufacturing Year</span>
                <Input type="number" value={newVeh.year} onChange={e=>setNewVeh(f=>({...f,year:Number(e.target.value)}))}/>
              </label>

              <label>
                <span className="field-label">Monthly Rent (BDT)</span>
                <Input type="number" value={newVeh.monthlyRent} onChange={e=>setNewVeh(f=>({...f,monthlyRent:Number(e.target.value)}))}/>
              </label>

              <label>
                <span className="field-label">Owner *</span>
                <Select value={newVeh.ownerId||''} onValueChange={v=>setNewVeh(f=>({...f,ownerId:v==='none'?'':v}))}>
                  <SelectTrigger><SelectValue placeholder="Select owner"/></SelectTrigger>
                  <SelectContent>
                    
                    {ownerList.map(o=><SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>

              <label>
                <span className="field-label">Driver (optional)</span>
                <Select value={newVeh.driverId||'none'} onValueChange={v=>setNewVeh(f=>({...f,driverId:v==='none'?'':v}))}>
                  <SelectTrigger><SelectValue placeholder="Unassigned"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {driverList.map(o=><SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>

              <label>
                <span className="field-label">Initial Status</span>
                <Select value={newVeh.status} onValueChange={(v: VehicleRecord['status'])=>setNewVeh(f=>({...f,status:v}))}>
                  <SelectTrigger><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Available">Available</SelectItem>
                    <SelectItem value="On Duty">On Duty</SelectItem>
                    <SelectItem value="In Garage">In Garage</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <ExtraVehicleFields value={newVeh} onChange={p=>setNewVeh(f=>({...f,...p}))}/>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={()=>setAddOpen(false)}>Cancel</Button>
            <Button onClick={handleAddVehicle} disabled={!newVeh.regNo.trim()}>Save Vehicle</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Vehicle Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent style={{maxWidth:560,maxHeight:'90vh',overflowY:'auto'}}>
          <DialogHeader>
            <DialogTitle>Edit Vehicle Details</DialogTitle>
            <DialogDescription>Modify parameters for {editVeh?.regNo} in Neon DB.</DialogDescription>
          </DialogHeader>

          {editVeh && (
            <div className="entry-form">
              <div style={{marginBottom:12}}><ProfilePhoto entity="vehicle" id={editVeh.id} name={editVeh.regNo} url={editVeh.photoUrl} square label="Main photo" onChanged={()=>loadData()}/></div>
              <div className="form-grid">
                <label>
                  <span className="field-label">Registration No. *</span>
                  <Input value={editVeh.regNo} onChange={e=>setEditVeh((f: any)=>({...f,regNo:e.target.value}))}/>
                </label>

                <label>
                  <span className="field-label">Model Name</span>
                  <Input value={editVeh.model} onChange={e=>setEditVeh((f: any)=>({...f,model:e.target.value}))}/>
                </label>

                <label>
                  <span className="field-label">Brand</span>
                  <Input value={editVeh.brand} onChange={e=>setEditVeh((f: any)=>({...f,brand:e.target.value}))}/>
                </label>

                <label>
                  <span className="field-label">Manufacturing Year</span>
                  <Input type="number" value={editVeh.year} onChange={e=>setEditVeh((f: any)=>({...f,year:Number(e.target.value)}))}/>
                </label>

                <label>
                  <span className="field-label">Monthly Rent (BDT)</span>
                  <Input type="number" value={editVeh.monthlyRent} onChange={e=>setEditVeh((f: any)=>({...f,monthlyRent:Number(e.target.value)}))}/>
                </label>

              <label>
                <span className="field-label">Owner *</span>
                <Select value={editVeh.ownerId||''} onValueChange={v=>setEditVeh((f: any)=>({...f,ownerId:v==='none'?'':v}))}>
                  <SelectTrigger><SelectValue placeholder="Select owner"/></SelectTrigger>
                  <SelectContent>
                    
                    {ownerList.map(o=><SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>

              <label>
                <span className="field-label">Driver (optional)</span>
                <Select value={editVeh.driverId||'none'} onValueChange={v=>setEditVeh((f: any)=>({...f,driverId:v==='none'?'':v}))}>
                  <SelectTrigger><SelectValue placeholder="Unassigned"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {driverList.map(o=><SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>

                <label>
                  <span className="field-label">Status</span>
                  <Select value={editVeh.status} onValueChange={(v: VehicleRecord['status'])=>setEditVeh((f: any)=>({...f,status:v}))}>
                    <SelectTrigger><SelectValue/></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Available">Available</SelectItem>
                      <SelectItem value="On Duty">On Duty</SelectItem>
                      <SelectItem value="In Garage">In Garage</SelectItem>
                      <SelectItem value="Inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                <ExtraVehicleFields value={editVeh} onChange={p=>setEditVeh((f: any)=>({...f,...p}))}/>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={()=>setEditOpen(false)}>Cancel</Button>
            <Button onClick={handleUpdateVehicle} disabled={!editVeh?.regNo?.trim()}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Toast notification */}
      {toast&&<div className="toast" role="status"><CheckCircle2 size={18}/>{toast}<button onClick={()=>setToast('')} aria-label="Dismiss"><X size={16}/></button></div>}
    </div>
  );
}