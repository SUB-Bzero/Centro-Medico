import { useState, useEffect, useRef } from "react";
import {
  collection, onSnapshot, query, orderBy, doc, updateDoc, where, addDoc, serverTimestamp, type Timestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import { useAuth, type UserRole } from "../contexts/AuthContext";
import { formatKz } from "../utils/currency";
import { useToast } from "../contexts/ToastContext";
import { printReceipt, exportToInvoice, printDailyReport } from "../utils/printReceipt";
import {
  Clock, AlertTriangle, Receipt, Banknote, Download, UserPlus, Pill,
  MessageSquare, Save, BarChart3, TrendingUp, CheckCircle2, DollarSign, User, Printer
} from "lucide-react";
import { decryptObject, logAudit, encryptPHI } from "../utils/security";
import DecryptedText from "../components/DecryptedText";
import { notifyStaff } from "../utils/notifications";

interface Visit { id: string; patientId: string; type: string; status: string; price: number; paymentStatus: string; internalStaffNotes?: string; reasonForVisit?: string; prescription?: string; diagnosis?: string; medicationPrice?: number; referralPrice?: number; referralType?: string; paidAtFinanceIntake?: number; paidAtClinicalStage?: number; assignedDoctorId: string; createdAt: Timestamp; [key: string]: unknown }
interface Patient { id: string; firstName: string; lastName: string; phone: string; outstandingBalance: number; [key: string]: unknown }
interface Staff { id: string; name: string; role: UserRole; available?: boolean }
interface FundRequest { id: string; requesterId: string; requesterName: string; amountRequested: number; amountDisbursed?: number; amount?: number; reason: string; status: 'pending_finance' | 'approved' | 'rejected' | 'pending'; createdAt: Timestamp; processedBy?: string; processedAt?: Timestamp; }

const vtL: Record<string, string> = { follow_up: "Follow-Up", tensao: "Tensão", consultation: "Consultation", treatment: "Treatment", medicine_pickup: "Med. Pickup", nurse: "Nursery", massage: "Massage" };
type Tab = "intake" | "clinical_billing" | "debts" | "history" | "reports" | "funds";

const PATIENT_SENSITIVE = ['firstName', 'lastName', 'phone'];
const VISIT_SENSITIVE = ['reasonForVisit', 'internalStaffNotes', 'prescription', 'diagnosis'];

export default function FinanceDashboard() {
  const { user, userProfile } = useAuth();
  const { addToast } = useToast();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Staff[]>([]);
  // const [nurses, setNurses] = useState<Staff[]>([]);
  // const [therapists, setTherapists] = useState<Staff[]>([]);
  const [tab, setTab] = useState<Tab>("intake");
  const [showFundsModal, setShowFundsModal] = useState(false);
  const [reqAmt, setReqAmt] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [proc, setProc] = useState(false);
  const [fee, setFee] = useState("");
  const [vPaid, setVPaid] = useState<Record<string, string>>({});
  const [vDocs, setVDocs] = useState<Record<string, string>>({});
  const [vDests, setVDests] = useState<Record<string, string[]>>({});
  // const [vStaff, setVStaff] = useState<Record<string, string>>({});
  const [staffNotes, setStaffNotes] = useState<Record<string, string>>({});
  const [reportPeriod, setReportPeriod] = useState<"daily" | "weekly" | "monthly" | "yearly">("daily");
  const [fundRequests, setFundRequests] = useState<FundRequest[]>([]);
  const isFirstLoadVisits = useRef(true);
  const isFirstLoadFunds = useRef(true);

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, "visits"), orderBy("createdAt", "desc")), async (s) => {
      const raw = s.docs.map(d => ({ id: d.id, ...d.data() } as any));
      const decrypted = await Promise.all(raw.map(v => decryptObject(v, VISIT_SENSITIVE)));
      setVisits(decrypted);

      if (!isFirstLoadVisits.current) {
        s.docChanges().forEach(change => {
          const status = change.doc.data().status;
          if (change.type === 'added' && (status === 'at_finance_intake' || status === 'at_finance_meds')) {
            notifyStaff("Billing Required", "A patient is waiting for payment processing.");
            addToast({ type: "info", message: "Patient waiting for billing." });
          }
        });
      }
      isFirstLoadVisits.current = false;
    });
    const u2 = onSnapshot(collection(db, "patients"), async (s) => {
      const raw = s.docs.map(d => ({ id: d.id, ...d.data() } as any));
      const decrypted = await Promise.all(raw.map(p => decryptObject(p, PATIENT_SENSITIVE)));
      setPatients(decrypted);
    });
    const u3 = onSnapshot(query(collection(db, "users"), where("role", "==", "doctor")), (s) => setDoctors(s.docs.map((d) => ({ id: d.id, name: d.data().name, role: d.data().role, available: d.data().available } as Staff))));
    // const u4 = onSnapshot(query(collection(db, "users"), where("role", "==", "nurse")), (s) => setNurses(s.docs.map((d) => ({ id: d.id, name: d.data().name, role: d.data().role, available: d.data().available } as Staff))));
    // const u5 = onSnapshot(query(collection(db, "users"), where("role", "==", "massage")), (s) => setTherapists(s.docs.map((d) => ({ id: d.id, name: d.data().name, role: d.data().role, available: d.data().available } as Staff))));
    const u6 = onSnapshot(query(collection(db, "funds_requests"), orderBy("createdAt", "desc")), (s) => {
      setFundRequests(s.docs.map(d => ({ id: d.id, ...d.data() } as FundRequest)));
      if (!isFirstLoadFunds.current) {
        s.docChanges().forEach(change => {
          if (change.type === 'added' && change.doc.data().status === 'pending_finance') {
            notifyStaff("Expenditure Approved", "An approved fund request is ready for disbursement.");
            addToast({ type: "success", message: "Fund request approved by Admin!" });
          }
        });
      }
      isFirstLoadFunds.current = false;
    });
    return () => { u1(); u2(); u3(); /* u4(); u5(); */ u6(); };
  }, []);

  const handleFundAction = async (id: string, decision: 'approved' | 'rejected') => {
    const input = document.getElementById(`disburse-${id}`) as HTMLInputElement;
    const amountToLog = parseFloat(input?.value) || 0;
    try {
      await updateDoc(doc(db, "funds_requests", id), {
        status: decision,
        processedBy: userProfile?.name,
        processedAt: serverTimestamp(),
        amountDisbursed: decision === 'approved' ? amountToLog : 0
      });
      addToast({ type: "success", message: `Request ${decision}` });
    } catch (e) { addToast({ type: "error", message: "Error" }); }
  };

  const handleRequestFunds = async () => {
    const amount = parseFloat(reqAmt);
    if (!reqReason.trim() || Number.isNaN(amount) || amount <= 0) {
      addToast({ type: "error", message: "Please enter a valid amount and reason." });
      return;
    }
    try {
      await addDoc(collection(db, "funds_requests"), {
        requesterId: user?.uid,
        requesterName: userProfile?.name,
        amountRequested: amount,
        reason: reqReason.trim(),
        status: "pending_admin",
        createdAt: serverTimestamp()
      });
      addToast({ type: "success", message: "Request sent to Admin for approval." });
      setReqAmt(""); setReqReason(""); setShowFundsModal(false);
    } catch (e) {
      addToast({ type: "error", message: "Failed." });
    }
  };

  const getP = (pid: string) => { const p = patients.find((pt) => pt.id === pid); return p ? `${p.firstName} ${p.lastName}` : "Unknown"; };

  const handleSaveInternalNote = async (vid: string) => {
    const note = staffNotes[vid];
    if (note === undefined) return;
    try {
      await updateDoc(doc(db, "visits", vid), { internalStaffNotes: await encryptPHI(note) });
      addToast({ type: "success", message: "Note saved!" });
    } catch (e) { addToast({ type: "error", message: "Error" }); }
  };

  const handleIntakePayment = async (v: Visit) => {
    const billedAmount = parseFloat(String(v.price)) || 0;
    const paidAmount = parseFloat(vPaid[v.id] || "0") || 0;
    const balance = billedAmount - paidAmount;
    const destinations = vDests[v.id] || [];
    const selectedDocId = vDocs[v.id] || "";

    if (destinations.length === 0) {
      addToast({ type: "error", message: "Please select at least one destination stop." });
      return;
    }

    const sendingToDoctor = destinations.includes("at_doctor");
    if (sendingToDoctor && !selectedDocId) { 
      addToast({ type: "error", message: "Please assign a doctor for this visit." }); 
      return; 
    }
    
    if (!vPaid[v.id]) { addToast({ type: "error", message: "Payment amount required" }); return; }
    
    setProc(true);
    try {
      const patient = patients.find(p => p.id === v.patientId);
      let newDebt = 0;
      if (patient) {
        newDebt = Math.max(0, (patient.outstandingBalance || 0) + balance);
        await updateDoc(doc(db, "patients", v.patientId), { outstandingBalance: newDebt });
      }

      // Sequence logic: Take the first stop and queue the rest
      const [nextStatus, ...remainingDestinations] = destinations;

      await updateDoc(doc(db, "visits", v.id), { 
        paidAtFinanceIntake: paidAmount,
        assignedDoctorId: sendingToDoctor ? selectedDocId : "", 
        status: nextStatus,
        destinations: remainingDestinations,
        paymentStatus: balance <= 0 ? "collected" : "pending", 
        internalStaffNotes: await encryptPHI(staffNotes[v.id] || v.internalStaffNotes || "") 
      });

      printReceipt({ 
        receiptNumber: `INT-${v.id.slice(-4)}`, date: new Date().toLocaleString(), patientName: getP(v.patientId), patientPhone: String(patient?.phone || ""),
        items: [{ description: "Initial Intake / Consultation", amount: billedAmount }],
        subtotal: billedAmount, total: paidAmount, paymentMethod: "Paid", servedBy: userProfile?.name || "", visitType: vtL[v.type],
        outstandingBalance: newDebt
      });
      addToast({ type: "success", message: `Sent to ${nextStatus.replace('at_', '').toUpperCase()}` });
      setVPaid(prev => { const n = {...prev}; delete n[v.id]; return n; });
      setVDocs(prev => { const n = {...prev}; delete n[v.id]; return n; });
      setVDests(prev => { const n = {...prev}; delete n[v.id]; return n; });
    } catch (e) { console.error(e); }
    setProc(false);
  };

  const handleClinicalPayment = async (v: Visit) => {
    const medBilled = parseFloat(String(v.medicationPrice)) || 0;
    const referralBilled = parseFloat(fee) || 0; 
    const totalBilled = medBilled + referralBilled;
    const paidNow = parseFloat(vPaid[v.id] || "0") || 0;
    const balance = totalBilled - paidNow;

    // Merge newly selected destinations with the existing sequence from the DB
    const uiDestinations = (vDests[v.id] || []) as string[];
    const existingDestinations = (Array.isArray(v.destinations) ? v.destinations : []) as string[];
    const combinedDestinations = [...uiDestinations, ...existingDestinations];

    // Allow processing even if payment field is empty (defaults to 0) 
    // This ensures patients don't "vanish" if the service was already paid for.
    const paidValue = vPaid[v.id] || "0";

    // if (v.referralType && !selectedStaffId) { addToast({ type: "error", message: "Staff assignment required" }); return; }
    
    setProc(true);
    try {
      const patient = patients.find(p => p.id === v.patientId);
      let newDebt = 0;
      if (patient) {
        newDebt = Math.max(0, (patient.outstandingBalance || 0) + balance);
        await updateDoc(doc(db, "patients", v.patientId), { outstandingBalance: newDebt });
      }

      // Determine next hop in the sequence
      let nextStatus = "completed";
      let remainingDestinations: string[] = [];
      
      if (combinedDestinations.length > 0) {
        [nextStatus, ...remainingDestinations] = combinedDestinations;
      } else if (v.medicationPrice && v.medicationPrice > 0) {
        nextStatus = "at_pharmacy";
      }

      await updateDoc(doc(db, "visits", v.id), { 
        paidAtClinicalStage: parseFloat(paidValue) || 0,
        referralPrice: referralBilled,
        status: nextStatus, 
        destinations: remainingDestinations,
        assignedStaffId: "",
        paymentStatus: balance <= 0 ? "collected" : "pending",
        internalStaffNotes: await encryptPHI(staffNotes[v.id] || v.internalStaffNotes || "") 
      });

      await logAudit(userProfile?.email || "FINANCE", userProfile?.name || "Finance", "COLLECT_CLINICAL_PAYMENT", v.id);

      const items = [];
      if (medBilled > 0) items.push({ description: "Prescribed Medications", amount: medBilled });
      if (referralBilled > 0) items.push({ description: `${String(v.referralType || 'Service')} Referral Fee`, amount: referralBilled });

      printReceipt({ 
        receiptNumber: `CLIN-${v.id.slice(-4)}`, date: new Date().toLocaleString(), patientName: getP(v.patientId), patientPhone: String(patient?.phone || ""),
        items: items, subtotal: totalBilled, total: paidNow, paymentMethod: "Paid", servedBy: userProfile?.name || "", visitType: "Clinical Stage",
        outstandingBalance: newDebt
      });
      addToast({ type: "success", message: `Sent to ${nextStatus.replace('at_', '').toUpperCase()}` });
      setVPaid(prev => { const n = {...prev}; delete n[v.id]; return n; });
      setVDests(prev => { const n = {...prev}; delete n[v.id]; return n; });
      setFee("");
    } catch (e) { console.error(e); }
    setProc(false);
  };

  const generateReport = () => {
    const now = new Date();
    const filteredVisits = visits.filter(v => {
      const d = v.createdAt?.toDate?.(); if (!d) return false;
      if (reportPeriod === 'daily') return d.toDateString() === now.toDateString();
      if (reportPeriod === 'monthly') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      if (reportPeriod === 'yearly') return d.getFullYear() === now.getFullYear();
      if (reportPeriod === 'weekly') { const start = new Date(now.setDate(now.getDate() - now.getDay())); return d >= start; }
      return false;
    });
    const revenueTxns = filteredVisits.map(v => ({
      id: v.id, patient: getP(v.patientId), type: vtL[v.type] || v.type,
      amount: (parseFloat(String(v.paidAtFinanceIntake)) || 0) + (parseFloat(String(v.paidAtClinicalStage)) || 0),
      method: "Paid", time: v.createdAt?.toDate?.()?.toLocaleTimeString() || ""
    })).filter(t => t.amount > 0);

    const filteredExpenditures = fundRequests.filter(r => {
      if (r.status !== 'approved') return false;
      const d = r.processedAt?.toDate?.(); if (!d) return false;
      if (reportPeriod === 'daily') return d.toDateString() === now.toDateString();
      if (reportPeriod === 'monthly') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      if (reportPeriod === 'yearly') return d.getFullYear() === now.getFullYear();
      if (reportPeriod === 'weekly') { const start = new Date(now.setDate(now.getDate() - now.getDay())); return d >= start; }
      return false;
    });

    const expenditureTxns = filteredExpenditures.map(r => ({
      id: r.id, patient: `Expenditure: ${r.requesterName}`, type: r.reason,
      amount: -(r.amountDisbursed || 0),
      method: "Disbursed", time: r.processedAt?.toDate?.()?.toLocaleTimeString() || ""
    }));

    const allTxns = [...revenueTxns, ...expenditureTxns];
    const revTotal = revenueTxns.reduce((s, t) => s + t.amount, 0);
    const expTotal = expenditureTxns.reduce((s, t) => s + t.amount, 0);

    printDailyReport({ 
      date: `${reportPeriod.toUpperCase()} Report - ${new Date().toLocaleDateString()}`, 
      staffName: userProfile?.name || "Finance Dept", 
      transactions: allTxns, 
      totalCash: revTotal, 
      totalTransfer: Math.abs(expTotal), 
      grandTotal: revTotal + expTotal 
    });
  };

  const icInput = "w-full px-4 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand/15 outline-none transition-all font-black";

  return (
    <div className="max-w-6xl mx-auto pb-20 sm:pb-0">
      <div className="mb-8">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Finance Portal</h2>
        <p className="text-slate-500 text-sm sm:text-base mt-1 font-medium italic">Billing management & workflow coordination</p>
      </div>

      <div className="flex bg-slate-200/50 p-1.5 rounded-2xl mb-8 sm:mb-10 overflow-x-auto no-scrollbar shadow-inner">
        {[
          { id: "intake", label: "Consult Intake", icon: UserPlus },
          { id: "clinical_billing", label: "Clinical & Meds", icon: Pill },
          { id: "debts", label: "Arrears", icon: AlertTriangle },
          { id: "history", label: "History", icon: Receipt },
          { id: "reports", label: "Reports", icon: BarChart3 },
          { id: "funds", label: "Expenditures", icon: DollarSign }
        ].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id as Tab)} className={`flex-1 flex items-center justify-center gap-2.5 py-3 sm:py-4 px-4 rounded-xl text-sm sm:text-base font-bold transition-all duration-200 whitespace-nowrap ${tab === t.id ? "bg-white text-brand shadow-lg scale-[1.02]" : "text-slate-500 hover:text-slate-700"}`}>
            <t.icon className={`h-5 w-5 ${tab === t.id ? "text-brand" : "text-slate-400"}`} />
            {t.label}
          </button>
        ))}
      </div>

      {tab === "intake" && (
        <div className="space-y-6 animate-in fade-in duration-500">
          <div className="card overflow-hidden">
            <div className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
              <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Active Intake Queue</h3>
              <Clock className="h-6 w-6 text-orange-400" />
            </div>
            <div className="divide-y divide-slate-100">
              {visits.filter(v => v.status === "at_finance_intake").map(v => (
                <div key={v.id} className="p-6 sm:p-8 hover:bg-slate-50 transition-colors">
                  <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-8">
                    <div className="flex gap-4">
                      <div className="bg-white border border-slate-100 p-3 rounded-2xl shadow-sm h-fit shrink-0"><User className="h-8 w-8 text-slate-400" /></div>
                      <div className="space-y-3 min-w-0">
                        <p className="font-black text-slate-800 text-xl truncate">{getP(v.patientId)}</p>
                        <div className="bg-brand/5 border border-brand/10 p-3 rounded-xl max-w-sm">
                          <p className="text-[10px] font-black text-brand uppercase tracking-widest leading-none mb-1">Services Requested</p>
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {((Array.isArray(v.serviceTypes) ? v.serviceTypes : [v.type]) || []).map((svc, i) => (
                              <span key={i} className="bg-brand text-white px-2.5 py-1 rounded-lg text-[11px] font-black uppercase">{svc.replace(/_/g, ' ')}</span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex-1 max-w-xl space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-1.5"><MessageSquare className="h-3 w-3" /> Communication Note</label>
                        <div className="flex gap-2">
                          <textarea placeholder="Clinical instructions..." defaultValue={String(v.internalStaffNotes || '')} onChange={e => setStaffNotes({...staffNotes, [v.id]: e.target.value})} className={`${icInput} h-20 resize-none font-bold text-xs bg-white shadow-inner`} />
                          <button onClick={() => handleSaveInternalNote(v.id)} className="bg-slate-100 p-3 rounded-xl hover:bg-slate-200 transition-colors h-fit"><Save className="h-4 w-4 text-slate-600" /></button>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-brand uppercase tracking-widest ml-1">Next Destination (Sequence)</label>
                        <div className="flex flex-wrap gap-2 p-3 bg-white rounded-xl border border-slate-100 shadow-inner">
                          {[
                            { id: "at_doctor", label: "Doctor", color: "bg-blue-100 text-blue-700" },
                            { id: "at_nurse", label: "Nurse", color: "bg-indigo-100 text-indigo-700" },
                            { id: "at_massage", label: "Massage", color: "bg-teal-100 text-teal-700" },
                            { id: "at_lab", label: "Laboratory", color: "bg-cyan-100 text-cyan-700" },
                            { id: "at_pharmacy", label: "Pharmacy", color: "bg-emerald-100 text-emerald-700" },
                          ].map(dest => {
                            const isSelected = (vDests[v.id] || []).includes(dest.id);
                            return (
                              <label key={dest.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg cursor-pointer transition-all ${isSelected ? dest.color + ' ring-2 ring-offset-1 ring-slate-200 shadow-sm' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}>
                                <input type="checkbox" className="hidden" checked={isSelected} onChange={e => {
                                  const current = vDests[v.id] || [];
                                  if (e.target.checked) setVDests({...vDests, [v.id]: [...current, dest.id]});
                                  else setVDests({...vDests, [v.id]: current.filter(d => d !== dest.id)});
                                }} />
                                <span className="text-[11px] font-black uppercase">{dest.label}</span>
                              </label>
                            )})}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-end gap-4 bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
                        {(vDests[v.id] || []).includes('at_doctor') && (
                          <div className="flex-1 min-w-[200px]">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Assign Doctor</label>
                            <select value={vDocs[v.id] || ""} onChange={e => setVDocs({...vDocs, [v.id]: e.target.value})} className={`${icInput} font-bold h-12 bg-slate-50`}>
                              <option value="">-- Choose MD --</option>
                              {doctors.map(d => {
                                const busy = visits.some(vi => vi.assignedDoctorId === d.id && vi.status === 'at_doctor');
                                return <option key={d.id} value={d.id} disabled={!d.available}>Dr. {d.name} {busy ? '(BUSY)' : d.available ? '(READY)' : '(OFFLINE)'}</option>
                              })}
                            </select>
                          </div>
                        )}
                        <div className="w-40 bg-slate-50 p-2.5 rounded-xl border border-dashed border-slate-200">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 text-center">Billed Amount</p>
                          <p className="text-sm font-black text-slate-700 text-center">{formatKz(parseFloat(String(v.price)) || 0)}</p>
                        </div>
                        <div className="flex-1 min-w-[150px]">
                          <label className="text-[10px] font-black text-brand uppercase tracking-widest ml-1 text-center">Amount Paid (Kz)</label>
                          <input type="number" placeholder="0.00" value={vPaid[v.id] || ""} onChange={e => setVPaid({...vPaid, [v.id]: e.target.value})} className={`${icInput} font-black text-lg h-12 border-brand/20 shadow-inner`} />
                        </div>
                        <button onClick={() => handleIntakePayment(v)} disabled={proc} className="bg-brand text-white px-8 py-3.5 rounded-xl font-black text-sm uppercase shadow-xl shadow-brand/20 hover:scale-105 active:scale-95 transition-all">PROCESS</button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {visits.filter(v => v.status === "at_finance_intake").length === 0 && (
                <div className="p-20 text-center text-slate-300 flex flex-col items-center gap-4"><CheckCircle2 className="h-16 w-16 opacity-10 animate-float" /><p className="font-black text-xl uppercase tracking-widest opacity-30">Queue empty</p></div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "clinical_billing" && (
        <div className="space-y-6 animate-in fade-in duration-500">
          <div className="card overflow-hidden">
            <div className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center"><h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Prescription & Referral Payments</h3><Banknote className="h-6 w-6 text-emerald-500" /></div>
            <div className="divide-y divide-slate-100">
              {visits.filter(v => v.status === "at_finance_meds").map(v => (
                <div key={v.id} className="p-6 sm:p-8 hover:bg-slate-50 transition-colors">
                   <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-8">
                    <div className="flex gap-4">
                      <div className="bg-white border border-slate-100 p-3 rounded-2xl shadow-sm shrink-0 h-fit"><User className="h-8 w-8 text-slate-400" /></div>
                      <div>
                        <p className="font-black text-slate-800 text-xl">{getP(v.patientId)}</p>
                        <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-2xl mt-3">
                          <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-1 leading-none">Clinician Rx / Instructions</p>
                          <div className="text-lg font-black text-slate-800 whitespace-pre-wrap"><DecryptedText text={String(v.prescription || '')} /></div>
                          {v.diagnosis && <div className="text-xs font-bold text-emerald-700 mt-2">Dx: <DecryptedText text={String(v.diagnosis)} /></div>}
                        </div>
                      </div>
                    </div>
                    <div className="flex-1 max-w-xl space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-emerald-600 uppercase tracking-widest ml-1">Final Destination Sequence</label>
                        <div className="flex flex-wrap gap-2 p-3 bg-white rounded-xl border border-slate-100 shadow-inner">
                          {[
                            { id: "at_nurse", label: "Nurse", color: "bg-indigo-100 text-indigo-700" },
                            { id: "at_massage", label: "Massage", color: "bg-teal-100 text-teal-700" },
                            { id: "at_lab", label: "Laboratory", color: "bg-cyan-100 text-cyan-700" },
                            { id: "at_pharmacy", label: "Pharmacy", color: "bg-emerald-100 text-emerald-700" },
                          ].map(dest => {
                            const isSelected = (vDests[v.id] || []).includes(dest.id);
                            return (
                            <label key={dest.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg cursor-pointer transition-all ${isSelected ? dest.color + ' ring-2 ring-offset-1 ring-slate-200 shadow-sm' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}>
                              <input type="checkbox" className="hidden" checked={isSelected} onChange={e => {
                                const current = vDests[v.id] || [];
                                if (e.target.checked) setVDests({...vDests, [v.id]: [...current, dest.id]});
                                else setVDests({...vDests, [v.id]: current.filter(d => d !== dest.id)});
                              }} />
                              <span className="text-[11px] font-black uppercase">{dest.label}</span>
                            </label>
                          )})}
                        </div>
                      </div>
                    <div className="flex flex-wrap items-end gap-4 bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
                      <div className="w-32 bg-slate-50 p-2.5 rounded-xl border border-dashed border-slate-200">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 text-center">Meds Billed</p>
                        <p className="text-sm font-black text-slate-700 text-center">{formatKz(parseFloat(String(v.medicationPrice)) || 0)}</p>
                      </div>
                      {v.referralType && (
                        <div className="flex-1 min-w-[150px]">
                          <label className="text-[10px] font-black text-brand uppercase tracking-widest ml-1">{String(v.referralType).toUpperCase()} Fee (Kz)</label>
                          <input type="number" placeholder="Set price..." onChange={e => setFee(e.target.value)} className={`${icInput} font-black text-base h-12 bg-blue-50/30 border-blue-100`} />
                        </div>
                      )}
                      <div className="flex-1 min-w-[150px]">
                        <label className="text-[10px] font-black text-emerald-600 uppercase tracking-widest ml-1 text-center">Amount Paid (Kz)</label>
                        <input type="number" placeholder="0.00" value={vPaid[v.id] || ""} onChange={e => setVPaid({...vPaid, [v.id]: e.target.value})} className={`${icInput} font-black text-lg h-12 border-emerald-100 bg-emerald-50/30`} />
                      </div>
                      <button onClick={() => handleClinicalPayment(v)} disabled={proc} className="bg-emerald-600 text-white px-8 py-3.5 rounded-xl font-black text-sm uppercase shadow-xl hover:scale-105 transition-all">COLLECT & SEND</button>
                    </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "debts" && (
        <div className="card overflow-hidden animate-in fade-in duration-500">
          <div className="p-6 border-b border-slate-100 bg-slate-50/50">
            <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Debt Collection & Arrears</h3>
            <p className="text-xs text-slate-500 mt-1 font-bold">Process direct payments to reduce patient debt.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-prose">
              <thead><tr><th>Patient</th><th>Contact</th><th>Total Owed</th><th>Amount to Pay</th><th className="text-right">Action</th></tr></thead>
              <tbody>
                {patients.filter(p => p.outstandingBalance > 0).map(p => (
                  <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                    <td className="font-black text-slate-800">{p.firstName} {p.lastName}</td>
                    <td className="text-slate-500">{p.phone}</td>
                    <td className="text-red-600 font-black text-base">{formatKz(p.outstandingBalance)}</td>
                    <td>
                      <div className="relative w-40">
                        <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
                        <input 
                          type="number" 
                          placeholder="0.00" 
                          id={`pay-debt-${p.id}`}
                          className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl font-bold text-slate-700 focus:ring-2 focus:ring-brand/15 outline-none" 
                        />
                      </div>
                    </td>
                    <td className="text-right">
                      <div className="flex justify-end gap-2">
                        <button 
                          onClick={async () => {
                            const input = document.getElementById(`pay-debt-${p.id}`) as HTMLInputElement;
                            const amount = parseFloat(input.value);
                            if (!amount || amount <= 0) { addToast({ type: "error", message: "Enter valid amount" }); return; }
                            
                            const newBalance = Math.max(0, p.outstandingBalance - amount);
                            await updateDoc(doc(db, "patients", p.id), { outstandingBalance: newBalance });
                            
                            // Record a payment visit for tracking
                            await addDoc(collection(db, "visits"), {
                              patientId: p.id,
                              type: "debt_payment",
                              status: "completed",
                              price: 0,
                              paidAtFinanceIntake: amount,
                              paymentStatus: "collected",
                              internalStaffNotes: `Direct debt payment of ${formatKz(amount)}`,
                              createdAt: serverTimestamp()
                            });

                            printReceipt({
                              receiptNumber: `PAY-${Date.now().toString().slice(-6)}`,
                              date: new Date().toLocaleString(),
                              patientName: `${p.firstName} ${p.lastName}`,
                              patientPhone: p.phone,
                              items: [{ description: "Debt Reduction Payment", amount: amount }],
                              subtotal: amount,
                              total: amount,
                              paymentMethod: "Cash/Direct",
                              servedBy: userProfile?.name || "Finance",
                              visitType: "Debt Payment",
                              outstandingBalance: newBalance
                            });

                            input.value = "";
                            addToast({ type: "success", message: `Balance reduced by ${formatKz(amount)}` });
                          }}
                          className="bg-brand text-white px-5 py-2 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-md hover:bg-brand-dark transition-all"
                        >
                          Process Pay
                        </button>
                        <button 
                          onClick={async () => { 
                            if(!window.confirm("Fully clear entire debt?")) return;
                            await updateDoc(doc(db, "patients", p.id), { outstandingBalance: 0 }); 
                            addToast({ type: "success", message: "Account cleared." }); 
                          }} 
                          className="text-red-400 hover:text-red-600 px-3 py-2 font-black text-[10px] uppercase"
                        >
                          Clear All
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {patients.filter(p => p.outstandingBalance > 0).length === 0 && (
            <div className="p-20 text-center text-slate-300 flex flex-col items-center gap-4">
              <CheckCircle2 className="h-16 w-16 opacity-10 animate-float" />
              <p className="font-black text-xl uppercase tracking-widest opacity-30">No patients in debt</p>
            </div>
          )}
        </div>
      )}

      {tab === "history" && (
        <div className="card overflow-hidden animate-in fade-in duration-500">
          <div className="overflow-x-auto"><table className="w-full text-sm table-prose">
            <thead><tr><th>Date</th><th>Patient</th><th>Total Paid</th><th>Invoices</th></tr></thead>
            <tbody>{visits.filter(v => (v.paidAtFinanceIntake || 0) > 0 || (v.paidAtClinicalStage || 0) > 0).map(v => (
              <tr key={v.id}>
                <td className="text-slate-400 font-bold">{v.createdAt?.toDate?.()?.toLocaleDateString()}</td>
                <td className="font-black text-slate-800 text-base">{getP(v.patientId)}</td>
                <td className="text-emerald-600 font-black text-lg">{formatKz((parseFloat(String(v.price)) || 0) + (parseFloat(String(v.medicationPrice)) || 0) + (parseFloat(String(v.referralPrice)) || 0))}</td>
                <td><button onClick={() => {
                  const p = patients.find(px => px.id === v.patientId);
                  const billedTotal = (parseFloat(String(v.price)) || 0) + (parseFloat(String(v.medicationPrice)) || 0) + (parseFloat(String(v.referralPrice)) || 0);
                  const paidTotal = (parseFloat(String(v.paidAtFinanceIntake)) || 0) + (parseFloat(String(v.paidAtClinicalStage)) || 0);
                  exportToInvoice({ 
                    receiptNumber: `INV-${v.id.slice(-4).toUpperCase()}`, date: new Date().toLocaleString(), patientName: getP(v.patientId), patientPhone: String(p?.phone || ""), 
                    items: [
                      { description: "Consultation / Intake", amount: parseFloat(String(v.price)) || 0 },
                      { description: "Clinical Meds / Services", amount: (parseFloat(String(v.medicationPrice)) || 0) + (parseFloat(String(v.referralPrice)) || 0) }
                    ], 
                    subtotal: billedTotal, total: paidTotal, paymentMethod: "Paid", servedBy: "Finance", visitType: vtL[v.type], outstandingBalance: p?.outstandingBalance as number
                  })}} className="text-brand font-black hover:underline text-xs flex items-center gap-2"><Download className="h-3 w-3" /> PDF INVOICE</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}

      {tab === "funds" && (
        <div className="space-y-8 animate-in fade-in duration-500">
          {/* Request Funds Button for Finance Staff */}
          <div className="card p-6 bg-gradient-to-r from-brand to-brand-dark text-white">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-lg font-black uppercase tracking-tight">Request Clinic Funds</h3>
                <p className="text-xs text-white/70 mt-1">Submit a fund request for Admin approval</p>
              </div>
              <button onClick={() => setShowFundsModal(true)} className="bg-white text-brand px-6 py-3 rounded-xl font-black text-xs uppercase shadow-lg hover:scale-105 transition-all">Request Funds</button>
            </div>
          </div>

          {/* Pending Fund Requests */}
          <div className="card overflow-hidden">
            <div className="p-8 border-b bg-slate-50/50 flex justify-between items-center"><h3 className="text-xl font-black uppercase tracking-tight">Expenditure Disbursement Queue</h3><DollarSign className="text-emerald-500 animate-bounce" /></div>
            <div className="divide-y">{fundRequests.filter(r=>r.status==='pending_finance').map(r => (
              <div key={r.id} className="p-10 flex flex-col xl:flex-row justify-between items-center gap-10">
                <div className="flex gap-6 items-center flex-1 min-w-0"><div className="bg-emerald-50 p-6 rounded-[24px] shrink-0"><DollarSign className="h-10 w-10 text-emerald-600" /></div><div className="min-w-0"><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">Requested by {r.requesterName} (Admin Approved)</p><h4 className="text-4xl font-black text-slate-900">{formatKz(r.amountRequested)}</h4><p className="text-lg font-bold text-slate-600 mt-4 italic truncate">Reason: "{r.reason}"</p></div></div>
                <div className="flex flex-wrap items-center gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Disburse Amount (Kz)</label>
                    <div className="relative mt-1"><DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-brand" /><input type="number" id={`disburse-${r.id}`} defaultValue={r.amountRequested ?? r.amount} className="w-40 pl-9 pr-4 py-3 border border-slate-200 rounded-xl font-black text-lg focus:ring-4 focus:ring-brand/5 outline-none" /></div>
                  </div>
                  <div className="flex gap-3 pt-4 sm:pt-0">
                    <button onClick={()=>handleFundAction(r.id,'approved')} className="bg-emerald-600 text-white px-8 py-4 rounded-2xl font-black uppercase text-xs shadow-lg hover:scale-105 active:scale-95 transition-all">DISBURSE FUNDS</button>
                    <button onClick={()=>handleFundAction(r.id,'rejected')} className="bg-white text-red-500 border-2 border-red-100 px-8 py-4 rounded-2xl font-black uppercase text-xs hover:bg-red-50 transition-all">REJECT PAYMENT</button>
                  </div>
                </div>
              </div>
            ))}</div>
            {fundRequests.filter(r=>r.status==='pending_finance').length === 0 && <div className="p-20 text-center text-slate-300 font-bold uppercase tracking-widest opacity-30">No pending expenditures to disburse</div>}
          </div>

          {/* Fund History */}
          <div className="card overflow-hidden"><div className="p-6 bg-slate-50/50 font-black text-[10px] uppercase tracking-widest border-b text-slate-400 italic">Expenditure Record (Disbursed)</div>
            <div className="overflow-x-auto"><table className="w-full text-sm table-prose"><thead><tr><th>Requester</th><th>Requested</th><th>Disbursed</th><th>Status</th><th>Handled By</th></tr></thead><tbody>{fundRequests.filter(r=>r.status === 'approved' || r.status === 'rejected').map(r=>(<tr key={r.id}><td className="font-black">{r.requesterName}</td><td className="font-black text-slate-600">{formatKz(r.amountRequested)}</td><td className="font-black text-emerald-600">{formatKz(r.amountDisbursed || 0)}</td><td><span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${r.status==='approved'?'bg-emerald-100 text-emerald-700':'bg-red-100 text-red-700'}`}>{r.status}</span></td><td className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{r.processedBy || '—'} · {r.processedAt?.toDate?.()?.toLocaleDateString() || '—'}</td></tr>))}</tbody></table></div>
          </div>
        </div>
      )}

      {/* Fund Request Modal */}
      {showFundsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-start sm:items-center justify-center p-4 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-[32px] p-6 sm:p-8 max-w-md w-full shadow-2xl max-h-[calc(100vh-4rem)] overflow-y-auto">
            <h3 className="text-xl font-black mb-6 uppercase tracking-tight">Request Funds</h3>
            <div className="space-y-4">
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

      {tab === "reports" && (
        <div className="space-y-6 animate-in fade-in duration-500">
          <div className="card p-6 sm:p-10">
            <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight mb-8 flex items-center gap-3"><BarChart3 className="h-6 w-6 text-brand" /> Financial Reports</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              {["daily", "weekly", "monthly", "yearly"].map(p => (<button key={p} onClick={() => setReportPeriod(p as any)} className={`py-4 rounded-2xl font-black text-xs uppercase tracking-widest border-2 transition-all ${reportPeriod === p ? 'border-brand bg-brand/5 text-brand shadow-lg' : 'border-slate-100 text-slate-400'}`}>{p} Report</button>))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-emerald-50 rounded-[32px] p-10 border border-emerald-100 text-center">
                <TrendingUp className="h-12 w-12 text-emerald-600 mx-auto mb-4" /><p className="text-emerald-500 font-bold uppercase text-[10px] tracking-widest">Aggregate Revenue (Visits)</p>
                <h4 className="text-4xl font-black text-slate-900 mt-2">
                  {formatKz(visits.reduce((s, v) => {
                    const d = v.createdAt?.toDate?.(); if (!d) return s; const now = new Date();
                    let match = false;
                    if (reportPeriod === 'daily') match = d.toDateString() === now.toDateString();
                    else if (reportPeriod === 'monthly') match = d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
                    else if (reportPeriod === 'yearly') match = d.getFullYear() === now.getFullYear();
                    else if (reportPeriod === 'weekly') { const start = new Date(now.setDate(now.getDate() - now.getDay())); match = d >= start; }
                    return match ? s + (parseFloat(String(v.paidAtFinanceIntake)) || 0) + (parseFloat(String(v.paidAtClinicalStage)) || 0) : s;
                  }, 0))}
                </h4>
              </div>
              <div className="bg-rose-50 rounded-[32px] p-10 border border-rose-100 text-center">
                <DollarSign className="h-12 w-12 text-rose-600 mx-auto mb-4" /><p className="text-rose-500 font-bold uppercase text-[10px] tracking-widest">Aggregate Expenditure (Disbursed)</p>
                <h4 className="text-4xl font-black text-slate-900 mt-2">
                  {formatKz(fundRequests.reduce((s, r) => {
                    if (r.status !== 'approved') return s;
                    const d = r.processedAt?.toDate?.(); if (!d) return s; const now = new Date();
                    let match = false;
                    if (reportPeriod === 'daily') match = d.toDateString() === now.toDateString();
                    else if (reportPeriod === 'monthly') match = d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
                    else if (reportPeriod === 'yearly') match = d.getFullYear() === now.getFullYear();
                    else if (reportPeriod === 'weekly') { const start = new Date(now.setDate(now.getDate() - now.getDay())); match = d >= start; }
                    return match ? s + (r.amountDisbursed || 0) : s;
                  }, 0))}
                </h4>
              </div>
            </div>
            <div className="mt-8 bg-slate-50 rounded-2xl p-6 border border-slate-100 text-center">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">Net Cash Flow</p>
              <h5 className="text-2xl font-black text-slate-800">
                {formatKz(
                  visits.reduce((s, v) => {
                    const d = v.createdAt?.toDate?.(); if (!d) return s; const now = new Date();
                    let match = false;
                    if (reportPeriod === 'daily') match = d.toDateString() === now.toDateString();
                    else if (reportPeriod === 'monthly') match = d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
                    else if (reportPeriod === 'yearly') match = d.getFullYear() === now.getFullYear();
                    else if (reportPeriod === 'weekly') { const start = new Date(now.setDate(now.getDate() - now.getDay())); match = d >= start; }
                    return match ? s + (parseFloat(String(v.paidAtFinanceIntake)) || 0) + (parseFloat(String(v.paidAtClinicalStage)) || 0) : s;
                  }, 0) -
                  fundRequests.reduce((s, r) => {
                    if (r.status !== 'approved') return s;
                    const d = r.processedAt?.toDate?.(); if (!d) return s; const now = new Date();
                    let match = false;
                    if (reportPeriod === 'daily') match = d.toDateString() === now.toDateString();
                    else if (reportPeriod === 'monthly') match = d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
                    else if (reportPeriod === 'yearly') match = d.getFullYear() === now.getFullYear();
                    else if (reportPeriod === 'weekly') { const start = new Date(now.setDate(now.getDate() - now.getDay())); match = d >= start; }
                    return match ? s + (r.amountDisbursed || 0) : s;
                  }, 0)
                )}
              </h5>
              <button onClick={generateReport} className="mt-8 bg-slate-900 text-white px-10 py-4 rounded-2xl font-black text-sm uppercase tracking-widest shadow-xl hover:bg-brand transition-all flex items-center gap-3 mx-auto"><Printer className="h-5 w-5" /> Print {reportPeriod} Report</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
