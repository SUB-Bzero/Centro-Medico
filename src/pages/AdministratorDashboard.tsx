import { useState, useEffect, useRef } from "react";
import {
  collection, onSnapshot, query, orderBy, doc, updateDoc, deleteDoc, serverTimestamp, setDoc, type Timestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import { useAuth, type UserRole } from "../contexts/AuthContext";
import { formatKz, formatKzShort } from "../utils/currency";
import { useToast } from "../contexts/ToastContext";
import {
  DollarSign, Clock, UserCog, BarChart3, Trash2, TrendingUp, CreditCard, Users
} from "lucide-react";
import { decryptPHI } from "../utils/security";
import { notifyStaff } from "../utils/notifications";

interface Visit { id: string; patientId: string; type: string; status: string; assignedDoctorId: string; price: number; paymentStatus: string; createdAt: Timestamp; [key: string]: unknown }
interface Staff { id: string; name: string; email: string; phone?: string; role: UserRole; profileImageUrl?: string; approved: boolean; available?: boolean }
interface FundRequest { id: string; requesterId: string; requesterName: string; amountRequested: number; amountDisbursed?: number; amount?: number; reason: string; status: 'pending_finance' | 'approved' | 'rejected' | 'pending'; createdAt: Timestamp; processedBy?: string; processedAt?: Timestamp; }
interface PriceConfig { id: string; type: string; label: string; amount: number; }

// const vtL: Record<string, string> = { follow_up: "Follow-Up", tensao: "Tensão", consultation: "Consultation", treatment: "Treatment", medicine_pickup: "Med. Pickup", nurse: "Nursery", massage: "Massage" };
const VISIT_PRICE_DEFS = [
  { type: "consultation", label: "CONSULTA GERAL" },
  { type: "consulta_acucar", label: "CONSULTA DE AÇÚCAR" },
  { type: "massagem_capacete", label: "MASSAGEM: Capacete" },
  { type: "massagem_intoxicacao_detox", label: "MASSAGEM: INTOXICAÇÃO / DETOX" },
  { type: "massagem_parathus_chinela", label: "MASSAGEM: Parathus (Chinela)" },
  { type: "massagem_secador", label: "MASSAGEM: Secador" },
  { type: "massagem_vibro_novo", label: "MASSAGEM: Vibro Novo" },
  { type: "massagem_vibro_quente", label: "MASSAGEM: Vibro Quente" },
  { type: "massagem_scanner", label: "MASSAGEM: Scanner" },
  { type: "massagem_cataplasme", label: "MASSAGEM: Cataplasme" },
  { type: "massagem_tapeta", label: "MASSAGEM: Tapeta" },
  { type: "massagem_ventosa", label: "MASSAGEM: Ventosa" },
  { type: "periodo_observacao_5_dias", label: "PERÍODO DA OBSERVAÇÃO (5 Dias)" },
  { type: "periodo_observacao_diaria", label: "PERÍODO DA OBSERVAÇÃO DIÁRIA" },
  { type: "internamento", label: "INTERNAMENTO" },
  { type: "cha_bulan", label: "Chá Bulan" },
  { type: "nurse", label: "Nurse" },
  { type: "massage", label: "Massage" },
  { type: "follow_up", label: "Follow-Up" },
  { type: "tensao", label: "Consulta de Açúcar" },
];
const roleOpts: { value: UserRole; label: string; color: string; desc: string }[] = [
  { value: "receptionist", label: "Receptionist", color: "bg-sky-100 text-sky-800", desc: "Patients & Visits" }, 
  { value: "administrator", label: "Administrator", color: "bg-violet-100 text-violet-800", desc: "Full Access" },
  { value: "doctor", label: "Doctor", color: "bg-emerald-100 text-emerald-800", desc: "Consultations & Rx" }, 
  { value: "pharmacist", label: "Pharmacist", color: "bg-amber-100 text-amber-800", desc: "Medicine Dispensing" },
  { value: "finance", label: "Finance", color: "bg-rose-100 text-rose-800", desc: "Payments & Debt" },
  { value: "nurse", label: "Nurse", color: "bg-blue-100 text-blue-800", desc: "Nursery & Vitals" },
  { value: "massage", label: "Massage", color: "bg-teal-100 text-teal-800", desc: "Massage Therapy" },
];
const rCM: Record<string, string> = { 
  receptionist: "bg-sky-100 text-sky-800", administrator: "bg-violet-100 text-violet-800", doctor: "bg-emerald-100 text-emerald-800", 
  pharmacist: "bg-amber-100 text-amber-800", finance: "bg-rose-100 text-rose-800", nurse: "bg-blue-100 text-blue-800", massage: "bg-teal-100 text-teal-800"
};

type Section = "overview" | "visits" | "staff" | "finance" | "expenditure";

export default function AdministratorDashboard() {
  const { userProfile } = useAuth();
  const { addToast } = useToast();
  const [sec, setSec] = useState<Section>("visits");
  // const [docs, setDocs] = useState<Staff[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [pNames, setPNames] = useState<Record<string, string>>({});
  const [fundRequests, setFundRequests] = useState<FundRequest[]>([]);
  // const [dSel, setDSel] = useState<Record<string, string>>({});
  const [priceConfigs, setPriceConfigs] = useState<PriceConfig[]>([]);
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({});
  const [allV, setAllV] = useState<Visit[]>([]); // Moved allV state here
  const [vf, setVf] = useState("all"); // Moved vf state here
  const isFirstLoadFunds = useRef(true);

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, "visits"), orderBy("createdAt", "desc")), (s) => setAllV(s.docs.map((d) => ({ id: d.id, ...d.data() } as Visit))));
    const u4 = onSnapshot(query(collection(db, "users"), orderBy("name")), (s) => setStaff(s.docs.map((d) => ({ id: d.id, ...d.data() } as Staff))));
    const u5 = onSnapshot(collection(db, "patients"), async (s) => {
      const m: Record<string, string> = {};
      await Promise.all(s.docs.map(async (d) => {
        const data = d.data();
        const f = await decryptPHI(data.firstName);
        const l = await decryptPHI(data.lastName);
        m[d.id] = `${f} ${l}`;
      }));
      setPNames(m);
    });
    const u6 = onSnapshot(query(collection(db, "funds_requests"), orderBy("createdAt", "desc")), (s) => {
      setFundRequests(s.docs.map(d => ({ id: d.id, ...d.data() } as FundRequest)));
      if (!isFirstLoadFunds.current) {
        s.docChanges().forEach(change => {
          if (change.type === 'added' && change.doc.data().status === 'pending_admin') {
            notifyStaff("New Fund Request", `Staff member ${change.doc.data().requesterName} is requesting funds.`);
            addToast({ type: "info", message: "A new fund request is pending your approval." });
          }
        });
      }
      isFirstLoadFunds.current = false;
    });
    const u7 = onSnapshot(query(collection(db, "visit_prices"), orderBy("type")), (s) => setPriceConfigs(s.docs.map(d => ({ id: d.id, ...d.data() } as PriceConfig))));
    return () => { u1(); u4(); u5(); u6(); u7(); };
  }, []);

  const getP = (pid: string) => pNames[pid] || "Unknown";

  const handleFundAction = async (id: string, decision: 'approved' | 'rejected') => {
    const input = document.getElementById(`disburse-${id}`) as HTMLInputElement;
    const amountToLog = parseFloat(input?.value) || 0;
    
    try {
      await updateDoc(doc(db, "funds_requests", id), {
        status: decision === 'approved' ? 'pending_finance' : 'rejected',
        adminApprovedBy: userProfile?.name,
        adminApprovedAt: serverTimestamp(),
        adminApprovedAmount: amountToLog,
        amountRequested: amountToLog
      });
      addToast({ type: "success", message: `Request ${decision}` });
    } catch (e) { addToast({ type: "error", message: "Error" }); }
  };

  const doApprove = async (uid: string) => {
    try { await updateDoc(doc(db, "users", uid), { approved: true }); addToast({ type: "success", message: "Approved" }); }
    catch (e) { addToast({ type: "error", message: "Failed" }); }
  };

  const doRemoveUser = async (uid: string) => {
    if (!window.confirm("Permanently remove?")) return;
    try { await deleteDoc(doc(db, "users", uid)); addToast({ type: "success", message: "Removed" }); }
    catch (e) { addToast({ type: "error", message: "Error" }); }
  };

  const doRole = async (uid: string, newRole: UserRole) => {
    try { await updateDoc(doc(db, "users", uid), { role: newRole }); addToast({ type: "success", message: "Role updated" }); }
    catch (e) { addToast({ type: "error", message: "Error" }); }
  };

  const saveVisitPrice = async (type: string) => {
    const value = parseFloat(priceEdits[type] || "");
    if (Number.isNaN(value)) {
      addToast({ type: "error", message: "Enter a valid price before saving." });
      return;
    }
    const config = VISIT_PRICE_DEFS.find((item) => item.type === type);
    try {
      await setDoc(doc(db, "visit_prices", type), { type, label: config?.label || type, amount: value }, { merge: true });
      addToast({ type: "success", message: `${config?.label || type} price updated.` });
    } catch (e) {
      console.error(e);
      addToast({ type: "error", message: "Could not save price." });
    }
  };

  const totRev = allV.filter(v => v.paymentStatus === "collected").reduce((s, v) => s + (v.price || 0) + ((v.medicationPrice as number | undefined) || 0) + ((v.referralPrice as number | undefined) || 0), 0);
  const totPen = allV.filter(v => v.paymentStatus === "pending" && v.status !== "completed").reduce((s, v) => s + (v.price || 0), 0);
  const todayN = allV.filter(v => { const d = (v.createdAt as Timestamp)?.toDate?.(); return d && d.toDateString() === new Date().toDateString(); }).length;
  const fv = vf === "all" ? allV : allV.filter(v => v.status === vf);

  return (
    <div className="max-w-7xl mx-auto pb-20 animate-in fade-in duration-500">
      <div className="mb-8 font-black text-2xl uppercase tracking-tighter text-slate-900 border-l-8 border-brand pl-6 italic">Master Admin Overview</div>
      
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10"> {/* Adjusted grid columns */}
        {[
          { icon: Clock, value: String(allV.filter(v => v.status === "at_finance_intake").length), label: "Intake (Finance)", bg: "bg-orange-50", ic: "text-orange-600", bd: "border-l-orange-400" },
          { icon: TrendingUp, value: formatKzShort(totRev), label: "Revenue", bg: "bg-emerald-50", ic: "text-emerald-600", bd: "border-l-emerald-400" },
          { icon: CreditCard, value: formatKzShort(totPen), label: "Debt", bg: "bg-red-50", ic: "text-red-600", bd: "border-l-red-400" },
          { icon: Users, value: String(staff.length), label: "Staff", bg: "bg-sky-50", ic: "text-sky-600", bd: "border-l-sky-400" },
          { icon: BarChart3, value: String(todayN), label: "Today", bg: "bg-violet-50", ic: "text-violet-600", bd: "border-l-violet-400" },
        ].map((s, i) => (
          <div key={i} className={`card border-l-4 ${s.bd} p-5 hover:scale-[1.03] transition-all`}>
            <div className="flex items-center gap-4"><div className={`stat-icon ${s.bg} rounded-2xl`}><s.icon className={`h-6 w-6 ${s.ic}`} /></div><div><p className="text-xl font-black text-slate-800 leading-none">{s.value}</p><p className="text-[10px] text-slate-400 font-black uppercase mt-2 tracking-widest leading-none">{s.label}</p></div></div>
          </div>
        ))}
      </div>

      <div className="flex bg-slate-200/50 p-1.5 rounded-2xl mb-10 overflow-x-auto no-scrollbar shadow-inner">
        {[{ id: "visits", label: "Visits", icon: Clock }, { id: "staff", label: "Staff", icon: UserCog }, { id: "finance", label: "Finance", icon: BarChart3 }, { id: "expenditure", label: "Expenditure", icon: DollarSign }].map((s) => (
          <button key={s.id} onClick={() => setSec(s.id as Section)} className={`flex-1 flex items-center justify-center gap-2.5 py-4 px-4 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${sec === s.id ? "bg-white text-brand shadow-lg scale-[1.02]" : "text-slate-500 hover:text-slate-700"}`}>
            <s.icon className={`h-5 w-5 ${sec === s.id ? "text-brand" : "text-slate-400"}`} />{s.label}
          </button>
        ))}
      </div>

      {sec === "expenditure" && (<div className="space-y-8 animate-in slide-in-from-bottom-4">
        <div className="card overflow-hidden">
          <div className="p-8 border-b bg-slate-50/50 flex justify-between items-center"><h3 className="text-xl font-black uppercase tracking-tight">Clinical fund approval</h3><DollarSign className="text-emerald-500 animate-bounce" /></div>
          <div className="divide-y">{fundRequests.filter(r=>r.status==='pending').map(r => (
            <div key={r.id} className="p-10 flex flex-col xl:flex-row justify-between items-center gap-10">
              <div className="flex gap-6 items-center flex-1 min-w-0"><div className="bg-emerald-50 p-6 rounded-[24px] shrink-0"><DollarSign className="h-10 w-10 text-emerald-600" /></div><div className="min-w-0"><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">Requested by {r.requesterName}</p><h4 className="text-4xl font-black text-slate-900">{formatKz(r.amountRequested ?? r.amount ?? 0)}</h4><p className="text-lg font-bold text-slate-600 mt-4 italic truncate">"{r.reason}"</p></div></div>
              <div className="flex flex-wrap items-center gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Disburse Amount (Kz)</label>
                  <div className="relative mt-1"><DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-brand" /><input type="number" id={`disburse-${r.id}`} defaultValue={r.amountRequested ?? r.amount} className="w-40 pl-9 pr-4 py-3 border border-slate-200 rounded-xl font-black text-lg focus:ring-4 focus:ring-brand/5 outline-none" /></div>
                </div>
                <div className="flex gap-3 pt-4 sm:pt-0">
                  <button onClick={()=>handleFundAction(r.id,'approved')} className="bg-emerald-600 text-white px-8 py-4 rounded-2xl font-black uppercase text-xs shadow-lg hover:scale-105 active:scale-95 transition-all">APPROVE (SEND TO FINANCE)</button>
                  <button onClick={()=>handleFundAction(r.id,'rejected')} className="bg-white text-red-500 border-2 border-red-100 px-8 py-4 rounded-2xl font-black uppercase text-xs hover:bg-red-50 transition-all">REJECT</button>
                </div>
              </div>
            </div>
          ))}</div>
          {fundRequests.filter(r=>r.status==='pending').length === 0 && <div className="p-20 text-center text-slate-300 font-bold uppercase tracking-widest opacity-30">No pending requests</div>}
        </div>
        <div className="card overflow-hidden"><div className="p-6 bg-slate-50/50 font-black text-[10px] uppercase tracking-widest border-b text-slate-400 italic">Expenditure Log</div>
          <div className="overflow-x-auto"><table className="w-full text-sm table-prose"><thead><tr><th>Requester</th><th>Amount</th><th>Status</th><th>By</th></tr></thead><tbody>{fundRequests.filter(r=>r.status!=='pending').map(r=>(<tr key={r.id}><td className="font-black">{r.requesterName}</td><td className="font-black text-slate-600">{formatKz(r.amountRequested ?? r.amount ?? 0)}</td><td><span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${r.status==='approved'?'bg-emerald-100 text-emerald-700': r.status === 'pending_finance' ? 'bg-blue-100 text-blue-700' : 'bg-red-100 text-red-700'}`}>{r.status === 'pending_finance' ? 'Approved' : r.status}</span></td><td className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{r.processedBy || '—'} · {r.processedAt?.toDate?.()?.toLocaleDateString() || '—'}</td></tr>))}</tbody></table></div>
        </div>
      </div>)}

      {sec === "staff" && (<div className="space-y-8 animate-in slide-in-from-bottom-4">
        {staff.filter(s=>!s.approved).length > 0 && (<div className="card overflow-hidden border-amber-200 bg-amber-50/20"><div className="p-6 border-b border-amber-100 font-bold text-amber-800 text-sm uppercase tracking-widest">Pending Approvals</div><div className="divide-y divide-amber-100">{staff.filter(s=>!s.approved).map(s=>(<div key={s.id} className="p-4 flex items-center justify-between"><div><p className="font-black text-slate-900 leading-none">{s.name}</p><p className="text-xs text-slate-500 mt-1">{s.email}</p></div><button onClick={()=>doApprove(s.id)} className="bg-emerald-600 text-white px-6 py-2 rounded-xl font-black text-[10px] shadow-lg">APPROVE ACCESS</button></div>))}</div></div>)}
        <div className="card overflow-hidden"><div className="p-8 border-b bg-slate-50/50 font-black uppercase text-xs text-slate-500 tracking-widest italic">Clinical Staff Directory</div>
          <div className="overflow-x-auto"><table className="w-full text-sm table-prose"><thead><tr><th>Member</th><th>Role</th><th>Assign</th><th className="text-right">Manage</th></tr></thead><tbody>{staff.filter(s=>s.approved).map(s=>(<tr key={s.id}><td><div className="flex items-center gap-4">{s.profileImageUrl ? <img src={s.profileImageUrl} className="w-10 h-10 rounded-xl object-cover" /> : <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 font-black text-xs">{s.name[0]}</div>}<div><p className="font-black text-slate-800 leading-none mb-1">{s.name}</p><p className="text-[10px] text-slate-400 font-bold">{s.email}</p></div></div></td><td><span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${rCM[s.role]}`}>{s.role}</span></td><td><select onChange={e=>doRole(s.id, e.target.value as UserRole)} defaultValue={s.role} className="text-[10px] font-bold border rounded p-1 outline-none">{roleOpts.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}</select></td><td className="text-right">{userProfile?.email !== s.email && <button onClick={()=>doRemoveUser(s.id)} className="p-2 text-red-200 hover:text-red-500 transition-colors"><Trash2 className="h-4 w-4" /></button>}</td></tr>))}</tbody></table></div>
        </div>
      </div>)}

      {sec === "visits" && (<div className="card overflow-hidden animate-in slide-in-from-bottom-4">
         <div className="p-6 border-b flex justify-between items-center bg-slate-50/50 font-black uppercase text-xs text-slate-500 tracking-widest">Global Session Log <select onChange={e=>setVf(e.target.value)} className="bg-white border rounded p-1 ml-4 outline-none font-bold text-[10px] uppercase"><option value="all">All</option><option value="completed">Completed</option></select></div>
         <div className="overflow-x-auto"><table className="w-full text-sm table-prose"><thead><tr><th>Patient</th><th>Type</th><th>Intake Paid</th><th>Clinical Paid</th></tr></thead><tbody>{fv.slice(0,50).map(v=>(<tr key={v.id}><td className="font-black">{getP(v.patientId)}</td><td><span className="text-[9px] font-black uppercase text-slate-400 tracking-widest">{v.type}</span></td><td><span className="font-black text-slate-600">{formatKz(parseFloat(String(v.paidAtFinanceIntake)) || 0)}</span></td><td><span className="font-black text-emerald-600">{formatKz(parseFloat(String(v.paidAtClinicalStage)) || 0)}</span></td></tr>))}</tbody></table></div>
      </div>)}
      {sec === "finance" && (<div className="space-y-6 animate-in slide-in-from-bottom-4">
        <div className="card overflow-hidden">
          <div className="p-6 border-b bg-slate-50/50 font-black uppercase text-xs text-slate-500 tracking-widest">Visit Price Management</div>
          <div className="p-6 space-y-4">
            {VISIT_PRICE_DEFS.map((item) => {
              const config = priceConfigs.find((cfg) => cfg.type === item.type);
              return (
                <div key={item.type} className="grid sm:grid-cols-[2fr_140px_120px_120px] gap-3 items-center">
                  <div>
                    <div className="font-black text-slate-900">{item.label}</div>
                    <div className="text-[10px] uppercase tracking-widest text-slate-400">{item.type}</div>
                  </div>
                  <div className="relative">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">Kz</div>
                    <input type="number" step="0.01" value={priceEdits[item.type] ?? String(config?.amount ?? "")}
                      onChange={(e) => setPriceEdits((prev) => ({ ...prev, [item.type]: e.target.value }))}
                      className="w-full pl-12 pr-4 py-3 border border-slate-200 rounded-xl outline-none font-black" />
                  </div>
                  <div className="text-slate-500 text-sm">Current: {config ? formatKz(config.amount) : "Not set"}</div>
                  <button onClick={() => saveVisitPrice(item.type)} className="bg-brand text-white px-4 py-3 rounded-2xl font-black uppercase text-xs shadow-lg hover:bg-brand-dark transition-all">Save</button>
                </div>
              );
            })}
          </div>
        </div>
      </div>)}
    </div>
  );
}
