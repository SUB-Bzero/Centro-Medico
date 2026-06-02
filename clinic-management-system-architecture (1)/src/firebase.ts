import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

// ============================================================
// Firebase Configuration — Centro Médico Bulantulu
// All sensitive keys are sourced from Vite environment variables
// defined in the project root .env file.
// ============================================================

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

// Initialize Firebase core app
const app = initializeApp(firebaseConfig);

// Firestore NoSQL database instance
export const db = getFirestore(app);

// Firebase Authentication instance
export const auth = getAuth(app);

// Google Auth provider for staff sign-in via popup
export const googleProvider = new GoogleAuthProvider();

// ============================================================
// Cloudinary Configuration (via Vite env vars)
// Used for unsigned profile image uploads from the frontend.
// ============================================================
export const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
export const CLOUDINARY_UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

// ============================================================
// Firestore Collection Structure Reference:
//
// /users/{uid}
//   { name: String, email: String,
//     role: 'receptionist' | 'administrator' | 'doctor' | 'pharmacist',
//     profileImageUrl: String }
//
// /patients/{patientId}
//   { firstName: String, lastName: String, dob: String,
//     phone: String, outstandingBalance: Number }
//
// /visits/{visitId}
//   { patientId: String,
//     type: 'follow_up' | 'consultation' | 'treatment' | 'medicine_pickup',
//     status: 'at_reception' | 'at_admin' | 'in_consultation' | 'completed',
//     assignedDoctorId: String, price: Number,
//     paymentStatus: 'pending' | 'collected',
//     createdAt: Timestamp }
// ============================================================
