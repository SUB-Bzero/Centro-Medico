import { useEffect } from "react";
import { signInWithPopup } from "firebase/auth";
import { auth, googleProvider, db } from "../firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Stethoscope, ShieldCheck, Heart, Activity, Users, Building2 } from "lucide-react";

export default function Login() {
  const navigate = useNavigate();
  const { user, userProfile, loading } = useAuth();

  useEffect(() => {
    if (!loading && user && userProfile) {
      const map: Record<string, string> = { receptionist: "/receptionist", administrator: "/administrator", doctor: "/doctor", pharmacist: "/pharmacy", finance: "/finance" };
      navigate(map[userProfile.role] || "/login", { replace: true });
    }
  }, [user, userProfile, loading, navigate]);

  const handleGoogleSignIn = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const fu = result.user;
      const ref = doc(db, "users", fu.uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, { 
          name: fu.displayName || "New User", 
          email: fu.email || "", 
          phone: "", 
          role: "receptionist", 
          profileImageUrl: fu.photoURL || "",
          approved: false, // New users must be approved by an admin
          createdAt: new Date()
        });
      }
    } catch (error) { console.error("Google sign-in error:", error); }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Left Branding */}
      <div className="hidden lg:flex lg:w-[52%] bg-gradient-to-br from-[#0F2557] via-[#1E3A8A] to-[#162d6b] flex-col justify-between p-12 relative overflow-hidden">
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute -top-40 -right-40 w-[500px] h-[500px] rounded-full bg-teal-500/[0.07] blur-3xl" />
          <div className="absolute -bottom-32 -left-32 w-[400px] h-[400px] rounded-full bg-blue-300/[0.08] blur-3xl" />
          <div className="absolute top-1/3 right-1/4 w-[300px] h-[300px] rounded-full bg-[#0D9488]/[0.06] blur-3xl" />
          <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: `radial-gradient(circle at 1px 1px, white 1px, transparent 0)`, backgroundSize: "40px 40px" }} />
        </div>
        <div className="relative z-10"><div className="flex items-center gap-3"><div className="bg-white/10 backdrop-blur-sm rounded-xl p-2.5 border border-white/10"><Stethoscope className="h-7 w-7 text-teal-400" /></div></div></div>
        <div className="relative z-10 text-center">
          <div className="bg-white/[0.07] backdrop-blur-sm rounded-3xl p-8 mb-8 inline-block border border-white/10"><Building2 className="h-16 w-16 text-teal-400 mx-auto" /></div>
          <h1 className="text-5xl font-extrabold text-white mb-1 tracking-tight leading-none">Centro Médico</h1>
          <h1 className="text-5xl font-extrabold text-teal-400 mb-6 tracking-tight leading-none">Bulantulu</h1>
          <div className="mt-10 flex items-center justify-center gap-6">
            {[{ icon: Heart, label: "Patient Care" }, { icon: ShieldCheck, label: "Secure RBAC" }, { icon: Activity, label: "Real-time" }, { icon: Users, label: "Multi-role" }].map((f, i) => (
              <div key={i} className="flex flex-col items-center gap-2 text-blue-300/50"><f.icon className="h-5 w-5" /><span className="text-[10px] font-medium tracking-wide uppercase">{f.label}</span></div>
            ))}
          </div>
        </div>
        <div className="relative z-10 text-center"><p className="text-blue-300/40 text-xs">© {new Date().getFullYear()} Centro Médico Bulantulu — All rights reserved</p></div>
      </div>

      {/* Right Sign In */}
      <div className="w-full lg:w-[48%] flex items-center justify-center p-6 sm:p-8">
        <div className="w-full max-w-[420px]">
          <div className="lg:hidden text-center mb-10">
            <div className="bg-[#1E3A8A] rounded-2xl p-4 inline-block mb-4 shadow-lg shadow-blue-900/20"><Stethoscope className="h-10 w-10 text-teal-400" /></div>
            <h1 className="text-3xl font-extrabold text-[#1E3A8A] tracking-tight">Centro Médico Bulantulu</h1>
            <p className="text-slate-500 text-sm mt-1">Clinic Management System</p>
          </div>
          <div className="card p-8 sm:p-10">
            <div className="text-center mb-8">
              <div className="bg-gradient-to-br from-teal-50 to-blue-50 rounded-2xl p-4 inline-block mb-5 border border-teal-100/50"><ShieldCheck className="h-10 w-10 text-[#0D9488]" /></div>
              <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Welcome Back</h2>
              <p className="text-slate-500 mt-1.5 text-sm">Sign in to access your staff dashboard</p>
            </div>
            <button onClick={handleGoogleSignIn} className="w-full flex items-center justify-center gap-3 bg-white border-2 border-slate-200 rounded-2xl px-6 py-4 text-slate-700 font-semibold hover:border-[#1E3A8A] hover:shadow-lg hover:shadow-blue-900/5 active:scale-[0.98] transition-all duration-200 group">
              <svg className="h-5 w-5" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
              <span className="group-hover:text-[#1E3A8A] transition-colors">Sign In with Google</span>
            </button>

            <div className="mt-8 pt-6 border-t border-slate-100">
              <div className="flex items-center gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="bg-white p-2 rounded-lg shadow-sm">
                  <Activity className="h-4 w-4 text-brand" />
                </div>
                <div className="flex-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">IT System Support</p>
                  <a 
                    href="mailto:jayteca15@gmail.com?subject=Clinic System Support Request&body=Hello IT Support,%0D%0A%0D%0AI am having trouble with the clinic system.%0D%0A%0D%0AHelp needed with: [Login / Account Approval / Other]%0D%0A%0D%0AThank you."
                    className="text-xs text-slate-600 mt-1 font-medium leading-relaxed block hover:text-brand transition-colors"
                  >
                    Facing issues? Contact <span className="font-bold text-brand underline decoration-brand/30">Clinic IT Support</span> for assistance.
                  </a>
                </div>
              </div>
            </div>
          </div>
          <div className="lg:hidden text-center mt-6"><p className="text-xs text-slate-400">© {new Date().getFullYear()} Centro Médico Bulantulu</p></div>
        </div>
      </div>
    </div>
  );
}
