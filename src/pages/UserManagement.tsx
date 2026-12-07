import { useState, useEffect } from "react";
import { collection, onSnapshot, doc, updateDoc, deleteDoc, query, orderBy } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { ROLE_LABEL } from "../utils/helpers";
import Layout from "../components/Layout";

interface User { uid: string; name: string; email: string; phone: string; role: string; profileImageUrl: string; specialty: string; }

const ROLES = ["receptionist", "administrator", "doctor", "finance", "pharmacist", "nurse", "massage", "laboratorio"];
const ROLE_BG: Record<string, string> = { pending_approval: "bg-amber-500", receptionist: "bg-blue-500", administrator: "bg-purple-500", doctor: "bg-emerald-500", finance: "bg-orange-500", pharmacist: "bg-teal-500", nurse: "bg-pink-500", massage: "bg-violet-500", laboratorio: "bg-cyan-500" };
const ROLE_BADGE: Record<string, string> = { pending_approval: "bg-amber-100 text-amber-700", receptionist: "bg-blue-100 text-blue-700", administrator: "bg-purple-100 text-purple-700", doctor: "bg-emerald-100 text-emerald-700", finance: "bg-orange-100 text-orange-700", pharmacist: "bg-teal-100 text-teal-700", nurse: "bg-pink-100 text-pink-700", massage: "bg-violet-100 text-violet-700", laboratorio: "bg-cyan-100 text-cyan-700" };

