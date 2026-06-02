import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  collection, onSnapshot, query, orderBy, serverTimestamp, addDoc, type Timestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { Search, Activity, PlusCircle, DollarSign, AlertCircle, Clock, ArrowRight } from "lucide-react";
import SearchableDropdown from "../components/SearchableDropdown";
import { DIAGNOSIS_ITEMS } from "../constants/medicalData";
import { encryptPHI, decryptObject } from "../utils/security";

interface Patient { 
  id: string; 
  firstName: string; 
  lastName: string; 
  dob: string; 
  phone: string; 
  gender?: string; 
  address?: string; 
  outstandingBalance: number; 
  bloodType?: string; 
  allergies?: string; 
  medicalNotes?: string[]; 
  nif?: string; 
  parentsNames?: string; 
  placeOfBirth?: string; 
  province?: string; 
  municipality?: string; 
  district?: string; 
  houseNo?: string; 
  nationality?: string;
  height?: string;
  weight?: string;
  bpHigh?: string;
  bpLow?: string;
  pulse?: string;
  temperature?: string;
  medicalConditions?: string[];
}
interface Visit { id: string; patientId: string; type: string; types?: string[]; status: string; createdAt: Timestamp; reasonForVisit?: string; internalStaffNotes?: string; price: number }

// const vtL: Record<string, string> = {
//   follow_up: "Follow-Up",
//   tensao: "Consulta de Açúcar",
//   consultation: "Consulta Geral",
//   treatment: "Treatment",
//   medicine_pickup: "Med. Pickup",
//   nurse: "Nursery",
//   massage: "Massage",
//   consulta_acucar: "Consulta de Açúcar",
//   massagem_capacete: "Massagem: Capacete",
//   massagem_intoxicacao_detox: "Massagem: INTOXICAÇÃO / DETOX",
//   massagem_parathus_chinela: "Massagem: Parathus (Chinela)",
//   massagem_secador: "Massagem: Secador",
//   massagem_vibro_novo: "Massagem: Vibro Novo",
//   massagem_vibro_quente: "Massagem: Vibro Quente",
//   massagem_scanner: "Massagem: Scanner",
//   massagem_cataplasme: "Massagem: Cataplasme",
//   massagem_tapeta: "Massagem: Tapeta",
//   massagem_ventosa: "Massagem: Ventosa",
//   periodo_observacao_5_dias: "Período da Observação (5 Dias)",
//   periodo_observacao_diaria: "Período da Observação Diária",
//   internamento: "Internamento",
//   cha_bulan: "Chá Bulan"
// };
// const stL: Record<string, string> = { at_finance_intake: "Awaiting Intake (Finance)", at_doctor: "With Doctor", at_nurse: "With Nurse", at_massage: "In Massage", at_finance_meds: "Medication Billing (Finance)", at_pharmacy: "Pharmacy Collection", completed: "Completed" };
// const stC: Record<string, string> = { at_finance_intake: "bg-orange-100 text-orange-700", at_doctor: "bg-blue-100 text-blue-700", at_nurse: "bg-indigo-100 text-indigo-700", at_massage: "bg-teal-100 text-teal-700", at_finance_meds: "bg-purple-100 text-purple-700", at_pharmacy: "bg-emerald-100 text-emerald-700", completed: "bg-slate-100 text-slate-700" };

const PATIENT_SENSITIVE = ['firstName', 'lastName', 'dob', 'phone', 'address', 'nif', 'placeOfBirth', 'parentsNames', 'allergies'];
const VISIT_SENSITIVE = ['reasonForVisit', 'internalStaffNotes'];

// const MEDICAL_CONDITIONS = [
//   "Meningite", "Gripe", "Tuberculose/Pneumonia",
//   "Dor da Coluna", "Dor de Ouvido", "Hemorragia", "Tumor Benigno",
//   "Hemorróides Interna", "Hemorróides Externa", "Mama do Útero", "Úlcera do Estômago",
//   "Migraine", "Tosse", "Úlcera do Estômago"
// ];

