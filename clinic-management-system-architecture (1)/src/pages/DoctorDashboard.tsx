import { useState, useEffect, useRef } from "react";
import { collection, onSnapshot, query, where, doc, updateDoc, serverTimestamp, orderBy, getDoc, addDoc, type Timestamp } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
// import { printPrescription } from "../utils/printReceipt";
import { encryptPHI, logAudit, decryptObject } from "../utils/security";
import DecryptedText from "../components/DecryptedText";
import SearchableDropdown from "../components/SearchableDropdown";
import { PRESCRIPTION_ITEMS, DEVICE_ITEMS, DIAGNOSIS_ITEMS, MASSAGE_SERVICES } from "../constants/medicalData";
import { CheckCircle2, User, FileText, Stethoscope, Activity, DollarSign, Heart, Search, ClipboardList, Eye, X, Pill, Plus, ToggleLeft, ToggleRight } from "lucide-react";
import { notifyStaff } from "../utils/notifications";

interface Visit { id: string; patientId: string; type: string; status: string; assignedDoctorId: string; price: number; paymentStatus: string; notes?: string; prescription?: string; diagnosis?: string; reasonForVisit?: string; internalStaffNotes?: string; serviceTypes?: string[]; diagnosisList?: string[]; age?: string; height?: string; weight?: string; bpHigh?: string; bpLow?: string; pulse?: string; temp?: string; createdAt: Timestamp; [key: string]: unknown }

const PATIENT_SENSITIVE = ['firstName', 'lastName', 'phone', 'dob', 'address', 'bloodType', 'allergies', 'nif'];
const VISIT_SENSITIVE = ['diagnosis', 'prescription', 'notes', 'reasonForVisit', 'internalStaffNotes'];
const stL: Record<string, string> = { at_finance_intake: "Intake", at_doctor: "Clinical", at_finance_meds: "Finance Meds", at_pharmacy: "Pharmacy", completed: "Completed" };
// const vtL: Record<string, string> = { follow_up: "Follow-Up", tensao: "Tensão", consultation: "Consultation", treatment: "Treatment", medicine_pickup: "Med. Pickup", nurse: "Nursery", massage: "Massage" };
const stC: Record<string, string> = { at_finance_intake: "bg-orange-100 text-orange-700", at_doctor: "bg-blue-100 text-blue-700", at_finance_meds: "bg-purple-100 text-purple-700", at_pharmacy: "bg-teal-100 text-teal-700", completed: "bg-emerald-100 text-emerald-700" };

