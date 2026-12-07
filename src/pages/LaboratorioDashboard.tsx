import { useState, useEffect } from "react";
import { collection, onSnapshot, query, where, orderBy, doc, updateDoc, addDoc, Timestamp, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { formatKz, VISIT_TYPE_LABEL } from "../utils/helpers";
import Layout from "../components/Layout";
import StatCard from "../components/StatCard";
import { decryptObject, encryptPHI } from "../utils/security";
import { FlaskConical, CheckCircle, AlertTriangle, ShieldAlert, FileText } from "lucide-react";

interface Visit { id:string; patientId:string; type:string; status:string; prescription?:string; diagnosis?:string; doctorNotes?:string; paymentStatus:string; medicationFee:number; totalPaid:number; consultationFee:number; destinations?:string[]; createdAt:any; }
interface Patient { id:string; firstName:string; lastName:string; phone:string; allergies?:string; }

const VISIT_SENSITIVE = ['prescription', 'diagnosis', 'doctorNotes'];
const PATIENT_SENSITIVE = ['firstName', 'lastName', 'phone', 'allergies'];

export default function LaboratorioDashboard() {
  const { userProfile, user } = useAuth();
  const [queue, setQueue] = useState<Visit[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [noteVisit, setNoteVisit] = useState<string | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => { const u = onSnapshot(query(collection(db,"visits"),where("status","==","at_lab"),orderBy("createdAt","desc")), async s => { const d = await Promise.all(s.docs.map(async x => decryptObject({ id: x.id, ...x.data() } as any, VISIT_SENSITIVE))); setQueue(d); }); return u; }, []);
  useEffect(() => { const u = onSnapshot(collection(db,"patients"), async s => { const d = await Promise.all(s.docs.map(async x => decryptObject({ id: x.id, ...x.data() } as any, PATIENT_SENSITIVE))); setPatients(d); }); return u; }, []);

  const pat = (id: string) => patients.find(x => x.id === id);
  const pName = (id: string) => { const p = pat(id); return p ? `${p.firstName} ${p.lastName}` : "Unknown"; };
  const flash = (m: string, isErr = false) => { if (isErr) { setErr(m); setTimeout(() => setErr(""), 4000); } else { setMsg(m); setTimeout(() => setMsg(""), 4000); } };
  const inp = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/10";

  const complete = async (v: Visit) => {setBusy(v.id);
    try {
      // Save to Patient Profile for Doctor review
      const pRef = doc(db, "patients", v.patientId);
      const pSnap = await getDoc(pRef);
      if (pSnap.exists()) {
        const medicalNotes = [...(pSnap.data().medicalNotes || []), `${new Date().toLocaleDateString()} [Laboratory]: Results processed. Check lab records.`];
        await updateDoc(pRef, { medicalNotes });
      }

      const destinations = v.destinations || [];
      let nextStatus = "completed";
      let remainingDestinations: string[] = [];
      if (destinations.length > 0) {
        [nextStatus, ...remainingDestinations] = destinations;
      }

      await updateDoc(doc(db, "visits", v.id), { 
        status: nextStatus,
        destinations: remainingDestinations,
        updatedAt: Timestamp.now() 
      });

      flash(`Results processed. Sent to ${nextStatus.replace('at_', '').toUpperCase()}.`);
    } catch { flash("Error.", true); } finally { setBusy(null); }
  };

  const saveNote = async (visitId: string, patientId: string) => {
    if (!note.trim()) return;
    try {
      await addDoc(collection(db, "notes"), { patientId, visitId, doctorId: user?.uid, content: await encryptPHI(note.trim()), type: "lab_result", createdAt: Timestamp.now() });
      setNoteVisit(null); setNote(""); flash("Lab result saved!");
    } catch { flash("Error.", true); }
  };

  return (
    <Layout>
      {msg && <div className="mb-4 flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700"><CheckCircle className="h-4 w-4" />{msg}</div>}
      {err && <div className="mb-4 flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"><AlertTriangle className="h-4 w-4" />{err}</div>}

      <div className="mb-6"><h1 className="text-xl font-bold text-slate-900">Laboratory</h1><p className="text-sm text-slate-500">Lab tests & results — {userProfile?.name}</p></div>

      <div className="mb-6 grid grid-cols-2 gap-3">
        <StatCard icon={<FlaskConical className="h-5 w-5" />} value={queue.length} label="Pending Tests" />
        <StatCard icon={<CheckCircle className="h-5 w-5" />} value={queue.filter(v => v.paymentStatus === "collected" || v.medicationFee === 0).length} label="Ready" />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-100 p-4"><h3 className="text-base font-bold text-slate-900">Lab Queue</h3></div>
        {queue.length === 0 ? <p className="p-8 text-center text-sm text-slate-400">No pending tests</p> : (
          <div className="divide-y divide-slate-50">{queue.map(v => {
            const p = pat(v.patientId); const totalOwed = (v.consultationFee || 0) + (v.medicationFee || 0); const balance = totalOwed - (v.totalPaid || 0); const blocked = v.medicationFee > 0 && balance > 0;
            return (
              <div key={v.id} className="p-4">
                {blocked && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3"><p className="text-sm font-semibold text-red-800 flex items-center gap-1.5"><ShieldAlert className="h-4 w-4" />BLOCKED — Balance: {formatKz(balance)}</p></div>}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5"><div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${blocked ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>{p ? `${p.firstName[0]}${p.lastName[0]}` : "??"}</div><div><p className="text-sm font-medium text-slate-900">{pName(v.patientId)}</p><p className="text-xs text-slate-500">{v.diagnosis || VISIT_TYPE_LABEL[v.type] || v.type}</p></div></div>
                  <div className="flex gap-1.5 flex-shrink-0">
                    <button onClick={() => { setNoteVisit(v.id); setNote(""); }} className="flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"><FileText className="h-3.5 w-3.5" />Result</button>
                    <button onClick={() => complete(v)} disabled={blocked || busy === v.id} className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium ${blocked ? "bg-slate-100 text-slate-400 cursor-not-allowed" : "bg-[#1E3A8A] text-white hover:bg-[#1a3278]"}`}><CheckCircle className="h-3.5 w-3.5" />Complete</button>
                  </div>
                </div>
                {v.doctorNotes && <div className="mt-2 rounded-md bg-slate-50 border border-slate-200 p-2"><p className="text-[10px] font-semibold text-slate-500 uppercase">Doctor Notes</p><p className="text-xs text-slate-700 mt-0.5">{v.doctorNotes}</p></div>}
                {v.prescription && <div className="mt-1.5 rounded-md bg-slate-50 border border-slate-200 p-2"><p className="text-[10px] font-semibold text-slate-500 uppercase">Prescription</p><p className="text-xs text-slate-700 whitespace-pre-wrap mt-0.5">{v.prescription}</p></div>}
                {noteVisit === v.id && (<div className="mt-3 rounded-lg bg-slate-50 p-3 border border-slate-200"><label className="text-[10px] font-semibold uppercase text-slate-500 mb-1 block">Lab Result / Notes</label><textarea value={note} onChange={e => setNote(e.target.value)} rows={4} className={inp} placeholder="Enter lab results..." /><div className="flex gap-2 mt-2"><button onClick={() => saveNote(v.id, v.patientId)} className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-white">Save Result</button><button onClick={() => setNoteVisit(null)} className="rounded-lg px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-200">Cancel</button></div></div>)}
              </div>
            );
          })}</div>
        )}
      </div>
    </Layout>
  );
}
