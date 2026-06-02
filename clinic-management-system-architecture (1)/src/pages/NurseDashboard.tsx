import { useState, useEffect, useRef } from "react";
import { collection, onSnapshot, query, where, doc, updateDoc, orderBy, addDoc, serverTimestamp, getDoc, type Timestamp } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import DecryptedText from "../components/DecryptedText";
import { decryptObject, encryptPHI } from "../utils/security";
import { Thermometer, Clock, User, DollarSign } from "lucide-react";
import { notifyStaff } from "../utils/notifications";

interface Visit { id: string; patientId: string; status: string; diagnosis?: string; notes?: string; reasonForVisit?: string; internalStaffNotes?: string; destinations?: string[]; createdAt: Timestamp; [key: string]: unknown }
interface Patient { id: string; firstName: string; lastName: string; phone: string; [key: string]: unknown }

const VISIT_SENSITIVE = ['reasonForVisit', 'internalStaffNotes'];
const PATIENT_SENSITIVE = ['firstName', 'lastName', 'phone'];

export default function NurseDashboard() {
  const { addToast } = useToast();
  const { user, userProfile } = useAuth();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [completedVisits, setCompletedVisits] = useState<Visit[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [vitals, setVitals] = useState({ bpHigh: "", bpLow: "", pulse: "", temp: "", weight: "" });
  const [staffNote, setStaffNote] = useState("");
  const [showFundsModal, setShowFundsModal] = useState(false);
  const [reqAmt, setReqAmt] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [tab, setTab] = useState<"queue" | "history">("queue");
  const isFirstLoadVisits = useRef(true);

  useEffect(() => {
    const q = query(collection(db, "visits"), where("status", "==", "at_nurse"));
    const u1 = onSnapshot(q, async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, VISIT_SENSITIVE)));
      setVisits(list);

      if (!isFirstLoadVisits.current) {
        s.docChanges().forEach(change => {
          if (change.type === 'added') {
            notifyStaff("New Patient Arrival", "A patient is waiting in the Nursing queue.");
            addToast({ type: "info", message: "New patient in your queue!" });
          }
        });
      }
      isFirstLoadVisits.current = false;
    });
    const qHistory = query(collection(db, "visits"), where("status", "in", ["at_doctor", "at_finance_meds", "at_pharmacy", "completed"]), orderBy("createdAt", "desc"));
    const uHistory = onSnapshot(qHistory, async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, VISIT_SENSITIVE)));
      setCompletedVisits(list.slice(0, 50));
    });
    const u2 = onSnapshot(collection(db, "patients"), async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, PATIENT_SENSITIVE)));
      setPatients(list);
    });
    return () => { u1(); uHistory(); u2(); };
  }, []);

  const handleRequestFunds = async () => {
    const amount = parseFloat(reqAmt);
    if (!reqReason.trim() || Number.isNaN(amount) || amount <= 0) {
      addToast({ type: "error", message: "Please enter a valid amount and reason." });
      return;
    }
    try {
      await addDoc(collection(db, "funds_requests"), {
        requesterId: user?.uid,
        requesterName: userProfile?.name || "Nurse",
        amountRequested: amount,
        reason: reqReason.trim(),
        status: "pending_admin",
        createdAt: serverTimestamp()
      });
      addToast({ type: "success", message: "Request sent to Admin." });
      setReqAmt(""); setReqReason(""); setShowFundsModal(false);
    } catch (e) {
      addToast({ type: "error", message: "Failed to send request." });
    }
  };

  const handleSaveVitals = async (vid: string) => {
    try {
      const v = visits.find(x => x.id === vid);
      if (!v) {
        addToast({ type: "error", message: "Unable to find the visit record. Please refresh and try again." });
        return;
      }
      const existingInternal = v.internalStaffNotes || "";
      const vitalsText = `[NURSE VITALS] BP: ${vitals.bpHigh}/${vitals.bpLow}, Pulse: ${vitals.pulse}, Temp: ${vitals.temp}, Weight: ${vitals.weight}`;
      const updatedInternal = `${existingInternal}\n${vitalsText}\n${staffNote}`.trim();
      
      const encryptedInternal = await encryptPHI(updatedInternal);
      
      // Save info to Patient Profile for Doctor review
      const pRef = doc(db, "patients", v.patientId);
      const pSnap = await getDoc(pRef);
      if (pSnap.exists()) {
        const currentNotes = pSnap.data().medicalNotes || [];
        const newNote = `${new Date().toLocaleDateString()} [Nurse]: ${vitalsText}. Note: ${staffNote}`;
        await updateDoc(pRef, { medicalNotes: [...currentNotes, newNote] });
      }

      const destinations = v.destinations || [];
      let nextStatus = "completed";
      let remainingDestinations: string[] = [];
      if (destinations.length > 0) {
        [nextStatus, ...remainingDestinations] = destinations;
      }

      await updateDoc(doc(db, "visits", vid), { 
        internalStaffNotes: encryptedInternal, 
        bpHigh: vitals.bpHigh,
        bpLow: vitals.bpLow,
        pulse: vitals.pulse,
        temp: vitals.temp,
        weight: vitals.weight,
        status: nextStatus,
        destinations: remainingDestinations
      });
      
      setEditId(null);
      setStaffNote("");
      setVitals({ bpHigh: "", bpLow: "", pulse: "", temp: "", weight: "" });
      addToast({ type: "success", message: `Vitals recorded. Sent to ${nextStatus.replace('at_', '').toUpperCase()}.` });
    } catch (e) { 
      console.error("Error saving vitals:", e);
      addToast({ type: "error", message: "Failed to save vitals. Please try again." });
    }
  };

  const getP = (pid: string) => patients.find(p => p.id === pid) || { firstName: "Unknown", lastName: "Patient" };

  return (
    <div className="max-w-6xl mx-auto pb-20 sm:pb-0">
      <div className="mb-8 sm:mb-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Nursing Portal</h2>
          <p className="text-slate-500 text-sm sm:text-base font-medium italic">Vital signs & medical observation queue</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 bg-slate-200/50 p-1.5 rounded-2xl shadow-inner shrink-0">
          <button onClick={() => setTab("queue")} className={`px-6 py-3 rounded-xl text-sm font-black transition-all ${tab === "queue" ? "bg-white text-brand shadow-sm scale-[1.02]" : "text-slate-500 hover:text-slate-700"}`}>
            Waiting ({visits.length})
          </button>
          <button onClick={() => setTab("history")} className={`px-6 py-3 rounded-xl text-sm font-black transition-all ${tab === "history" ? "bg-white text-brand shadow-sm scale-[1.02]" : "text-slate-500 hover:text-slate-700"}`}>
            History
          </button>
          <button onClick={() => setShowFundsModal(true)} className="ml-auto bg-emerald-600 text-white px-5 py-3 rounded-xl font-black text-xs uppercase shadow-lg hover:scale-105 transition-all">
            Request Funds
          </button>
        </div>
      </div>

      {tab === "queue" && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
          {visits.length === 0 ? (
            <div className="card p-24 text-center text-slate-300 flex flex-col items-center gap-4">
              <Thermometer className="h-20 w-20 opacity-10 animate-float" />
              <p className="font-black text-2xl uppercase tracking-widest opacity-30">Vitals queue clear</p>
            </div>
          ) : (
            visits.map(v => {
              const p = getP(v.patientId);
              return (
                <div key={v.id} className="card p-6 sm:p-8">
                  <div className="flex justify-between items-start mb-6">
                    <div className="flex gap-4">
                      <div className="bg-brand/10 p-3 rounded-2xl shrink-0"><User className="h-6 w-6 text-brand" /></div>
                      <div>
                        <h4 className="text-xl font-black text-slate-800 leading-tight">{p.firstName} {p.lastName}</h4>
                        <p className="text-xs text-slate-500 flex items-center gap-1 font-bold uppercase tracking-wider"><Clock className="h-3 w-3" /> Waiting for Vitals</p>
                      </div>
                    </div>
                    {editId !== v.id && (
                      <button onClick={() => setEditId(v.id)} className="bg-brand text-white px-8 py-3 rounded-xl font-black text-xs uppercase tracking-widest shadow-lg shadow-brand/20 hover:scale-105 active:scale-95 transition-all">Record Vitals</button>
                    )}
                  </div>

                  {editId === v.id && (
                    <div className="space-y-4 bg-slate-50 p-5 rounded-2xl animate-in fade-in zoom-in-95 border border-slate-100">
                      <div className="bg-white p-4 rounded-xl border border-slate-100 mb-2 shadow-sm">
                        <p className="text-[10px] font-black text-brand uppercase tracking-widest leading-none mb-1">Visit Reason</p>
                        <p className="text-base font-bold text-slate-700"><DecryptedText text={v.reasonForVisit as string} fallback="General Observation" /></p>
                      </div>

                      {v.nurseInstructions ? (
                        <div className="bg-linear-to-r from-indigo-50 to-blue-50 p-4 rounded-xl border-2 border-indigo-200">
                          <p className="text-[10px] font-black text-indigo-600 uppercase tracking-widest leading-none mb-2">📋 Doctor's Treatment Instructions</p>
                          <p className="text-sm font-bold text-indigo-900"><DecryptedText text={String(v.nurseInstructions)} fallback="No instructions" /></p>
                        </div>
                      ) : null}

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                        <div><label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Tensão Alta</label><input type="text" value={vitals.bpHigh} onChange={e => setVitals({...vitals, bpHigh: e.target.value})} className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand/15 outline-none font-bold text-lg" placeholder="120" /></div>
                        <div><label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Tensão Baixa</label><input type="text" value={vitals.bpLow} onChange={e => setVitals({...vitals, bpLow: e.target.value})} className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand/15 outline-none font-bold text-lg" placeholder="80" /></div>
                        <div><label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Pulso</label><input type="text" value={vitals.pulse} onChange={e => setVitals({...vitals, pulse: e.target.value})} className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand/15 outline-none font-bold text-lg" placeholder="72" /></div>
                        <div><label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">TEMP (°C)</label><input type="text" value={vitals.temp} onChange={e => setVitals({...vitals, temp: e.target.value})} className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand/15 outline-none font-bold text-lg" placeholder="36.6" /></div>
                        <div><label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Peso (Kg)</label><input type="text" value={vitals.weight} onChange={e => setVitals({...vitals, weight: e.target.value})} className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand/15 outline-none font-bold text-lg" placeholder="70" /></div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Nursing Note</label>
                        <textarea value={staffNote} onChange={e => setStaffNote(e.target.value)} placeholder="Add observations for the medical team..." className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand/15 outline-none resize-none h-24 font-medium" />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2 pt-2">
                        <button onClick={() => handleSaveVitals(v.id)} className="flex-1 bg-brand text-white py-4 rounded-xl font-black uppercase text-sm tracking-widest shadow-xl shadow-brand/20 hover:bg-brand-dark transition-all">SAVE & SEND TO DOCTOR</button>
                        <button onClick={() => setEditId(null)} className="px-8 py-4 text-slate-400 font-black uppercase text-xs tracking-widest">Cancel</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === "history" && (
        <div className="card overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
            <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Recent Patient History</h3>
            <span className="bg-emerald-500 text-white px-3 py-1 rounded-full text-[10px] font-black tracking-widest">COMPLETED</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-prose">
              <thead><tr><th>Time</th><th>Patient</th><th>Status</th><th>Records</th></tr></thead>
              <tbody>
                {completedVisits.map(v => (
                  <tr key={v.id} className="hover:bg-slate-50 transition-colors">
                    <td className="text-slate-400 font-bold whitespace-nowrap">{v.createdAt?.toDate?.()?.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</td>
                    <td className="font-black text-slate-800 text-base">{getP(v.patientId).firstName} {getP(v.patientId).lastName}</td>
                    <td><div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /><span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Processed</span></div></td>
                    <td>
                      <div className="max-w-xs text-[11px] font-medium text-slate-400 italic line-clamp-1 truncate">
                        {String(v.internalStaffNotes || 'No notes saved')}
                      </div>
                    </td>
                  </tr>
                ))}
                {completedVisits.length === 0 && (
                  <tr><td colSpan={4} className="p-20 text-center text-slate-300 font-bold uppercase tracking-widest opacity-30">No history available</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showFundsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-100 flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-4xl shadow-2xl max-w-md w-full p-8 sm:p-10 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <h3 className="text-2xl font-black text-slate-900 mb-6 uppercase tracking-tight">Request Funds</h3>
            <div className="space-y-5">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Amount Needed (Kz)</label>
                <div className="relative mt-1"><DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-brand" /><input type="number" value={reqAmt} onChange={e=>setReqAmt(e.target.value)} className="w-full pl-9 pr-4 py-3 border border-slate-200 rounded-xl font-black text-lg focus:ring-4 focus:ring-brand/5 outline-none" /></div>
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Reason</label>
                <textarea value={reqReason} onChange={e=>setReqReason(e.target.value)} rows={4} className="w-full px-4 py-3 border border-slate-200 rounded-xl font-medium focus:ring-4 focus:ring-brand/5 outline-none resize-none" placeholder="Explain why funds are needed..." />
              </div>
              <div className="flex gap-3 pt-4">
                <button onClick={handleRequestFunds} disabled={!reqAmt || !reqReason} className="flex-1 bg-brand text-white py-4 rounded-2xl font-black uppercase text-xs shadow-lg disabled:opacity-40">Submit Request</button>
                <button onClick={()=>{setShowFundsModal(false);setReqAmt("");setReqReason("");}} className="flex-1 bg-slate-100 text-slate-400 py-4 rounded-2xl font-black uppercase text-xs">Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
