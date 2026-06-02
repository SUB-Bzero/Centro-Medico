import { useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../firebase";
import { useAuth, type UserRole } from "../contexts/AuthContext";
import { LogOut, Stethoscope, UserCircle, Settings, Menu, X, ChevronDown } from "lucide-react";
import { useState, useRef, useEffect } from "react";

const roleLabels: Record<UserRole, string> = { 
  receptionist: "Receptionist", 
  administrator: "Administrator", 
  doctor: "Doctor", 
  pharmacist: "Pharmacist", 
  finance: "Finance",
  nurse: "Nursery",
  massage: "Massage"
};
const roleColors: Record<UserRole, string> = { 
  receptionist: "bg-sky-100 text-sky-800", 
  administrator: "bg-violet-100 text-violet-800", 
  doctor: "bg-emerald-100 text-emerald-800", 
  pharmacist: "bg-amber-100 text-amber-800", 
  finance: "bg-rose-100 text-rose-800",
  nurse: "bg-blue-100 text-blue-800",
  massage: "bg-teal-100 text-teal-800"
};

export default function Header() {
  const { user, userProfile } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, []);

  const logout = async () => { await signOut(auth); navigate("/login"); };
  const goHome = () => { 
    if (!userProfile) return; 
    const m: Record<string, string> = { 
      receptionist: "/receptionist", 
      administrator: "/administrator", 
      doctor: "/doctor", 
      pharmacist: "/pharmacy", 
      finance: "/finance",
      nurse: "/nurse",
      massage: "/massage"
    }; 
    navigate(m[userProfile.role] || "/login"); 
  };

  return (
    <header className="bg-gradient-to-r from-[#0F2557] via-[#1E3A8A] to-[#1E3A8A] text-white shadow-md sticky top-0 z-50">
      <div className="max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-18">
          <button onClick={goHome} className="flex items-center gap-2.5 sm:gap-3 hover:opacity-90 transition-opacity shrink-0">
            <div className="bg-white/15 rounded-xl p-1.5 backdrop-blur-sm border border-white/10 shadow-inner">
              <Stethoscope className="h-5 w-5 sm:h-6 sm:w-6 text-teal-400" />
            </div>
            <div className="hidden xs:block">
              <h1 className="text-sm sm:text-base font-bold tracking-tight leading-tight">
                Centro Médico <span className="text-teal-400">Bulantulu</span>
              </h1>
            </div>
            <div className="xs:hidden">
              <h1 className="text-sm font-bold tracking-tight">CMB</h1>
            </div>
          </button>

          {user && userProfile && (
            <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
              {userProfile.role === "administrator" && (
                <div className="hidden xl:flex items-center gap-1 mr-4 bg-white/10 rounded-xl p-1 shrink-0">
                  {[
                    { path: "/administrator", label: "Admin" },
                    { path: "/receptionist", label: "Recp" },
                    { path: "/finance", label: "Fin" },
                    { path: "/nurse", label: "Nurse" },
                    { path: "/massage", label: "Mass" },
                    { path: "/pharmacy", label: "Phar" }
                  ].map((item) => (
                    <button key={item.path} onClick={() => navigate(item.path)} className="text-[10px] uppercase tracking-wider text-blue-100 hover:text-white hover:bg-white/10 px-2.5 py-1.5 rounded-lg transition-all font-bold">
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="relative flex items-center gap-2 sm:gap-3" ref={ref}>
                {/* User Info Display */}
                <div className="flex items-center gap-2.5 px-1 py-1 sm:pr-2">
                  {userProfile.profileImageUrl ? (
                    <img src={userProfile.profileImageUrl} alt={userProfile.name} className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl object-cover ring-2 ring-teal-400/40 shadow-sm" />
                  ) : (
                    <div className="bg-white/10 p-1.5 rounded-xl"><UserCircle className="h-6 w-6 text-teal-300" /></div>
                  )}
                  <div className="text-left hidden xs:block">
                    <p className="text-xs sm:text-sm font-black tracking-tight leading-tight mb-0.5">{userProfile.name}</p>
                    <div className="flex items-center gap-1.5">
                      <span className={`inline-block text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md ${roleColors[userProfile.role]}`}>
                        {roleLabels[userProfile.role]}
                      </span>
                      {/* Unified Hamburger Button next to Role */}
                      <button 
                        onClick={() => setOpen(!open)}
                        className={`p-1.5 rounded-lg transition-all active:scale-90 shadow-sm ${open ? 'bg-white text-brand' : 'bg-white/15 text-white hover:bg-white/20'}`}
                        aria-label="Menu"
                      >
                        {open ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                  {/* Mobile-only hamburger (if text is hidden) */}
                  <div className="xs:hidden">
                    <button 
                      onClick={() => setOpen(!open)}
                      className={`p-2 rounded-xl transition-all shadow-sm ${open ? 'bg-white text-brand' : 'bg-white/15 text-white'}`}
                    >
                      {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Pop-up Modal Menu */}
                {open && (
                  <>
                    {/* Backdrop */}
                    <div 
                      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] animate-in fade-in duration-300"
                      onClick={() => setOpen(false)}
                    />
                    
                    {/* Pop-up Card */}
                    <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90%] max-w-sm bg-white rounded-[32px] shadow-2xl z-[101] overflow-hidden animate-in fade-in zoom-in-95 duration-300">
                      <div className="p-8 text-center border-b border-slate-100">
                        <div className="relative inline-block mb-4">
                          {userProfile.profileImageUrl ? (
                            <img src={userProfile.profileImageUrl} alt={userProfile.name} className="h-24 w-24 rounded-[28px] object-cover ring-4 ring-teal-400/20" />
                          ) : (
                            <div className="bg-slate-100 p-6 rounded-[28px]"><UserCircle className="h-12 w-12 text-slate-300" /></div>
                          )}
                          <div className={`absolute -bottom-1 -right-1 p-2 rounded-xl shadow-lg ${roleColors[userProfile.role]}`}>
                            <Stethoscope className="h-4 w-4" />
                          </div>
                        </div>
                        
                        <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight">{userProfile.name}</h3>
                        <div className="mt-2 flex flex-col items-center gap-1">
                          <span className={`inline-block text-[10px] font-black uppercase tracking-[0.2em] px-3 py-1 rounded-full ${roleColors[userProfile.role]}`}>
                            {roleLabels[userProfile.role]}
                          </span>
                          <p className="text-xs text-slate-400 font-medium mt-1">{userProfile.email}</p>
                        </div>
                      </div>

                      <div className="p-4 bg-slate-50/50 space-y-2">
                        <button 
                          onClick={() => { navigate("/profile"); setOpen(false); }}
                          className="w-full flex items-center justify-between p-4 bg-white rounded-2xl border border-slate-100 hover:border-brand hover:scale-[1.02] transition-all group"
                        >
                          <div className="flex items-center gap-4">
                            <div className="bg-brand/5 p-2.5 rounded-xl group-hover:bg-brand text-brand group-hover:text-white transition-colors">
                              <Settings className="h-5 w-5" />
                            </div>
                            <span className="font-black text-slate-700 text-sm uppercase tracking-wider">Account Settings</span>
                          </div>
                          <ChevronDown className="h-4 w-4 text-slate-300 -rotate-90" />
                        </button>

                        <button 
                          onClick={logout}
                          className="w-full flex items-center justify-between p-4 bg-white rounded-2xl border border-slate-100 hover:border-red-200 hover:scale-[1.02] transition-all group"
                        >
                          <div className="flex items-center gap-4">
                            <div className="bg-red-50 p-2.5 rounded-xl group-hover:bg-red-500 text-red-500 group-hover:text-white transition-colors">
                              <LogOut className="h-5 w-5" />
                            </div>
                            <span className="font-black text-slate-700 text-sm uppercase tracking-wider">Sign Out</span>
                          </div>
                          <X className="h-4 w-4 text-slate-300" />
                        </button>
                      </div>
                      
                      <button 
                        onClick={() => setOpen(false)}
                        className="w-full py-4 text-[10px] font-black text-slate-300 uppercase tracking-[0.3em] hover:text-slate-500 transition-colors"
                      >
                        Close Menu
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
