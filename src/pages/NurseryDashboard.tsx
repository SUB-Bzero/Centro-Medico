import { useState, useEffect } from "react";
import { collection, onSnapshot, query, where, orderBy, doc, updateDoc, addDoc, Timestamp } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { formatKz, VISIT_TYPE_LABEL } from "../utils/helpers";
import Layout from "../components/Layout";
import StatCard from "../components/StatCard";
import { decryptObject, encryptPHI } from "../utils/security";
import { Heart, CheckCircle, AlertTriangle, ShieldAlert, FileText, Sparkles } from "lucide-react";

interface Visit{id:string;patientId:string;type:string;status:string;prescription?:string;doctorNotes?:string;paymentStatus:string;medicationFee:number;totalPaid:number;consultationFee:number;destinations?:string[];createdAt:any;}
interface Patient{id:string;firstName:string;lastName:string;phone:string;allergies?:string;}

const VISIT_SENSITIVE = ['prescription', 'doctorNotes'];
const PATIENT_SENSITIVE = ['firstName', 'lastName', 'phone', 'allergies'];

export default function NurseryDashboard(){
  const{userProfile}=useAuth();const[nurseQ,setNurseQ]=useState<Visit[]>([]);const[massageQ,setMassageQ]=useState<Visit[]>([]);const[done,setDone]=useState<Visit[]>([]);const[patients,setPatients]=useState<Patient[]>([]);const[msg,setMsg]=useState("");const[err,setErr]=useState("");const[busy,setBusy]=useState<string|null>(null);const[noteVisit,setNoteVisit]=useState<string|null>(null);const[nurseNote,setNurseNote]=useState("");
  useEffect(()=>{const u=onSnapshot(query(collection(db,"visits"),where("status","==","at_nursery"),orderBy("createdAt","desc")),async s=>{const d = await Promise.all(s.docs.map(async x=>decryptObject({id:x.id,...x.data()}as any, VISIT_SENSITIVE)));setNurseQ(d);});return u;},[]);
  useEffect(()=>{const u=onSnapshot(query(collection(db,"visits"),where("status","==","at_massage"),orderBy("createdAt","desc")),async s=>{const d = await Promise.all(s.docs.map(async x=>decryptObject({id:x.id,...x.data()}as any, VISIT_SENSITIVE)));setMassageQ(d);});return u;},[]);
  useEffect(()=>{const u=onSnapshot(query(collection(db,"visits"),where("status","==","completed"),orderBy("createdAt","desc")),async s=>{const d = await Promise.all(s.docs.map(async x=>decryptObject({id:x.id,...x.data()}as any, VISIT_SENSITIVE)));setDone(d);});return u;},[]);
  useEffect(()=>{const u=onSnapshot(collection(db,"patients"),async s=>{const d = await Promise.all(s.docs.map(async x=>decryptObject({id:x.id,...x.data()}as any, PATIENT_SENSITIVE)));setPatients(d);});return u;},[]);

  const pat=(id:string)=>patients.find(x=>x.id===id);const pName=(id:string)=>{const p=pat(id);return p?`${p.firstName} ${p.lastName}`:"Unknown";};
  const flash=(m:string,isErr=false)=>{if(isErr){setErr(m);setTimeout(()=>setErr(""),4000);}else{setMsg(m);setTimeout(()=>setMsg(""),4000);}};
  const inp="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/10";

  const complete=async(v:Visit)=>{
    setBusy(v.id);
    try {
      // Route back to Finance meds stage to handle sequencing and potential clinical billing
      await updateDoc(doc(db,"visits",v.id),{ status: "at_finance_meds", updatedAt: Timestamp.now() });
      flash("Patient sent back to Finance for next stop/billing.");
    } catch { flash("Error.",true); } finally { setBusy(null); }
  };

  const saveNote=async(visitId:string,patientId:string)=>{if(!nurseNote.trim())return;try{const encrypted = await encryptPHI(nurseNote.trim()); await addDoc(collection(db,"notes"),{patientId,visitId,doctorId:userProfile?.uid,content:encrypted,type:"nursing",createdAt:Timestamp.now()});await updateDoc(doc(db,"visits",visitId),{nurseNotes:encrypted,updatedAt:Timestamp.now()});setNoteVisit(null);setNurseNote("");flash("Note saved!");}catch{flash("Error.",true);}};

  const todayDone=done.filter(v=>{const d=v.createdAt?.toDate?.();return d&&d.toDateString()===new Date().toDateString()&&(v.destinations||[]).some(dest=>["at_nursery","at_massage"].includes(dest));});

  const renderQ=(items:Visit[],label:string)=>(
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="border-b border-slate-100 p-4"><h3 className="text-base font-bold text-slate-900">{label} ({items.length})</h3></div>
      {items.length===0?<p className="p-6 text-center text-sm text-slate-400">No patients</p>:(
        <div className="divide-y divide-slate-50">{items.map(v=>{const p=pat(v.patientId);const totalOwed=(v.consultationFee||0)+(v.medicationFee||0);const balance=totalOwed-(v.totalPaid||0);const blocked=v.medicationFee>0&&balance>0;return(
          <div key={v.id} className="p-4">
            {blocked&&<div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3"><p className="text-sm font-semibold text-red-800 flex items-center gap-1.5"><ShieldAlert className="h-4 w-4"/>BLOCKED — Balance: {formatKz(balance)}</p></div>}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5"><div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${blocked?"bg-red-100 text-red-700":"bg-emerald-100 text-emerald-700"}`}>{p?`${p.firstName[0]}${p.lastName[0]}`:"??"}</div><div><p className="text-sm font-medium text-slate-900">{pName(v.patientId)}</p><p className="text-xs text-slate-500">{VISIT_TYPE_LABEL[v.type]||v.type}</p></div></div>
              <div className="flex gap-1.5 flex-shrink-0">
                <button onClick={()=>{setNoteVisit(v.id);setNurseNote("");}} className="flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"><FileText className="h-3.5 w-3.5"/>Note</button>
                <button onClick={()=>complete(v)} disabled={blocked||busy===v.id} className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium ${blocked?"bg-slate-100 text-slate-400 cursor-not-allowed":"bg-[#1E3A8A] text-white hover:bg-[#1a3278]"}`}><CheckCircle className="h-3.5 w-3.5"/>Complete</button>
              </div>
            </div>
            {v.doctorNotes&&<div className="mt-2 rounded-md bg-slate-50 border border-slate-200 p-2"><p className="text-[10px] font-semibold text-slate-500 uppercase">Doctor Notes</p><p className="text-xs text-slate-700 mt-0.5">{v.doctorNotes}</p></div>}
            {v.prescription&&<div className="mt-1.5 rounded-md bg-slate-50 border border-slate-200 p-2"><p className="text-[10px] font-semibold text-slate-500 uppercase">Prescription</p><p className="text-xs text-slate-700 whitespace-pre-wrap mt-0.5">{v.prescription}</p></div>}
            {p?.allergies&&<div className="mt-1.5 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-700 flex items-center gap-1"><AlertTriangle className="h-3 w-3"/>Allergies: {p.allergies}</div>}
            {noteVisit===v.id&&(<div className="mt-3 rounded-lg bg-slate-50 p-3 border border-slate-200"><label className="text-[10px] font-semibold uppercase text-slate-500 mb-1 block">Nurse Note</label><textarea value={nurseNote} onChange={e=>setNurseNote(e.target.value)} rows={3} className={inp}/><div className="flex gap-2 mt-2"><button onClick={()=>saveNote(v.id,v.patientId)} className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-white">Save</button><button onClick={()=>setNoteVisit(null)} className="rounded-lg px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-200">Cancel</button></div></div>)}
          </div>
        );})}</div>
      )}
    </div>
  );

  return(
    <Layout>
      {msg&&<div className="mb-4 flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700"><CheckCircle className="h-4 w-4"/>{msg}</div>}
      {err&&<div className="mb-4 flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"><AlertTriangle className="h-4 w-4"/>{err}</div>}
      <div className="mb-6"><h1 className="text-xl font-bold text-slate-900">Nursery & Massage</h1><p className="text-sm text-slate-500">Nursing care & massage — {userProfile?.name}</p></div>
      <div className="mb-6 grid grid-cols-3 gap-3">
        <StatCard icon={<Heart className="h-5 w-5"/>} value={nurseQ.length} label="Nursing"/>
        <StatCard icon={<Sparkles className="h-5 w-5"/>} value={massageQ.length} label="Massage"/>
        <StatCard icon={<CheckCircle className="h-5 w-5"/>} value={todayDone.length} label="Done Today"/>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">{renderQ(nurseQ,"Nursing Queue")}{renderQ(massageQ,"Massage Queue")}</div>
      <div className="mt-5 rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-100 p-4"><h3 className="text-base font-bold text-slate-900">Activity Today</h3></div>
        <div className="max-h-[200px] overflow-y-auto divide-y divide-slate-50">{todayDone.length===0?<p className="p-6 text-center text-sm text-slate-400">No activity</p>:todayDone.map(v=>(<div key={v.id} className="px-4 py-2.5 text-xs text-slate-600"><span className="font-medium text-slate-900">{pName(v.patientId)}</span> — Completed</div>))}</div>
      </div>
    </Layout>
  );
}
