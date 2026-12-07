import { useState, useRef } from "react";
import { useAuth, type UserRole } from "../contexts/AuthContext";
import {
  db,
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UPLOAD_PRESET,
} from "../firebase";
import { doc, updateDoc } from "firebase/firestore";
import {
  User,
  Mail,
  Shield,
  Camera,
  Upload,
  CheckCircle,
  Phone,
  Save,
  Lock,
  Bell,
  BellRing
} from "lucide-react";
import { requestNotificationPermission } from "../utils/notifications";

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
  receptionist: "bg-blue-100 text-blue-800",
  administrator: "bg-purple-100 text-purple-800",
  doctor: "bg-emerald-100 text-emerald-800",
  pharmacist: "bg-amber-100 text-amber-800",
  finance: "bg-rose-100 text-rose-800",
  nurse: "bg-blue-100 text-blue-800",
  massage: "bg-teal-100 text-teal-800"
};

export default function ProfileSettings() {
  const { user, userProfile } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Editable fields
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editing, setEditing] = useState(false);
  const [notifPermission, setNotifPermission] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'default');

  if (!user || !userProfile) return null;

  const startEditing = () => {
    setEditName(userProfile.name);
    setEditPhone(userProfile.phone || "");
    setEditing(true);
  };

  const handleSaveDetails = async () => {
    if (!editName.trim()) return;
    setSaving(true);
    try {
      const userDocRef = doc(db, "users", user.uid);
      await updateDoc(userDocRef, {
        name: editName.trim(),
        phone: editPhone.trim(),
      });
      setEditing(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      console.error("Profile update error:", error);
    } finally {
      setSaving(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadSuccess(false);
    const reader = new FileReader();
    reader.onload = (ev) => setPreviewUrl(ev.target?.result as string);
    reader.readAsDataURL(file);

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
        { method: "POST", body: formData }
      );

      const data = await response.json();
      if (data.secure_url) {
        const userDocRef = doc(db, "users", user.uid);
        await updateDoc(userDocRef, { profileImageUrl: data.secure_url });
        setPreviewUrl(null);
        setUploadSuccess(true);
        setTimeout(() => setUploadSuccess(false), 3000);
      }
    } catch (error) {
      console.error("Cloudinary upload error:", error);
      setPreviewUrl(null);
    } finally {
      setUploading(false);
    }
  };

  const handleEnableNotifications = async () => {
    const permission = await requestNotificationPermission();
    if (permission) {
      setNotifPermission(permission);
    }
  };

  const displayImage =
    previewUrl || userProfile.profileImageUrl || user.photoURL || "";

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">Profile Settings</h2>
          <p className="text-gray-500 text-sm mt-1">
            Manage your personal details, contact info, and profile photo
          </p>
        </div>
        {saveSuccess && (
          <span className="flex items-center gap-1.5 text-emerald-600 text-sm font-medium bg-emerald-50 px-3 py-1.5 rounded-lg">
            <CheckCircle className="h-4 w-4" />
            Saved!
          </span>
        )}
      </div>

      <div className="space-y-6">
        {/* Notification Settings Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-xl ${notifPermission === 'granted' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
              {notifPermission === 'granted' ? <BellRing className="h-6 w-6" /> : <Bell className="h-6 w-6" />}
            </div>
            <div>
              <h3 className="font-bold text-gray-800 tracking-tight">Desktop Notifications</h3>
              <p className="text-sm text-gray-500 font-medium">Get alerted when a patient is waiting for you</p>
            </div>
          </div>
          <button onClick={handleEnableNotifications} disabled={notifPermission === 'granted'} className={`px-6 py-2.5 rounded-xl font-bold text-sm transition-all ${notifPermission === 'granted' ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-[#1E3A8A] text-white hover:bg-[#162d6b] shadow-lg shadow-blue-900/10 active:scale-95'}`}>
            {notifPermission === 'granted' ? 'Enabled' : 'Enable Notifications'}
          </button>
        </div>

        {/* ─── Photo & Basic Info Card ─── */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="bg-gradient-to-r from-[#1E3A8A] to-[#1E3A8A]/80 px-8 py-8">
            <div className="flex flex-col sm:flex-row items-center gap-6">
              {/* Avatar */}
              <div className="relative shrink-0">
                {displayImage ? (
                  <img
                    src={displayImage}
                    alt={userProfile.name}
                    className={`h-28 w-28 rounded-2xl object-cover ring-4 ring-white/20 transition-opacity ${
                      uploading ? "opacity-50" : "opacity-100"
                    }`}
                  />
                ) : (
                  <div className="h-28 w-28 rounded-2xl bg-white/20 flex items-center justify-center ring-4 ring-white/20">
                    <User className="h-14 w-14 text-white" />
                  </div>
                )}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="absolute -bottom-2 -right-2 bg-white rounded-xl p-2.5 shadow-lg hover:shadow-xl transition-all hover:scale-105 disabled:opacity-50"
                >
                  <Camera className="h-5 w-5 text-[#1E3A8A]" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </div>

              {/* Name / Role */}
              <div className="text-center sm:text-left">
                <h3 className="text-2xl font-bold text-white">
                  {userProfile.name}
                </h3>
                <p className="text-blue-200 text-sm mt-1">
                  {userProfile.email}
                </p>
                <span
                  className={`inline-block mt-2 text-xs font-bold px-3 py-1 rounded-full ${
                    roleColors[userProfile.role]
                  }`}
                >
                  {roleLabels[userProfile.role]}
                </span>
                {uploading && (
                  <p className="text-teal-300 text-xs mt-2 flex items-center gap-1.5">
                    <div className="animate-spin rounded-full h-3 w-3 border-2 border-white/30 border-t-white" />
                    Uploading photo…
                  </p>
                )}
                {uploadSuccess && (
                  <p className="text-emerald-300 text-xs mt-2 flex items-center gap-1.5">
                    <CheckCircle className="h-3.5 w-3.5" />
                    Photo updated!
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ─── Personal Details Card ─── */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h3 className="font-semibold text-gray-800 flex items-center gap-2">
              <User className="h-4 w-4 text-[#0D9488]" />
              Personal Details
            </h3>
            {!editing && (
              <button
                onClick={startEditing}
                className="text-sm text-[#1E3A8A] hover:text-[#1E3A8A]/80 font-medium transition-colors"
              >
                Edit Details
              </button>
            )}
          </div>

          <div className="p-6 space-y-4">
            {editing ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A] outline-none transition-all"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                      <input
                        type="tel"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="+244 9XX XXX XXX"
                        className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A] outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={handleSaveDetails}
                    disabled={saving || !editName.trim()}
                    className="bg-[#0D9488] hover:bg-[#0b8278] disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors flex items-center gap-2"
                  >
                    {saving ? (
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Changes
                  </button>
                  <button
                    onClick={() => setEditing(false)}
                    className="text-gray-500 hover:text-gray-700 px-4 py-2.5 text-sm font-medium transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                    <div className="bg-white rounded-lg p-2 shadow-sm">
                      <User className="h-5 w-5 text-[#1E3A8A]" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider">
                        Full Name
                      </p>
                      <p className="text-gray-800 font-medium">
                        {userProfile.name}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                    <div className="bg-white rounded-lg p-2 shadow-sm">
                      <Mail className="h-5 w-5 text-[#1E3A8A]" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider">
                        Email
                      </p>
                      <p className="text-gray-800 font-medium text-sm">
                        {userProfile.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                    <div className="bg-white rounded-lg p-2 shadow-sm">
                      <Phone className="h-5 w-5 text-[#1E3A8A]" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider">
                        Phone
                      </p>
                      <p className="text-gray-800 font-medium">
                        {userProfile.phone || "Not set"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                    <div className="bg-white rounded-lg p-2 shadow-sm">
                      <Shield className="h-5 w-5 text-[#1E3A8A]" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider">
                        Role
                      </p>
                      <span
                        className={`inline-block mt-0.5 text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          roleColors[userProfile.role]
                        }`}
                      >
                        {roleLabels[userProfile.role]}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* ─── Security Info Card ─── */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-800 flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#0D9488]" />
              Account & Security
            </h3>
          </div>
          <div className="p-6">
            <div className="flex items-start gap-4 p-4 bg-blue-50 rounded-xl border border-blue-100">
              <Shield className="h-6 w-6 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-blue-800">
                  Google Authentication
                </p>
                <p className="text-sm text-blue-600 mt-1">
                  Your account is secured via Google Sign-In. Password and
                  two-factor authentication settings are managed through your
                  Google Account.
                </p>
                <a
                  href="https://myaccount.google.com/security"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block mt-2 text-sm font-semibold text-blue-700 hover:text-blue-800 underline underline-offset-2"
                >
                  Manage Google Security →
                </a>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3 text-sm text-gray-500">
              <Upload className="h-4 w-4 shrink-0" />
              <span>
                Profile photos are hosted on Cloudinary. Click the camera icon
                on your avatar to upload a new image.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
