import { useState, useEffect } from "react";
import { collection, query, where, orderBy, onSnapshot, doc, updateDoc, Timestamp } from "firebase/firestore";
import { db } from "../firebase";
import { STATUS_LABEL, STATUS_COLOR, formatKz } from "../utils/helpers";

interface Patient { id: string; firstName: string; lastName: string; dob: string; phone: string; email?: string; address?: string; emergencyContact?: string; emergencyPhone?: string; bloodType?: string; allergies?: string; medicalHistory?: string; outstandingBalance: number; }

export default function PatientDetailModal({ patient, onClose, editable = false }: { patient: Patient; onClose: () => void; editable?: boolean }) {
  const [visits, setVisits] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [tab, setTab] = useState<"info" | "visits" | "notes">("info");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ firstName: patient.firstName, lastName: patient.lastName, dob: patient.dob, phone: patient.phone, email: patient.email || "", address: patient.address || "", emergencyContact: patient.emergencyContact || "", emergencyPhone: patient.emergencyPhone || "", bloodType: patient.bloodType || "", allergies: patient.allergies || "", medicalHistory: patient.medicalHistory || "" });

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, "visits"), where("patientId", "==", patient.id), orderBy("createdAt", "desc")), s => { const d: any[] = []; s.forEach(x => d.push({ id: x.id, ...x.data() })); setVisits(d); });
    const u2 = onSnapshot(query(collection(db, "notes"), where("patientId", "==", patient.id), orderBy("createdAt", "desc")), s => { const d: any[] = []; s.forEach(x => d.push({ id: x.id, ...x.data() })); setNotes(d); });
    return () => { u1(); u2(); };
  }, [patient.id]);

  const handleSave = async () => {
    setSaving(true);
    try { await updateDoc(doc(db, "patients", patient.id), { ...form, updatedAt: Timestamp.now() }); setEditing(false); } catch (e) { console.error(e); }
    setSaving(false);
  };

  const tabs = [{ id: "info", label: "Info" }, { id: "visits", label: `Visits (${visits.length})` }, { id: "notes", label: `Notes (${notes.length})` }];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between bg-[#1E3A8A] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/20 text-base font-bold text-white">{patient.firstName[0]}{patient.lastName[0]}</div>
            <div><h2 className="text-base font-bold text-white">{patient.firstName} {patient.lastName}</h2><p className="text-xs text-blue-200">Patient Record</p></div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white text-lg">✕</button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 text-sm">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id as any)} className={`flex-1 py-2.5 font-medium transition-colors ${tab === t.id ? "border-b-2 border-[#1E3A8A] bg-white text-[#1E3A8A]" : "text-slate-500 hover:text-slate-700"}`}>{t.label}</button>
          ))}
        </div>

        {/* Content */}
        <div className="max-h-[58vh] overflow-y-auto p-5">
          {tab === "info" && (
            <div className="space-y-4">
              {editable && !editing && <button onClick={() => setEditing(true)} className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1a3278]">✎ Edit Patient Info</button>}
              {editing ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div><label className="text-[10px] font-semibold uppercase text-slate-500">First Name</label><input value={form.firstName} onChange={e => setForm({ ...form, firstName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div>
                    <div><label className="text-[10px] font-semibold uppercase text-slate-500">Last Name</label><input value={form.lastName} onChange={e => setForm({ ...form, lastName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><label className="text-[10px] font-semibold uppercase text-slate-500">DOB</label><input type="date" value={form.dob} onChange={e => setForm({ ...form, dob: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div>
                    <div><label className="text-[10px] font-semibold uppercase text-slate-500">Blood Type</label>
                      <select value={form.bloodType} onChange={e => setForm({ ...form, bloodType: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"><option value="">-</option>{["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(t => <option key={t}>{t}</option>)}</select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><label className="text-[10px] font-semibold uppercase text-slate-500">Phone</label><input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div>
                    <div><label className="text-[10px] font-semibold uppercase text-slate-500">Email</label><input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div>
                  </div>
                  <div><label className="text-[10px] font-semibold uppercase text-slate-500">Address</label><input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><label className="text-[10px] font-semibold uppercase text-slate-500">Emergency Contact</label><input value={form.emergencyContact} onChange={e => setForm({ ...form, emergencyContact: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div>
                    <div><label className="text-[10px] font-semibold uppercase text-slate-500">Emergency Phone</label><input value={form.emergencyPhone} onChange={e => setForm({ ...form, emergencyPhone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div>
                  </div>
                  <div><label className="text-[10px] font-semibold uppercase text-slate-500">Allergies</label><textarea value={form.allergies} onChange={e => setForm({ ...form, allergies: e.target.value })} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div>
                  <div><label className="text-[10px] font-semibold uppercase text-slate-500">Medical History</label><textarea value={form.medicalHistory} onChange={e => setForm({ ...form, medicalHistory: e.target.value })} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></div>
                  <div className="flex gap-2">
                    <button onClick={handleSave} disabled={saving} className="rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-medium text-white disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
                    <button onClick={() => setEditing(false)} className="rounded-lg px-4 py-2 text-xs text-slate-600 hover:bg-slate-100">Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {[["Name", `${patient.firstName} ${patient.lastName}`], ["DOB", patient.dob || "—"], ["Phone", patient.phone || "—"], ["Email", patient.email || "—"], ["Address", patient.address || "—"], ["Blood Type", patient.bloodType || "—"], ["Emergency", patient.emergencyContact ? `${patient.emergencyContact} (${patient.emergencyPhone || ""})` : "—"], ["Allergies", patient.allergies || "None"]].map(([l, v], i) => (
                    <div key={i} className="rounded-lg bg-slate-50 p-3"><p className="text-[10px] font-semibold uppercase text-slate-400">{l}</p><p className="text-sm text-slate-700 mt-0.5">{v}</p></div>
                  ))}
                  {patient.medicalHistory && <div className="sm:col-span-2 rounded-lg bg-slate-50 p-3"><p className="text-[10px] font-semibold uppercase text-slate-400">Medical History</p><p className="text-sm text-slate-700 mt-0.5">{patient.medicalHistory}</p></div>}
                </div>
              )}
            </div>
          )}

          {tab === "visits" && (
            <div className="space-y-2">
              {visits.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">No visits</p> : visits.map(v => (
                <div key={v.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-semibold capitalize">{(v.type || "").replace("_", " ")}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_COLOR[v.status] || "bg-gray-100"}`}>{STATUS_LABEL[v.status] || v.status}</span>
                  </div>
                  {v.diagnosis && <p className="text-xs text-slate-600"><strong>Dx:</strong> {v.diagnosis}</p>}
                  {v.prescription && <p className="text-xs text-slate-600"><strong>Rx:</strong> {v.prescription}</p>}
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                    <span>{v.createdAt?.toDate?.().toLocaleString() || ""}</span>
                    {v.consultationFee > 0 && <span className="font-semibold text-slate-600">{formatKz(v.consultationFee)}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "notes" && (
            <div className="space-y-2">
              {notes.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">No notes</p> : notes.map(n => (
                <div key={n.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700 capitalize">{n.type}</span>
                    <span className="text-[10px] text-slate-400">{n.createdAt?.toDate?.().toLocaleString() || ""}</span>
                  </div>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">{n.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
