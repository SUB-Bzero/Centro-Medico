import { useState, useEffect } from "react";
import { collection, onSnapshot, query, where, doc, updateDoc, orderBy, getDoc, addDoc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { db } from "../firebase";

import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import DecryptedText from "../components/DecryptedText";
import { decryptPHI, decryptObject } from "../utils/security";
import { Pill, CheckCircle2, Search, FileText, Package, DollarSign } from "lucide-react";

interface Visit { id: string; patientId: string; status: string; prescription?: string; diagnosis?: string; medicationPrice?: number; destinations?: string[]; createdAt: Timestamp; [key: string]: unknown }
interface Patient { id: string; firstName: string; lastName: string; phone: string; [key: string]: unknown }
interface FundRequest { id: string; requesterName: string; amountRequested: number; reason: string; status: string; createdAt: Timestamp; }

const VISIT_SENSITIVE = ['prescription', 'diagnosis'];
const PATIENT_SENSITIVE = ['firstName', 'lastName', 'phone'];

export default function PharmacyDashboard() {
  const { user, userProfile } = useAuth();
  const { addToast } = useToast();
  const [active, setActive] = useState<Visit[]>([]);
  const [history, setHistory] = useState<Visit[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"queue" | "history">("queue");
  const [fundRequests, setFundRequests] = useState<FundRequest[]>([]);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [showFundsModal, setShowFundsModal] = useState(false);
  const [reqAmt, setReqAmt] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [staffNote, setStaffNote] = useState<Record<string, string>>({});

  useEffect(() => {
    const q = query(collection(db, "visits"), where("status", "==", "at_pharmacy"), orderBy("createdAt", "desc"));
    const u1 = onSnapshot(q, async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, VISIT_SENSITIVE)));
      setActive(list);
    });
    const qHist = query(collection(db, "visits"), where("status", "in", ["at_doctor", "completed"]), orderBy("createdAt", "desc"));
    const u2 = onSnapshot(qHist, async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, VISIT_SENSITIVE)));
      setHistory(list.slice(0, 50));
    });
    return () => { u1(); u2(); };
  }, []);

  useEffect(() => {
    return onSnapshot(collection(db, "patients"), async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, PATIENT_SENSITIVE)));
      setPatients(list);
    });
  }, []);

  useEffect(() => {
    const q = query(collection(db, "funds_requests"), where("status", "==", "pending_finance"), orderBy("createdAt", "desc"));
    return onSnapshot(q, (s) => {
      setFundRequests(s.docs.map(d => ({ id: d.id, ...d.data() } as FundRequest)));
      setRequestsError(null);
    },
      (err) => {
        console.error(err);
        setRequestsError(null);
      }
    );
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
        requesterName: userProfile?.name || "Pharmacy",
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

  const handleRelease = async (vid: string) => {
    try {
      const v = active.find(x => x.id === vid);
      if (!v) return;

      const destinations = v.destinations || [];
      let nextStatus = "completed";
      let remainingDestinations: string[] = [];
      if (destinations.length > 0) {
        [nextStatus, ...remainingDestinations] = destinations;
      }

      await updateDoc(doc(db, "visits", vid), { 
        status: nextStatus,
        destinations: remainingDestinations
      });

      // Decrypt prescription to add to patient note
      const dRx = await decryptPHI(String(v.prescription || ''));
      
      // Add note to patient profile for doctor to see
      const currentStaffNote = staffNote[vid] || '';
      const pRef = doc(db, "patients", v.patientId);
      const pSnap = await getDoc(pRef);
      if (pSnap.exists()) {
        const medicationInfo = dRx ? `Medication Dispensed: ${dRx}` : "No medication prescribed.";
        const noteEntry = `${new Date().toLocaleDateString()} [Pharmacy]: ${medicationInfo} ${currentStaffNote ? `Note: ${currentStaffNote}` : ''}`;
        const medicalNotes = [...(pSnap.data().medicalNotes || []), noteEntry];
        await updateDoc(pRef, { medicalNotes });
      }

      addToast({ type: "success", message: `Medication released. Info saved. Sent to ${nextStatus.replace('at_', '').toUpperCase()}.` });
    } catch (e) { 
      console.error(e);
      addToast({ type: "error", message: "Error releasing medication" }); 
    }
  };

  const getP = (pid: string) => patients.find(p => p.id === pid) || { firstName: "Unknown", lastName: "Patient", phone: "" };
  const filtered = active.filter(v => {
    const p = getP(v.patientId);
    return `${p.firstName} ${p.lastName}`.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <div className="max-w-6xl mx-auto pb-20 sm:pb-0 animate-in fade-in duration-500">
      <div className="mb-8 sm:mb-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Pharmacy Portal</h2>
          <p className="text-slate-500 text-sm sm:text-base font-medium italic">Dispensing queue for paid medications</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 bg-slate-200/50 p-1.5 rounded-2xl shadow-inner shrink-0">
          <button onClick={() => setTab("queue")} className={`px-6 py-3 rounded-xl text-sm font-black transition-all ${tab === "queue" ? "bg-white text-brand shadow-sm scale-[1.02]" : "text-slate-500 hover:text-slate-700"}`}>
            Queue ({active.length})
          </button>
          <button onClick={() => setTab("history")} className={`px-6 py-3 rounded-xl text-sm font-black transition-all ${tab === "history" ? "bg-white text-brand shadow-sm scale-[1.02]" : "text-slate-500 hover:text-slate-700"}`}>
            History
          </button>
          <button onClick={() => setShowFundsModal(true)} className="bg-emerald-600 text-white px-6 py-3 rounded-xl font-black text-xs uppercase shadow-lg hover:scale-105 transition-all">Request Funds</button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 mb-8">
        <div className="card p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.35em] text-slate-400 font-black">Pending Requests</p>
            <p className="text-3xl font-black text-slate-900 mt-2">{fundRequests.length}</p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-slate-600">{fundRequests.length > 0 ? `${fundRequests.length} request${fundRequests.length === 1 ? '' : 's'} awaiting review` : 'No pending fund requests'}</p>
            {requestsError && <p className="text-xs text-rose-500 mt-1">{requestsError}</p>}
          </div>
        </div>
        {fundRequests.length > 0 && (
          <div className="card overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-auto">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-widest">
                  <tr>
                    <th className="px-4 py-3 text-left">Requester</th>
                    <th className="px-4 py-3 text-left">Reason</th>
                    <th className="px-4 py-3 text-left">Amount</th>
                    <th className="px-4 py-3 text-left">Requested</th>
                  </tr>
                </thead>
                <tbody>
                  {fundRequests.map(r => (
                    <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-4 font-bold text-slate-800">{r.requesterName}</td>
                      <td className="px-4 py-4 text-slate-600 max-w-xs truncate">{r.reason}</td>
                      <td className="px-4 py-4 font-black text-slate-900">{r.amountRequested.toLocaleString()} kz</td>
                      <td className="px-4 py-4 text-slate-500">{r.createdAt?.toDate?.()?.toLocaleDateString() || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="card p-3 sm:p-4 mb-8">
        <div className="flex items-center gap-4 px-3">
          <Search className="h-6 w-6 text-slate-300" />
          <input type="text" placeholder="Search dispensing queue..." value={search} onChange={e => setSearch(e.target.value)} className="w-full py-3 text-lg outline-none font-medium placeholder:text-slate-200" />
        </div>
      </div>

      {tab === "queue" && (
      <div className="grid grid-cols-1 gap-6">
        {filtered.length === 0 ? (
          <div className="card p-24 text-center text-slate-300 flex flex-col items-center gap-4">
            <Package className="h-20 w-20 opacity-10 animate-float" />
            <p className="font-black text-2xl uppercase tracking-widest opacity-30">Dispensing queue is empty</p>
          </div>
        ) : filtered.map(v => {
          const p = getP(v.patientId);
          return (
            <div key={v.id} className="card overflow-hidden group hover:border-teal-200 transition-all duration-300">
              <div className="p-6 sm:p-10">
                <div className="flex flex-col md:flex-row justify-between items-start gap-6 mb-10">
                  <div className="flex gap-5">
                    <div className="bg-teal-50 p-4 rounded-3xl border border-teal-100"><Pill className="h-8 w-8 text-teal-600" /></div>
                    <div>
                      <h4 className="text-2xl font-black text-slate-800 leading-tight">{p.firstName} {p.lastName}</h4>
                      <div className="flex items-center gap-2.5 mt-1.5 font-black uppercase tracking-widest text-[10px]">
                        <span className="text-slate-400">{p.phone}</span>
                        <span className="text-slate-200">/</span>
                        <span className="text-teal-600">Paid & Authorized</span>
                      </div>
                    </div>
                  </div>
                  <button onClick={() => handleRelease(v.id)} className="w-full sm:w-auto bg-emerald-600 text-white px-10 py-4 rounded-2xl font-black text-lg shadow-xl shadow-emerald-900/20 hover:bg-emerald-700 hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-3">
                    <CheckCircle2 className="h-6 w-6" /> RELEASE MEDS
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100">
                    <div className="flex items-center gap-2 mb-4">
                      <FileText className="h-4 w-4 text-slate-400" />
                      <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Clinical Diagnosis</h5>
                    </div>
                    <div className="text-lg text-slate-700 font-bold leading-relaxed"><DecryptedText text={String(v.diagnosis || '')} fallback="No specific diagnosis provided" /></div>
                  </div>
                  <div className="p-6 bg-teal-500/3 rounded-2xl border border-teal-100">
                    <div className="flex items-center gap-2 mb-4">
                      <Pill className="h-4 w-4 text-teal-500" />
                      <h5 className="text-[10px] font-black text-teal-500 uppercase tracking-widest">Prescribed Medications</h5>
                    </div>
                    <div className="text-xl text-slate-800 font-black whitespace-pre-wrap leading-relaxed">
                      <DecryptedText text={String(v.prescription || '')} fallback="Consult clinical staff for instructions" />
                    </div>
                  </div>
                  <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100">
                    <label className="block text-[10px] font-black text-slate-400 mb-1 uppercase tracking-wider">Pharmacy Notes</label>
                    <textarea value={staffNote[v.id] || ''} onChange={e => setStaffNote({...staffNote, [v.id]: e.target.value})} placeholder="Add any relevant notes..." className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-400/20 outline-none resize-none h-24 font-medium" />
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
      )}

      {tab === "history" && (
        <div className="card overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
            <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Recent Dispensing History</h3>
            <span className="bg-emerald-500 text-white px-3 py-1 rounded-full text-[10px] font-black tracking-widest">DISPENSED</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-prose">
              <thead><tr><th>Time</th><th>Patient</th><th>Status</th><th>Prescription</th></tr></thead>
              <tbody>
                {history.map(v => (
                  <tr key={v.id} className="hover:bg-slate-50 transition-colors">
                    <td className="text-slate-400 font-bold whitespace-nowrap">{v.createdAt?.toDate?.()?.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</td>
                    <td className="font-black text-slate-800 text-base">{getP(v.patientId).firstName} {getP(v.patientId).lastName}</td>
                    <td><div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /><span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Processed</span></div></td>
                    <td><div className="max-w-xs text-[11px] font-medium text-slate-400 italic truncate"><DecryptedText text={String(v.prescription || '')} fallback="No record" /></div></td>
                  </tr>
                ))}
                {history.length === 0 && (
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