export default function DoctorDashboard() {
  const { user, userProfile } = useAuth();
  const { addToast } = useToast();
  const [active, setActive] = useState<Visit[]>([]);
  const [completed, setCompleted] = useState<Visit[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [tab, setTab] = useState<"appointments" | "history" | "lookup">("appointments");
  const [editId, setEditId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [pSearch, setPSearch] = useState("");
  const [subjective, setSubjective] = useState("");
  const [objective, setObjective] = useState("");
  const [selDiag, setSelDiag] = useState<string[]>([]);
  const [selRx, setSelRx] = useState<string[]>([]);
  const [selDev, setSelDev] = useState<string[]>([]);
  const [medCost, setMedCost] = useState("");
  const [nextDestinations, setNextDestinations] = useState<string[]>(["pharmacy"]);
  const [bp, setBp] = useState("");
  const [hr, setHr] = useState("");
  const [temp, setTemp] = useState("");
  const [saving, setSaving] = useState(false);
  const [pNoteInput, setPNoteInput] = useState("");
  const [showFundsModal, setShowFundsModal] = useState(false);
  const [reqAmt, setReqAmt] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [patientVisitHistory, setPatientVisitHistory] = useState<Visit[]>([]);
  const [nurseInstructions, setNurseInstructions] = useState("");
  const [selectedMassageServices, setSelectedMassageServices] = useState<string[]>([]);
  const isFirstLoadActive = useRef(true);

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
      addToast({ type: "success", message: "Funds request sent to IT Support/Admin." });
      setReqAmt(""); setReqReason(""); setShowFundsModal(false);
    } catch (e) {
      addToast({ type: "error", message: "Failed to send request." });
    }
  };

  const toggleAvailability = async () => {
    if (!user) return;
    try {
      await updateDoc(doc(db, "users", user.uid), {
        available: !userProfile?.available,
      });
      addToast({
        type: "success",
        message: `You are now ${userProfile?.available ? "unavailable" : "available"}.`,
      });
    } catch (e) {
      addToast({ type: "error", message: "Unable to update availability. Please try again." });
    }
  };

  useEffect(() => {
    if (!user) return;
    const u1 = onSnapshot(query(collection(db, "visits"), where("assignedDoctorId", "==", user.uid), where("status", "==", "at_doctor")), async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, VISIT_SENSITIVE)));
      setActive(list);

      if (!isFirstLoadActive.current) {
        s.docChanges().forEach(change => {
          if (change.type === 'added') {
            notifyStaff("Patient Assigned", "A new patient has been assigned to your queue.");
            addToast({ type: "info", message: "New patient assigned to you!" });
          }
        });
      }
      isFirstLoadActive.current = false;
    });

    // Pre-populate vitals when starting a session
    if (editId) {
      const v = active.find(x => x.id === editId);
      if (v) {
        setBp(v.bp as string || "");
        setHr(v.hr as string || "");
        setTemp(v.temp as string || "");
        setMedCost(String(v.medicationPrice || ""));
      }
    }

    const u2 = onSnapshot(query(collection(db, "visits"), where("assignedDoctorId", "==", user.uid), where("status", "in", ["at_finance_meds", "at_pharmacy", "at_nurse", "at_massage", "completed"])), async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, VISIT_SENSITIVE)));
      setCompleted(list.sort((a,b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)));
    });
    const u3 = onSnapshot(collection(db, "patients"), async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, PATIENT_SENSITIVE)));
      setPatients(list);
    });
    return () => { u1(); u2(); u3(); };
  }, [user]);

  // Load patient visit history when viewing patient details
  useEffect(() => {
    if (!viewingId) {
      setPatientVisitHistory([]);
      return;
    }
    const unsubscribe = onSnapshot(query(collection(db, "visits"), where("patientId", "==", viewingId), orderBy("createdAt", "desc")), async (snapshot) => {
      const visits = await Promise.all(snapshot.docs.map(async (d) => decryptObject({ id: d.id, ...d.data() } as any, VISIT_SENSITIVE)));
      setPatientVisitHistory(visits);
    });
    return () => unsubscribe();
  }, [viewingId]);

  const handleFinish = async (vid: string) => {
    if (selDiag.length === 0) { addToast({ type: "error", message: "Diagnosis required" }); return; }
    setSaving(true);
    const combined = [subjective ? `S: ${subjective}` : "", objective ? `O: ${objective}` : "", bp ? `BP: ${bp}` : "", hr ? `HR: ${hr}` : "", temp ? `T: ${temp}` : ""].filter(Boolean).join("\n");
    const rxText = selRx.join(", ") + (selDev.length > 0 ? " | Devices: " + selDev.join(", ") : "");
    const targetStatus = nextDestinations.includes("discharge") && nextDestinations.length === 1 ? "completed" : "at_finance_meds"; 
    const clinicalDestinations = nextDestinations.filter(d => d !== 'discharge').map(d => d === 'nurse' ? 'at_nurse' : d === 'massage' ? 'at_massage' : d === 'pharmacy' ? 'at_pharmacy' : d);

    try {
      const updateData: any = {
        diagnosis: await encryptPHI(selDiag.join(", ")), 
        prescription: await encryptPHI(rxText), 
        notes: await encryptPHI(combined),
        medicationPrice: nextDestinations.includes("discharge") && nextDestinations.length === 1 ? 0 : (parseFloat(medCost) || 0), 
        destinations: clinicalDestinations,
        bp, hr, temp,
        status: targetStatus, 
        consultationFinishedAt: serverTimestamp()
      };
      
      // Add role-specific instructions
      if (nextDestinations.includes("nurse") && nurseInstructions.trim()) {
        updateData.nurseInstructions = await encryptPHI(nurseInstructions.trim());
      }
      if (nextDestinations.includes("massage") && selectedMassageServices.length > 0) {
        updateData.massageServicesList = selectedMassageServices;
      }
      
      await updateDoc(doc(db, "visits", vid), updateData);
      await logAudit(user?.uid || "", userProfile?.name || "", "FINISH_CONSULTATION", vid);
      setEditId(null);
      setNurseInstructions("");
      setSelectedMassageServices([]);
      setSubjective("");
      setObjective("");
      setSelDiag([]);
      setSelRx([]);
      setSelDev([]);
      setBp("");
      setHr("");
      setTemp("");
      setMedCost("");
      setNextDestinations(["pharmacy"]);
      addToast({ type: "success", message: "Clinical record updated." });
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  const addPNote = async (pid: string, note?: string) => {
    const final = note || pNoteInput; if (!final.trim()) return;
    const pRef = doc(db, "patients", pid); const pSnap = await getDoc(pRef); if (!pSnap.exists()) return;
    const notes = [...(pSnap.data().medicalNotes || []), `${new Date().toLocaleDateString()} [Dr. ${userProfile?.name}]: ${final.trim()}`];
    await updateDoc(pRef, { medicalNotes: notes }); setPNoteInput(""); addToast({ type: "success", message: "Note added" });
  };

  const getP = (pid: string) => patients.find(p => p.id === pid) || { firstName: "Unknown", lastName: "" };
  const ic = "w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand/15 outline-none font-bold";

  return (
    <div className="max-w-6xl mx-auto pb-20 animate-in fade-in duration-500">
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div><h2 className="text-2xl font-black text-slate-900 tracking-tight">Clinical Duty</h2><p className="text-sm font-bold text-slate-400">Dr. {userProfile?.name} · Ready for Patients</p></div>
        <div className="flex flex-wrap gap-3 bg-slate-100 p-1.5 rounded-2xl shadow-inner shrink-0 overflow-x-auto no-scrollbar">
          {['appointments', 'history', 'lookup'].map(t => (<button key={t} onClick={() => setTab(t as any)} className={`px-6 py-2.5 rounded-xl text-sm font-black transition-all whitespace-nowrap ${tab === t ? "bg-white text-brand shadow-md scale-[1.02]" : "text-slate-500 hover:text-slate-700"}`}>{t.toUpperCase()}</button>))}
          {userProfile?.role === 'doctor' && (
            <button onClick={toggleAvailability} className={`px-5 py-2.5 rounded-xl text-sm font-black transition-all ${userProfile?.available ? 'bg-emerald-600 text-white shadow-lg' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'}`}>
              {userProfile?.available ? <><ToggleRight className="inline h-4 w-4 mr-2" /> AVAILABLE</> : <><ToggleLeft className="inline h-4 w-4 mr-2" /> UNAVAILABLE</>}
            </button>
          )}
          <button onClick={() => setShowFundsModal(true)} className="ml-2 bg-emerald-500/10 text-emerald-600 px-6 py-2.5 rounded-xl text-sm font-black hover:bg-emerald-500 hover:text-white transition-all whitespace-nowrap">
            REQUEST FUNDS
          </button>
        </div>
      </div>

      {tab === "appointments" && (
        <div className="space-y-6">
          {active.length === 0 ? <div className="card p-24 text-center text-slate-300 flex flex-col items-center gap-4"><Stethoscope className="h-16 w-16 opacity-10 animate-float" /><p className="font-black uppercase tracking-widest opacity-30 text-xl">Queue is empty</p></div> : active.map(v => {
            const p = getP(v.patientId);
            return (
              <div key={v.id} className={`card overflow-hidden border-2 transition-all ${editId === v.id ? 'border-brand ring-4 ring-brand/5 shadow-2xl' : 'border-transparent hover:border-slate-100'}`}>
                <div className="p-6 sm:p-10">
                  <div className="flex flex-col md:flex-row justify-between items-start gap-6">
                    <div className="flex gap-4">
                      <div className="bg-brand/10 p-4 rounded-3xl shrink-0"><User className="h-8 w-8 text-brand" /></div>
                      <div>
                        <h4 className="text-2xl font-black text-slate-800 leading-tight truncate">{p.firstName} {p.lastName}</h4>
                          <div className="mt-2 flex gap-2"><span className="text-[10px] font-black bg-orange-50 text-orange-600 px-2 py-0.5 rounded-lg uppercase tracking-widest">Reason: <DecryptedText text={v.reasonForVisit} fallback="General" /></span></div>
                          {v.internalStaffNotes && <div className="mt-4 bg-slate-50 border-l-4 border-slate-300 p-3 rounded-r-xl font-bold text-[11px] text-slate-500 italic shadow-sm">"<DecryptedText text={v.internalStaffNotes as string} />"</div>}
                      </div>
                    </div>
                    {editId !== v.id && <button onClick={() => setEditId(v.id)} className="bg-brand text-white px-10 py-4 rounded-2xl font-black shadow-xl hover:scale-105 active:scale-95 transition-all">START SESSION</button>}
                  </div>
                  {editId === v.id && (
                    <div className="mt-10 space-y-10 animate-in slide-in-from-top-4 duration-500">
                      {/* Reception Data Section */}
                      <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-[24px] border-2 border-amber-200 p-8 space-y-6">
                        <h5 className="font-black text-sm uppercase tracking-widest text-amber-900 flex items-center gap-2">📋 Patient Data from Reception</h5>
                        
                        {/* Patient Personal Information */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                          <div className="bg-white p-4 rounded-xl border border-amber-100">
                            <p className="text-[10px] font-black text-amber-600 uppercase mb-1">Age</p>
                            <p className="font-black text-amber-900">{v.age || 'N/A'}</p>
                          </div>
                          <div className="bg-white p-4 rounded-xl border border-amber-100">
                            <p className="text-[10px] font-black text-amber-600 uppercase mb-1">Height</p>
                            <p className="font-black text-amber-900">{v.height ? `${v.height} cm` : 'N/A'}</p>
                          </div>
                          <div className="bg-white p-4 rounded-xl border border-amber-100">
                            <p className="text-[10px] font-black text-amber-600 uppercase mb-1">Weight</p>
                            <p className="font-black text-amber-900">{v.weight ? `${v.weight} kg` : 'N/A'}</p>
                          </div>
                          <div className="bg-white p-4 rounded-xl border border-amber-100">
                            <p className="text-[10px] font-black text-amber-600 uppercase mb-1">Gender</p>
                            <p className="font-black text-amber-900">{p.gender || 'N/A'}</p>
                          </div>
                        </div>

                        {/* Vital Signs from Reception */}
                        <div className="bg-white rounded-xl border border-amber-100 p-5 space-y-3">
                          <p className="text-[10px] font-black text-amber-600 uppercase">Vital Signs (Reception)</p>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div className="bg-amber-50 p-3 rounded-lg">
                              <p className="text-[9px] font-bold text-amber-600 uppercase mb-1">BP</p>
                              <p className="font-black text-amber-900">{v.bpHigh}/{v.bpLow || 'N/A'}</p>
                            </div>
                            <div className="bg-amber-50 p-3 rounded-lg">
                              <p className="text-[9px] font-bold text-amber-600 uppercase mb-1">Pulse</p>
                              <p className="font-black text-amber-900">{v.pulse || 'N/A'}</p>
                            </div>
                            <div className="bg-amber-50 p-3 rounded-lg">
                              <p className="text-[9px] font-bold text-amber-600 uppercase mb-1">Temperature</p>
                              <p className="font-black text-amber-900">{v.temp || 'N/A'}</p>
                            </div>
                            <div className="bg-amber-50 p-3 rounded-lg">
                              <p className="text-[9px] font-bold text-amber-600 uppercase mb-1">Phone</p>
                              <p className="font-black text-amber-900 text-xs"><DecryptedText text={p.phone} fallback="N/A" /></p>
                            </div>
                          </div>
                        </div>

                        {/* Services Requested */}
                        {v.serviceTypes && v.serviceTypes.length > 0 && (
                          <div className="bg-white rounded-xl border border-amber-100 p-5 space-y-3">
                            <p className="text-[10px] font-black text-amber-600 uppercase">Services Requested</p>
                            <div className="flex flex-wrap gap-2">
                              {v.serviceTypes.map((svc, i) => (
                                <span key={i} className="bg-amber-100 text-amber-900 px-3 py-1.5 rounded-lg text-xs font-black uppercase">{svc.replace(/_/g, ' ')}</span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Initial Diagnoses from Reception */}
                        {v.diagnosisList && v.diagnosisList.length > 0 && (
                          <div className="bg-white rounded-xl border border-amber-100 p-5 space-y-3">
                            <p className="text-[10px] font-black text-amber-600 uppercase">Initial Analysis from Reception</p>
                            <div className="flex flex-wrap gap-2">
                              {v.diagnosisList.map((diag, i) => (
                                <span key={i} className="bg-amber-100 text-amber-900 px-3 py-1.5 rounded-lg text-xs font-bold">{diag}</span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Reception Notes */}
                        {v.internalStaffNotes && (
                          <div className="bg-white rounded-xl border border-amber-100 p-5">
                            <p className="text-[10px] font-black text-amber-600 uppercase mb-3">Reception Notes</p>
                            <div className="bg-amber-50 p-4 rounded-lg border-l-4 border-amber-300">
                              <p className="text-sm font-bold text-amber-900 italic"><DecryptedText text={v.internalStaffNotes as string} fallback="No notes" /></p>
                            </div>
                          </div>
                        )}

                        {/* Patient Personal Details from Reception */}
                        <div className="bg-white rounded-xl border border-amber-100 p-5 space-y-3">
                          <p className="text-[10px] font-black text-amber-600 uppercase mb-3">Personal Information</p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                            <div className="bg-amber-50 p-3 rounded-lg">
                              <p className="text-[9px] font-black text-amber-600 uppercase mb-1">DOB</p>
                              <p className="font-bold text-amber-900"><DecryptedText text={p.dob} fallback="N/A" /></p>
                            </div>
                            <div className="bg-amber-50 p-3 rounded-lg">
                              <p className="text-[9px] font-black text-amber-600 uppercase mb-1">Nationality</p>
                              <p className="font-bold text-amber-900">{p.nationality || 'N/A'}</p>
                            </div>
                            <div className="bg-amber-50 p-3 rounded-lg">
                              <p className="text-[9px] font-black text-amber-600 uppercase mb-1">Blood Type</p>
                              <p className="font-bold text-amber-900">{p.bloodType || 'N/A'}</p>
                            </div>
                            <div className="bg-amber-50 p-3 rounded-lg">
                              <p className="text-[9px] font-black text-amber-600 uppercase mb-1">NIF</p>
                              <p className="font-bold text-amber-900"><DecryptedText text={p.nif} fallback="N/A" /></p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Doctor's Clinical Assessment */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                        <div className="space-y-6">
                          <h5 className="font-black text-xs uppercase tracking-widest text-slate-800 border-b pb-2 flex items-center gap-2"><FileText className="h-4 w-4" /> Vitals & Assessment</h5>
                          <div className="grid grid-cols-3 gap-3">
                            {[{l:"BP",v:bp,s:setBp},{l:"HR",v:hr,s:setHr},{l:"Temp",v:temp,s:setTemp}].map(f=>(<div key={f.l}><label className="text-[10px] font-black text-slate-400 uppercase ml-1">{f.l}</label><input type="text" value={f.v} onChange={e=>f.s(e.target.value)} className={ic} /></div>))}
                          </div>
                          <textarea placeholder="Subjective complaints..." value={subjective} onChange={e=>setSubjective(e.target.value)} className={`${ic} h-24`} />
                          <textarea placeholder="Objective findings..." value={objective} onChange={e=>setObjective(e.target.value)} className={`${ic} h-24`} />
                        </div>
                        <div className="space-y-6">
                          <h5 className="font-black text-xs uppercase tracking-widest text-slate-800 border-b pb-2 flex items-center gap-2"><Pill className="h-4 w-4" /> Diagnosis & Plan</h5>
                          <SearchableDropdown label="Primary Diagnosis List" options={DIAGNOSIS_ITEMS} selected={selDiag} onChange={setSelDiag} placeholder="Select..." />
                          <SearchableDropdown label="Medications List" options={PRESCRIPTION_ITEMS} selected={selRx} onChange={setSelRx} placeholder="Select..." />
                          <SearchableDropdown label="Treatment/Devices" options={DEVICE_ITEMS} selected={selDev} onChange={setSelDev} placeholder="Select..." />
                        </div>
                      </div>
                      <div className="p-8 bg-slate-900 rounded-[32px] text-white shadow-2xl grid grid-cols-1 md:grid-cols-2 gap-10">
                         <div className="space-y-4 text-right order-last md:order-first">
                            <label className="text-xs font-black text-teal-400 uppercase tracking-widest block">Cost for Finance Billing (Kz)</label>
                            <div className="relative"><DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 h-8 w-8 text-teal-400/30" /><input type="number" value={medCost} onChange={e=>setMedCost(e.target.value)} className="w-full pl-16 pr-8 py-6 bg-white/5 border-2 border-white/10 rounded-3xl font-black text-4xl focus:border-teal-400 outline-none text-white text-right" /></div>
                         </div>
                         <div className="space-y-4">
                            <label className="text-xs font-black text-teal-400 uppercase tracking-widest">Referral Destination</label>
                            <div className="grid grid-cols-2 gap-2">
                               {([{id:"pharmacy",l:"Phar",i:Pill},{id:"nurse",l:"Nur",i:Activity},{id:"massage",l:"Mass",i:Heart},{id:"discharge",l:"Home",i:CheckCircle2}] as const).map(d => (
                                  <button 
                                    key={d.id} 
                                    type="button" 
                                    onClick={() => {
                                      if (nextDestinations.includes(d.id)) {
                                        setNextDestinations(nextDestinations.filter(x => x !== d.id));
                                      } else {
                                        setNextDestinations([...nextDestinations, d.id]);
                                      }
                                    }} 
                                    className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all ${nextDestinations.includes(d.id) ? 'border-teal-400 bg-teal-400/20 text-white' : 'border-white/10 bg-white/5 text-white/40'}`}
                                  >
                                    <d.i className="h-4 w-4" />
                                    <span className="text-[10px] font-black uppercase">{d.l}</span>
                                  </button>
                               ))}
                            </div>
                         </div>
                      </div>

                      {/* Role-Specific Instructions */}
                      <div className="space-y-4 bg-indigo-50 border-2 border-indigo-200 rounded-2xl p-6">
                        <h5 className="font-black text-xs uppercase tracking-widest text-indigo-900">Treatment Instructions by Service</h5>
                        
                        {nextDestinations.includes("nurse") && (
                          <div>
                            <label className="text-[10px] font-black text-indigo-600 uppercase mb-2 block">Nursing Treatment Instructions (Only Nurse will see this)</label>
                            <textarea 
                              placeholder="E.g., Record blood pressure every 2 hours, monitor for complications, perform wound care..." 
                              value={nurseInstructions} 
                              onChange={e => setNurseInstructions(e.target.value)} 
                              className={`${ic} h-20`}
                            />
                          </div>
                        )}

                        {nextDestinations.includes("massage") && (
                          <div>
                            <label className="text-[10px] font-black text-indigo-600 uppercase mb-2 block">Massage Services to Perform</label>
                            <SearchableDropdown 
                              label="" 
                              options={MASSAGE_SERVICES} 
                              selected={selectedMassageServices} 
                              onChange={setSelectedMassageServices} 
                              placeholder="Select massage services..."
                            />
                          </div>
                        )}

                        {nextDestinations.includes("pharmacy") && (
                          <div className="bg-teal-50 p-4 rounded-lg border border-teal-200">
                            <p className="text-[10px] font-black text-teal-600 uppercase mb-2">Pharmacy Medications</p>
                            <p className="text-sm font-bold text-teal-700">{selRx.length > 0 ? selRx.join(", ") : "No medications selected"}</p>
                          </div>
                        )}
                      </div>

                      <div className="flex gap-4"><button onClick={() => handleFinish(v.id)} disabled={saving} className="flex-[2] bg-brand text-white py-6 rounded-[28px] font-black text-xl shadow-xl active:scale-95 transition-all">FINISH & SEND TO FINANCE</button><button onClick={() => setEditId(null)} className="flex-1 px-8 text-slate-400 font-black uppercase tracking-widest hover:text-red-500 transition-colors">Cancel</button></div>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {tab === "history" && (
        <div className="card overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-sm table-prose">
          <thead><tr><th>Time</th><th>Patient</th><th>Diagnosis</th><th>Sent To</th><th className="text-right">Action</th></tr></thead>
          <tbody>{completed.map(v => {
            const p = getP(v.patientId);
            return (
              <tr key={v.id} className="hover:bg-slate-50 transition-colors group">
                <td className="text-slate-400 font-bold whitespace-nowrap">{v.createdAt?.toDate?.()?.toLocaleTimeString()}</td>
                <td className="font-black text-slate-800">{p.firstName} {p.lastName}</td>
                <td className="max-w-xs truncate font-bold text-slate-600"><DecryptedText text={String(v.diagnosis || '')} /></td>
                <td><span className={`text-[10px] font-black px-2.5 py-1 rounded-lg ${stC[v.status] || 'bg-slate-100 text-slate-400'}`}>{stL[v.status] || v.status}</span></td>
                <td className="text-right flex items-center justify-end gap-3">
                  <button onClick={() => { setViewingId(v.patientId); setTab("lookup"); }} className="p-2 bg-slate-100 text-slate-400 hover:text-brand rounded-xl transition-all shadow-sm"><Eye className="h-4 w-4" /></button>
                  <div className="flex gap-1 items-center bg-slate-50 p-1 rounded-xl border"><input type="text" placeholder="Add note..." className="text-[9px] px-2 py-1 bg-transparent outline-none w-20" onKeyDown={e => { if (e.key === 'Enter') { addPNote(v.patientId, (e.target as HTMLInputElement).value); (e.target as HTMLInputElement).value = ''; } }} /><Plus className="h-3 w-3 text-slate-300 mr-1" /></div>
                </td>
              </tr>
            )
          })}</tbody>
        </table></div></div>
      )}

      {tab === "lookup" && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 animate-in fade-in duration-500">
          <div className="lg:col-span-2 card overflow-hidden">
            <div className="p-5 border-b bg-slate-50/50 flex items-center gap-3"><Search className="h-5 w-5 text-slate-300" /><input type="text" value={pSearch} onChange={e=>setPSearch(e.target.value)} placeholder="Patient directory search..." className="w-full bg-transparent font-bold outline-none" /></div>
            <div className="max-h-[600px] overflow-y-auto divide-y">{patients.filter(p=>`${p.firstName} ${p.lastName}`.toLowerCase().includes(pSearch.toLowerCase())).map(p => (<button key={p.id} onClick={() => setViewingId(p.id)} className={`w-full text-left p-5 transition-all ${viewingId === p.id ? "bg-brand/5 border-l-8 border-brand" : "border-l-8 border-transparent hover:bg-slate-50"}`}><p className="font-black text-slate-800 text-lg leading-tight">{p.firstName} {p.lastName}</p><p className="text-[10px] font-bold text-slate-400 uppercase mt-1">{p.dob}</p></button>))}</div>
          </div>
          <div className="lg:col-span-3">
            {viewingId ? (() => {
              const p = patients.find(pp=>pp.id===viewingId);
              return (<div className="card p-10 space-y-8 animate-in zoom-in-95">
                <div className="flex justify-between items-start border-l-8 border-accent pl-6"><h3 className="text-2xl font-black uppercase text-slate-900 leading-none">{p.firstName} {p.lastName}</h3><button onClick={() => setViewingId(null)} className="text-slate-300 hover:text-slate-500 transition-all"><X /></button></div>
                <div className="grid grid-cols-3 gap-6"><div className="bg-slate-50 p-4 rounded-3xl border border-slate-100"><p className="text-[10px] font-black text-slate-400 uppercase mb-1">DOB</p><p className="font-black text-slate-700">{p.dob}</p></div><div className="bg-slate-50 p-4 rounded-3xl border border-slate-100"><p className="text-[10px] font-black text-slate-400 uppercase mb-1">Blood Type</p><p className="font-black text-red-600">{p.bloodType || 'N/A'}</p></div><div className="bg-slate-50 p-4 rounded-3xl border border-slate-100"><p className="text-[10px] font-black text-slate-400 uppercase mb-1">NIF</p><p className="font-black text-slate-700">{p.nif || 'N/A'}</p></div></div>
                
                {/* Treatment History */}
                {patientVisitHistory.length > 0 && (
                  <div className="space-y-4 border-t pt-8">
                    <h5 className="font-black text-xs uppercase tracking-widest text-blue-600 flex items-center gap-3"><Activity className="h-4 w-4" /> COMPLETE TREATMENT HISTORY</h5>
                    <div className="space-y-4 max-h-[650px] overflow-y-auto pr-2">
                      {patientVisitHistory.map((visit, idx) => (
                        <div key={visit.id} className="p-5 bg-gradient-to-br from-slate-50 to-slate-100 border border-slate-200 rounded-[20px] shadow-sm space-y-3">
                          <div className="flex justify-between items-start">
                            <div>
                              <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">Visit #{patientVisitHistory.length - idx}</p>
                              <p className="text-xs font-bold text-slate-600">{visit.createdAt?.toDate?.()?.toLocaleDateString()} at {visit.createdAt?.toDate?.()?.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</p>
                            </div>
                            <span className={`text-[9px] font-black px-2.5 py-1 rounded-lg whitespace-nowrap ${stC[visit.status] || 'bg-slate-100 text-slate-400'}`}>{stL[visit.status] || visit.status}</span>
                          </div>

                          {/* Service Type & Reason */}
                          <div className="grid grid-cols-2 gap-2">
                            {visit.reasonForVisit && (
                              <div className="bg-white p-3 rounded-lg border border-slate-100">
                                <p className="text-[8px] font-black text-slate-400 uppercase mb-1">Reason for Visit</p>
                                <p className="text-[10px] font-bold text-slate-700"><DecryptedText text={visit.reasonForVisit as string} fallback="General" /></p>
                              </div>
                            )}
                            {visit.serviceTypes && visit.serviceTypes.length > 0 && (
                              <div className="bg-white p-3 rounded-lg border border-slate-100">
                                <p className="text-[8px] font-black text-slate-400 uppercase mb-1">Services</p>
                                <p className="text-[10px] font-bold text-slate-700">{visit.serviceTypes.join(", ")}</p>
                              </div>
                            )}
                          </div>

                          {/* Vitals from this stage */}
                          {(visit.bp || visit.bpHigh || visit.bpLow || visit.pulse || visit.hr || visit.temp || visit.weight) ? (
                            <div className="bg-white p-3 rounded-lg border-l-4 border-cyan-400">
                              <p className="text-[8px] font-black text-cyan-600 uppercase mb-2">Vital Signs Recorded</p>
                              <div className="grid grid-cols-3 gap-2 text-[9px]">
                                {(visit.bpHigh || visit.bp) ? <div><span className="font-black text-slate-500">BP High:</span> <span className="font-bold text-slate-700">{String(visit.bpHigh || visit.bp)}</span></div> : null}
                                {visit.bpLow ? <div><span className="font-black text-slate-500">BP Low:</span> <span className="font-bold text-slate-700">{String(visit.bpLow)}</span></div> : null}
                                {(visit.hr || visit.pulse) ? <div><span className="font-black text-slate-500">Pulse:</span> <span className="font-bold text-slate-700">{String(visit.hr || visit.pulse)}</span></div> : null}
                                {visit.temp ? <div><span className="font-black text-slate-500">Temp:</span> <span className="font-bold text-slate-700">{String(visit.temp)}°C</span></div> : null}
                                {visit.weight ? <div><span className="font-black text-slate-500">Weight:</span> <span className="font-bold text-slate-700">{String(visit.weight)}kg</span></div> : null}
                              </div>
                            </div>
                          ) : null}

                          {/* Diagnosis & Treatment */}
                          {(visit.diagnosis || visit.diagnosisList?.length) && (
                            <div className="bg-white p-3 rounded-lg border-l-4 border-red-400">
                              <p className="text-[8px] font-black text-red-600 uppercase mb-2">Diagnosis</p>
                              <p className="text-[10px] font-bold text-slate-700"><DecryptedText text={visit.diagnosis as string || visit.diagnosisList?.join(", ") || ""} fallback="N/A" /></p>
                            </div>
                          )}

                          {/* Prescription */}
                          {visit.prescription && (
                            <div className="bg-white p-3 rounded-lg border-l-4 border-green-400">
                              <p className="text-[8px] font-black text-green-600 uppercase mb-2">Medications & Devices</p>
                              <p className="text-[10px] font-bold text-slate-700"><DecryptedText text={visit.prescription as string} fallback="N/A" /></p>
                            </div>
                          )}

                          {/* Staff Notes & Observations */}
                          {visit.internalStaffNotes && (
                            <div className="bg-white p-3 rounded-lg border-l-4 border-purple-400">
                              <p className="text-[8px] font-black text-purple-600 uppercase mb-2">Staff Observations</p>
                              <p className="text-[10px] font-bold text-slate-700 italic"><DecryptedText text={visit.internalStaffNotes as string} fallback="No notes" /></p>
                            </div>
                          )}

                          {/* Clinical Notes */}
                          {visit.notes && (
                            <div className="bg-white p-3 rounded-lg border-l-4 border-indigo-400">
                              <p className="text-[8px] font-black text-indigo-600 uppercase mb-2">Clinical Notes</p>
                              <p className="text-[10px] font-bold text-slate-700"><DecryptedText text={visit.notes as string} fallback="No notes" /></p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Medical Notes */}
                <div className="space-y-4 border-t pt-8"><h5 className="font-black text-xs uppercase tracking-widest text-brand flex items-center gap-3"><ClipboardList className="h-4 w-4" /> Lifetime Medical Records</h5>
                  <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2">{(p.medicalNotes || []).slice().reverse().map((n: string, i: number) => <div key={i} className="p-5 bg-white border border-slate-100 rounded-[24px] shadow-sm"><p className="text-sm font-bold text-slate-700 leading-relaxed italic">{n}</p></div>)}</div>
                  <div className="pt-6 flex gap-3"><input type="text" value={pNoteInput} onChange={e=>setPNoteInput(e.target.value)} placeholder="Type new clinical entry..." className="w-full px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl outline-none focus:ring-4 focus:ring-brand/10 font-bold shadow-inner" /><button onClick={() => addPNote(viewingId)} disabled={!pNoteInput.trim()} className="bg-brand text-white px-8 rounded-2xl font-black uppercase text-[10px] shadow-xl disabled:opacity-40 hover:scale-105 active:scale-95 transition-all">Add Note</button></div>
                </div>
              </div>);
            })() : <div className="card p-24 text-center text-slate-300 flex flex-col items-center gap-4"><Search className="h-16 w-16 opacity-10 animate-float" /><p className="font-black uppercase tracking-[0.2em] opacity-30 text-xl text-center">Select patient for records</p></div>}
          </div>
        </div>
      )}
      {/* Funds Request Modal */}
      {showFundsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-start sm:items-center justify-center p-4 animate-in fade-in duration-300 overflow-y-auto">
          <div className="bg-white rounded-[32px] shadow-2xl max-w-md w-full p-8 sm:p-10 animate-in zoom-in-95 duration-300 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <h3 className="text-2xl font-black text-slate-900 mb-6 uppercase tracking-tight">Request Funds</h3>
            <div className="space-y-6">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Requested Amount (Kz)</label>
                <div className="relative mt-1">
                  <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-300" />
                  <input type="number" value={reqAmt} onChange={e=>setReqAmt(e.target.value)} placeholder="0.00" className={`${ic} pl-12 h-14 text-xl`} />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Reason for Request</label>
                <textarea value={reqReason} onChange={e=>setReqReason(e.target.value)} placeholder="Explain why funds are needed..." className={`${ic} mt-1 h-32 resize-none pt-4`} />
              </div>
              <button onClick={handleRequestFunds} disabled={!reqAmt || !reqReason} className="w-full bg-brand text-white py-5 rounded-[20px] font-black shadow-xl active:scale-95 transition-all">SEND REQUEST TO ADMIN →</button>
              <button onClick={() => setShowFundsModal(false)} className="w-full text-slate-400 font-bold text-xs uppercase tracking-widest pt-2">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
