const VALID_TABS = ["facturacion", "clientes", "vendedores", "precios", "analitica"];

function getTabFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get("tab");
  return VALID_TABS.includes(tab) ? tab : "facturacion";
}

function applyActiveTab() {
  const active = getTabFromUrl();

  document.querySelectorAll("[data-tab-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.tabPanel !== active;
  });

  document.querySelectorAll(".admin-tab").forEach((link) => {
    const isCurrent = link.dataset.tab === active;
    link.classList.toggle("is-active", isCurrent);
    link.setAttribute("aria-current", isCurrent ? "page" : "false");
  });
}

window.addEventListener("DOMContentLoaded", applyActiveTab);
window.addEventListener("popstate", applyActiveTab);

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDan4N4jjptFaf9J5Srt0GqBsEO5BDpZo4",
  authDomain: "instapowersc-cb30c.firebaseapp.com",
  projectId: "instapowersc-cb30c",
  storageBucket: "instapowersc-cb30c.firebasestorage.app",
  messagingSenderId: "150847704054",
  appId: "1:150847704054:web:fe5593a647a4bfa7a3d5d7",
  measurementId: "G-HQS6PQZDKS"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

async function checkIsAuthorizedAdmin(user) {
  if (!user) return false;
  const snap = await getDoc(doc(db, "admins", user.uid));
  return snap.exists() && snap.data()?.active === true;
}

onAuthStateChanged(auth, async (user) => {
  const authorized = await checkIsAuthorizedAdmin(user);
  if (!authorized) {
    if (user) await signOut(auth);
    document.body.classList.remove("admin-authorized");
    return;
  }

  document.body.classList.add("admin-authorized");
  // Aquí activas renderTabs() y cargas clientes, facturas, vendedores y configuración
});