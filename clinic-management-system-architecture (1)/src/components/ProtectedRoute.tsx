import { Navigate } from "react-router-dom";
import { useAuth, type UserRole } from "../contexts/AuthContext";
import { auth } from "../firebase";
import { Clock } from "lucide-react";
import type { ReactNode } from "react";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
}

export default function ProtectedRoute({
  children,
  allowedRoles,
}: ProtectedRouteProps) {
  const { user, userProfile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#1E3A8A]/20 border-t-[#1E3A8A]" />
          <p className="text-gray-500 text-sm font-medium">Authenticating…</p>
        </div>
      </div>
    );
  }

  if (!user || !userProfile) {
    return <Navigate to="/login" replace />;
  }

  // Handle pending approval
  if (!userProfile.approved && userProfile.role !== 'administrator') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 text-center">
        <div className="card max-w-md p-8 sm:p-10 flex flex-col items-center">
          <div className="bg-amber-50 rounded-full p-4 mb-6">
            <div className="animate-pulse">
              <Clock className="h-12 w-12 text-amber-500" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Access Pending</h2>
          <p className="text-slate-600 mt-4 leading-relaxed text-lg">
            Your account (<span className="font-semibold">{userProfile.email}</span>) has been created successfully.
          </p>
          
          <div className="mt-6 p-6 bg-amber-50/50 rounded-2xl border border-amber-100">
            <p className="text-slate-700 font-bold leading-relaxed">
              Required: <span className="text-brand font-black underline decoration-brand/30">Administrator Approval</span>
            </p>
            <p className="text-sm text-slate-600 mt-2">
              Before you can access patient records, an administrator must verify your identity and assign your clinical role.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 w-full space-y-4">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 text-left">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-2">Technical Support</p>
              <a 
                href={`mailto:jayteca15@gmail.com?subject=Access Approval Request - ${userProfile.name}&body=Hello IT Support,%0D%0A%0D%0AMy account is currently pending approval.%0D%0A%0D%0AEmail: ${userProfile.email}%0D%0AName: ${userProfile.name}%0D%0A%0D%0APlease authorize my access to the clinic system.%0D%0A%0D%0AThank you.`}
                className="text-xs text-slate-600 font-medium leading-relaxed block hover:text-brand transition-colors"
              >
                Need immediate access? Click here to email <span className="font-bold text-brand italic underline decoration-brand/30">Clinic IT Support</span> to request account approval.
              </a>
            </div>
            
            <button 
              onClick={() => auth.signOut()}
              className="w-full py-4 px-6 rounded-2xl border-2 border-slate-200 text-slate-600 font-black uppercase tracking-widest text-xs hover:bg-slate-50 hover:border-slate-300 transition-all active:scale-95"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(userProfile.role)) {
    const dashboardMap: Record<UserRole, string> = {
      receptionist: "/receptionist",
      administrator: "/administrator",
      doctor: "/doctor",
      pharmacist: "/pharmacy",
      finance: "/finance",
      nurse: "/nurse",
      massage: "/massage",
    };
    return (
      <Navigate to={dashboardMap[userProfile.role] || "/login"} replace />
    );
  }

  return <>{children}</>;
}
