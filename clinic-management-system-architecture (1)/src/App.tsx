import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect } from "react";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import type { UserRole } from "./contexts/AuthContext";
import { ToastProvider } from "./contexts/ToastContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Header from "./components/Header";
import { initializeNotifications } from "./utils/notifications";
import Login from "./pages/Login";
import ReceptionistDashboard from "./pages/ReceptionistDashboard";
import AdministratorDashboard from "./pages/AdministratorDashboard";
import DoctorDashboard from "./pages/DoctorDashboard";
import PharmacyDashboard from "./pages/PharmacyDashboard";
import FinanceDashboard from "./pages/FinanceDashboard";
import NurseDashboard from "./pages/NurseDashboard";
import MassageDashboard from "./pages/MassageDashboard";
import ProfileSettings from "./pages/ProfileSettings";
import PageWrapper from "./components/PageWrapper";
import type { ReactNode } from "react";

function DashboardLayout({ children, allowedRoles }: { children: ReactNode; allowedRoles: UserRole[] }) {
  return (
    <ProtectedRoute allowedRoles={allowedRoles}>
      <div className="min-h-screen bg-[#F8FAFC]">
        <Header />
        <main className="max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10">
          <PageWrapper>
            {children}
          </PageWrapper>
        </main>
      </div>
    </ProtectedRoute>
  );
}

function RootRedirect() {
  const { userProfile, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="animate-spin rounded-full h-12 w-12 border-4 border-brand/20 border-t-brand" /></div>;
  if (!userProfile) return <Navigate to="/login" replace />;
  const map: Record<UserRole, string> = { 
    receptionist: "/receptionist", 
    administrator: "/administrator", 
    doctor: "/doctor", 
    pharmacist: "/pharmacy", 
    finance: "/finance",
    nurse: "/nurse",
    massage: "/massage"
  };
  return <Navigate to={map[userProfile.role] || "/login"} replace />;
}

export default function App() {
  useEffect(() => {
    initializeNotifications();
  }, []);
  
  return (
    <AuthProvider>
      <ToastProvider>
        <HashRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/receptionist" element={<DashboardLayout allowedRoles={["receptionist", "administrator"] as UserRole[]}><ReceptionistDashboard /></DashboardLayout>} />
            <Route path="/administrator" element={<DashboardLayout allowedRoles={["administrator"] as UserRole[]}><AdministratorDashboard /></DashboardLayout>} />
            <Route path="/doctor" element={<DashboardLayout allowedRoles={["doctor"] as UserRole[]}><DoctorDashboard /></DashboardLayout>} />
            <Route path="/pharmacy" element={<DashboardLayout allowedRoles={["pharmacist", "administrator"] as UserRole[]}><PharmacyDashboard /></DashboardLayout>} />
            <Route path="/finance" element={<DashboardLayout allowedRoles={["finance", "administrator"] as UserRole[]}><FinanceDashboard /></DashboardLayout>} />
            <Route path="/nurse" element={<DashboardLayout allowedRoles={["nurse", "administrator"] as UserRole[]}><NurseDashboard /></DashboardLayout>} />
            <Route path="/massage" element={<DashboardLayout allowedRoles={["massage", "administrator"] as UserRole[]}><MassageDashboard /></DashboardLayout>} />
            <Route path="/profile" element={<DashboardLayout allowedRoles={["receptionist","administrator","doctor","pharmacist","finance","nurse","massage"] as UserRole[]}><ProfileSettings /></DashboardLayout>} />
            <Route path="/" element={<RootRedirect />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </HashRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
