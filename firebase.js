
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";

import {
  getAuth,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyC8g8vZZkIYiaPPybVZnwyCTPgQ5UEwuYY",
  authDomain: "chatnova-9e09e.firebaseapp.com",
  projectId: "chatnova-9e09e",
  storageBucket: "chatnova-9e09e.firebasestorage.app",
  messagingSenderId: "943403719360",
  appId: "1:943403719360:web:f0799bb78ab9524a6a2b25"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

export const persistenceReady = setPersistence(
  auth,
  browserLocalPersistence
);
