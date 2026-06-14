// src/config/firebase.ts
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyA-ofh954pyAmWDle8rG5jNpxnra4EdN74",
  authDomain: "recruitax-4172d.firebaseapp.com",
  projectId: "recruitax-4172d",
  storageBucket: "recruitax-4172d.firebasestorage.app",
  messagingSenderId: "451622971655",
  appId: "1:451622971655:web:5f12edc44c9709d03dbda2",
  measurementId: "G-N1Q72ZSYCH"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