export default function UserManagement() {
  const { userProfile } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [filterRole, setFilterRole] = useState("all");

  useEffect(() => { const u = onSnapshot(query(collection(db, "users"), orderBy("name", "asc")), s => { const d: User[] = []; s.forEach(x => d.push({ uid: x.id, ...x.data() } as User)); setUsers(d); }); return u; }, []);

  const flash = (m: string, isErr = false) => { if (isErr) { setErr(m); setTimeout(() => setErr(""), 4000); } else { setMsg(m); setTimeout(() => setMsg(""), 4000); } };

  const saveRole = async (uid: string, name: string) => {
    if (!editRole) { flash("Select a role.", true); return; }
    try { await updateDoc(doc(db, "users", uid), { role: editRole }); flash(`${name}'s role updated to ${ROLE_LABEL[editRole]}!`); setEditId(null); } catch { flash("Error updating role.", true); }
  };

  const removeUser = async (uid: string, name: string) => {
    try {
      await deleteDoc(doc(db, "users", uid));
      flash(`${name} has been removed.`);
      setDeleteConfirm(null);
    } catch { flash("Error removing user.", true); }
  };

  const filtered = users.filter(u => {
    if (u.role === "pending_approval") return false; // shown in separate section
    const ms = u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase());
    const mr = filterRole === "all" || u.role === filterRole;
    return ms && mr;
  });

  const counts: Record<string, number> = {};
  ROLES.forEach(r => { counts[r] = users.filter(u => u.role === r).length; });

  const isSelf = (uid: string) => uid === userProfile?.uid;

  return (
    <Layout>
      {msg && <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700 font-medium animate-fade-in flex justify-between"><span>✓ {msg}</span><button onClick={() => setMsg("")}>×</button></div>}
      {err && <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium animate-fade-in flex justify-between"><span>⚠ {err}</span><button onClick={() => setErr("")}>×</button></div>}

      <div className="mb-6"><h1 className="text-xl font-bold text-slate-900 sm:text-2xl">User Management</h1><p className="text-sm text-slate-500">Manage staff, assign roles & remove accounts</p></div>

      {/* Pending Approval Section */}
      {users.filter(u => u.role === "pending_approval").length > 0 && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h3 className="text-sm font-bold text-amber-800 mb-3">Waiting for Approval ({users.filter(u => u.role === "pending_approval").length})</h3>
          <div className="space-y-2">
            {users.filter(u => u.role === "pending_approval").map(u => (
              <div key={u.uid} className="flex items-center justify-between rounded-lg bg-white border border-amber-200 px-4 py-3">
                <div className="flex items-center gap-3">
                  {u.profileImageUrl ? <img src={u.profileImageUrl} className="h-8 w-8 rounded-md object-cover" referrerPolicy="no-referrer" alt="" /> : <div className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-200 text-xs font-semibold text-amber-800">{u.name.split(" ").map(n => n[0]).join("").slice(0, 2)}</div>}
                  <div><p className="text-sm font-medium text-slate-900">{u.name}</p><p className="text-xs text-slate-500">{u.email}</p></div>
                </div>
                <div className="flex items-center gap-2">
                  <select onChange={async (e) => { if (!e.target.value) return; try { await updateDoc(doc(db, "users", u.uid), { role: e.target.value }); flash(`${u.name} approved as ${ROLE_LABEL[e.target.value]}!`); } catch { flash("Error.", true); } }} defaultValue="" className="rounded-md border border-slate-200 px-2 py-1.5 text-xs outline-none">
                    <option value="" disabled>Assign role…</option>
                    {ROLES.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                  <button onClick={() => { setDeleteConfirm(u.uid); }} className="rounded-md bg-red-100 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-200">Reject</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Role stats */}
      <div className="mb-6 grid grid-cols-4 gap-2 sm:grid-cols-8">
        {ROLES.map(r => (
          <button key={r} onClick={() => setFilterRole(filterRole === r ? "all" : r)} className={`rounded-xl border-2 p-3 transition-all text-center ${filterRole === r ? `${ROLE_BG[r]} text-white border-transparent shadow-md` : "border-slate-200 bg-white hover:border-slate-300"}`}>
            <p className={`text-lg font-bold ${filterRole === r ? "" : "text-slate-900"}`}>{counts[r]}</p>
            <p className={`text-[10px] font-medium ${filterRole === r ? "text-white/80" : "text-slate-500"}`}>{ROLE_LABEL[r]}</p>
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-sm"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name or email…" className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#1E3A8A]" /></div>
        {filterRole !== "all" && <button onClick={() => setFilterRole("all")} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200">✕ Clear: {ROLE_LABEL[filterRole]}</button>}
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-100 p-4"><h3 className="text-base font-bold text-slate-900">Staff ({filtered.length})</h3></div>
        {filtered.length === 0 ? <p className="p-8 text-center text-sm text-slate-400">No users found</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead><tr className="border-b border-slate-100 text-[10px] font-semibold uppercase text-slate-500 bg-slate-50"><th className="px-4 py-3 text-left">User</th><th className="px-4 py-3 text-left">Contact</th><th className="px-4 py-3 text-left">Role</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(u => (
                  <tr key={u.uid} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {u.profileImageUrl ? <img src={u.profileImageUrl} className="h-9 w-9 rounded-lg object-cover" referrerPolicy="no-referrer" alt="" /> : <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${ROLE_BG[u.role]} text-xs font-bold text-white`}>{u.name.split(" ").map(n => n[0]).join("").slice(0, 2)}</div>}
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{u.name}</p>
                          {u.specialty && <p className="text-xs text-slate-500">{u.specialty}</p>}
                          {isSelf(u.uid) && <span className="text-[10px] text-[#0D9488] font-medium">(You)</span>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><p className="text-xs text-slate-600">{u.email}</p>{u.phone && <p className="text-xs text-slate-500">{u.phone}</p>}</td>
                    <td className="px-4 py-3">
                      {editId === u.uid ? (
                        <select value={editRole} onChange={e => setEditRole(e.target.value)} className="rounded-lg border-2 border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-medium outline-none">
                          {ROLES.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                        </select>
                      ) : (
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${ROLE_BADGE[u.role] || "bg-gray-100"}`}>{ROLE_LABEL[u.role] || u.role}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {/* Delete confirmation inline */}
                      {deleteConfirm === u.uid ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <span className="text-xs text-red-600 font-medium mr-1">Remove?</span>
                          <button onClick={() => removeUser(u.uid, u.name)} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700">Yes, Remove</button>
                          <button onClick={() => setDeleteConfirm(null)} className="rounded-lg px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-100">Cancel</button>
                        </div>
                      ) : editId === u.uid ? (
                        <div className="flex justify-end gap-1.5">
                          <button onClick={() => setEditId(null)} className="rounded-lg px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-100">Cancel</button>
                          <button onClick={() => saveRole(u.uid, u.name)} className="rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-700">Save</button>
                        </div>
                      ) : (
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => { setEditId(u.uid); setEditRole(u.role); setDeleteConfirm(null); }}
                            disabled={isSelf(u.uid)}
                            className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1a3278] disabled:opacity-40 disabled:cursor-not-allowed"
                            title={isSelf(u.uid) ? "Cannot change your own role" : "Change role"}
                          >Change Role</button>
                          <button
                            onClick={() => { setDeleteConfirm(u.uid); setEditId(null); }}
                            disabled={isSelf(u.uid)}
                            className="rounded-lg bg-red-100 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-200 disabled:opacity-40 disabled:cursor-not-allowed"
                            title={isSelf(u.uid) ? "Cannot remove yourself" : "Remove user"}
                          >🗑 Remove</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-4 rounded-lg bg-[#0D9488]/5 border border-[#0D9488]/10 p-4">
        <p className="text-xs text-slate-600"><strong>Note:</strong> New users land in the <strong>Waiting Room</strong> until you approve them and assign a role. You cannot change your own role or remove yourself.</p>
      </div>

      {/* Delete confirmation overlay for mobile clarity */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 sm:hidden" onClick={() => setDeleteConfirm(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl animate-fade-in" onClick={e => e.stopPropagation()}>
            <div className="text-center mb-4">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-2xl">🗑</div>
              <h3 className="text-lg font-bold text-slate-900">Remove User?</h3>
              <p className="text-sm text-slate-500 mt-1">
                Are you sure you want to remove <strong>{users.find(u => u.uid === deleteConfirm)?.name}</strong>? This will delete their profile from the system.
              </p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
              <button onClick={() => { const u = users.find(x => x.uid === deleteConfirm); if (u) removeUser(u.uid, u.name); }} className="flex-1 rounded-lg bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700">Remove</button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
