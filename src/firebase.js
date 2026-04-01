import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyACy8By4zvCnv-yLJhIdq27IabB4G78ahs",
  authDomain: "note-82ab3.firebaseapp.com",
  projectId: "note-82ab3",
  storageBucket: "note-82ab3.firebasestorage.app",
  messagingSenderId: "145825972408",
  appId: "1:145825972408:web:20899414490f03026cb44d",
  measurementId: "G-RC25NT8RHF"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);