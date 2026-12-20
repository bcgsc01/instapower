import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query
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

await setPersistence(auth, browserLocalPersistence).catch(() => {});

const loginForm = document.getElementById("adminLoginForm");
const loginError = document.getElementById("adminAuthError");
const logoutBtn = document.getElementById("adminLogoutBtn");
const shell = document.getElementById("adminProtectedShell");
const userBadge = document.getElementById("adminUserBadge");
const passwordField = document.getElementById("adminPasswordField");
const passwordInput = document.getElementById("adminPasswordInput");
const togglePassBtn = document.getElementById("toggleAdminPassword");

function clearPasswordError() {
  passwordField?.classList.remove("is-error");
  passwordInput?.removeAttribute("aria-invalid");
  if (loginError) {
    loginError.textContent = "";
    loginError.hidden = true;
  }
}

function showPasswordError(message) {
  passwordField?.classList.add("is-error");
  passwordInput?.setAttribute("aria-invalid", "true");
  if (loginError) {
    loginError.textContent = message;
    loginError.hidden = false;
  }
  passwordInput?.focus();
}

passwordInput?.addEventListener("input", clearPasswordError);
togglePassBtn?.addEventListener("click", () => {
  if (!passwordInput) return;
  const isHidden = passwordInput.type === "password";
  passwordInput.type = isHidden ? "text" : "password";
  togglePassBtn.textContent = isHidden ? "Ocultar" : "Ver";
});

function highlightCurrentNav() {
  const current = window.location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".admin-nav-link[data-page]").forEach((link) => {
    const active = link.dataset.page === current;
    link.classList.toggle("is-active", active);
    link.setAttribute("aria-current", active ? "page" : "false");
  });
}

async function isAuthorizedAdmin(user) {
  if (!user) return false;
  const snap = await getDoc(doc(db, "admins", user.uid));
  return snap.exists() && snap.data()?.active === true;
}

loginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearPasswordError();
  const email = document.getElementById("adminEmailInput")?.value.trim() || "";
  const pass = passwordInput?.value || "";
  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    const msg =
      err?.code === "auth/too-many-requests"
        ? "Demasiados intentos. Espera un momento e inténtalo de nuevo."
        : "Credenciales inválidas. Verifica tu contraseña.";
    showPasswordError(msg);
  }
});

logoutBtn?.addEventListener("click", async () => {
  await signOut(auth);
});

highlightCurrentNav();

async function loadConfiguracion() {
  const snap = await getDoc(doc(db, "configuracion", "general"));
  return snap.exists() ? snap.data() : null;
}

async function loadClientes() {
  const q = query(collection(db, "clientes"), orderBy("nombre", "asc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function loadVendedores() {
  const snap = await getDocs(collection(db, "vendedores"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function loadFacturas(maxDocs = 250) {
  const q = query(collection(db, "facturas"), orderBy("createdAt", "desc"), limit(maxDocs));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function loadPageData(page) {
  switch (page) {
    case "facturacion": {
      const [config, clientes, vendedores] = await Promise.all([
        loadConfiguracion(),
        loadClientes(),
        loadVendedores()
      ]);
      window.renderConfigForm?.(config);
      window.renderClientSelector?.(clientes);
      window.renderSellerSelector?.(vendedores);
      break;
    }
    case "clientes": {
      const clientes = await loadClientes();
      window.renderClientsTable?.(clientes);
      break;
    }
    case "vendedores": {
      const vendedores = await loadVendedores();
      window.renderSellersList?.(vendedores);
      break;
    }
    case "precios": {
      const config = await loadConfiguracion();
      window.renderConfigForm?.(config);
      break;
    }
    case "analitica": {
      const [config, facturas] = await Promise.all([
        loadConfiguracion(),
        loadFacturas(250)
      ]);
      window.renderAnalytics?.(facturas, config);
      break;
    }
    default:
      break;
  }
}

onAuthStateChanged(auth, async (user) => {
  const ok = await isAuthorizedAdmin(user);
  if (!ok) {
    if (user) await signOut(auth);
    document.body.classList.remove("admin-authorized");
    document.body.classList.add("admin-locked");
    if (shell) shell.hidden = true;
    return;
  }

  clearPasswordError();
  document.body.classList.remove("admin-locked");
  document.body.classList.add("admin-authorized");
  if (shell) shell.hidden = false;
  if (userBadge) userBadge.textContent = user.email || "Admin";

  const page = shell?.dataset.adminPage || "";
  try {
    await loadPageData(page);
  } catch (err) {
    console.error(`Error cargando datos para "${page}":`, err);
  }
});