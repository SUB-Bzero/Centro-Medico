import { useState, useEffect } from "react";
import { collection, onSnapshot, query, orderBy, doc, updateDoc, addDoc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { formatKz, formatKzShort } from "../utils/currency";
import { useToast } from "../contexts/ToastContext";
import { printReceipt, printDailyReport, exportToInvoice } from "../utils/printReceipt";
import { decryptObject } from "../utils/security";
import { DollarSign, CreditCard, Search, Clock, CheckCircle2, AlertCircle, TrendingUp, Receipt, Banknote, Printer, FileText, Calendar, RefreshCw, Download } from "lucide-react";

interface Visit { id: string; patientId: string; type: string; status: string; price: number; paymentStatus: string; notes?: string; createdAt: Timestamp; [key: string]: unknown }
interface Patient { id: string; firstName: string; lastName: string; phone: string; outstandingBalance: number; [key: string]: unknown }

const PATIENT_SENSITIVE = ['firstName', 'lastName', 'phone'];

const vtL: Record<string, string> = { follow_up: "Follow-Up", consultation: "Consultation", treatment: "Treatment", medicine_pickup: "Med. Pickup" };
type Tab = "pending" | "collect" | "history" | "reports";

export default function CashierDashboard() {
  const { userProfile } = useAuth();
  const { addToast } = useToast();
  const [visits, setVisits] = useState<Visit[]>([]); const [patients, setPatients] = useState<Patient[]>([]);
  const [tab, setTab] = useState<Tab>("pending"); const [selV, setSelV] = useState<Visit | null>(null);
  const [colAmt, setColAmt] = useState(""); const [colNote, setColNote] = useState(""); const [proc, setProc] = useState(false); const [search, setSearch] = useState("");
  const [payMethod, setPayMethod] = useState("Cash"); const [amountTendered, setAmountTendered] = useState("");
  const [txns, setTxns] = useState<{ id: string; patient: string; amount: number; method: string; time: string; type: string }[]>([]);

  useEffect(() => { return onSnapshot(query(collection(db, "visits"), orderBy("createdAt", "desc")), (s) => setVisits(s.docs.map((d) => ({ id: d.id, ...d.data() } as Visit)))); }, []);
  useEffect(() => { return onSnapshot(collection(db, "patients"), async (s) => {
    const list = await Promise.all(s.docs.map(async d => decryptObject({ id: d.id, ...d.data() } as any, PATIENT_SENSITIVE)));
    setPatients(list);
  }); }, []);

  const getP = (pid: string) => { const p = patients.find((pt) => pt.id === pid); return p ? `${p.firstName} ${p.lastName}` : "Unknown"; };
  const pending = visits.filter((v) => v.paymentStatus === "pending" && v.status !== "completed" && v.price > 0);
  const done = visits.filter((v) => v.paymentStatus === "collected" && v.price > 0);
  const todayCol = done.filter((v) => { const d = v.createdAt?.toDate?.(); return d && d.toDateString() === new Date().toDateString(); }).reduce((s, v) => s + v.price, 0);
  const totalPen = pending.reduce((s, v) => s + v.price, 0); const totalCol = done.reduce((s, v) => s + v.price, 0);
  const fP = pending.filter((v) => getP(v.patientId).toLowerCase().includes(search.toLowerCase()));

  const recordTxn = (v: Visit, amount: number, method: string) => {
    setTxns((prev) => [{ id: v.id, patient: getP(v.patientId), amount, method, time: new Date().toLocaleTimeString(), type: vtL[v.type] || v.type }, ...prev]);
  };

  const collectFull = async (v: Visit) => {
    setProc(true); const tendered = parseFloat(amountTendered) || v.price;
    try {
      await updateDoc(doc(db, "visits", v.id), { paymentStatus: "collected" });
      await addDoc(collection(db, "visits"), { patientId: v.patientId, type: "payment", status: "completed", assignedDoctorId: "", price: 0, paymentStatus: "collected", notes: `Payment of ${formatKz(v.price)} — ${payMethod}${colNote ? ` — ${colNote}` : ""}`, createdAt: serverTimestamp() });
      recordTxn(v, v.price, payMethod);
      printReceipt({ receiptNumber: `INV-${v.id.slice(-6).toUpperCase()}`, date: new Date().toLocaleString(), patientName: getP(v.patientId), patientPhone: patients.find((p) => p.id === v.patientId)?.phone || "", items: [{ description: `${vtL[v.type] || v.type} Service`, amount: v.price }], subtotal: v.price, total: v.price, paymentMethod: payMethod, servedBy: userProfile?.name || "", visitType: vtL[v.type] || v.type, amountTendered: tendered > v.price ? tendered : undefined, changeAmount: tendered > v.price ? tendered - v.price : undefined });
      addToast({ type: "success", message: "Payment collected! Receipt sent to print." });
      setSelV(null); setColAmt(""); setColNote(""); setAmountTendered("");
    } catch (e) { console.error(e); }
    setProc(false);
  };

  const collectPart = async () => {
    if (!selV || !colAmt) return; const a = parseFloat(colAmt); if (isNaN(a) || a <= 0) return; setProc(true);
    try {
      const p = patients.find((pp) => pp.id === selV.patientId);
      if (p && a < selV.price) { await updateDoc(doc(db, "patients", p.id), { outstandingBalance: p.outstandingBalance + (selV.price - a) }); }
      await updateDoc(doc(db, "visits", selV.id), { paymentStatus: "collected" });
      await addDoc(collection(db, "visits"), { patientId: selV.patientId, type: "payment", status: "completed", assignedDoctorId: "", price: 0, paymentStatus: "collected", notes: `Partial ${formatKz(a)} of ${formatKz(selV.price)} — ${payMethod}${colNote ? ` — ${colNote}` : ""}`, createdAt: serverTimestamp() });
      recordTxn(selV, a, payMethod);
      printReceipt({ receiptNumber: `INV-${selV.id.slice(-6).toUpperCase()}`, date: new Date().toLocaleString(), patientName: getP(selV.patientId), patientPhone: patients.find((p) => p.id === selV.patientId)?.phone || "", items: [{ description: `Partial Payment (${vtL[selV.type]})`, amount: a }], subtotal: a, total: a, paymentMethod: payMethod, servedBy: userProfile?.name || "", visitType: "Partial Payment" });
      addToast({ type: "success", message: "Partial payment recorded!" });
      setSelV(null); setColAmt(""); setColNote(""); setAmountTendered("");
    } catch (e) { console.error(e); }
    setProc(false);
  };

  const quickPay = async (v: Visit) => {
    await updateDoc(doc(db, "visits", v.id), { paymentStatus: "collected" });
    await addDoc(collection(db, "visits"), { patientId: v.patientId, type: "payment", status: "completed", assignedDoctorId: "", price: 0, paymentStatus: "collected", notes: `Quick payment ${formatKz(v.price)} — Cash`, createdAt: serverTimestamp() });
    recordTxn(v, v.price, "Cash");
    printReceipt({ receiptNumber: `INV-${v.id.slice(-6).toUpperCase()}`, date: new Date().toLocaleString(), patientName: getP(v.patientId), patientPhone: patients.find((p) => p.id === v.patientId)?.phone || "", items: [{ description: `${vtL[v.type]} Service`, amount: v.price }], subtotal: v.price, total: v.price, paymentMethod: "Cash", servedBy: userProfile?.name || "", visitType: vtL[v.type] });
    addToast({ type: "success", message: "Quick payment collected!" });
  };

  const doDailyReport = () => { const todayTxns = txns.map((t) => ({ ...t, patient: t.patient })); const cashTotal = todayTxns.filter((t) => t.method === "Cash").reduce((s, t) => s + t.amount, 0); const transferTotal = todayTxns.filter((t) => t.method === "Transfer").reduce((s, t) => s + t.amount, 0); printDailyReport({ date: new Date().toLocaleDateString(), staffName: userProfile?.name || "", transactions: todayTxns.map((t) => ({ id: t.id, patient: t.patient, type: t.type, amount: t.amount, method: t.method, time: t.time })), totalCash: cashTotal, totalTransfer: transferTotal, grandTotal: cashTotal + transferTotal }); };

  return (
    <div>
      <div className="mb-8"><h2 className="text-2xl font-bold text-slate-800 tracking-tight">Cashier Dashboard</h2><p className="text-slate-500 text-sm mt-1">Welcome, {userProfile?.name}. Process payments in Kwanza.</p></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[{ icon: Clock, v: pending.length, l: "Pending", bg: "bg-orange-50", ic: "text-orange-600", bd: "border-l-orange-400" }, { icon: DollarSign, v: totalPen, l: "Amount Due", bg: "bg-red-50", ic: "text-red-600", bd: "border-l-red-400", isKz: true }, { icon: Banknote, v: todayCol, l: "Today", bg: "bg-emerald-50", ic: "text-emerald-600", bd: "border-l-emerald-400", isKz: true }, { icon: TrendingUp, v: totalCol, l: "All Time", bg: "bg-sky-50", ic: "text-sky-600", bd: "border-l-sky-400", isKz: true }].map((s, i) => (<div key={i} className={`card border-l-4 ${s.bd} p-4`}><div className="flex items-center gap-3"><div className={`stat-icon ${s.bg}`}><s.icon className={`h-5 w-5 ${s.ic}`} /></div><div><p className={`font-bold text-slate-800 ${s.isKz ? "text-lg" : "text-2xl"}`}>{s.isKz ? formatKzShort(s.v as number) : s.v}</p><p className="text-xs text-slate-500 font-medium">{s.l}</p></div></div></div>))}
      </div>
      <div className="flex gap-1 bg-slate-100/80 rounded-xl p-1 mb-8 overflow-x-auto">{[{ id: "pending" as Tab, label: "Pending", icon: Clock }, { id: "collect" as Tab, label: "Collect", icon: CreditCard }, { id: "history" as Tab, label: "Transactions", icon: Receipt }, { id: "reports" as Tab, label: "Reports", icon: FileText }].map((t) => (<button key={t.id} onClick={() => setTab(t.id)} className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${tab === t.id ? "bg-white text-brand shadow-sm" : "text-slate-500"}`}><t.icon className="h-4 w-4" /><span className="hidden sm:inline">{t.label}</span>{t.id === "pending" && pending.length > 0 && <span className="animate-pulse-glow bg-orange-500 text-white text-[10px] rounded-full px-1.5 py-0.5 font-bold">{pending.length}</span>}</button>))}</div>

      {/* PENDING */}
      {tab === "pending" && (<div className="card overflow-hidden"><div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4"><h3 className="text-lg font-bold text-slate-800">Pending Payments</h3><div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" /><input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className="pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand/15 outline-none w-64" /></div></div>
        {fP.length === 0 ? <div className="p-16 text-center text-slate-400"><CheckCircle2 className="h-10 w-10 mx-auto mb-3 opacity-30 animate-float" /><p>All payments collected!</p></div> : (
          <div className="overflow-x-auto"><table className="w-full text-sm table-prose"><thead><tr><th className="text-left">Patient</th><th className="text-left">Type</th><th className="text-left">Status</th><th className="text-right">Amount</th><th className="text-right">Action</th></tr></thead><tbody>{fP.map((v) => (<tr key={v.id}><td className="font-semibold text-slate-800">{getP(v.patientId)}</td><td><span className="bg-teal-100 text-teal-700 text-xs px-2 py-0.5 rounded-full font-medium">{vtL[v.type]}</span></td><td><span className="bg-orange-100 text-orange-700 text-xs px-2 py-0.5 rounded-full font-medium capitalize">{(v.status || "").replace("_", " ")}</span></td><td className="text-right"><span className="font-bold text-red-600">{formatKz(v.price)}</span></td><td className="text-right"><div className="flex items-center justify-end gap-2"><button onClick={() => { setSelV(v); setColAmt(v.price.toString()); setAmountTendered(""); setTab("collect"); }} className="text-xs bg-brand hover:bg-brand-dark text-white px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1"><CreditCard className="h-3.5 w-3.5" /> Collect</button><button onClick={() => quickPay(v)} className="text-xs bg-emerald-100 hover:bg-emerald-200 text-emerald-700 px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Quick</button></div></td></tr>))}</tbody></table></div>
        )}
        <div className="p-4 bg-slate-50/80 border-t border-slate-100 text-right"><span className="text-sm text-slate-600">Total: </span><span className="text-lg font-bold text-red-600">{formatKz(totalPen)}</span></div>
      </div>)}

      {/* COLLECT */}
      {tab === "collect" && (<div className="max-w-2xl mx-auto">{!selV ? <div className="card p-16 text-center text-slate-400"><CreditCard className="h-14 w-14 mx-auto mb-4 opacity-30 animate-float" /><p className="font-medium text-lg">Select a Payment</p><p className="text-sm mt-1">Go to Pending and click "Collect".</p></div> : (<div className="card overflow-hidden"><div className="bg-gradient-to-r from-brand to-brand-dark px-8 py-6 text-white"><h3 className="text-lg font-bold flex items-center gap-2"><CreditCard className="h-5 w-5" /> Process Payment</h3></div><div className="p-8 space-y-6">
        <div className="grid grid-cols-2 gap-4"><div className="p-4 bg-slate-50 rounded-xl"><p className="text-xs text-slate-500 font-bold uppercase">Patient</p><p className="font-medium text-slate-800 mt-1">{getP(selV.patientId)}</p></div><div className="p-4 bg-slate-50 rounded-xl"><p className="text-xs text-slate-500 font-bold uppercase">Type</p><p className="font-medium text-slate-800 mt-1">{vtL[selV.type]}</p></div><div className="p-4 bg-slate-50 rounded-xl"><p className="text-xs text-slate-500 font-bold uppercase">Amount Due</p><p className="text-2xl font-bold text-red-600 mt-1">{formatKz(selV.price)}</p></div><div className="p-4 bg-slate-50 rounded-xl"><p className="text-xs text-slate-500 font-bold uppercase">Status</p><p className="font-medium text-slate-800 mt-1 capitalize">{(selV.status || "").replace("_", " ")}</p></div></div>
        {/* Payment method */}
        <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl"><h4 className="font-bold text-slate-800 mb-3 flex items-center gap-2"><DollarSign className="h-5 w-5 text-accent" /> Payment Method</h4><div className="flex gap-3">{["Cash", "Transfer", "Card"].map((m) => (<button key={m} onClick={() => setPayMethod(m)} className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all ${payMethod === m ? "border-brand bg-brand/5 text-brand" : "border-slate-200 text-slate-600"}`}>{m}</button>))}</div></div>
        {/* Tendered */}
        <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl"><label className="block text-sm font-bold text-slate-700 mb-2">Amount Tendered (optional)</label><div className="relative"><DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" /><input type="number" min="0" step="0.01" value={amountTendered} onChange={(e) => setAmountTendered(e.target.value)} placeholder="Leave empty for exact amount" className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand/15 outline-none" /></div>{amountTendered && parseFloat(amountTendered) > selV.price && <p className="text-sm text-emerald-600 mt-2 font-medium">Change: {formatKz(parseFloat(amountTendered) - selV.price)}</p>}</div>
        {/* Note */}
        <div><label className="block text-sm font-bold text-slate-700 mb-1.5">Transaction Note</label><input type="text" value={colNote} onChange={(e) => setColNote(e.target.value)} placeholder="Optional note…" className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand/15 outline-none" /></div>
        {/* Full */}
        <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl"><h4 className="font-bold text-emerald-800 mb-3 flex items-center gap-2"><CheckCircle2 className="h-5 w-5" /> Full Payment</h4><p className="text-sm text-emerald-700 mb-3">Collect <span className="font-bold">{formatKz(selV.price)}</span> via {payMethod}</p><button onClick={() => collectFull(selV)} disabled={proc} className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-semibold text-sm flex items-center gap-2 disabled:opacity-50 transition-colors">{proc ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />} Confirm & Print Receipt</button></div>
        {/* Partial */}
        <div className="p-5 bg-amber-50 border border-amber-200 rounded-2xl"><h4 className="font-bold text-amber-800 mb-3 flex items-center gap-2"><AlertCircle className="h-5 w-5" /> Partial Payment</h4><p className="text-sm text-amber-700 mb-3">Balance added to patient debt.</p><div className="flex items-center gap-3 mb-3"><div className="relative flex-1"><DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-amber-500" /><input type="number" min="0" max={selV.price} step="0.01" value={colAmt} onChange={(e) => setColAmt(e.target.value)} placeholder="0.00" className="w-full pl-10 pr-4 py-2.5 border border-amber-200 rounded-xl text-sm focus:ring-2 focus:ring-amber-300 outline-none" /></div><span className="text-sm text-amber-600 whitespace-nowrap">of {formatKz(selV.price)}</span></div>{colAmt && parseFloat(colAmt) > 0 && parseFloat(colAmt) < selV.price && <p className="text-xs text-amber-600 mb-3">Debt: {formatKz(selV.price - parseFloat(colAmt))} → patient balance</p>}
          <button onClick={collectPart} disabled={proc || !colAmt || parseFloat(colAmt) <= 0} className="bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 disabled:opacity-50 transition-colors">{proc ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Banknote className="h-4 w-4" />} Collect Partial</button></div>
        <button onClick={() => setSelV(null)} className="text-slate-500 hover:text-slate-700 text-sm font-medium">← Back</button>
      </div></div>)}</div>)}

      {/* HISTORY */}
      {tab === "history" && (<div className="card overflow-hidden"><div className="p-6 border-b border-slate-100 flex items-center justify-between"><h3 className="text-lg font-bold text-slate-800">Payment History</h3><div className="text-sm"><span className="text-slate-500">Total: </span><span className="font-bold text-emerald-600">{formatKz(totalCol)}</span></div></div>
        {done.length === 0 ? <div className="p-16 text-center text-slate-400"><Receipt className="h-10 w-10 mx-auto mb-3 opacity-30 animate-float" /><p>No payments recorded yet.</p></div> : (
          <div className="divide-y divide-slate-50">{done.slice(0, 50).map((v) => (<div key={v.id} className="flex items-center justify-between p-4 hover:bg-slate-50/50 transition-colors"><div className="flex items-center gap-3"><div className="bg-emerald-100 rounded-xl p-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /></div><div><p className="text-sm font-semibold text-slate-800">{getP(v.patientId)}</p><p className="text-xs text-slate-500">{vtL[v.type]} · {v.createdAt?.toDate?.()?.toLocaleDateString() || "—"}</p></div></div><div className="flex items-center gap-3"><span className="font-bold text-emerald-600">{formatKz(v.price)}</span><div className="flex gap-1"><button onClick={() => printReceipt({ receiptNumber: `INV-${v.id.slice(-6).toUpperCase()}`, date: v.createdAt?.toDate?.()?.toLocaleString() || new Date().toLocaleString(), patientName: getP(v.patientId), patientPhone: patients.find((p) => p.id === v.patientId)?.phone || "", items: [{ description: `${vtL[v.type]} Service`, amount: v.price }], subtotal: v.price, total: v.price, paymentMethod: "Paid", servedBy: userProfile?.name || "", visitType: vtL[v.type] })} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors" title="Reprint"><Printer className="h-4 w-4" /></button><button onClick={() => exportToInvoice({ receiptNumber: `INV-${v.id.slice(-6).toUpperCase()}`, date: v.createdAt?.toDate?.()?.toLocaleString() || new Date().toLocaleString(), patientName: getP(v.patientId), patientPhone: patients.find((p) => p.id === v.patientId)?.phone || "", items: [{ description: `${vtL[v.type]} Service`, amount: v.price }], subtotal: v.price, total: v.price, paymentMethod: "Paid", servedBy: userProfile?.name || "", visitType: vtL[v.type] })} className="p-1.5 hover:bg-brand/5 rounded-lg text-brand transition-colors" title="Download Invoice"><Download className="h-4 w-4" /></button></div></div></div>))}</div>
        )}
      </div>)}

      {/* REPORTS */}
      {tab === "reports" && (<div className="space-y-6">
        <div className="card p-6"><h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2"><Calendar className="h-5 w-5 text-accent" /> Daily Report — {new Date().toLocaleDateString()}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="bg-slate-50 rounded-xl p-4 text-center"><p className="text-2xl font-bold text-slate-800">{txns.length}</p><p className="text-xs text-slate-500">Transactions</p></div>
            <div className="bg-emerald-50 rounded-xl p-4 text-center"><p className="text-2xl font-bold text-emerald-700">{formatKz(txns.filter((t) => t.method === "Cash").reduce((s, t) => s + t.amount, 0))}</p><p className="text-xs text-slate-500">Cash Total</p></div>
            <div className="bg-sky-50 rounded-xl p-4 text-center"><p className="text-2xl font-bold text-sky-700">{formatKz(txns.filter((t) => t.method === "Transfer").reduce((s, t) => s + t.amount, 0))}</p><p className="text-xs text-slate-500">Transfer Total</p></div>
          </div>
          <button onClick={doDailyReport} className="bg-brand hover:bg-brand-dark text-white px-6 py-3 rounded-xl font-semibold text-sm flex items-center gap-2 shadow-sm"><Printer className="h-4 w-4" /> Print Daily Report</button>
        </div>
        <div className="card overflow-hidden"><div className="p-6 border-b border-slate-100"><h4 className="font-bold text-slate-800">Session Transactions</h4></div>
          {txns.length === 0 ? <div className="p-12 text-center text-slate-400"><FileText className="h-10 w-10 mx-auto mb-3 opacity-30 animate-float" /><p>No transactions this session.</p></div> : (
            <div className="overflow-x-auto"><table className="w-full text-sm table-prose"><thead><tr><th className="text-left">Time</th><th className="text-left">Patient</th><th className="text-left">Type</th><th className="text-right">Amount</th><th className="text-left">Method</th></tr></thead><tbody>{txns.map((t, i) => (<tr key={i}><td className="text-slate-500">{t.time}</td><td className="font-medium text-slate-800">{t.patient}</td><td className="text-slate-600">{t.type}</td><td className="text-right font-bold">{formatKz(t.amount)}</td><td><span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">{t.method}</span></td></tr>))}</tbody></table></div>
          )}
        </div>
      </div>)}
    </div>
  );
}
