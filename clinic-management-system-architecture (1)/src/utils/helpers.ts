import type { Role } from "../contexts/AuthContext";

export const formatKz = (n: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) + " Kz";

export const ROLE_LABEL: Record<string, string> = {
  pending_approval: "Pending Approval", receptionist: "Receptionist", administrator: "Administrator",
  doctor: "Doctor", finance: "Finance", pharmacist: "Pharmacist", nurse: "Nurse",
  massage: "Massage Therapist", laboratorio: "Laboratory",
};

export const ROLE_PATH: Record<string, string> = {
  pending_approval: "/waiting", receptionist: "/reception", administrator: "/admin",
  doctor: "/doctor", finance: "/finance", pharmacist: "/pharmacy", nurse: "/nursery",
  massage: "/massage", laboratorio: "/lab",
};

export const VISIT_TYPE_LABEL: Record<string, string> = {
  consultation: "Consultation", follow_up: "Follow-Up", treatment: "Treatment",
  emergency: "Emergency", massage: "Massage", nursing: "Nursing Care", lab_test: "Laboratory Test",
};

export const STATUS_LABEL: Record<string, string> = {
  waiting_payment: "Awaiting Payment", awaiting_consultation: "Awaiting Consultation",
  in_consultation: "In Consultation", awaiting_med_payment: "Awaiting Payment",
  at_pharmacy: "At Pharmacy", at_nursery: "At Nursery", at_massage: "At Massage",
  at_lab: "At Laboratory", completed: "Completed", dismissed: "Dismissed",
};

export const STATUS_COLOR: Record<string, string> = {
  waiting_payment: "bg-amber-100 text-amber-800", awaiting_consultation: "bg-blue-100 text-blue-800",
  in_consultation: "bg-purple-100 text-purple-800", awaiting_med_payment: "bg-orange-100 text-orange-800",
  at_pharmacy: "bg-teal-100 text-teal-800", at_nursery: "bg-pink-100 text-pink-800",
  at_massage: "bg-violet-100 text-violet-800", at_lab: "bg-cyan-100 text-cyan-800",
  completed: "bg-emerald-100 text-emerald-800", dismissed: "bg-slate-100 text-slate-600",
};

export const DESTINATIONS = [
  { value: "at_pharmacy", label: "Pharmacy" },
  { value: "at_nursery", label: "Nursery" },
  { value: "at_massage", label: "Massage" },
  { value: "at_lab", label: "Laboratory" },
  { value: "awaiting_med_payment", label: "Finance (payment needed)" },
];
