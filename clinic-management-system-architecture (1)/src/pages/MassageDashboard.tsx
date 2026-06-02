import { useState, useEffect } from "react";
import { collection, onSnapshot, query, where, doc, updateDoc, orderBy, addDoc, serverTimestamp, getDoc, type Timestamp } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { decryptObject, encryptPHI } from "../utils/security";
import { Heart, Activity, CheckCircle2, DollarSign } from "lucide-react";

interface Visit { id: string; patientId: string; status: string; notes?: string; internalStaffNotes?: string; reasonForVisit?: string; destinations?: string[]; createdAt: Timestamp; [key: string]: unknown }
interface Patient { id: string; firstName: string; lastName: string; phone: string; [key: string]: unknown }

const VISIT_SENSITIVE = ['reasonForVisit', 'internalStaffNotes'];
const PATIENT_SENSITIVE = ['firstName', 'lastName', 'phone'];

export default function MassageDashboard() {
  const { user, userProfile } = useAuth();
  const { addToast } = useToast();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [completedVisits, setCompletedVisits] = useState<Visit[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]); // Keep patients state
  const [editId, setEditId] = useState<string | null>(null);
  const [vitals, setVitals] = useState({ bpHigh: "", bpLow: "", pulse: "", temp: "", weight: "" });
  const [staffNote, setStaffNote] = useState("");
  const [showFundsModal, setShowFundsModal] = useState(false);
  const [reqAmt, setReqAmt] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [tab, setTab] = useState<"queue" | "history">("queue");

  useEffect(() => {
    const q = query(collection(db, "visits"), where("status", "==", "at_massage"));
    const u1 = onSnapshot(q, async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, VISIT_SENSITIVE)));
      setVisits(list);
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
        requesterName: userProfile?.name || "Massage",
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

  const handleSaveSession = async (vid: string) => {
    try {
      // Vitals are not compulsory, so no validation here.
      // If vitals are empty, they will be saved as empty strings.
      // The staffNote is always saved.


      const v = visits.find(x => x.id === vid);
      if (!v) return;

      const existingInternal = v.internalStaffNotes || "";
      const vitalsText = `[MASSAGE VITALS] BP: ${vitals.bpHigh}/${vitals.bpLow}, Pulse: ${vitals.pulse}, Temp: ${vitals.temp}, Weight: ${vitals.weight}`;
      const updatedInternal = `${existingInternal}\n${vitalsText}\n${staffNote}`.trim();
      const encryptedInternal = await encryptPHI(updatedInternal);
      
      // Save to Patient Profile for Doctor review
      const pRef = doc(db, "patients", v.patientId);
      const pSnap = await getDoc(pRef);
      if (pSnap.exists()) {
        const medicalNotes = [...(pSnap.data().medicalNotes || []), `${new Date().toLocaleDateString()} [Massage]: ${vitalsText}. Obs: ${staffNote}`];
        await updateDoc(pRef, { medicalNotes });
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
      addToast({ type: "success", message: `Session recorded. Sent to ${nextStatus.replace('at_', '').toUpperCase()}.` });
    } catch (e) { 
      console.error(e);
      addToast({ type: "error", message: "Error completing session" });
    }
  };

  const getP = (pid: string) => patients.find(p => p.id === pid) || { firstName: "Unknown", lastName: "Patient" };

  return (
    <div className="max-w-6xl mx-auto pb-20 sm:pb-0">
      <div className="mb-8 sm:mb-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Therapy Portal</h2>
          <p className="text-slate-500 text-sm sm:text-base font-medium italic">Massage & Physiotherapy session management</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 bg-slate-200/50 p-1.5 rounded-2xl shadow-inner shrink-0">
          <button onClick={() => setTab("queue")} className={`px-6 py-3 rounded-xl text-sm font-black transition-all ${tab === "queue" ? "bg-white text-brand shadow-sm scale-[1.02]" : "text-slate-500 hover:text-slate-700"}`}>
            Active Sessions ({visits.length})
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
              <Heart className="h-20 w-20 opacity-10 animate-float" />
              <p className="font-black text-2xl uppercase tracking-widest opacity-30">No sessions scheduled</p>
            </div>
          ) : (
            visits.map(v => {
              const p = getP(v.patientId);
              return (
                <div key={v.id} className="card p-6 sm:p-10 transition-all duration-300 hover:border-teal-200 group">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="flex gap-5 min-w-0">
                      <div className="bg-teal-50 p-4 rounded-3xl border border-teal-100 group-hover:bg-teal-100 transition-colors"><Activity className="h-8 w-8 text-teal-600" /></div>
                      <div className="min-w-0">
                        <h4 className="text-2xl font-black text-slate-800 leading-tight">{p.firstName} {p.lastName}</h4>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs font-black text-teal-600 uppercase tracking-widest bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-100/50">Ready for Session</span>
                          <span className="text-slate-300">•</span>
                          <span className="text-xs font-bold text-slate-400 uppercase">{v.createdAt?.toDate?.()?.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                        </div>
                        {!!v.reasonForVisit && (
                          <p className="text-sm font-bold text-slate-500 mt-4 border-l-4 border-teal-500/20 pl-3 italic">Reason: {String(v.reasonForVisit)}</p>
                        )}
                        {v.massageServicesList && Array.isArray(v.massageServicesList) && v.massageServicesList.length > 0 ? (
                          <div className="mt-4 p-4 bg-linear-to-r from-teal-50 to-cyan-50 rounded-xl border-2 border-teal-300">
                            <p className="text-[10px] font-black text-teal-700 uppercase tracking-widest mb-2">💆 Doctor's Massage Services</p>
                            <div className="flex flex-wrap gap-2">
                              {(v.massageServicesList as string[]).map((svc: string, idx: number) => (
                                <span key={idx} className="bg-teal-600 text-white px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider">
                                  {svc}
                                </span>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                    
                    <div className="flex flex-col gap-4 w-full md:w-auto">
                      {editId !== v.id && (
                        <button onClick={() => setEditId(v.id)} className="bg-teal-600 text-white px-10 py-4 rounded-2xl font-black text-lg shadow-xl shadow-teal-900/20 hover:bg-teal-700 hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-3">
                          <CheckCircle2 className="h-6 w-6" /> RECORD SESSION
                        </button>
                      )}
                    </div>
                  </div>

                  {editId === v.id && (
                    <div className="mt-8 space-y-4 bg-slate-50 p-6 rounded-2xl animate-in fade-in zoom-in-95 border border-slate-100">
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                        <div><label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Tensão Alta</label><input type="text" value={vitals.bpHigh} onChange={e => setVitals({...vitals, bpHigh: e.target.value})} className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-400/20 outline-none font-bold text-lg" placeholder="120" /></div>
                        <div><label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Tensão Baixa</label><input type="text" value={vitals.bpLow} onChange={e => setVitals({...vitals, bpLow: e.target.value})} className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-400/20 outline-none font-bold text-lg" placeholder="80" /></div>
                        <div><label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Pulso</label><input type="text" value={vitals.pulse} onChange={e => setVitals({...vitals, pulse: e.target.value})} className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-400/20 outline-none font-bold text-lg" placeholder="72" /></div>
                        <div><label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Temperatura (°C)</label><input type="text" value={vitals.temp} onChange={e => setVitals({...vitals, temp: e.target.value})} className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-400/20 outline-none font-bold text-lg" placeholder="36.6" /></div>
                        <div><label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Peso (Kg)</label><input type="text" value={vitals.weight} onChange={e => setVitals({...vitals, weight: e.target.value})} className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-400/20 outline-none font-bold text-lg" placeholder="70" /></div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Therapy Observations</label>
                        <textarea value={staffNote} onChange={e => setStaffNote(e.target.value)} placeholder="Add session details..." className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-400/20 outline-none resize-none h-24 font-medium" />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-3 pt-2">
                        <button onClick={() => handleSaveSession(v.id)} className="flex-1 bg-teal-600 text-white py-4 rounded-xl font-black uppercase text-sm tracking-widest shadow-xl shadow-teal-900/20 hover:bg-teal-700 transition-all">SAVE & SEND TO DOCTOR</button>
                        <button onClick={() => setEditId(null)} className="px-8 py-4 text-slate-400 font-black uppercase text-xs tracking-widest">Cancel</button>
                      </div>
                    </div>
                  )}

                  {editId !== v.id && !!v.internalStaffNotes && (
                        <div className="max-w-xs bg-slate-50 p-3 rounded-xl border border-slate-100 italic text-[11px] text-slate-400">
                          <span className="block font-black uppercase text-[8px] mb-1 tracking-wider text-slate-300">Staff Note:</span>
                          {String(v.internalStaffNotes)}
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
            <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Recent Sessions History</h3>
            <span className="bg-teal-500 text-white px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase">Archived</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-prose">
              <thead><tr><th>Time</th><th>Patient</th><th>Session Details</th><th>Status</th></tr></thead>
              <tbody>
                {completedVisits.map(v => (
                  <tr key={v.id} className="hover:bg-slate-50 transition-colors">
                    <td className="text-slate-400 font-bold">{v.createdAt?.toDate?.()?.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</td>
                    <td className="font-black text-slate-800 text-base">{getP(v.patientId).firstName} {getP(v.patientId).lastName}</td>
                    <td className="text-xs text-slate-500 font-medium">{String(v.reasonForVisit || 'Massage Therapy')}</td>
                    <td><div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-teal-500" /><span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Completed</span></div></td>
                  </tr>
                ))}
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
