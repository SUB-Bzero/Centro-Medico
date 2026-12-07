import { useNavigate, useLocation } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { ROLE_LABEL, ROLE_PATH } from "../utils/helpers";
import { useState } from "react";
import { Stethoscope, LayoutDashboard, Users, Settings, LogOut, Menu, X, ChevronDown, UserCircle, ClipboardList, DollarSign, Pill, Heart, Activity, Sparkles, FlaskConical } from "lucide-react";

export default function Layout({ children }: { children: React.ReactNode }) {
  const { userProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);

  const handleLogout = async () => { await signOut(auth); navigate("/login"); };
  const isActive = (p: string) => location.pathname === p;
  const role = userProfile?.role || "receptionist";
  const dash = ROLE_PATH[role];
  const isAdmin = role === "administrator";

  const nav = [
    { path: dash, label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
    ...(isAdmin ? [
      { path: "/admin/users", label: "Users", icon: <Users className="h-4 w-4" /> },
      { path: "/reception", label: "Reception", icon: <ClipboardList className="h-4 w-4" /> },
      { path: "/finance", label: "Finance", icon: <DollarSign className="h-4 w-4" /> },
      { path: "/doctor", label: "Doctor", icon: <Stethoscope className="h-4 w-4" /> },
      { path: "/pharmacy", label: "Pharmacy", icon: <Pill className="h-4 w-4" /> },
      { path: "/nursery", label: "Nursery", icon: <Heart className="h-4 w-4" /> },
      { path: "/massage", label: "Massage", icon: <Sparkles className="h-4 w-4" /> },
      { path: "/lab", label: "Laboratory", icon: <FlaskConical className="h-4 w-4" /> },
    ] : []),
    { path: "/profile", label: "Profile", icon: <Settings className="h-4 w-4" /> },
  ];

  const initials = userProfile?.name?.split(" ").map(n => n[0]).join("").slice(0, 2) || "?";

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-screen-2xl items-center justify-between px-4 lg:px-8">
          <button onClick={() => navigate(dash)} className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1E3A8A] shadow-sm">
              <Stethoscope className="h-5 w-5 text-white" />
            </div>
            <span className="hidden sm:block text-sm font-bold text-slate-900 leading-tight">Centro Médico Bulantulu</span>
            <span className="sm:hidden text-sm font-bold text-slate-900">CMB</span>
          </button>

          <nav className="hidden lg:flex items-center gap-0.5">
            {nav.map(n => (
              <button key={n.path} onClick={() => navigate(n.path)} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${isActive(n.path) ? "bg-[#1E3A8A] text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>
                {n.icon}<span className="hidden xl:inline">{n.label}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <div className="relative hidden sm:block">
              <button onClick={() => setDropOpen(!dropOpen)} className="flex items-center gap-2 rounded-md border border-slate-200 px-2.5 py-1.5 text-sm hover:bg-slate-50 transition-colors">
                {userProfile?.profileImageUrl
                  ? <img src={userProfile.profileImageUrl} className="h-7 w-7 rounded-md object-cover" referrerPolicy="no-referrer" alt="" />
                  : <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-200 text-[10px] font-semibold text-slate-600">{initials}</div>
                }
                <div className="text-left hidden lg:block">
                  <p className="text-xs font-medium text-slate-900 leading-tight">{userProfile?.name?.split(" ")[0]}</p>
                  <p className="text-[10px] text-slate-500 leading-tight">{ROLE_LABEL[role]}</p>
                </div>
                <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${dropOpen ? "rotate-180" : ""}`} />
              </button>
              {dropOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setDropOpen(false)} />
                  <div className="absolute right-0 top-full z-20 mt-1.5 w-48 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                    <div className="border-b border-slate-100 px-3 py-2">
                      <p className="text-sm font-medium text-slate-900 truncate">{userProfile?.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{userProfile?.email}</p>
                    </div>
                    <button onClick={() => { navigate("/profile"); setDropOpen(false); }} className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                      <Settings className="h-3.5 w-3.5 text-slate-400" /> Profile Settings
                    </button>
                    <button onClick={handleLogout} className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50">
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>
                </>
              )}
            </div>
            <button onClick={() => setMenuOpen(!menuOpen)} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 lg:hidden">
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="border-t border-slate-100 bg-white lg:hidden">
            <div className="px-4 py-3 space-y-1">
              <div className="flex items-center gap-3 rounded-md bg-slate-50 p-3 mb-2">
                {userProfile?.profileImageUrl
                  ? <img src={userProfile.profileImageUrl} className="h-9 w-9 rounded-md object-cover" referrerPolicy="no-referrer" alt="" />
                  : <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-200"><UserCircle className="h-5 w-5 text-slate-500" /></div>
                }
                <div><p className="text-sm font-medium text-slate-900">{userProfile?.name}</p><p className="text-xs text-slate-500">{ROLE_LABEL[role]}</p></div>
              </div>
              {nav.map(n => (
                <button key={n.path} onClick={() => { navigate(n.path); setMenuOpen(false); }} className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium ${isActive(n.path) ? "bg-[#1E3A8A] text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                  {n.icon}{n.label}
                </button>
              ))}
              <button onClick={handleLogout} className="flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50">
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-screen-2xl flex-1 px-4 py-5 lg:px-8">{children}</main>

      <footer className="border-t border-slate-100 bg-white">
        <div className="mx-auto max-w-screen-2xl px-4 py-3 text-center text-[11px] text-slate-400">© {new Date().getFullYear()} Centro Médico Bulantulu</div>
      </footer>
    </div>
  );
}
