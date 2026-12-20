import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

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

const loginForm = document.getElementById("adminLoginForm");
const loginError = document.getElementById("adminAuthError");
const logoutBtn = document.getElementById("adminLogoutBtn");
const shell = document.getElementById("adminProtectedShell");
const userBadge = document.getElementById("adminUserBadge");

loginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (loginError) loginError.hidden = true;
  const email = document.getElementById("adminEmailInput")?.value.trim() || "";
  const pass = document.getElementById("adminPasswordInput")?.value || "";
  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch {
    if (loginError) {
      loginError.textContent = "Credenciales inválidas.";
      loginError.hidden = false;
    }
  }
});

logoutBtn?.addEventListener("click", async () => {
  await signOut(auth);
});

highlightCurrentNav();

onAuthStateChanged(auth, async (user) => {
  const ok = await isAuthorizedAdmin(user);
  if (!ok) {
    if (user) await signOut(auth);
    document.body.classList.remove("admin-authorized");
    document.body.classList.add("admin-locked");
    if (shell) shell.hidden = true;
    return;
  }

  document.body.classList.remove("admin-locked");
  document.body.classList.add("admin-authorized");
  if (shell) shell.hidden = false;
  if (userBadge) userBadge.textContent = user.email || "Admin";

const page = document.querySelector("main[data-admin-page]")?.dataset.adminPage || "";
  try {
    await loadPageData(page);
  } catch (err) {
    console.error(`Error cargando datos para "${page}":`, err);
  }
});
  // Cargar solo lo que necesita `page`: facturacion | clientes | vendedores | precios | analitica
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// Reutiliza `db` ya inicializado en admin-mpa.js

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
      renderConfigForm(config);
      renderClientSelector(clientes);
      renderSellerSelector(vendedores);
      break;
    }

    case "clientes": {
      const clientes = await loadClientes();
      renderClientsTable(clientes);
      break;
    }

    case "vendedores": {
      const vendedores = await loadVendedores();
      renderSellersList(vendedores);
      break;
    }

    case "precios": {
      const config = await loadConfiguracion();
      renderConfigForm(config);
      break;
    }

    case "analitica": {
      const [config, facturas] = await Promise.all([
        loadConfiguracion(),
        loadFacturas(250)
      ]);
      renderAnalytics(facturas, config);
      break;
    }

    default:
      break;
  }
  const togglePassBtn = document.getElementById("toggleAdminPassword");
const passInput = document.getElementById("adminPasswordInput");
togglePassBtn?.addEventListener("click", () => {
  if (!passInput) return;
  const isHidden = passInput.type === "password";
  passInput.type = isHidden ? "text" : "password";
  togglePassBtn.textContent = isHidden ? "Ocultar" : "Ver";
});
const passwordField = document.getElementById("adminPasswordField");
const passwordInput = document.getElementById("adminPasswordInput");
const authErrorEl = document.getElementById("adminAuthError");

function clearPasswordError() {
  passwordField?.classList.remove("is-error");
  passwordInput?.removeAttribute("aria-invalid");
  if (authErrorEl) {
    authErrorEl.textContent = "";
    authErrorEl.hidden = true;
  }
}

function showPasswordError(message) {
  passwordField?.classList.add("is-error");
  passwordInput?.setAttribute("aria-invalid", "true");
  if (authErrorEl) {
    authErrorEl.textContent = message;
    authErrorEl.hidden = false;
  }
  passwordInput?.focus();
}

passwordInput?.addEventListener("input", clearPasswordError);
}