export default function ReceptionistDashboard() {
  const { user, userProfile } = useAuth();
  const { addToast } = useToast();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [activeTab, setActiveTab] = useState<"register" | "directory" | "overview" | "history">("register");
  const [searchTerm, setSearchTerm] = useState("");
  
  // Funds Request State
  const [showFundsModal, setShowFundsModal] = useState(false);
  const [reqAmt, setReqAmt] = useState("");
  const [reqReason, setReqReason] = useState("");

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
      addToast({ type: "success", message: "Request sent to Admin." });
      setReqAmt(""); setReqReason(""); setShowFundsModal(false);
    } catch (e) {
      addToast({ type: "error", message: "Failed to send request." });
    }
  };
  
  const [firstName, setFirstName] = useState(""); const [lastName, setLastName] = useState(""); const [dob, setDob] = useState(""); const [phone, setPhone] = useState(""); const [gender, setGender] = useState(""); const [address, setAddress] = useState(""); const [nif, setNif] = useState(""); const [placeOfBirth, setPlaceOfBirth] = useState("");
  const [nationality, setNationality] = useState("Angolana"); const [province, setProvince] = useState(""); const [municipality, setMunicipality] = useState(""); const [district, setDistrict] = useState(""); const [houseNo, setHouseNo] = useState(""); const [parentsNames, setParentsNames] = useState("");
  const [age, setAge] = useState(""); const [height, setHeight] = useState(""); const [weight, setWeight] = useState(""); const [bpHigh, setBpHigh] = useState(""); const [bpLow, setBpLow] = useState(""); const [pulse, setPulse] = useState(""); const [temp, setTemp] = useState("");

  const [price, setPrice] = useState(""); const [notes, setNotes] = useState("");
  const [duplicatePatient, setDuplicatePatient] = useState<Patient | null>(null);
  const [selectedDiagnoses, setSelectedDiagnoses] = useState<string[]>([]);
  const [quickVisitP, setQuickVisitP] = useState<Patient | null>(null);
  const [selectedVisitTypes, setSelectedVisitTypes] = useState<string[]>(["consultation"]);
  const [priceMap, setPriceMap] = useState<Record<string, number>>({});
  const prevAutoPrice = useRef<number>(0);

  useEffect(() => { 
    const u1 = onSnapshot(collection(db, "patients"), async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, PATIENT_SENSITIVE)));
      setPatients(list.sort((a, b) => (a.lastName || "").localeCompare(b.lastName || "")));
    });
    const u2 = onSnapshot(query(collection(db, "visits"), orderBy("createdAt", "desc")), async (s) => {
      const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, VISIT_SENSITIVE)));
      setVisits(list);
    });
    const u3 = onSnapshot(query(collection(db, "visit_prices"), orderBy("type")), (s) => {
      const map: Record<string, number> = {};
      s.docs.forEach((d) => { map[d.id] = parseFloat(String(d.data().amount || 0)); });
      setPriceMap(map);
    });
    return () => { u1(); u2(); u3(); };
  }, []);

  useEffect(() => {
    if (selectedVisitTypes.length === 0) {
      return;
    }

    const calculatedPrice = selectedVisitTypes.reduce((sum, type) => sum + (priceMap[type] || 0), 0);
    const numericPrice = parseFloat(price) || 0;

    if (price === "" || numericPrice === prevAutoPrice.current || numericPrice === 0) {
      setPrice(String(calculatedPrice));
    }

    prevAutoPrice.current = calculatedPrice;
  }, [selectedVisitTypes, priceMap, price]);

  const executeRegistration = async () => {
    if (!firstName.trim() || !lastName.trim() || !phone.trim()) {
      addToast({ type: "error", message: "Please fill in the patient name and phone." });
      return;
    }

    try {
      const docRef = await addDoc(collection(db, "patients"), { 
        firstName: await encryptPHI(firstName), lastName: await encryptPHI(lastName), dob: await encryptPHI(dob), phone: await encryptPHI(phone), 
        gender, address: await encryptPHI(address), outstandingBalance: 0, medicalNotes: [], nif: await encryptPHI(nif), nationality, 
        placeOfBirth: await encryptPHI(placeOfBirth), province, municipality, district, houseNo, parentsNames: await encryptPHI(parentsNames)
      });
      const initialStatus = determineInitialStatus(selectedVisitTypes);
      await addDoc(collection(db, "visits"), { 
        patientId: docRef.id, type: selectedVisitTypes[0], serviceTypes: selectedVisitTypes, status: initialStatus, assignedDoctorId: "", price: parseFloat(price) || 0, 
        paymentStatus: "pending", internalStaffNotes: notes ? await encryptPHI(notes) : "", diagnosisList: selectedDiagnoses,
        age, height, weight, bpHigh, bpLow, pulse, temp, createdAt: serverTimestamp() 
      });
      addToast({ type: "success", message: "Patient registered successfully." });
      setFirstName(""); setLastName(""); setDob(""); setPhone(""); setPrice(""); setNotes(""); setSelectedVisitTypes(["consultation"]); setDuplicatePatient(null); setActiveTab("overview");
    } catch (err) {
      console.error(err);
      addToast({ type: "error", message: "Failed to register patient. Please verify the details and try again." });
    }
  };

  const regPatient = async (e: FormEvent) => {
    e.preventDefault();
    const existing = patients.find(p => p.firstName.toLowerCase() === firstName.toLowerCase() && p.lastName.toLowerCase() === lastName.toLowerCase() && p.phone === phone);
    if (existing) {
      setDuplicatePatient(existing);
      addToast({ type: "info", message: "This patient appears to already exist. Please verify before registering a duplicate." });
      return;
    }
    await executeRegistration();
  };

  const determineInitialStatus = (_types: string[]) => {
    // All patients now go to Finance first for billing and destination assignment
    return "at_finance_intake";
  };

  const startVisit = async (p: Patient) => {
    if (selectedVisitTypes.length === 0) {
      addToast({ type: "error", message: "Please select at least one service." });
      return;
    }

    try {
      const initialStatus = determineInitialStatus(selectedVisitTypes);
      await addDoc(collection(db, "visits"), { 
        patientId: p.id, type: selectedVisitTypes[0], serviceTypes: selectedVisitTypes, status: initialStatus, assignedDoctorId: "", 
        price: parseFloat(price) || priceMap[selectedVisitTypes[0]] || 0, paymentStatus: "pending", 
        internalStaffNotes: notes ? await encryptPHI(notes) : "", diagnosisList: selectedDiagnoses,
        age, height, weight, bpHigh, bpLow, pulse, temp, createdAt: serverTimestamp() 
      });
      setQuickVisitP(null); setPrice(""); setNotes(""); setSelectedVisitTypes(["consultation"]); setSelectedDiagnoses([]); setActiveTab("overview");
      addToast({ type: "success", message: "Visit created successfully." });
    } catch (err) {
      console.error(err);
      addToast({ type: "error", message: "Failed to create visit. Please try again." });
    }
  };

  const filtered = patients.filter(p => `${p.firstName} ${p.lastName}`.toLowerCase().includes(searchTerm.toLowerCase()) || p.phone.includes(searchTerm));
  const visitTypeOptions = [
    { value: "consultation", label: "CONSULTA GERAL" },
    { value: "consulta_acucar", label: "CONSULTA DE AÇÚCAR" },
    { value: "massagem_capacete", label: "MASSAGEM: Capacete" },
    { value: "massagem_intoxicacao_detox", label: "MASSAGEM: INTOXICAÇÃO / DETOX" },
    { value: "massagem_parathus_chinela", label: "MASSAGEM: Parathus (Chinela)" },
    { value: "massagem_secador", label: "MASSAGEM: Secador" },
    { value: "massagem_vibro_novo", label: "MASSAGEM: Vibro Novo" },
    { value: "massagem_vibro_quente", label: "MASSAGEM: Vibro Quente" },
    { value: "massagem_scanner", label: "MASSAGEM: Scanner" },
    { value: "massagem_cataplasme", label: "MASSAGEM: Cataplasme" },
    { value: "massagem_tapeta", label: "MASSAGEM: Tapeta" },
    { value: "massagem_ventosa", label: "MASSAGEM: Ventosa" },
    { value: "periodo_observacao_5_dias", label: "PERÍODO DA OBSERVAÇÃO (5 Dias)" },
    { value: "periodo_observacao_diaria", label: "PERÍODO DA OBSERVAÇÃO DIÁRIA" },
    { value: "internamento", label: "INTERNAMENTO" },
    { value: "cha_bulan", label: "Chá Bulan" },
    { value: "nurse", label: "Nurse" },
    { value: "massage", label: "Massage" },
    { value: "follow_up", label: "Follow-Up" },
    { value: "tensao", label: "Consulta de Açúcar" },
  ];
  const ic = "w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand/15 outline-none font-medium";

  return (
    <div className="max-w-6xl mx-auto pb-20 animate-in fade-in duration-500">
      <div className="mb-8 flex justify-between items-center">
        <div><h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Reception Portal</h2></div>
        <button onClick={() => setShowFundsModal(true)} className="bg-brand text-white px-6 py-3 rounded-xl font-bold text-xs uppercase shadow-lg hover:scale-105 transition-all">Request Funds</button>
      </div>
      <div className="flex bg-slate-200/50 p-1.5 rounded-2xl mb-8 overflow-x-auto no-scrollbar shadow-inner">
        {[{ id: "register", label: "Register", icon: PlusCircle }, { id: "directory", label: "Directory", icon: Search }, { id: "overview", label: "Status", icon: Activity }, { id: "history", label: "History", icon: Clock }].map((t) => (
          <button key={t.id} onClick={() => setActiveTab(t.id as any)} className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold transition-all ${activeTab === t.id ? "bg-white text-brand shadow-lg" : "text-slate-500"}`}>{t.label}</button>
        ))}
      </div>

      {activeTab === "register" && (
        <div className="card p-6 sm:p-8 animate-in zoom-in-95 duration-500">
          <div className="text-center mb-8 pb-4 border-b-2 border-brand">
            <h3 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">Consulta Médica e Análise Clínica</h3>
            <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-widest">Medicina Natural Moderna Angolana</p>
          </div>
          
          <form onSubmit={regPatient} className="space-y-6">
            {/* Section 1: Personal Data */}
            <section className="space-y-4">
              <h4 className="text-xs font-black text-brand uppercase tracking-widest border-b-2 border-brand pb-2">Dados Pessoais</h4>
              
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Nome completo</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input type="text" value={firstName} onChange={e => setFirstName(e.target.value)} required placeholder="Primeiro nome" className={ic} />
                  <input type="text" value={lastName} onChange={e => setLastName(e.target.value)} required placeholder="Apelido" className={ic} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Sexo</label>
                  <select value={gender} onChange={e => setGender(e.target.value)} className={ic}>
                    <option value="">Seleccionar</option>
                    <option value="male">Masculino</option>
                    <option value="female">Feminino</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Idade (ano)</label>
                  <input type="number" value={age} onChange={e => setAge(e.target.value)} placeholder="Anos" className={ic} />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Altura (Cm)</label>
                  <input type="number" value={height} onChange={e => setHeight(e.target.value)} placeholder="Cm" className={ic} />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Peso (Kgs)</label>
                  <input type="number" value={weight} onChange={e => setWeight(e.target.value)} placeholder="Kgs" className={ic} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Tensão: Alta</label>
                  <input type="text" value={bpHigh} onChange={e => setBpHigh(e.target.value)} placeholder="Alta" className={ic} />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Baixa</label>
                  <input type="text" value={bpLow} onChange={e => setBpLow(e.target.value)} placeholder="Baixa" className={ic} />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Pulso</label>
                  <input type="text" value={pulse} onChange={e => setPulse(e.target.value)} placeholder="Pulso" className={ic} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Temperatura</label>
                  <input type="text" value={temp} onChange={e => setTemp(e.target.value)} placeholder="Temperatura" className={ic} />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Natural de</label>
                  <input type="text" value={placeOfBirth} onChange={e => setPlaceOfBirth(e.target.value)} placeholder="Natural de" className={ic} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Nacionalidade</label>
                <input type="text" value={nationality} onChange={e => setNationality(e.target.value)} placeholder="Nacionalidade" className={ic} />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Filho (a) de</label>
                <input type="text" value={parentsNames} onChange={e => setParentsNames(e.target.value)} placeholder="Nome dos pais" className={ic} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Província de</label>
                  <input type="text" value={province} onChange={e => setProvince(e.target.value)} placeholder="Província" className={ic} />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Município de</label>
                  <input type="text" value={municipality} onChange={e => setMunicipality(e.target.value)} placeholder="Município" className={ic} />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Data de nascimento</label>
                  <input type="date" value={dob} onChange={e => setDob(e.target.value)} className={ic} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Residente no Bairro</label>
                  <input type="text" value={district} onChange={e => setDistrict(e.target.value)} placeholder="Bairro" className={ic} />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Rua</label>
                  <input type="text" value={address} onChange={e => setAddress(e.target.value)} placeholder="Rua" className={ic} />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Casa nº</label>
                  <input type="text" value={houseNo} onChange={e => setHouseNo(e.target.value)} placeholder="Nº" className={ic} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Telefone</label>
                <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} required placeholder="Telefone" className={ic} />
              </div>
            </section>

            {/* Section 3: Visit Details */}
            <section className="space-y-4 pt-6 border-t-2 border-brand">
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Serviços Solicitados (Múltipla Seleção)</label>
                <div className="space-y-2 max-h-60 overflow-y-auto border border-slate-200 rounded-xl p-3 bg-slate-50">
                  {visitTypeOptions.map(opt => (
                    <label key={opt.value} className="flex items-center gap-3 p-2 hover:bg-white cursor-pointer rounded-lg transition-colors">
                      <input type="checkbox" checked={selectedVisitTypes.includes(opt.value)} onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedVisitTypes((prev) => prev.includes(opt.value) ? prev : [...prev, opt.value]);
                        } else {
                          setSelectedVisitTypes((prev) => prev.filter(t => t !== opt.value));
                        }
                      }} className="w-4 h-4 rounded" />
                      <span className="text-sm font-bold text-slate-700">{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <textarea placeholder="Notas Adicionais (Opcional)" value={notes} onChange={e => setNotes(e.target.value)} className={`${ic} h-20 border-slate-200 font-normal`} />
              
              <div className="grid grid-cols-1 gap-6">
                <SearchableDropdown label="Análise/Razões" options={DIAGNOSIS_ITEMS} selected={selectedDiagnoses} onChange={setSelectedDiagnoses} placeholder="Seleccionar..." />
              </div>
              <div className="relative"><DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-300" /><input type="number" placeholder="Taxa de Consulta para Financeiro" value={price} onChange={e => setPrice(e.target.value)} className={`${ic} pl-10 h-14 text-xl`} /></div>
            </section>

            <button type="submit" className="w-full bg-brand text-white py-5 rounded-[24px] font-black text-xl shadow-2xl hover:bg-brand-dark transition-all flex items-center justify-center gap-4">CONFIRMAR & ENVIAR <ArrowRight className="h-6 w-6" /></button>
          </form>
        </div>
      )}

      {activeTab === "directory" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(p => (
            <div key={p.id} className="card p-6 flex flex-col justify-between hover:border-brand/30 transition-all">
              <div><h4 className="font-black text-slate-800 text-lg">{p.firstName} {p.lastName}</h4><p className="text-xs text-slate-500 font-bold">{p.phone}</p></div>
              <button onClick={() => {
                setQuickVisitP(p);
                setSelectedVisitTypes(["consultation"]);
                setPrice("");
                setNotes("");
                setSelectedDiagnoses([]);
              }} className="mt-4 bg-brand text-white py-3 rounded-xl font-black text-xs uppercase shadow-lg">New Visit</button>
            </div>
          ))}
        </div>
      )}

      {activeTab === "overview" && (
        <div className="card overflow-hidden"><div className="divide-y divide-slate-100">
          {visits.filter(v => v.status !== 'completed').map(v => (
            <div key={v.id} className="p-5 flex items-center justify-between hover:bg-slate-50 transition-colors">
              <div className="min-w-0"><p className="font-black text-slate-800">{patients.find(p=>p.id===v.patientId)?.firstName} {patients.find(p=>p.id===v.patientId)?.lastName}</p><p className="text-xs font-bold text-brand">{v.status.replace('at_', '').replace('_', ' ').toUpperCase()}</p></div>
              <div className="text-[10px] font-black text-slate-400 italic">Started {v.createdAt?.toDate?.()?.toLocaleTimeString()}</div>
            </div>
          ))}
        </div></div>
      )}

      {quickVisitP && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-[40px] shadow-2xl max-w-lg w-full p-10 animate-in zoom-in-95 overflow-y-auto max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-black mb-6">New Visit: {quickVisitP.firstName}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Services (Multiple)</label>
                <div className="space-y-2 max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-3 bg-slate-50">
                  {visitTypeOptions.map(opt => (
                    <label key={opt.value} className="flex items-center gap-3 p-2 hover:bg-white cursor-pointer rounded-lg transition-colors">
                      <input type="checkbox" checked={selectedVisitTypes.includes(opt.value)} onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedVisitTypes((prev) => prev.includes(opt.value) ? prev : [...prev, opt.value]);
                        } else {
                          setSelectedVisitTypes((prev) => prev.filter(t => t !== opt.value));
                        }
                      }} className="w-4 h-4 rounded" />
                      <span className="text-sm font-bold text-slate-700">{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <input type="number" placeholder="Price (Kz)" value={price} onChange={(e) => setPrice(e.target.value)} className={ic} />
              <textarea placeholder="Notes (Optional)..." value={notes} onChange={(e) => setNotes(e.target.value)} className={`${ic} h-20`} />
              <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
                <p className="text-[11px] font-bold text-blue-700">💊 Medications & Devices will be prescribed by the attending Doctor</p>
              </div>
            </div>
            <button onClick={() => startVisit(quickVisitP)} className="w-full bg-brand text-white py-4 rounded-2xl font-black shadow-xl mt-4">START VISIT →</button>
            <button onClick={() => setQuickVisitP(null)} className="w-full text-slate-400 font-bold text-xs uppercase pt-2">Cancel</button>
          </div>
        </div>
      )}

      {duplicatePatient && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] p-10 text-center max-w-sm">
            <AlertCircle className="h-12 w-12 text-amber-500 mx-auto mb-4" />
            <h3 className="text-xl font-black mb-2">Patient Exists</h3>
            <p className="text-sm text-slate-500 mb-8">{duplicatePatient.firstName} {duplicatePatient.lastName} is already registered.</p>
            <button onClick={() => { setActiveTab("directory"); setSearchTerm(duplicatePatient.phone); setDuplicatePatient(null); }} className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black mb-2">VIEW PROFILE</button>
            <button onClick={() => executeRegistration()} className="w-full bg-slate-100 text-slate-400 py-4 rounded-2xl font-black">CONTINUE REGISTRATION</button>
          </div>
        </div>
      )}

      {/* Fund Request Modal - ALL STAFF CAN REQUEST FUNDS */}
      {showFundsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-start sm:items-center justify-center p-4 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-[32px] p-6 sm:p-8 max-w-md w-full shadow-2xl max-h-[calc(100vh-4rem)] overflow-y-auto">
            <h3 className="text-xl font-black mb-6 uppercase tracking-tight">Request Clinic Funds</h3>
            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Amount Needed (Kz)</label>
                <div className="relative mt-1"><DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-brand" /><input type="number" value={reqAmt} onChange={e=>setReqAmt(e.target.value)} className="w-full pl-9 pr-4 py-3 border border-slate-200 rounded-xl font-black text-lg focus:ring-4 focus:ring-brand/5 outline-none" /></div>
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Reason for Request</label>
                <textarea value={reqReason} onChange={e=>setReqReason(e.target.value)} rows={4} className="w-full px-4 py-3 border border-slate-200 rounded-xl font-medium focus:ring-4 focus:ring-brand/5 outline-none resize-none" placeholder="Explain why funds are needed..." />
              </div>
              <div className="flex gap-3 pt-4">
                <button onClick={handleRequestFunds} disabled={!reqAmt || !reqReason} className="flex-1 bg-brand text-white py-4 rounded-2xl font-black uppercase text-xs shadow-lg disabled:opacity-40">Submit to Finance</button>
                <button onClick={()=>{setShowFundsModal(false);setReqAmt("");setReqReason("");}} className="flex-1 bg-slate-100 text-slate-400 py-4 rounded-2xl font-black uppercase text-xs">Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
