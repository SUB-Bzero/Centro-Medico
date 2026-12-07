import { signOut } from "firebase/auth";
import { auth } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { ROLE_PATH } from "../utils/helpers";
import { Clock, LogOut, Stethoscope } from "lucide-react";

export default function WaitingRoom() {
  const { currentUser, userProfile, setUserProfile } = useAuth();
  const navigate = useNavigate();

  // Listen for role changes in real-time (admin approves)
  useEffect(() => {
    if (!currentUser) return;
    const unsub = onSnapshot(doc(db, "users", currentUser.uid), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        const newRole = d.role;
        if (newRole && newRole !== "pending_approval") {
          setUserProfile({ uid: currentUser.uid, name: d.name, email: d.email, phone: d.phone || "", address: d.address || "", role: newRole, profileImageUrl: d.profileImageUrl || "", specialty: d.specialty || "", available: d.available !== false });
          navigate(ROLE_PATH[newRole] || "/reception", { replace: true });
        }
      }
    });
    return unsub;
  }, [currentUser]);

  const handleLogout = async () => { await signOut(auth); navigate("/login"); };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm text-center">
        <div className="flex justify-center mb-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1E3A8A]">
            <Stethoscope className="h-7 w-7 text-white" />
          </div>
        </div>
        <h1 className="text-lg font-bold text-slate-900 mb-1">Centro Médico Bulantulu</h1>

        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm mt-6">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-50">
            <Clock className="h-8 w-8 text-amber-600" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">Waiting for Approval</h2>
          <p className="text-sm text-slate-500 mb-4 leading-relaxed">
            Your account has been created. Please wait for an administrator to approve your access and assign your role.
          </p>
          <p className="text-xs text-slate-400 mb-6">
            This page will update automatically once you are approved.
          </p>

          <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 mb-4">
            <p className="text-xs text-slate-600">
              <strong>Signed in as:</strong> {userProfile?.email}
            </p>
          </div>

          <button onClick={handleLogout} className="flex items-center justify-center gap-2 w-full rounded-lg border border-slate-200 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
