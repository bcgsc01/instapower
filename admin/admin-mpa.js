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
  initializeFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  addDoc,
  runTransaction,
  serverTimestamp,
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
const db = initializeFirestore(app, {
  experimentalForceLongPolling: true,
  useFetchStreams: false
});

await setPersistence(auth, browserLocalPersistence).catch(() => {});

const loginForm = document.getElementById("adminLoginForm");
const loginSubmitBtn = loginForm?.querySelector('button[type="submit"]');
const loginError = document.getElementById("adminAuthError");
const logoutBtn = document.getElementById("adminLogoutBtn");
const shell = document.getElementById("adminProtectedShell");
const userBadge = document.getElementById("adminUserBadge");

const passwordInput = document.getElementById("adminPasswordInput");
const passwordField =
  document.getElementById("adminPasswordField") ||
  passwordInput?.closest(".admin-password-wrap") ||
  null;
const toggleBtn = document.getElementById("toggleAdminPassword");
const eyeIcon = toggleBtn?.querySelector(".icon-eye");
const eyeOffIcon = toggleBtn?.querySelector(".icon-eye-off");

const CURRENCY_META = {
  USD: { prefix: "USD", locale: "es-VE", wordsLabel: "DOLARES AMERICANOS", rateKey: "USD" },
  ZELLE: { prefix: "Zelle", locale: "en-US", wordsLabel: "DOLARES ZELLE", rateKey: "ZELLE" },
  VES: { prefix: "Bs", locale: "es-VE", wordsLabel: "BOLIVARES", rateKey: "VES" },
  COP: { prefix: "COP", locale: "es-CO", wordsLabel: "PESOS COLOMBIANOS", rateKey: "COP" },
  NEQUI: { prefix: "Nequi", locale: "es-CO", wordsLabel: "PESOS NEQUI", rateKey: "NEQUI" },
  DEPOSITO: { prefix: "Dep.", locale: "es-VE", wordsLabel: "DEPOSITO BANCARIO", rateKey: "DEPOSITO" },
  USDT: { prefix: "USDT", locale: "en-US", wordsLabel: "DOLARES USDT", rateKey: "USDT" }
};

const invoiceState = {
  config: null,
  clientes: [],
  vendedores: [],
  facturas: [],
  productos: [
    {
      id: "mini-ups-ttn-1",
      nombre: "Mini UPS TTN",
      descripcion: "Mini UPS 10,400mAh respaldo continuo",
      precioUsd: 35
    },
    {
      id: "mini-ups-ttn-2",
      nombre: "Mini UPS TTN",
      descripcion: "Mini UPS 20.000mAh respaldo continuo",
      precioUsd: 45
    },
    {
      id: "tws-895b",
      nombre: "Audífonos TWS 895B",
      descripcion: "Audífonos inalámbricos TWS 895B",
      precioUsd: 6
    }
  ],
  lines: []
};

let unsubscribeConfig = null;
let currentAdminDoc = null;

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function clearPasswordError() {
  loginForm?.classList.remove("is-error");
  passwordField?.classList.remove("is-error");
  passwordInput?.removeAttribute("aria-invalid");
  if (loginError) {
    loginError.textContent = "";
    loginError.hidden = true;
  }
}

function showPasswordError(message) {
  loginForm?.classList.add("is-error");
  passwordField?.classList.add("is-error");
  passwordInput?.setAttribute("aria-invalid", "true");
  if (loginError) {
    loginError.textContent = message;
    loginError.hidden = false;
  }
  passwordInput?.focus();
}

passwordInput?.addEventListener("input", clearPasswordError);

toggleBtn?.addEventListener("click", () => {
  if (!passwordInput) return;
  const nextVisible = passwordInput.type === "password";
  passwordInput.type = nextVisible ? "text" : "password";
  toggleBtn.setAttribute("aria-pressed", String(nextVisible));
  toggleBtn.setAttribute("aria-label", nextVisible ? "Ocultar contraseña" : "Mostrar contraseña");
  if (eyeIcon) eyeIcon.hidden = nextVisible;
  if (eyeOffIcon) eyeOffIcon.hidden = !nextVisible;
});

function highlightCurrentNav() {
  const current = (window.location.pathname.split("/").pop() || "facturacion.html").toLowerCase();
  document.querySelectorAll(".admin-nav-link[data-page]").forEach((link) => {
    const page = (link.dataset.page || "").replace(/\.html$/i, "").toLowerCase();
    const currentClean = current.replace(/\.html$/i, "");
    const active = page === currentClean;
    link.classList.toggle("is-active", active);
    link.setAttribute("aria-current", active ? "page" : "false");
  });
}

async function getAdminProfile(user) {
  if (!user) return null;
  const ref = doc(db, "admins", user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    return data?.active === true ? data : null;
  } catch (err) {
    if (err?.code !== "unavailable") throw err;
    await new Promise((r) => setTimeout(r, 800));
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    return data?.active === true ? data : null;
  }
}

loginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearPasswordError();

  const email = document.getElementById("adminEmailInput")?.value.trim() || "";
  const pass = passwordInput?.value || "";

  if (!email || !pass) {
    showPasswordError("Ingresa tu correo y contraseña.");
    return;
  }

  if (loginSubmitBtn) loginSubmitBtn.disabled = true;

  try {
    const cred = await signInWithEmailAndPassword(auth, email, pass);
    const profile = await getAdminProfile(cred.user);
    if (!profile) {
      await signOut(auth);
      showPasswordError("Tu cuenta no tiene permisos administrativos activos.");
    }
  } catch (err) {
    console.error("LOGIN_ERR:", err?.code, err?.message, err);
    const code = err?.code || "";
    const msg =
      code === "auth/too-many-requests"
        ? "Demasiados intentos. Espera un momento e inténtalo de nuevo."
        : code === "auth/wrong-password" || code === "auth/invalid-credential"
          ? "Contraseña incorrecta. Verifica e inténtalo de nuevo."
          : code === "permission-denied"
            ? "Sin permisos en Firestore para leer admins/{uid}."
            : code === "unavailable"
              ? "Firestore cortó la conexión (ERR_CONNECTION_CLOSED). Revisa red/VPN/firewall o prueba long polling."
              : `Error al ingresar (${code || "desconocido"}).`;
    showPasswordError(msg);
  } finally {
    if (loginSubmitBtn) loginSubmitBtn.disabled = false;
  }
});

logoutBtn?.addEventListener("click", async () => {
  if (unsubscribeConfig) {
    unsubscribeConfig();
    unsubscribeConfig = null;
  }
  await signOut(auth);
});

highlightCurrentNav();

function initNetworkStatusPill() {
  if (document.getElementById("ipNetStatusPill")) return;

  const pill = document.createElement("button");
  pill.id = "ipNetStatusPill";
  pill.type = "button";
  pill.className = "ip-net-pill is-checking";
  pill.title = "Clic para comprobar conexión";
  pill.innerHTML = `<span class="ip-net-pill__dot">…</span><span class="ip-net-pill__label">VERIFICANDO</span>`;
  document.body.appendChild(pill);

  const dot = pill.querySelector(".ip-net-pill__dot");
  const label = pill.querySelector(".ip-net-pill__label");

  const setState = (state) => {
    pill.classList.remove("is-online", "is-offline", "is-checking");
    if (state === "online") {
      pill.classList.add("is-online");
      if (dot) dot.textContent = "✓";
      if (label) label.textContent = "ONLINE";
      pill.setAttribute("aria-label", "Estado de conexión: en línea");
    } else if (state === "offline") {
      pill.classList.add("is-offline");
      if (dot) dot.textContent = "✕";
      if (label) label.textContent = "OFFLINE";
      pill.setAttribute("aria-label", "Estado de conexión: sin conexión");
    } else {
      pill.classList.add("is-checking");
      if (dot) dot.textContent = "…";
      if (label) label.textContent = "CHECK";
      pill.setAttribute("aria-label", "Comprobando conexión");
    }
  };

  const probeConnection = async () => {
    if (!navigator.onLine) {
      setState("offline");
      return;
    }
    setState("checking");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      await fetch(`https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`, {
        method: "HEAD",
        mode: "no-cors",
        cache: "no-store",
        signal: controller.signal
      });
      setState("online");
    } catch {
      setState(navigator.onLine ? "online" : "offline");
    } finally {
      clearTimeout(timer);
    }
  };

  window.addEventListener("online", probeConnection);
  window.addEventListener("offline", () => setState("offline"));
  pill.addEventListener("click", probeConnection);

  probeConnection();
}

initNetworkStatusPill();

function numberToWordsEs(num) {
  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return "CERO";
  const units = ["", "UNO", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE"];
  const teens = ["DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISEIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE"];
  const tens = ["", "", "VEINTE", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
  const hundreds = ["", "CIENTO", "DOCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"];

  const section = (val) => {
    if (val === 0) return "";
    if (val === 100) return "CIEN";
    const h = Math.floor(val / 100);
    const t = val % 100;
    let out = h ? `${hundreds[h]} ` : "";
    if (t < 10) out += units[t];
    else if (t < 20) out += teens[t - 10];
    else if (t < 30 && t > 20) out += `VEINTI${units[t - 20]}`;
    else {
      out += tens[Math.floor(t / 10)];
      if (t % 10) out += ` Y ${units[t % 10]}`;
    }
    return out.trim();
  };

  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  const parts = [];
  if (millions) parts.push(millions === 1 ? "UN MILLON" : `${section(millions)} MILLONES`);
  if (thousands) parts.push(thousands === 1 ? "MIL" : `${section(thousands)} MIL`);
  if (rest) parts.push(section(rest));
  return parts.join(" ").trim();
}

function normalizeCurrency(currency = "USD") {
  return currency === "Bs" ? "VES" : currency;
}

function getCurrencyRate(currency) {
  const code = normalizeCurrency(currency);
  if (code === "USD" || code === "ZELLE") return 1;
  const cfg = invoiceState.config || {};
  const rates = cfg.rates || {};
  const rate = Number(rates[code] ?? cfg.tasaBcv ?? 1);
  return rate > 0 ? rate : 1;
}

function formatMoney(val, currency = "USD") {
  const code = normalizeCurrency(currency);
  const meta = CURRENCY_META[code] || CURRENCY_META.USD;
  const num = Number(val) || 0;
  const formatted = num.toLocaleString(meta.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return `${meta.prefix} ${formatted}`;
}

function formatAmountInWords(amount, currency = "USD") {
  const code = normalizeCurrency(currency);
  const meta = CURRENCY_META[code] || CURRENCY_META.USD;
  const abs = Math.abs(Number(amount) || 0);
  const integer = Math.floor(abs);
  const cents = Math.round((abs - integer) * 100);
  const centsText = cents > 0 ? ` CON ${String(cents).padStart(2, "0")}/100` : "";
  return `${numberToWordsEs(integer)} ${meta.wordsLabel}${centsText}`;
}

async function loadConfiguracion() {
  const snap = await getDoc(doc(db, "configuracion", "general"));
  return snap.exists() ? snap.data() : null;
}

function subscribeConfiguracion(onUpdate) {
  if (unsubscribeConfig) unsubscribeConfig();
  const ref = doc(db, "configuracion", "general");
  unsubscribeConfig = onSnapshot(
    ref,
    (snap) => {
      const data = snap.exists() ? snap.data() : null;
      invoiceState.config = data;
      onUpdate?.(data);
    },
    (err) => {
      console.warn("Stream de configuración detenido:", err?.code || err);
    }
  );
}
const COSTS_COLLECTION = "costosProductos";
let costosCache = new Map();
let extraCostsDraft = [];

function normalizeCostKey(name = "") {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function computeCostBreakdown({
  costoBaseUsd = 0,
  fleteMaritimoUsd = 0,
  publicidadUsd = 0,
  otrosGastos = [],
  margenObjetivoPct = 0,
  precioVentaActualUsd = 0
}) {
  const base = Number(costoBaseUsd) || 0;
  const freight = Number(fleteMaritimoUsd) || 0;
  const ads = Number(publicidadUsd) || 0;
  const extrasTotal = (Array.isArray(otrosGastos) ? otrosGastos : []).reduce(
    (acc, item) => acc + (Number(item?.amountUsd) || 0),
    0
  );

  const costoTotalUsd = base + freight + ads + extrasTotal;
  const marginRatio = Math.min(Math.max(Number(margenObjetivoPct) || 0, 0), 95) / 100;
  const precioSugeridoUsd = marginRatio < 1 ? costoTotalUsd / (1 - marginRatio) : costoTotalUsd;
  const selling = Number(precioVentaActualUsd) || 0;
  const diffVsSuggestedPct =
    precioSugeridoUsd > 0 ? ((selling - precioSugeridoUsd) / precioSugeridoUsd) * 100 : 0;

  return {
    costoTotalUsd,
    precioSugeridoUsd,
    diffVsSuggestedPct
  };
}
async function loadCostosProductos(isOwner) {
  costosCache = new Map();
  if (!isOwner) return costosCache;

  const snap = await getDocs(collection(db, COSTS_COLLECTION));
  snap.forEach((docSnap) => {
    const data = docSnap.data() || {};
    costosCache.set(docSnap.id, { id: docSnap.id, ...data });
  });
  return costosCache;
}

function renderExtraCostsInputs() {
  const list = document.getElementById("extraCostsList");
  if (!list) return;
  list.innerHTML = "";

  extraCostsDraft.forEach((item, idx) => {
    const row = document.createElement("div");
    row.style.cssText = "display:grid;grid-template-columns:1fr 140px auto;gap:0.5rem;";

    const labelInput = document.createElement("input");
    labelInput.type = "text";
    labelInput.className = "ip-control";
    labelInput.placeholder = `Gasto extra ${idx + 1}`;
    labelInput.value = item.label || "";
    labelInput.addEventListener("input", () => {
      extraCostsDraft[idx].label = labelInput.value;
    });

    const amountInput = document.createElement("input");
    amountInput.type = "number";
    amountInput.step = "0.01";
    amountInput.min = "0";
    amountInput.className = "ip-control";
    amountInput.value = item.amountUsd ?? 0;
    amountInput.addEventListener("input", () => {
      extraCostsDraft[idx].amountUsd = Number(amountInput.value) || 0;
      refreshCostPreviews();
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "ip-btn-dark";
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      extraCostsDraft.splice(idx, 1);
      renderExtraCostsInputs();
      refreshCostPreviews();
    });

    row.append(labelInput, amountInput, removeBtn);
    list.appendChild(row);
  });
}

function refreshCostPreviews() {
  const base = Number(document.getElementById("costBaseInput")?.value) || 0;
  const freight = Number(document.getElementById("costFreightInput")?.value) || 0;
  const ads = Number(document.getElementById("costAdsInput")?.value) || 0;
  const margin = Number(document.getElementById("costMarginInput")?.value) || 0;
  const selling = Number(document.getElementById("costSellingPriceInput")?.value) || 0;

  const { costoTotalUsd, precioSugeridoUsd, diffVsSuggestedPct } = computeCostBreakdown({
    costoBaseUsd: base,
    fleteMaritimoUsd: freight,
    publicidadUsd: ads,
    otrosGastos: extraCostsDraft,
    margenObjetivoPct: margin,
    precioVentaActualUsd: selling
  });

  const totalEl = document.getElementById("costTotalPreview");
  const sugEl = document.getElementById("costSuggestedPreview");
  const diffEl = document.getElementById("costDiffPreview");
  if (totalEl) totalEl.textContent = `$${costoTotalUsd.toFixed(2)}`;
  if (sugEl) sugEl.textContent = `$${precioSugeridoUsd.toFixed(2)}`;
  if (diffEl) {
    const sign = diffVsSuggestedPct > 0 ? "+" : "";
    diffEl.textContent = `${sign}${diffVsSuggestedPct.toFixed(1)}%`;
  }
}

async function bindCostosPage() {
  const select = document.getElementById("costProductSelect");
  if (!select) return;

  const isOwner = currentAdminDoc?.role === "owner";
  const catalog = Array.isArray(invoiceState?.config?.productos) ? invoiceState.config.productos : [];
  await loadCostosProductos(isOwner);

  select.innerHTML = catalog
    .map((p, i) => {
      const id = String(p.id || p.sku || p.nombre || `prod-${i}`);
      const name = String(p.nombre || p.name || id);
      return `<option value="${escapeHtml(id)}" data-name="${escapeHtml(name)}">${escapeHtml(name)}</option>`;
    })
    .join("");

  const loadSelectedProduct = () => {
    const id = select.value;
    const prod = catalog.find((p, i) => String(p.id || p.sku || p.nombre || `prod-${i}`) === id) || {};
    const saved = costosCache.get(id) || {};

    document.getElementById("costBaseInput").value = saved.costoBaseUsd ?? 0;
    document.getElementById("costFreightInput").value = saved.fleteMaritimoUsd ?? 0;
    document.getElementById("costAdsInput").value = saved.publicidadUsd ?? 0;
    document.getElementById("costMarginInput").value = saved.margenObjetivoPct ?? 35;
    document.getElementById("costSellingPriceInput").value =
      saved.precioVentaActualUsd ?? prod.precioUsd ?? 0;

    extraCostsDraft = Array.isArray(saved.otrosGastos) ? saved.otrosGastos.map((x) => ({ ...x })) : [];
    renderExtraCostsInputs();
    refreshCostPreviews();
  };

  if (select.dataset.bound !== "true") {
    select.dataset.bound = "true";
    select.addEventListener("change", loadSelectedProduct);
  }

  ["costBaseInput", "costFreightInput", "costAdsInput", "costMarginInput", "costSellingPriceInput"].forEach(
    (id) => {
      const el = document.getElementById(id);
      if (el && el.dataset.bound !== "true") {
        el.dataset.bound = "true";
        el.addEventListener("input", refreshCostPreviews);
      }
    }
  );

  const addExtraBtn = document.getElementById("addExtraCostBtn");
  if (addExtraBtn && addExtraBtn.dataset.bound !== "true") {
    addExtraBtn.dataset.bound = "true";
    addExtraBtn.addEventListener("click", () => {
      extraCostsDraft.push({ label: "", amountUsd: 0 });
      renderExtraCostsInputs();
      refreshCostPreviews();
    });
  }

  const saveCostBtn = document.getElementById("saveProductCostBtn");
  if (saveCostBtn && saveCostBtn.dataset.bound !== "true") {
    saveCostBtn.dataset.bound = "true";
    saveCostBtn.addEventListener("click", async () => {
      if (currentAdminDoc?.role !== "owner") {
        alert("Solo el owner puede guardar costos.");
        return;
      }

      const statusEl = document.getElementById("costStatusMsg");
      const productId = select.value;
      if (!productId) return;

      const option = select.selectedOptions[0];
      const productName = option?.dataset?.name || productId;

      const payload = {
        productId,
        productName,
        normalizedKey: normalizeCostKey(productName),
        costoBaseUsd: Number(document.getElementById("costBaseInput")?.value) || 0,
        fleteMaritimoUsd: Number(document.getElementById("costFreightInput")?.value) || 0,
        publicidadUsd: Number(document.getElementById("costAdsInput")?.value) || 0,
        otrosGastos: extraCostsDraft.filter((x) => (Number(x.amountUsd) || 0) > 0 || (x.label || "").trim()),
        margenObjetivoPct: Number(document.getElementById("costMarginInput")?.value) || 0,
        precioVentaActualUsd: Number(document.getElementById("costSellingPriceInput")?.value) || 0,
        updatedAt: serverTimestamp()
      };

      const calc = computeCostBreakdown(payload);
      payload.costoTotalUsd = calc.costoTotalUsd;
      payload.precioSugeridoUsd = calc.precioSugeridoUsd;

      await setDoc(doc(db, COSTS_COLLECTION, productId), payload, { merge: true });
      costosCache.set(productId, payload);

      const syncCatalog = Boolean(document.getElementById("syncCatalogPriceCheckbox")?.checked);
      if (syncCatalog && Array.isArray(invoiceState?.config?.productos)) {
        const updatedProducts = invoiceState.config.productos.map((p, i) => {
          const pid = String(p.id || p.sku || p.nombre || `prod-${i}`);
          return pid === productId ? { ...p, precioUsd: payload.precioVentaActualUsd } : p;
        });
        await setDoc(
          doc(db, "configuracion", "general"),
          { productos: updatedProducts, updatedAt: serverTimestamp() },
          { merge: true }
        );
        invoiceState.config.productos = updatedProducts;
      }

      if (statusEl) {
        statusEl.textContent = `Guardado ${productName} (Costo total: $${payload.costoTotalUsd.toFixed(2)}).`;
      }
    });
  }

  loadSelectedProduct();
}

const INVENTORY_COLLECTION = "inventario";
const INVENTORY_MOVEMENTS_COLLECTION = "movimientosInventario";

let inventarioCache = new Map();
let movimientosCache = [];

function normalizeSku(sku = "") {
  const clean = String(sku || "").trim().toUpperCase();
  return /^SKU-\d{4,}$/.test(clean) ? clean : "";
}
function resolveLineProductId(line = {}) {
  const directId = String(line?.productId ?? line?.sku ?? line?.id ?? "").trim();
  if (directId) {
    return normalizeSku(directId) || normalizeInventoryDocId(directId, "");
  }

  // Respaldo solo para facturas antiguas sin productId (sin usar description)
  const rawName = String(line?.product ?? line?.nombre ?? "").trim();
  if (!rawName) return "sin-id";

  const targetKey = normalizeCostKey(rawName);
  const catalog = Array.isArray(invoiceState?.config?.productos) ? invoiceState.config.productos : [];
  const matched = catalog.find((p) => normalizeCostKey(p?.nombre || p?.name || "") === targetKey);
  if (matched) {
    const mId = String(matched.id || matched.sku || "").trim();
    return normalizeSku(mId) || normalizeInventoryDocId(mId, matched.nombre || rawName);
  }

  return normalizeInventoryDocId("", rawName);
}

function getProductLabelById(productId, fallbackName = "") {
  const cleanId = String(productId || "").trim();
  const invItem = inventarioCache.get(cleanId);
  if (invItem?.productName) return invItem.productName;

  const catalog = Array.isArray(invoiceState?.config?.productos) ? invoiceState.config.productos : [];
  const found = catalog.find((p, i) => {
    const pid = String(p?.id || p?.sku || `prod-${i}`).trim();
    const normPid = normalizeSku(pid) || normalizeInventoryDocId(pid, p?.nombre || p?.name || "");
    return pid === cleanId || normPid === cleanId;
  });
  if (found?.nombre || found?.name) return found.nombre || found.name;

  return fallbackName || cleanId || "Producto";
}

function normalizeInventoryDocId(productId = "", productName = "") {
  const sku = normalizeSku(productId);
  if (sku) return sku;

  const raw = String(productId || productName || "").trim();
  const slug = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || normalizeCostKey(productName).replace(/\s+/g, "-") || "producto";
}

function getInventoryStatus(item = {}) {
  const stock = Number(item.stockActual) || 0;
  const min = Number(item.stockMinimo) || 0;
  if (stock <= 0) return "out";
  if (min > 0 && stock <= min) return "low";
  return "ok";
}

function renderInventoryStatusBadge(status) {
  if (status === "out") return `<span class="inv-badge inv-badge--out">Agotado</span>`;
  if (status === "low") return `<span class="inv-badge inv-badge--low">Bajo mínimo</span>`;
  return `<span class="inv-badge inv-badge--ok">OK</span>`;
}

async function loadInventario() {
  inventarioCache = new Map();
  const snap = await getDocs(collection(db, INVENTORY_COLLECTION));
  snap.forEach((docSnap) => {
    const data = docSnap.data() || {};
    inventarioCache.set(docSnap.id, { id: docSnap.id, ...data });
  });
  return inventarioCache;
}

async function loadMovimientosInventario(maxDocs = 150) {
  const q = query(
    collection(db, INVENTORY_MOVEMENTS_COLLECTION),
    orderBy("createdAt", "desc"),
    limit(maxDocs)
  );
  const snap = await getDocs(q);
  movimientosCache = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return movimientosCache;
}

function formatMovementDate(mov) {
  const ts = mov?.createdAt;
  if (ts?.toDate) return ts.toDate().toLocaleString("es-VE");
  if (typeof ts?.seconds === "number") return new Date(ts.seconds * 1000).toLocaleString("es-VE");
  return "—";
}

function exportMovementsToCsv(movements = []) {
  const typeFilter = (document.getElementById("filterMovType")?.value || "").trim();
  const rows = (Array.isArray(movements) ? movements : []).filter((m) =>
    !typeFilter ? true : m.type === typeFilter
  );

  const headers = [
    "Fecha",
    "Producto ID",
    "Producto",
    "Tipo",
    "Delta",
    "Factura / Entrega",
    "Nota",
    "Usuario"
  ];

  const escapeCsv = (val) => {
    const str = String(val ?? "").replaceAll('"', '""');
    return `"${str}"`;
  };

  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((m) =>
      [
        formatMovementDate(m),
        m.productId || "",
        m.productName || "",
        m.type || "",
        Number(m.qtyDelta) || 0,
        m.deliveryNumber || m.invoiceId || "",
        m.note || "",
        m.createdBy || ""
      ]
        .map(escapeCsv)
        .join(",")
    )
  ];

  // BOM UTF-8 para que Excel abra tildes y ñ sin romperse
  const blob = new Blob(["\uFEFF" + lines.join("\n")], {
    type: "text/csv;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `instapower-movimientos-inventario-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function populateInventoryProductSelect() {
  const select = document.getElementById("invProdSelect");
  if (!select) return;

  const catalog = Array.isArray(invoiceState?.config?.productos) ? invoiceState.config.productos : [];
  const optionsMap = new Map();

  catalog.forEach((p, idx) => {
    const name = String(p.nombre || p.name || p.id || `Producto ${idx + 1}`).trim();
    const id = normalizeInventoryDocId(p.id || p.sku || name, name);
    optionsMap.set(id, { id, name });
  });

  inventarioCache.forEach((item, id) => {
    if (!optionsMap.has(id)) {
      optionsMap.set(id, { id, name: item.productName || id });
    }
  });

  const prev = select.value;
  const entries = [...optionsMap.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
  select.innerHTML = entries
    .map((o) => `<option value="${escapeHtml(o.id)}" data-name="${escapeHtml(o.name)}">${escapeHtml(o.name)}</option>`)
    .join("");

  if (prev && optionsMap.has(prev)) {
    select.value = prev;
  }

  const current = inventarioCache.get(select.value);
  const minInput = document.getElementById("invMinStock");
  if (minInput && current?.stockMinimo != null) {
    minInput.value = current.stockMinimo;
  }
}

function renderInventoryKpis(items = []) {
  let ingresadas = 0;
  let vendidas = 0;
  let restante = 0;
  let alertas = 0;

  for (const item of items) {
    const ing = Number(item.ingresadasTotal) || 0;
    const ven = Number(item.vendidasTotal) || 0;
    const rem = Number(item.stockActual) || 0;
    ingresadas += ing;
    vendidas += ven;
    restante += rem;
    const st = getInventoryStatus(item);
    if (st === "low" || st === "out") alertas += 1;
  }

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };
  setTxt("kpiInvIngresadas", ingresadas);
  setTxt("kpiInvVendidas", vendidas);
  setTxt("kpiInvRestante", restante);
  setTxt("kpiInvAlertas", alertas);
}

function renderInventoryTable() {
  const tbody = document.getElementById("inventoryTableBody");
  if (!tbody) return;

  const isOwner = currentAdminDoc?.role === "owner";
  const search = (document.getElementById("searchInventoryInput")?.value || "")
    .trim()
    .toLowerCase();
  const statusFilter = (document.getElementById("filterInventoryStatus")?.value || "").trim();

  const allItems = [...inventarioCache.values()].sort((a, b) =>
    String(a.productName || a.id || "").localeCompare(String(b.productName || b.id || ""), "es")
  );
  renderInventoryKpis(allItems);

  const filtered = allItems.filter((item) => {
    const name = String(item.productName || "").toLowerCase();
    const id = String(item.id || "").toLowerCase();
    const sku = String(item.sku || item.productId || "").toLowerCase();
    if (search && !name.includes(search) && !id.includes(search) && !sku.includes(search)) {
      return false;
    }

    const status = getInventoryStatus(item);
    if (statusFilter && status !== statusFilter) return false;
    return true;
  });

  const colSpan = isOwner ? 7 : 6;
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="${colSpan}" class="admin-empty">No hay productos en inventario.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((item) => {
      const id = String(item.id || "");
      const name = item.productName || id || "—";
      const ing = Number(item.ingresadasTotal) || 0;
      const ven = Number(item.vendidasTotal) || 0;
      const rem = Number(item.stockActual) || 0;
      const min = Number(item.stockMinimo) || 0;
      const status = getInventoryStatus(item);

      return `<tr>
        <td>${escapeHtml(name)}</td>
        <td>${escapeHtml(ing)}</td>
        <td>${escapeHtml(ven)}</td>
        <td><strong>${escapeHtml(rem)}</strong></td>
        <td>${escapeHtml(min)}</td>
        <td>${renderInventoryStatusBadge(status)}</td>
        ${
          isOwner
            ? `<td class="admin-actions-cell">
                <button type="button" class="ip-btn-dark" data-inv-select="${escapeHtml(id)}">Cargar</button>
                <button type="button" class="ip-btn-danger" data-inv-delete="${escapeHtml(id)}">Borrar</button>
              </td>`
            : ""
        }
      </tr>`;
    })
    .join("");
}

function renderInventoryMovementsTable() {
  const tbody = document.getElementById("inventoryMovementsBody");
  if (!tbody) return;

  const typeFilter = (document.getElementById("filterMovType")?.value || "").trim();
  const filtered = movimientosCache.filter((m) => (!typeFilter ? true : m.type === typeFilter));

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="admin-empty">Sin movimientos registrados.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((m) => {
      const delta = Number(m.qtyDelta) || 0;
      const signClass = delta >= 0 ? "inv-delta--pos" : "inv-delta--neg";
      const deltaText = `${delta > 0 ? "+" : ""}${delta}`;
      const refText = [m.deliveryNumber ? `Entrega #${m.deliveryNumber}` : "", m.note || ""]
        .filter(Boolean)
        .join(" · ") || "—";

      return `<tr>
        <td>${escapeHtml(formatMovementDate(m))}</td>
        <td>${escapeHtml(m.productName || m.productId || "—")}</td>
        <td>${escapeHtml(m.type || "—")}</td>
        <td class="${signClass}">${escapeHtml(deltaText)}</td>
        <td>${escapeHtml(refText)}</td>
      </tr>`;
    })
    .join("");
}

async function syncCatalogToInventory() {
  if (currentAdminDoc?.role !== "owner") return;
  const catalog = Array.isArray(invoiceState?.config?.productos) ? invoiceState.config.productos : [];
  const statusEl = document.getElementById("invStatusMsg");

  for (let i = 0; i < catalog.length; i++) {
    const p = catalog[i];
    const name = String(p.nombre || p.name || p.id || `Producto ${i + 1}`).trim();
    const id = normalizeInventoryDocId(p.id || p.sku || name, name);
    if (!inventarioCache.has(id)) {
      const payload = {
        productId: id,
        productName: name,
        normalizedKey: normalizeCostKey(name),
        ingresadasTotal: 0,
        vendidasTotal: 0,
        stockActual: 0,
        stockMinimo: 5,
        updatedAt: serverTimestamp()
      };
      await setDoc(doc(db, INVENTORY_COLLECTION, id), payload, { merge: true });
      inventarioCache.set(id, payload);
    }
  }

  populateInventoryProductSelect();
  renderInventoryTable();
  if (statusEl) statusEl.textContent = "Catálogo sincronizado con inventario.";
}

async function renameInventoryProductSku(oldId, newSkuRaw) {
  if (currentAdminDoc?.role !== "owner") {
    alert("Solo el owner puede cambiar el SKU.");
    return null;
  }

  const newId = normalizeSku(newSkuRaw);
  if (!newId) {
    alert("El SKU debe tener el formato SKU-#### (ej. SKU-0001).");
    return null;
  }
  if (!oldId || oldId === newId) return oldId;

  const existingOld = inventarioCache.get(oldId);
  if (!existingOld) {
    alert("No se encontró el registro actual en inventario.");
    return null;
  }
  if (inventarioCache.has(newId)) {
    alert(`Ya existe un producto en inventario con ${newId}.`);
    return null;
  }

  const oldRef = doc(db, INVENTORY_COLLECTION, oldId);
  const newRef = doc(db, INVENTORY_COLLECTION, newId);

  try {
    await runTransaction(db, async (tx) => {
      const oldSnap = await tx.get(oldRef);
      const newSnap = await tx.get(newRef);
      if (!oldSnap.exists()) throw new Error("NOT_FOUND");
      if (newSnap.exists()) throw new Error("SKU_EXISTS");

      const data = oldSnap.data() || {};
      tx.set(newRef, {
        ...data,
        productId: newId,
        sku: newId,
        updatedAt: serverTimestamp()
      });
      tx.delete(oldRef);
    });
  } catch (err) {
    if (err?.message === "SKU_EXISTS") {
      alert(`Ya existe un producto en inventario con ${newId}.`);
      return null;
    }
    if (err?.message === "NOT_FOUND") {
      alert("No se encontró el documento origen en Firestore.");
      return null;
    }
    console.error("Error renombrando SKU:", err);
    alert("No se pudo cambiar el SKU en inventario.");
    return null;
  }

  // Actualizar catálogo en configuracion/general si coincide nombre o id anterior
  const catalog = Array.isArray(invoiceState?.config?.productos) ? invoiceState.config.productos : [];
  const oldNameKey = normalizeCostKey(existingOld.productName || "");
  let catalogChanged = false;

  const updatedCatalog = catalog.map((p) => {
    const pId = String(p?.id || p?.sku || "").trim().toUpperCase();
    const pKey = normalizeCostKey(p?.nombre || p?.name || "");
    if (pId === String(oldId).toUpperCase() || (oldNameKey && pKey === oldNameKey)) {
      catalogChanged = true;
      return { ...p, id: newId, sku: newId };
    }
    return p;
  });

  if (catalogChanged) {
    await setDoc(
      doc(db, "configuracion", "general"),
      { productos: updatedCatalog, updatedAt: serverTimestamp() },
      { merge: true }
    );
    invoiceState.config = { ...(invoiceState.config || {}), productos: updatedCatalog };
  }

  // Sincronizar caché local
  const { id: _ignored, ...rest } = existingOld;
  inventarioCache.delete(oldId);
  inventarioCache.set(newId, { id: newId, ...rest, productId: newId, sku: newId });

  populateInventoryProductSelect();
  renderInventoryTable();
  return newId;
}

function getNextSkuSequence() {
  let maxSeq = 0;
  const checkValue = (val) => {
    const sku = normalizeSku(val);
    if (!sku) return;
    const n = parseInt(sku.replace("SKU-", ""), 10);
    if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
  };

  inventarioCache.forEach((item, id) => {
    checkValue(id);
    checkValue(item?.productId);
    checkValue(item?.sku);
  });

  const catalog = Array.isArray(invoiceState?.config?.productos) ? invoiceState.config.productos : [];
  for (const p of catalog) {
    checkValue(p?.id);
    checkValue(p?.sku);
  }

  return `SKU-${String(maxSeq + 1).padStart(4, "0")}`;
}

function populateDefineSkuSelect() {
  const select = document.getElementById("defProdSelect");
  const skuInput = document.getElementById("defSkuInput");
  if (!select) return;

  const catalog = Array.isArray(invoiceState?.config?.productos) ? invoiceState.config.productos : [];
  const optionsMap = new Map();

  catalog.forEach((p, idx) => {
    const name = String(p.nombre || p.name || p.id || `Producto ${idx + 1}`).trim();
    const id = normalizeInventoryDocId(p.id || p.sku || name, name);
    optionsMap.set(id, { id, name });
  });

  inventarioCache.forEach((item, id) => {
    if (!optionsMap.has(id)) {
      optionsMap.set(id, { id, name: item.productName || id });
    }
  });

  const prev = select.value;
  const entries = [...optionsMap.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
  select.innerHTML = entries
    .map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.name)}</option>`)
    .join("");

  if (prev && optionsMap.has(prev)) {
    select.value = prev;
  }

  const syncInput = () => {
    if (!skuInput) return;
    const currentId = select.value;
    const item = inventarioCache.get(currentId);
    const existingSku = normalizeSku(item?.sku || item?.productId || currentId);
    skuInput.value = existingSku || getNextSkuSequence();
  };

  if (select.dataset.bound !== "true") {
    select.dataset.bound = "true";
    select.addEventListener("change", syncInput);
  }
  syncInput();
}

function bindDefineProductSku() {
  const select = document.getElementById("defProdSelect");
  const skuInput = document.getElementById("defSkuInput");
  const genBtn = document.getElementById("generateNextSkuBtn");
  const saveBtn = document.getElementById("saveProductSkuBtn");
  const statusEl = document.getElementById("defSkuStatusMsg");
  if (!select || !skuInput || !saveBtn) return;

  populateDefineSkuSelect();

  if (genBtn && genBtn.dataset.bound !== "true") {
    genBtn.dataset.bound = "true";
    genBtn.addEventListener("click", () => {
      skuInput.value = getNextSkuSequence();
      if (statusEl) statusEl.textContent = `Secuencia sugerida: ${skuInput.value}`;
    });
  }

  if (saveBtn.dataset.bound !== "true") {
    saveBtn.dataset.bound = "true";
    saveBtn.addEventListener("click", async () => {
      if (currentAdminDoc?.role !== "owner") {
        alert("Solo el owner puede definir o cambiar SKUs.");
        return;
      }

      const currentId = select.value;
      const targetSku = normalizeSku(skuInput.value);
      if (!currentId || !targetSku) {
        alert("Usa el formato SKU-#### (ej. SKU-0001).");
        return;
      }

      saveBtn.disabled = true;
      try {
        let finalId = currentId;
        if (currentId !== targetSku) {
          const renamed = await renameInventoryProductSku(currentId, targetSku);
          if (!renamed) return;
          finalId = renamed;
        } else {
          await setDoc(
            doc(db, INVENTORY_COLLECTION, finalId),
            { productId: finalId, sku: finalId, updatedAt: serverTimestamp() },
            { merge: true }
          );
        }

        populateDefineSkuSelect();
        select.value = finalId;
        skuInput.value = finalId;
        if (statusEl) statusEl.textContent = `SKU ${finalId} guardado.`;
      } finally {
        saveBtn.disabled = false;
      }
    });
  }
}

async function bindInventarioPage() {
  const isOwner = currentAdminDoc?.role === "owner";
  await Promise.all([loadInventario(), loadMovimientosInventario(150)]);
  populateInventoryProductSelect();
  populateDefineSkuSelect();
  bindDefineProductSku();
  renderInventoryTable();
  renderInventoryMovementsTable();

  const exportCsvBtn = document.getElementById("exportMovementsCsvBtn");
  if (exportCsvBtn && exportCsvBtn.dataset.bound !== "true") {
    exportCsvBtn.dataset.bound = "true";
    exportCsvBtn.addEventListener("click", () => {
      exportMovementsToCsv(movimientosCache);
    });
  }

  const requireStockToggle = document.getElementById("requireStockToggle");
  if (requireStockToggle) {
    requireStockToggle.checked = invoiceState?.config?.requireStockToInvoice !== false;
    requireStockToggle.disabled = !isOwner;

    if (requireStockToggle.dataset.bound !== "true") {
      requireStockToggle.dataset.bound = "true";
      requireStockToggle.addEventListener("change", async () => {
        if (currentAdminDoc?.role !== "owner") {
          requireStockToggle.checked = invoiceState?.config?.requireStockToInvoice !== false;
          return;
        }
        const enabled = Boolean(requireStockToggle.checked);
        await setDoc(
          doc(db, "configuracion", "general"),
          { requireStockToInvoice: enabled, updatedAt: serverTimestamp() },
          { merge: true }
        );
        invoiceState.config = { ...(invoiceState.config || {}), requireStockToInvoice: enabled };
      });
    }
  }

  const searchInput = document.getElementById("searchInventoryInput");
  if (searchInput && searchInput.dataset.bound !== "true") {
    searchInput.dataset.bound = "true";
    searchInput.addEventListener("input", renderInventoryTable);
  }

  const statusFilter = document.getElementById("filterInventoryStatus");
  if (statusFilter && statusFilter.dataset.bound !== "true") {
    statusFilter.dataset.bound = "true";
    statusFilter.addEventListener("change", renderInventoryTable);
  }

  const movFilter = document.getElementById("filterMovType");
  if (movFilter && movFilter.dataset.bound !== "true") {
    movFilter.dataset.bound = "true";
    movFilter.addEventListener("change", renderInventoryMovementsTable);
  }

  const prodSelect = document.getElementById("invProdSelect");
  const typeSelect = document.getElementById("invMovType");
  const qtyLabel = document.getElementById("invQtyLabel");

  const updateQtyLabel = () => {
    if (!qtyLabel) return;
    qtyLabel.textContent = typeSelect?.value === "ajuste" ? "Stock físico real" : "Unidades";
  };

  if (typeSelect && typeSelect.dataset.bound !== "true") {
    typeSelect.dataset.bound = "true";
    typeSelect.addEventListener("change", updateQtyLabel);
  }
  updateQtyLabel();

  if (prodSelect && prodSelect.dataset.bound !== "true") {
    prodSelect.dataset.bound = "true";
    prodSelect.addEventListener("change", () => {
      const current = inventarioCache.get(prodSelect.value);
      const minInput = document.getElementById("invMinStock");
      if (minInput && current?.stockMinimo != null) {
        minInput.value = current.stockMinimo;
      }
    });
  }

  const syncBtn = document.getElementById("syncCatalogToInvBtn");
  if (syncBtn && syncBtn.dataset.bound !== "true") {
    syncBtn.dataset.bound = "true";
    syncBtn.addEventListener("click", async () => {
      if (!isOwner) return;
      syncBtn.disabled = true;
      try {
        await syncCatalogToInventory();
        populateDefineSkuSelect();
      } finally {
        syncBtn.disabled = false;
      }
    });
  }

  const form = document.getElementById("inventoryMovementForm");
  if (form && form.dataset.bound !== "true") {
    form.dataset.bound = "true";
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (currentAdminDoc?.role !== "owner") {
        alert("Solo el owner puede registrar entradas o ajustes.");
        return;
      }
      const productId = prodSelect?.value || "";
      if (!productId) return;

      const productName = prodSelect?.selectedOptions?.[0]?.dataset?.name || productId;
      const type = typeSelect?.value || "entrada";
      const qty = Math.max(0, Math.floor(Number(document.getElementById("invMovQty")?.value) || 0));
      const minStock = Math.max(0, Math.floor(Number(document.getElementById("invMinStock")?.value) || 0));
      const note = document.getElementById("invMovNote")?.value?.trim() || "";
      const statusEl = document.getElementById("invStatusMsg");

      const existing = inventarioCache.get(productId) || {
        productId,
        productName,
        normalizedKey: normalizeCostKey(productName),
        ingresadasTotal: 0,
        vendidasTotal: 0,
        stockActual: 0,
        stockMinimo: minStock
      };

      let ingresadasTotal = Number(existing.ingresadasTotal) || 0;
      const vendidasTotal = Number(existing.vendidasTotal) || 0;
      let stockActual = Number(existing.stockActual) || 0;
      let qtyDelta = 0;

      if (type === "entrada") {
        qtyDelta = qty;
        ingresadasTotal += qty;
        stockActual += qty;
      } else if (type === "devolucion") {
        const applied = Math.min(stockActual, qty);
        qtyDelta = -applied;
        stockActual -= applied;
      } else if (type === "ajuste") {
        qtyDelta = qty - stockActual;
        stockActual = qty;
      }

      const updatedDoc = {
        productId,
        productName,
        normalizedKey: normalizeCostKey(productName),
        ingresadasTotal,
        vendidasTotal,
        stockActual,
        stockMinimo: minStock,
        updatedAt: serverTimestamp()
      };

      await setDoc(doc(db, INVENTORY_COLLECTION, productId), updatedDoc, { merge: true });
      await addDoc(collection(db, INVENTORY_MOVEMENTS_COLLECTION), {
        productId,
        productName,
        type,
        qtyDelta,
        note,
        createdBy: auth.currentUser?.email || "owner",
        createdAt: serverTimestamp()
      });

      inventarioCache.set(productId, { id: productId, ...updatedDoc });
      await loadMovimientosInventario(150);
      renderInventoryTable();
      renderInventoryMovementsTable();

      if (note) document.getElementById("invMovNote").value = "";
      if (statusEl) statusEl.textContent = `Guardado ${productName} (Stock: ${stockActual}).`;
    });
  }

  const tbody = document.getElementById("inventoryTableBody");
  if (tbody && tbody.dataset.bound !== "true") {
    tbody.dataset.bound = "true";
    tbody.addEventListener("click", async (e) => {
      if (currentAdminDoc?.role !== "owner") return;

      const loadBtn = e.target.closest("[data-inv-select]");
      if (loadBtn) {
        const selectedId = loadBtn.dataset.invSelect;
        const item = inventarioCache.get(selectedId);
        const defSelect = document.getElementById("defProdSelect");
        const defSkuInput = document.getElementById("defSkuInput");
        if (defSelect && [...defSelect.options].some((o) => o.value === selectedId)) {
          defSelect.value = selectedId;
          defSelect.dispatchEvent(new Event("change"));
        } else if (defSkuInput) {
          defSkuInput.value = normalizeSku(item?.productId || item?.sku || selectedId || "");
        }
        if (prodSelect) {
          prodSelect.value = selectedId;
          prodSelect.dispatchEvent(new Event("change"));
          document.getElementById("invMovQty")?.focus();
        }
        return;
      }

      const delBtn = e.target.closest("[data-inv-delete]");
      if (!delBtn) return;

      const id = delBtn.dataset.invDelete;
      if (!confirm("¿Eliminar este producto del inventario?")) return;

      await deleteDoc(doc(db, INVENTORY_COLLECTION, id));
      inventarioCache.delete(id);
      populateInventoryProductSelect();
      populateDefineSkuSelect();
      renderInventoryTable();
    });
  }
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

function formatInvoiceDate(f) {
  if (f.date) {
    const [y, m, d] = String(f.date).split("-");
    if (y && m && d) return `${d}/${m}/${y}`;
    return f.date;
  }
  if (f.fecha) return f.fecha;
  const ts = f.createdAt;
  if (ts?.toDate) return ts.toDate().toLocaleDateString("es-VE");
  if (typeof ts?.seconds === "number") {
    return new Date(ts.seconds * 1000).toLocaleDateString("es-VE");
  }
  return "—";
}

function setConfigStatus(message, isError = false) {
  let el = document.getElementById("ratesConfigStatus");
  if (!el) {
    const form = document.getElementById("ratesConfigForm");
    if (!form) return;
    el = document.createElement("p");
    el.id = "ratesConfigStatus";
    el.className = "admin-muted";
    el.style.marginTop = "0.65rem";
    form.appendChild(el);
  }
  el.textContent = message;
  el.style.color = isError ? "#fca5a5" : "var(--accent, #00e676)";
}

function getInvoiceCurrency(f = {}) {
  return normalizeCurrency(f.currency || f.moneda || "USD");
}

function getInvoiceSeller(f = {}) {
  return String(f.seller || f.vendedor || "InstaPower").trim() || "InstaPower";
}

function getInvoiceTotal(f = {}) {
  const raw = f.total ?? f.subtotal ?? 0;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

function renderInvoicesTable(facturas = []) {
  invoiceState.facturas = facturas;
  const tbody = document.getElementById("invoicesTableBody");
  if (!tbody) return;

  const isOwner = currentAdminDoc?.role === "owner";
  const search = (document.getElementById("searchInvoiceInput")?.value || "")
    .trim()
    .toLowerCase();
  const currencyFilter = normalizeCurrency(
    document.getElementById("filterInvoiceCurrency")?.value || ""
  );

  const filtered = facturas.filter((f) => {
    const moneda = getInvoiceCurrency(f);
    if (currencyFilter && moneda !== currencyFilter) return false;
    if (!search) return true;

    const nro = String(
      f.deliveryNumber || f.numero || f.nroEntrega || f.correlative || f.id || ""
    ).toLowerCase();
    const cliente = String(
      f.clientName || f.clienteNombre || f.cliente?.nombre || f.nombre || ""
    ).toLowerCase();
    const vendedor = getInvoiceSeller(f).toLowerCase();
    return nro.includes(search) || cliente.includes(search) || vendedor.includes(search);
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="admin-empty">No hay facturas registradas.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((f) => {
      const nro =
        f.deliveryNumber || f.numero || f.nroEntrega || f.correlative || f.id.slice(0, 6);
      const fecha = formatInvoiceDate(f);
      const cliente =
        f.clientName || f.clienteNombre || f.cliente?.nombre || f.nombre || "—";
      const vendedor = getInvoiceSeller(f);
      const moneda = getInvoiceCurrency(f);
      const totalTexto = formatMoney(getInvoiceTotal(f), moneda);

      return `<tr>
        <td>${escapeHtml(String(nro))}</td>
        <td>${escapeHtml(fecha)}</td>
        <td>${escapeHtml(cliente)}</td>
        <td>${escapeHtml(vendedor)}</td>
        <td>${escapeHtml(moneda)}</td>
        <td>${escapeHtml(totalTexto)}</td>
        <td class="admin-actions-cell">
          <button type="button" class="ip-btn-dark" data-invoice-id="${escapeHtml(f.id)}">Ver / Imprimir</button>
          ${isOwner ? `<button type="button" class="ip-btn-danger" data-delete-invoice="${escapeHtml(f.id)}">Borrar</button>` : ""}
        </td>
      </tr>`;
    })
    .join("");
}

function normalizeClientSearch(value = "") {
  return String(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getClientIdDoc(client = {}) {
  return (
    client?.ciRif ??
    client?.ci_rif ??
    client?.cedula ??
    client?.ci ??
    client?.rif ??
    client?.dni ??
    ""
  );
}

function getClientPhone(client = {}) {
  return client?.telefono ?? client?.celular ?? client?.phone ?? "";
}

function fillClientFields(client) {
  const name = client?.nombre || client?.razonSocial || "";
  const address = client?.direccion || client?.address || "";
  const phone = getClientPhone(client);
  const idDoc = getClientIdDoc(client);

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val || "—";
  };

  setVal("invNombre", name);
  setVal("invDireccion", address);
  setVal("invTelefono", phone);
  setVal("invCedula", idDoc);
  setTxt("sheetNombre", name);
  setTxt("sheetDireccion", address);
  setTxt("sheetTelefono", phone);
  setTxt("sheetCedula", idDoc);
}

function bindClientSelector() {
  const select = document.getElementById("cloudClientSelect");
  if (!select || select.dataset.bound === "true") return;
  select.dataset.bound = "true";
  select.addEventListener("change", () => {
    const client = invoiceState.clientes.find((c) => c.id === select.value) || null;
    fillClientFields(client);
  });
}

function renderClientSelector(clientes = []) {
  invoiceState.clientes = clientes;
  const select = document.getElementById("cloudClientSelect");
  if (!select) return;
  select.innerHTML = `<option value="">-- Nuevo cliente o seleccionar (${clientes.length}) --</option>`;
  for (const c of clientes) {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = c.nombre || c.razonSocial || c.id;
    select.appendChild(opt);
  }
  bindClientSelector();
}

function syncSheetSeller() {
  const seller = (document.getElementById("invVendedor")?.value || "InstaPower").trim() || "InstaPower";
  const sheetSellerEl =
    document.getElementById("sheetVendedor") ||
    document.getElementById("sheetSeller") ||
    document.querySelector('[data-sheet-field="seller"]');
  if (sheetSellerEl) {
    sheetSellerEl.textContent = seller;
  }
}

function syncSheetMeta() {
  syncSheetSeller();

  const dateRaw = document.getElementById("invFecha")?.value || "";
  const dateFormatted = dateRaw.includes("-")
    ? dateRaw.split("-").reverse().join("/")
    : dateRaw || "—";
  const deliveryNumber =
    document.getElementById("invNroEntrega")?.value?.trim() ||
    document.getElementById("invNumero")?.value?.trim() ||
    "—";

  const dateEl = document.getElementById("sheetFecha") || document.getElementById("sheetDate");
  if (dateEl) dateEl.textContent = dateFormatted;

  const numEl =
    document.getElementById("sheetNroEntrega") ||
    document.getElementById("sheetDeliveryNumber") ||
    document.getElementById("sheetNumero") ||
    document.getElementById("sheetNro") ||
    document.querySelector('[data-sheet-field="deliveryNumber"], [data-sheet-field="numero"]');
  if (numEl) numEl.textContent = deliveryNumber;
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val || "—";
  };
  setTxt("sheetNombre", document.getElementById("invNombre")?.value?.trim() || "—");
  setTxt("sheetDireccion", document.getElementById("invDireccion")?.value?.trim() || "—");
  setTxt("sheetTelefono", document.getElementById("invTelefono")?.value?.trim() || "—");
  setTxt("sheetCedula", document.getElementById("invCedula")?.value?.trim() || "—");
}

function renderSellerSelector(vendedores = []) {
  const normalized = vendedores.map((v) =>
    typeof v === "string" ? { id: v, nombre: v } : { id: v.id, nombre: v.nombre || v.name || v.id }
  );
  invoiceState.vendedores = normalized;

  const select = document.getElementById("invVendedor");
  if (select) {
    const current = select.value;
    select.innerHTML = `<option value="InstaPower">InstaPower</option>`;
    for (const v of normalized) {
      const opt = document.createElement("option");
      opt.value = v.nombre;
      opt.textContent = v.nombre;
      select.appendChild(opt);
    }
    if (current) select.value = current;
  }
  syncSheetSeller();

  const chipsList = document.getElementById("sellerChipsList");
  if (chipsList) {
    chipsList.innerHTML = "";
    for (const v of normalized) {
      const li = document.createElement("li");
      li.className = "ip-seller-chip";
      li.innerHTML = `<span>${escapeHtml(v.nombre)}</span><button type="button" data-seller-id="${escapeHtml(v.id)}">×</button>`;
      chipsList.appendChild(li);
    }
  }
}

function renderConfigForm(config) {
  const products =
    Array.isArray(config?.productos) && config.productos.length
      ? config.productos
      : invoiceState.productos;
  invoiceState.productos = products;

  const prodSelect = document.getElementById("invProducto");
  if (prodSelect) {
    const currentId = prodSelect.value;
    prodSelect.innerHTML = `<option value="">-- Seleccione producto --</option>`;
    products.forEach((p, idx) => {
      const id = p.id || `prod-${idx}`;
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = p.nombre || id;
      opt.dataset.nombre = p.nombre || "";
      opt.dataset.descripcion = p.descripcion || "";
      opt.dataset.precioUsd = p.precioUsd ?? p.precio ?? 0;
      prodSelect.appendChild(opt);
    });
    if (currentId) prodSelect.value = currentId;
  }

  const rates = config?.rates || {};
  const setNum = (id, val) => {
    const el = document.getElementById(id);
    if (el && val != null && !Number.isNaN(Number(val))) el.value = val;
  };
  setNum("rateVesInput", rates.VES ?? config?.tasaBcv);
  setNum("rateCopInput", rates.COP);
  setNum("rateNequiInput", rates.NEQUI);
  setNum("rateDepositoInput", rates.DEPOSITO);
  setNum("rateUsdtInput", rates.USDT);

  const isOwner = currentAdminDoc?.role === "owner";
  const badge = document.getElementById("ownerModeBadge");
  if (badge) badge.textContent = isOwner ? "Modo Owner (Edición activa)" : "Solo lectura";

  const saveRatesBtn = document.getElementById("saveRatesBtn");
  if (saveRatesBtn) saveRatesBtn.disabled = !isOwner;

  const listEl = document.getElementById("productsConfigList");
  if (listEl) {
    const cardsHtml = products
      .map((p, idx) => {
        const id = escapeHtml(p.id || `prod-${idx}`);
        const nombre = escapeHtml(p.nombre || "");
        const desc = escapeHtml(p.descripcion || "");
        const precio = Number(p.precioUsd ?? p.precio ?? 0);
        return `
          <div class="admin-card" data-prod-idx="${idx}" style="padding:0.85rem;display:grid;gap:0.5rem;">
            <div style="display:grid;grid-template-columns:1fr 110px;gap:0.5rem;">
              <input type="text" class="ip-control prod-nombre" value="${nombre}" placeholder="Nombre" ${isOwner ? "" : "disabled"} />
              <input type="number" step="0.01" min="0" class="ip-control prod-precio" value="${precio}" placeholder="USD" ${isOwner ? "" : "disabled"} />
            </div>
            <div style="display:flex;gap:0.5rem;">
              <input type="text" class="ip-control prod-desc" value="${desc}" placeholder="Descripción" style="flex:1;" ${isOwner ? "" : "disabled"} />
              ${isOwner ? `<button type="button" class="ip-btn-dark prod-remove" data-prod-id="${id}">×</button>` : ""}
            </div>
          </div>
        `;
      })
      .join("");

    const actionsHtml = isOwner
      ? `
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.25rem;">
          <button type="button" id="addCatalogProductBtn" class="ip-btn-dark">+ Agregar producto</button>
          <button type="button" id="saveCatalogProductsBtn" class="ip-btn-neon">Guardar catálogo</button>
        </div>
      `
      : "";

    listEl.innerHTML = cardsHtml + actionsHtml;
  }

  const priceInput =
    document.getElementById("invPrecioUnd") || document.getElementById("invPrecio");
  if (priceInput) {
    priceInput.readOnly = !isOwner;
    priceInput.tabIndex = isOwner ? 0 : -1;
    priceInput.style.opacity = isOwner ? "1" : "0.75";
    priceInput.style.cursor = isOwner ? "text" : "not-allowed";
  }
}

function renderInvoiceTotals() {
  const currency = document.getElementById("invMoneda")?.value || "USD";
  const rate = getCurrencyRate(currency);
  const shippingUsd = parseFloat(document.getElementById("invFlete")?.value) || 0;
  const subtotalUsd = invoiceState.lines.reduce((sum, l) => sum + l.cantidad * l.precio, 0);

  const subtotal = subtotalUsd * rate;
  const shipping = shippingUsd * rate;
  const total = subtotal + shipping;

  const tbody = document.getElementById("sheetItemsBody");
  if (tbody) {
    tbody.innerHTML = "";
    const rows = Math.max(6, invoiceState.lines.length);
    for (let i = 0; i < rows; i++) {
      const l = invoiceState.lines[i];
      const tr = document.createElement("tr");
      if (l) {
        const unit = l.precio * rate;
        tr.innerHTML = `<td>${escapeHtml(l.producto)}</td><td>${escapeHtml(l.cantidad)}</td><td>${escapeHtml(l.descripcion || "—")}</td><td>${escapeHtml(formatMoney(unit, currency))}</td><td>${escapeHtml(formatMoney(unit * l.cantidad, currency))}</td>`;
      } else {
        tr.innerHTML = `<td></td><td></td><td></td><td></td><td>${escapeHtml(formatMoney(0, currency))}</td>`;
      }
      tbody.appendChild(tr);
    }
  }

  const subEl = document.getElementById("sheetSubtotal");
  const envEl = document.getElementById("sheetShipping") || document.getElementById("sheetEnvio");
  const totEl = document.getElementById("sheetTotal");
  const wordsEl = document.getElementById("sheetWords") || document.getElementById("sheetTotalWords");
  if (subEl) subEl.textContent = formatMoney(subtotal, currency);
  if (envEl) envEl.textContent = formatMoney(shipping, currency);
  if (totEl) totEl.textContent = formatMoney(total, currency);
  if (wordsEl) wordsEl.textContent = formatAmountInWords(total, currency);
}

function resolveInventoryProductIdForLine(line = {}) {
  const directSku = normalizeSku(line?.productId || line?.sku || line?.id || "");
  if (directSku) return directSku;

  const directId = String(line?.productId || line?.sku || "").trim();
  if (directId && inventarioCache.has(directId)) return directId;

  const rawName = String(line?.product || line?.description || "").trim();
  const targetKey = normalizeCostKey(rawName);
  const catalog = Array.isArray(invoiceState?.config?.productos) ? invoiceState.config.productos : [];

  const matchedCatalog = catalog.find((p) => {
    const pName = String(p?.nombre || p?.name || p?.id || "").trim();
    const pKey = normalizeCostKey(pName);
    return pKey && (pKey === targetKey || targetKey.startsWith(pKey) || pKey.startsWith(targetKey));
  });

  if (matchedCatalog) {
    const candidateId = String(matchedCatalog.id || matchedCatalog.sku || "").trim();
    const candidateSku = normalizeSku(candidateId);
    if (candidateSku) return candidateSku;
    if (candidateId && inventarioCache.has(candidateId)) return candidateId;
    const pName = String(matchedCatalog.nombre || matchedCatalog.name || candidateId || rawName).trim();
    return normalizeInventoryDocId(candidateId, pName);
  }

  for (const [docId, item] of inventarioCache.entries()) {
    if (normalizeCostKey(item?.productName || "") === targetKey) {
      return docId;
    }
  }

  return normalizeInventoryDocId("", rawName);
}

function updateSelectedProductStockHint() {
  const prodSelect = document.getElementById("invProducto");
  const hintEl = document.getElementById("invProdStockHint");
  if (!prodSelect || !hintEl) return;

  const selectedOpt = prodSelect.selectedOptions?.[0];
  if (!selectedOpt || !selectedOpt.value) {
    hintEl.textContent = "";
    return;
  }

  const rawName = selectedOpt.dataset.nombre || selectedOpt.textContent || selectedOpt.value;
  const productId = resolveInventoryProductIdForLine({ product: rawName });
  const item = inventarioCache.get(productId);

  if (!item) {
    hintEl.textContent = "Sin registro en inventario";
    hintEl.style.color = "#fbbf24";
    return;
  }

  const stock = Number(item.stockActual) || 0;
  const min = Number(item.stockMinimo) || 0;
  hintEl.textContent = `Stock disponible: ${stock} und.`;
  hintEl.style.color = stock <= 0 ? "#fca5a5" : min > 0 && stock <= min ? "#fbbf24" : "#00e676";
}
function validateInvoiceLinesStock({ showAlert = false } = {}) {
  const warningEl = document.getElementById("invLinesStockWarning");
  const totalsByProduct = new Map();

  for (const line of invoiceState.lines) {
    const qty = Number(line?.cantidad) || 0;
    if (qty <= 0) continue;
    const productId = resolveInventoryProductIdForLine(line);
    const cur = totalsByProduct.get(productId) || {
      productId,
      name: line.producto || line.descripcion || productId,
      qty: 0
    };
    cur.qty += qty;
    totalsByProduct.set(productId, cur);
  }

  const issues = [];
  for (const [productId, info] of totalsByProduct.entries()) {
    const inv = inventarioCache.get(productId);
    if (!inv) {
      issues.push(`${info.name}: sin ficha en inventario (solicitado ${info.qty})`);
      continue;
    }
    const available = Number(inv.stockActual) || 0;
    if (info.qty > available) {
      issues.push(`${info.name}: acumulado ${info.qty} und. > disponible ${available} und.`);
    }
  }

  if (warningEl) {
    if (!issues.length) {
      warningEl.hidden = true;
      warningEl.textContent = "";
    } else {
      warningEl.hidden = false;
      warningEl.innerHTML = `<strong>Aviso de stock en líneas:</strong><br/>${issues
        .map((x) => `• ${escapeHtml(x)}`)
        .join("<br/>")}`;
    }
  }

  if (showAlert && issues.length) {
    const strictStock = invoiceState?.config?.requireStockToInvoice !== false;
    alert(
      `${strictStock ? "Bloqueo por stock insuficiente" : "Advertencia de stock"}:\n${issues.join("\n")}`
    );
  }

  return issues;
}

async function deleteInvoiceAndRestoreStock(invoiceId) {
  if (!invoiceId) return;
  const invoiceRef = doc(db, "facturas", invoiceId);

  await runTransaction(db, async (tx) => {
    const invSnap = await tx.get(invoiceRef);
    if (!invSnap.exists()) return;

    const factura = invSnap.data() || {};
    const numero = String(factura.deliveryNumber || factura.numero || invoiceId.slice(0, 6));
    const lines = Array.isArray(factura.lines) ? factura.lines : [];

    // Agrupar unidades a devolver por producto de inventario
    const restoreMap = new Map();
    for (const l of lines) {
      const qty = Number(l?.qty ?? l?.cantidad) || 0;
      if (qty <= 0) continue;
      const productId = resolveInventoryProductIdForLine(l);
      const cur = restoreMap.get(productId) || {
        productId,
        productName: l?.product || l?.description || productId,
        qty: 0
      };
      cur.qty += qty;
      restoreMap.set(productId, cur);
    }

    // Leer documentos de inventario antes de escribir
    const invEntries = [];
    for (const [productId, info] of restoreMap.entries()) {
      const ref = doc(db, INVENTORY_COLLECTION, productId);
      const snap = await tx.get(ref);
      invEntries.push({ productId, info, ref, snap });
    }

    // Devolver stock y registrar movimiento de devolución
    for (const { productId, info, ref, snap } of invEntries) {
      const qty = info.qty;
      if (snap.exists()) {
        const data = snap.data() || {};
        const prevStock = Number(data.stockActual) || 0;
        const prevSold = Number(data.vendidasTotal) || 0;

        tx.update(ref, {
          stockActual: prevStock + qty,
          vendidasTotal: Math.max(0, prevSold - qty),
          updatedAt: serverTimestamp()
        });
      }

      const movRef = doc(collection(db, INVENTORY_MOVEMENTS_COLLECTION));
      tx.set(movRef, {
        productId,
        productName: snap.exists() ? (snap.data()?.productName || info.productName) : info.productName,
        type: "devolucion",
        qtyDelta: qty,
        invoiceId,
        deliveryNumber: numero,
        note: `Anulación / borrado de factura #${numero}`,
        createdBy: auth.currentUser?.email || "owner",
        createdAt: serverTimestamp()
      });
    }

    tx.delete(invoiceRef);
  });
}

function bindInvoicesTableControls() {
  const searchInput = document.getElementById("searchInvoiceInput");
  const currencySelect = document.getElementById("filterInvoiceCurrency");
  const tbody = document.getElementById("invoicesTableBody");

  if (searchInput && searchInput.dataset.bound !== "true") {
    searchInput.dataset.bound = "true";
    searchInput.addEventListener("input", () => renderInvoicesTable(invoiceState.facturas));
  }

  if (currencySelect && currencySelect.dataset.bound !== "true") {
    currencySelect.dataset.bound = "true";
    currencySelect.addEventListener("change", () => renderInvoicesTable(invoiceState.facturas));
  }

  const sellerSelect = document.getElementById("invVendedor");
  if (sellerSelect && sellerSelect.dataset.bound !== "true") {
    sellerSelect.dataset.bound = "true";
    sellerSelect.addEventListener("change", syncSheetSeller);
    sellerSelect.addEventListener("input", syncSheetSeller);
  }

  ["invFecha", "invNroEntrega", "invNumero", "invNombre", "invDireccion", "invTelefono", "invCedula"].forEach((id) => {
    const el = document.getElementById(id);
    if (el && el.dataset.metaBound !== "true") {
      el.dataset.metaBound = "true";
      el.addEventListener("input", syncSheetMeta);
      el.addEventListener("change", syncSheetMeta);
    }
  });
  syncSheetMeta();

  if (tbody && tbody.dataset.bound !== "true") {
    tbody.dataset.bound = "true";
    tbody.addEventListener("click", async (e) => {
      const viewBtn = e.target.closest("[data-invoice-id]");
      if (viewBtn) {
        const factura = invoiceState.facturas.find((item) => item.id === viewBtn.dataset.invoiceId);
        if (!factura) return;

        sessionStorage.setItem("ip_print_invoice", JSON.stringify(factura));
        window.location.href = "./facturacion.html?print=1";
        return;
      }

      const delBtn = e.target.closest("[data-delete-invoice]");
      if (!delBtn) return;

      if (currentAdminDoc?.role !== "owner") {
        alert("Solo el owner puede eliminar facturas.");
        return;
      }

      const invoiceId = delBtn.dataset.deleteInvoice;
      if (!confirm("¿Eliminar esta factura y devolver automáticamente sus unidades al stock?")) return;

      delBtn.disabled = true;
      try {
        await deleteInvoiceAndRestoreStock(invoiceId);

        invoiceState.facturas = invoiceState.facturas.filter((item) => item.id !== invoiceId);
        const nextAfterDelete = getNextDeliveryNumber(invoiceState.facturas);
        sessionStorage.setItem("ip_next_delivery_number", nextAfterDelete);
        setDeliveryNumberInput(nextAfterDelete);
        renderInvoicesTable(invoiceState.facturas);
      } catch (err) {
        console.error("Error al eliminar factura y devolver stock:", err);
        alert("No se pudo eliminar la factura ni devolver el stock. Verifica tus permisos en Firestore.");
      } finally {
        delBtn.disabled = false;
      }
    });
  }

  const prodSelect = document.getElementById("invProducto");
  if (prodSelect && prodSelect.dataset.bound !== "true") {
    updateSelectedProductStockHint();
    prodSelect.dataset.bound = "true";
    prodSelect.addEventListener("change", () => {
      const selectedOpt = prodSelect.selectedOptions[0];
      const descInput = document.getElementById("invDescripcion");
      const priceInput =
        document.getElementById("invPrecioUnd") || document.getElementById("invPrecio");

      if (!selectedOpt || !selectedOpt.value) {
        if (descInput) descInput.value = "";
        if (priceInput) priceInput.value = "0.00";
        updateSelectedProductStockHint();
        return;
      }

      if (descInput) descInput.value = selectedOpt.dataset.descripcion || "";
      if (priceInput) {
        const priceUsd = parseFloat(selectedOpt.dataset.precioUsd) || 0;
        priceInput.value = priceUsd.toFixed(2);
      }
      updateSelectedProductStockHint();
    });
  }

  const addBtn = document.getElementById("addLineBtn");
  if (addBtn && addBtn.dataset.bound !== "true") {
    addBtn.dataset.bound = "true";
    addBtn.addEventListener("click", () => {
      const selectedOpt = prodSelect?.selectedOptions?.[0];
      const producto = selectedOpt?.dataset?.nombre?.trim() || prodSelect?.value?.trim() || "";
      if (!producto) return alert("Selecciona un producto primero.");

      const cantidad = parseFloat(document.getElementById("invCantidad")?.value) || 1;
      const descripcion = document.getElementById("invDescripcion")?.value?.trim() || "";
      const priceInput =
        document.getElementById("invPrecioUnd") || document.getElementById("invPrecio");
      const isOwner = currentAdminDoc?.role === "owner";
      const catalogPrice = parseFloat(selectedOpt?.dataset?.precioUsd) || 0;
      const precio = isOwner ? parseFloat(priceInput?.value) || catalogPrice : catalogPrice;

      const rawId = selectedOpt?.value?.trim() || "";
      const sku =
        normalizeSku(rawId) ||
        resolveInventoryProductIdForLine({ product: producto, description: descripcion });

      invoiceState.lines.push({ productId: sku, producto, cantidad, descripcion, precio });
      renderInvoiceTotals();
      validateInvoiceLinesStock({ showAlert: true });
    });
  }

  const fleteInput = document.getElementById("invFlete");
  if (fleteInput && fleteInput.dataset.bound !== "true") {
    fleteInput.dataset.bound = "true";
    fleteInput.addEventListener("input", renderInvoiceTotals);
  }

  const monedaSelect = document.getElementById("invMoneda");
  if (monedaSelect && monedaSelect.dataset.bound !== "true") {
    monedaSelect.dataset.bound = "true";
    monedaSelect.addEventListener("change", renderInvoiceTotals);
  }

  const clearBtn = document.getElementById("clearLinesBtn");
  if (clearBtn && clearBtn.dataset.bound !== "true") {
    clearBtn.dataset.bound = "true";
    clearBtn.addEventListener("click", () => {
      invoiceState.lines = [];
      renderInvoiceTotals();
      validateInvoiceLinesStock({ showAlert: false });
    });
  }

  const clearFormBtn = document.getElementById("clearFormFieldsBtn");
  if (clearFormBtn && clearFormBtn.dataset.bound !== "true") {
    clearFormBtn.dataset.bound = "true";
    clearFormBtn.addEventListener("click", () => {
      const dateEl = document.getElementById("invFecha");
      const nameEl = document.getElementById("invNombre");
      const addrEl = document.getElementById("invDireccion");
      const phoneEl = document.getElementById("invTelefono");
      const idDocEl = document.getElementById("invCedula");
      const clientSel = document.getElementById("cloudClientSelect");
      const currencySel = document.getElementById("invMoneda");
      const prodSel = document.getElementById("invProducto");
      const qtyEl = document.getElementById("invCantidad");
      const descEl = document.getElementById("invDescripcion");
      const priceEl = document.getElementById("invPrecioUnd") || document.getElementById("invPrecio");
      const freightEl = document.getElementById("invFlete");
      const sellerSel = document.getElementById("invVendedor");
      const hintEl = document.getElementById("invProdStockHint");

      if (dateEl) dateEl.value = "";
      if (nameEl) nameEl.value = "";
      if (addrEl) addrEl.value = "";
      if (phoneEl) phoneEl.value = "";
      if (idDocEl) idDocEl.value = "";
      if (clientSel) clientSel.value = "";

      if (currencySel) currencySel.value = "USD";
      if (prodSel) prodSel.value = "";
      if (qtyEl) qtyEl.value = "0";
      if (descEl) descEl.value = "";
      if (priceEl) priceEl.value = "0.00";
      if (freightEl) freightEl.value = "0.00";
      if (sellerSel) sellerSel.value = "InstaPower";
      if (hintEl) hintEl.textContent = "";

      syncSheetMeta();
      renderInvoiceTotals();
    });
  }
  const deleteLastBtn = document.getElementById("deleteLastInvoiceBtn");
  if (deleteLastBtn) {
    const isOwner = currentAdminDoc?.role === "owner";
    deleteLastBtn.hidden = !isOwner;
    deleteLastBtn.disabled = !isOwner;

    if (deleteLastBtn.dataset.bound !== "true") {
      deleteLastBtn.dataset.bound = "true";
      deleteLastBtn.addEventListener("click", async () => {
        if (currentAdminDoc?.role !== "owner") {
          alert("Solo el owner puede eliminar facturas.");
          return;
        }

        // Asegurar tener la lista más reciente antes de elegir la última factura
        if (!invoiceState.facturas.length) {
          invoiceState.facturas = await loadFacturas(10).catch(() => []);
        }
        const lastInvoice = invoiceState.facturas[0];
        if (!lastInvoice?.id) {
          return alert("No hay facturas registradas para borrar.");
        }

        const nro = lastInvoice.deliveryNumber || lastInvoice.numero || lastInvoice.id.slice(0, 6);
        if (!confirm(`¿Eliminar la última factura (#${nro}) y devolver sus unidades al stock?`)) {
          return;
        }

        deleteLastBtn.disabled = true;
        try {
          await deleteInvoiceAndRestoreStock(lastInvoice.id);

          invoiceState.facturas = invoiceState.facturas.filter((item) => item.id !== lastInvoice.id);
          const nextAfterDelete = getNextDeliveryNumber(invoiceState.facturas);
          sessionStorage.setItem("ip_next_delivery_number", nextAfterDelete);
          setDeliveryNumberInput(nextAfterDelete);
          renderInvoicesTable(invoiceState.facturas);
          alert(`Factura #${nro} eliminada y stock restaurado.`);
        } catch (err) {
          console.error("Error al borrar la última factura:", err);
          alert("No se pudo borrar la última factura ni devolver el stock.");
        } finally {
          deleteLastBtn.disabled = currentAdminDoc?.role !== "owner";
        }
      });
    }
  }

  const regBtn = document.getElementById("registerClientBtn") || document.getElementById("saveClientBtn");
  if (regBtn && regBtn.dataset.bound !== "true") {
    regBtn.dataset.bound = "true";
    regBtn.addEventListener("click", async () => {
      const nombre = document.getElementById("invNombre")?.value?.trim() || "";
      if (!nombre) return alert("Escribe el nombre o razón social del cliente.");
      const cedula = document.getElementById("invCedula")?.value?.trim() || "";
      await addDoc(collection(db, "clientes"), {
        nombre,
        direccion: document.getElementById("invDireccion")?.value?.trim() || "",
        telefono: document.getElementById("invTelefono")?.value?.trim() || "",
        ciRif: cedula,
        cedula,
        createdAt: serverTimestamp()
      });
      renderClientSelector(await loadClientes());
      alert("Cliente registrado en la nube.");
    });
  }

  const savePdfBtn = document.getElementById("savePdfBtn");
  if (savePdfBtn && savePdfBtn.dataset.bound !== "true") {
    savePdfBtn.dataset.bound = "true";
    let isSavingInvoice = false;

    savePdfBtn.addEventListener("click", async () => {
      if (isSavingInvoice) return;
      if (!invoiceState.lines.length) {
        return alert("Agrega al menos un producto antes de guardar la factura.");
      }

      const originalBtnText = savePdfBtn.textContent;
      isSavingInvoice = true;
      savePdfBtn.disabled = true;
      savePdfBtn.textContent = "Guardando...";

      let transactionCompleted = false;
      let fallbackTimer = null;
      let didResetAfterPrint = false;
      const originalTitle = document.title;

      let printFinished = false;

      const releaseBtn = () => {
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        window.removeEventListener("afterprint", handleAfterPrint);
        savePdfBtn.disabled = false;
        savePdfBtn.textContent = originalBtnText;
        isSavingInvoice = false;
      };

      const handleAfterPrint = () => {
        if (printFinished) return;
        printFinished = true;

        document.title = originalTitle;
        if (!didResetAfterPrint) {
          didResetAfterPrint = true;
          resetInvoiceAfterSave();
        }
        releaseBtn();
      };

      try {
        
        const currency = document.getElementById("invMoneda")?.value || "USD";
        const rate = getCurrencyRate(currency);
        const shippingUsd = parseFloat(document.getElementById("invFlete")?.value) || 0;
        const subtotalUsd = invoiceState.lines.reduce((sum, l) => sum + l.cantidad * l.precio, 0);
        const total = (subtotalUsd + shippingUsd) * rate;

        const numero =
          document.getElementById("invNroEntrega")?.value?.trim() ||
          document.getElementById("invNumero")?.value?.trim() ||
          "0000";
        const fechaRaw = document.getElementById("invFecha")?.value || "";
        const fecha = fechaRaw.includes("-")
          ? fechaRaw.split("-").reverse().join("-")
          : fechaRaw.replaceAll("/", "-") || "sin-fecha";
        const vendedor = (document.getElementById("invVendedor")?.value || "InstaPower").trim();

        const linesPayload = invoiceState.lines.map((l) => ({
          productId:
            normalizeSku(l.productId) ||
            resolveInventoryProductIdForLine({ product: l.producto, description: l.descripcion }),
          product: l.producto,
          qty: l.cantidad,
          description: l.descripcion,
          unitPrice: l.precio * rate
        }));

        // Agrupar cantidades vendidas por producto de inventario (reutilizando linesPayload)
        const qtyByProduct = new Map();
        for (const item of linesPayload) {
          const qty = Number(item.qty) || 0;
          if (qty <= 0) continue;
          const productId = item.productId;
          const cur = qtyByProduct.get(productId) || {
            productId,
            productName: item.product || item.description || productId,
            qty: 0
          };
          cur.qty += qty;
          qtyByProduct.set(productId, cur);
        }

        let invoiceId = "";
        const strictStock = invoiceState?.config?.requireStockToInvoice !== false;

        if (!strictStock) {
          if (inventarioCache.size === 0) {
            await loadInventario().catch(() => {});
          }

          const warnings = [];
          for (const [productId, info] of qtyByProduct.entries()) {
            const item = inventarioCache.get(productId);
            if (!item) {
              warnings.push(`${info.productName} (sin registro en inventario)`);
            } else {
              const available = Number(item.stockActual) || 0;
              if (available < info.qty) {
                warnings.push(`${info.productName} (disp. ${available}, pide ${info.qty})`);
              }
            }
          }

          if (warnings.length > 0) {
            const ok = confirm(
              `Hay productos sin stock registrado o insuficiente:\n- ${warnings.join("\n- ")}\n\n¿Deseas facturar igual?`
            );
            if (!ok) return;
          }
        }

        try {
          await runTransaction(db, async (tx) => {
            const invRefs = [];
            const invSnaps = [];

            for (const [productId] of qtyByProduct.entries()) {
              const ref = doc(db, INVENTORY_COLLECTION, productId);
              const snap = await tx.get(ref);
              invRefs.push({ productId, ref });
              invSnaps.push(snap);
            }

            // Validar stock disponible antes de escribir
            for (let i = 0; i < invRefs.length; i++) {
              const { productId } = invRefs[i];
              const snap = invSnaps[i];
              const info = qtyByProduct.get(productId);
              const needed = info?.qty || 0;

              if (!snap.exists()) {
                if (strictStock) {
                  throw new Error(`NO_INV_DOC:${productId}`);
                }
                continue;
              }

              const currentStock = Number(snap.data()?.stockActual) || 0;
              if (currentStock < needed && strictStock) {
                const name = snap.data()?.productName || productId;
                throw new Error(`LOW_STOCK:${name}:${currentStock}:${needed}`);
              }
            }

            // Crear factura
            const invoiceRef = doc(collection(db, "facturas"));
            invoiceId = invoiceRef.id;
            tx.set(invoiceRef, {
              deliveryNumber: numero,
              date: fechaRaw,
              clientName: document.getElementById("invNombre")?.value?.trim() || "",
              clientAddress: document.getElementById("invDireccion")?.value?.trim() || "",
              clientPhone: document.getElementById("invTelefono")?.value?.trim() || "",
              clientId: document.getElementById("invCedula")?.value?.trim() || "",
              seller: vendedor,
              currency,
              rate,
              subtotal: subtotalUsd * rate,
              shipping: shippingUsd * rate,
              total,
              amountInWords: formatAmountInWords(total, currency),
              lines: linesPayload,
              createdAt: serverTimestamp()
            });

            // Descontar inventario y registrar movimiento de venta
            for (let i = 0; i < invRefs.length; i++) {
              const { productId, ref } = invRefs[i];
              const snap = invSnaps[i];
              const info = qtyByProduct.get(productId);
              const qty = info.qty;
              let productName = info.productName;

              if (snap.exists()) {
                const data = snap.data() || {};
                const prevStock = Number(data.stockActual) || 0;
                const prevSold = Number(data.vendidasTotal) || 0;
                productName = data.productName || info.productName;

                tx.update(ref, {
                  stockActual: prevStock - qty,
                  vendidasTotal: prevSold + qty,
                  updatedAt: serverTimestamp()
                });
              }

              const movRef = doc(collection(db, INVENTORY_MOVEMENTS_COLLECTION));
              tx.set(movRef, {
                productId,
                productName,
                type: "venta",
                qtyDelta: -qty,
                invoiceId,
                deliveryNumber: numero,
                note: `Factura / Entrega #${numero}`,
                createdBy: auth.currentUser?.email || "admin",
                createdAt: serverTimestamp()
              });
            }
          });
          transactionCompleted = true;
        } catch (err) {
          const msg = String(err?.message || "");
          if (msg.startsWith("LOW_STOCK:")) {
            const [, name, currentStock, needed] = msg.split(":");
            alert(
              `Stock insuficiente para "${name}". Disponible: ${currentStock}, solicitado: ${needed}.`
            );
            return;
          }
          if (msg.startsWith("NO_INV_DOC:")) {
            const productId = msg.split(":")[1];
            alert(
              `El producto (${productId}) no está inicializado en Inventario. Pide al owner que sincronice el catálogo en Inventario.`
            );
            return;
          }
          console.error("Error en transacción de facturación/inventario:", err);
          alert("No se pudo guardar la factura ni descontar el inventario.");
          return;
        }

        for (const [productId, info] of qtyByProduct.entries()) {
          const current = inventarioCache.get(productId);
          if (current) {
            const prevStock = Number(current.stockActual) || 0;
            const prevSold = Number(current.vendidasTotal) || 0;
            inventarioCache.set(productId, {
              ...current,
              stockActual: prevStock - info.qty,
              vendidasTotal: prevSold + info.qty
            });
          }
        }
        updateSelectedProductStockHint();
        validateInvoiceLinesStock({ showAlert: false });
        if (document.getElementById("inventoryTableBody")) renderInventoryTable();

        const safeVendedor = vendedor.replace(/[\\/:*?"<>|]/g, "-");
        document.title = `Instapower Nº entrega ${numero} ${fecha} ${safeVendedor}`;

        window.addEventListener("afterprint", handleAfterPrint, { once: true });

        setTimeout(() => {
          const currentNum = parseInt(String(numero).replace(/\D/g, ""), 10) || 0;
          const savedInvoiceRecord = {
            id: invoiceId,
            deliveryNumber: numero,
            date: fechaRaw,
            clientName: document.getElementById("invNombre")?.value?.trim() || "",
            clientAddress: document.getElementById("invDireccion")?.value?.trim() || "",
            clientPhone: document.getElementById("invTelefono")?.value?.trim() || "",
            clientId: document.getElementById("invCedula")?.value?.trim() || "",
            seller: vendedor,
            currency,
            rate,
            subtotal: subtotalUsd * rate,
            shipping: shippingUsd * rate,
            total,
            amountInWords: formatAmountInWords(total, currency),
            lines: linesPayload
          };
          invoiceState.facturas.unshift(savedInvoiceRecord);
          setDeliveryNumberInput(
            Math.max(currentNum + 1, parseInt(getNextDeliveryNumber(invoiceState.facturas), 10))
          );

          if (typeof window.print === "function") {
            window.print();
          } else {
            handleAfterPrint();
          }
        }, 150);
      } finally {
        if (!transactionCompleted || typeof window.print !== "function") {
          releaseBtn();
        } else {
          // Margen mayor que el setTimeout(150) + diálogo de impresión
          fallbackTimer = setTimeout(handleAfterPrint, 15000);
        }
      }
    });
  }

  const ratesForm = document.getElementById("ratesConfigForm");
  if (ratesForm && ratesForm.dataset.bound !== "true") {
    ratesForm.dataset.bound = "true";
    ratesForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (currentAdminDoc?.role !== "owner") {
        setConfigStatus("Solo el owner puede modificar tasas.", true);
        return;
      }

      const parseRate = (id, fallback) => {
        const v = parseFloat(document.getElementById(id)?.value);
        return Number.isFinite(v) && v > 0 ? v : fallback;
      };

      const prevRates = invoiceState.config?.rates || {};
      const rates = {
        USD: 1,
        VES: parseRate("rateVesInput", prevRates.VES ?? invoiceState.config?.tasaBcv ?? 1),
        COP: parseRate("rateCopInput", prevRates.COP ?? 1),
        NEQUI: parseRate("rateNequiInput", prevRates.NEQUI ?? 1),
        DEPOSITO: parseRate("rateDepositoInput", prevRates.DEPOSITO ?? 1),
        USDT: parseRate("rateUsdtInput", prevRates.USDT ?? 1)
      };

      try {
        await setDoc(
          doc(db, "configuracion", "general"),
          { rates, tasaBcv: rates.VES, updatedAt: serverTimestamp() },
          { merge: true }
        );
        invoiceState.config = { ...(invoiceState.config || {}), rates, tasaBcv: rates.VES };
        setConfigStatus("Tasas guardadas y sincronizadas.");
      } catch (err) {
        console.error(err);
        setConfigStatus("Error al guardar tasas.", true);
      }
    });
  }

  const productsList = document.getElementById("productsConfigList");
  if (productsList && productsList.dataset.bound !== "true") {
    productsList.dataset.bound = "true";
    productsList.addEventListener("click", async (e) => {
      if (currentAdminDoc?.role !== "owner") return;

      if (e.target.closest("#addCatalogProductBtn")) {
        invoiceState.productos = [
          ...invoiceState.productos,
          { id: `prod-${Date.now()}`, nombre: "", descripcion: "", precioUsd: 0 }
        ];
        renderConfigForm({ ...(invoiceState.config || {}), productos: invoiceState.productos });
        return;
      }

      const removeBtn = e.target.closest(".prod-remove");
      if (removeBtn) {
        const card = removeBtn.closest("[data-prod-idx]");
        const idx = Number(card?.dataset.prodIdx);
        if (Number.isInteger(idx)) {
          invoiceState.productos = invoiceState.productos.filter((_, i) => i !== idx);
          renderConfigForm({ ...(invoiceState.config || {}), productos: invoiceState.productos });
        }
        return;
      }

      if (e.target.closest("#saveCatalogProductsBtn")) {
        const cards = [...productsList.querySelectorAll("[data-prod-idx]")];
        const productos = cards
          .map((card, i) => {
            const existing = invoiceState.productos[i] || {};
            const nombre = card.querySelector(".prod-nombre")?.value.trim() || "";
            const descripcion = card.querySelector(".prod-desc")?.value.trim() || "";
            const precioUsd = parseFloat(card.querySelector(".prod-precio")?.value) || 0;
            return { id: existing.id || `prod-${i}`, nombre, descripcion, precioUsd };
          })
          .filter((p) => p.nombre.length > 0);

        try {
          await setDoc(
            doc(db, "configuracion", "general"),
            { productos, updatedAt: serverTimestamp() },
            { merge: true }
          );
          invoiceState.productos = productos;
          invoiceState.config = { ...(invoiceState.config || {}), productos };
          renderConfigForm(invoiceState.config);
          setConfigStatus("Catálogo guardado y sincronizado con Facturación.");
        } catch (err) {
          console.error(err);
          setConfigStatus("Error al guardar el catálogo.", true);
        }
      }
    });
  }
}

function bindInvoiceActions() {
  bindInvoicesTableControls();
}

function renderClientsTable(clientes = invoiceState.clientes) {
  invoiceState.clientes = Array.isArray(clientes) ? clientes : [];
  const tbody = document.getElementById("clientsTableBody");
  if (!tbody) return;

  const isOwner = currentAdminDoc?.role === "owner";
  const searchEl = document.getElementById("searchClientInput");
  const rawTerm = (searchEl?.value || "").trim().toLowerCase();
  const normTerm = normalizeClientSearch(rawTerm);

  const filtered = invoiceState.clientes.filter((c) => {
    if (!rawTerm) return true;

    const nombre = String(c?.nombre || c?.razonSocial || "").toLowerCase();
    const idDoc = String(getClientIdDoc(c)).toLowerCase();
    const telefono = String(getClientPhone(c)).toLowerCase();
    const direccion = String(c?.direccion || "").toLowerCase();

    const rawMatch =
      nombre.includes(rawTerm) ||
      idDoc.includes(rawTerm) ||
      telefono.includes(rawTerm) ||
      direccion.includes(rawTerm);

    const normMatch =
      normTerm &&
      (normalizeClientSearch(nombre).includes(normTerm) ||
        normalizeClientSearch(idDoc).includes(normTerm) ||
        normalizeClientSearch(telefono).includes(normTerm));

    return rawMatch || normMatch;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="admin-empty">No se encontraron clientes con ese filtro.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((c) => {
      const id = c?.id || "";
      const nombre = c?.nombre || c?.razonSocial || "—";
      const cedula = getClientIdDoc(c) || "—";
      const telefono = getClientPhone(c) || "—";
      const direccion = c?.direccion || "—";

      return `<tr>
        <td>${escapeHtml(nombre)}</td>
        <td>${escapeHtml(cedula)}</td>
        <td>${escapeHtml(telefono)}</td>
        <td>${escapeHtml(direccion)}</td>
        <td style="display:flex;gap:0.4rem;flex-wrap:wrap;">
          <button type="button" class="ip-btn-dark" data-use-client="${escapeHtml(id)}">Facturar</button>
          ${isOwner ? `<button type="button" class="ip-btn-dark" data-delete-client="${escapeHtml(id)}">Borrar</button>` : ""}
        </td>
      </tr>`;
    })
    .join("");
}

function bindClientsControls() {
  const searchInput = document.getElementById("searchClientInput");
  if (searchInput && searchInput.dataset.bound !== "true") {
    searchInput.dataset.bound = "true";
    const triggerFilter = () => renderClientsTable(invoiceState.clientes);
    searchInput.addEventListener("input", triggerFilter);
    searchInput.addEventListener("search", triggerFilter);
  }

  const tbody = document.getElementById("clientsTableBody");
  if (tbody && tbody.dataset.bound !== "true") {
    tbody.dataset.bound = "true";
    tbody.addEventListener("click", async (e) => {
      const useBtn = e.target.closest("[data-use-client]");
      if (useBtn) {
        const client = invoiceState.clientes.find(
          (c) => String(c.id) === String(useBtn.dataset.useClient)
        );
        if (client) {
          sessionStorage.setItem("ip_selected_client", JSON.stringify(client));
        }
        window.location.href = "./facturacion.html";
        return;
      }

      const delBtn = e.target.closest("[data-delete-client]");
      if (!delBtn) return;

      if (currentAdminDoc?.role !== "owner") {
        alert("Solo el owner puede eliminar clientes.");
        return;
      }

      const clientId = delBtn.dataset.deleteClient;
      if (!clientId) return;
      if (!confirm("¿Eliminar este cliente de Firestore?")) return;

      delBtn.disabled = true;
      try {
        await deleteDoc(doc(db, "clientes", clientId));
        invoiceState.clientes = invoiceState.clientes.filter(
          (c) => String(c.id) !== String(clientId)
        );
        renderClientsTable(invoiceState.clientes);
      } catch (err) {
        console.error("Error al eliminar cliente:", err);
        alert("No se pudo eliminar el cliente. Verifica tus permisos en Firestore.");
      } finally {
        delBtn.disabled = false;
      }
    });
  }
}

function renderSellersList(vendedores = invoiceState.vendedores) {
  const normalized = vendedores.map((v) =>
    typeof v === "string"
      ? { id: v, nombre: v }
      : { id: v.id, nombre: v.nombre || v.name || v.id }
  );
  invoiceState.vendedores = normalized;
  renderSellerSelector(normalized);

 const isOwner = currentAdminDoc?.role === "owner";
  const container = document.getElementById("sellersListContainer");
  if (!container) return;

  if (!normalized.length) {
    container.innerHTML = `<li class="admin-empty">No hay vendedores registrados.</li>`;
    return;
  }

  container.innerHTML = normalized
    .map(
      (v) => `
        <li class="ip-seller-chip">
          <span>${escapeHtml(v.nombre)}</span>
          ${isOwner ? `<button type="button" data-delete-seller="${escapeHtml(v.id)}" aria-label="Eliminar vendedor">×</button>` : ""}
        </li>
      `
    )
    .join("");
  }

function bindSellersControls() {
  const form = document.getElementById("addSellerForm");
  if (form && form.dataset.bound !== "true") {
    form.dataset.bound = "true";
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("sellerNameInput");
      const nombre = input?.value.trim() || "";
      if (!nombre) return;

      await addDoc(collection(db, "vendedores"), {
        nombre,
        createdAt: serverTimestamp()
      });
      if (input) input.value = "";
      renderSellersList(await loadVendedores());
    });
  }

  const container = document.getElementById("sellersListContainer");
  if (container && container.dataset.bound !== "true") {
    container.dataset.bound = "true";
    container.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-delete-seller]");
        if (!btn) return;
        if (currentAdminDoc?.role !== "owner") {
          alert("Solo el owner puede eliminar vendedores.");
          return;
        }
      try {
        await deleteDoc(doc(db, "vendedores", btn.dataset.deleteSeller));
        renderSellersList(await loadVendedores());
      } catch (err) {
        console.error("Error al eliminar vendedor:", err);
        alert("No se pudo eliminar el vendedor. Verifica tus permisos en Firestore.");
      }
    });
  }
}
function resetInvoiceAfterSave() {
  invoiceState.lines = [];

  for (const id of [
    "invFecha",
    "invNombre",
    "invDireccion",
    "invTelefono",
    "invCedula",
    "invProducto",
    "invDescripcion",
    "cloudClientSelect"
  ]) {
    const el = document.getElementById(id);
    if (el) el.value = "";
  }

  const currencySel = document.getElementById("invMoneda");
  if (currencySel) currencySel.value = "USD";

  const qtyEl = document.getElementById("invCantidad");
  if (qtyEl) qtyEl.value = "1";

  const priceEl = document.getElementById("invPrecioUnd") || document.getElementById("invPrecio");
  if (priceEl) priceEl.value = "0.00";

  const freightEl = document.getElementById("invFlete");
  if (freightEl) freightEl.value = "0.00";

  const sellerSel = document.getElementById("invVendedor");
  if (sellerSel) sellerSel.value = "InstaPower";

  const hintEl = document.getElementById("invProdStockHint");
  if (hintEl) hintEl.textContent = "";

  const warningEl = document.getElementById("invLinesStockWarning");
  if (warningEl) {
    warningEl.hidden = true;
    warningEl.textContent = "";
  }

  syncSheetMeta();
  renderInvoiceTotals();
}

function renderAnalytics(facturas = [], config = invoiceState.config) {
  invoiceState.config = config || invoiceState.config;
  const list = Array.isArray(facturas) ? facturas : [];

  const totalCountEl = document.getElementById("kpiTotalInvoices");
  const totalUsdEl = document.getElementById("kpiTotalUsd");
  const avgTicketEl = document.getElementById("kpiAvgTicket");
  const topSellerEl = document.getElementById("kpiTopSeller");
  const bySellerEl = document.getElementById("analyticsBySeller");
  const byCurrencyEl = document.getElementById("analyticsByCurrency");

  if (!list.length) {
    if (totalCountEl) totalCountEl.textContent = "0";
    if (totalUsdEl) totalUsdEl.textContent = "$0.00";
    if (avgTicketEl) avgTicketEl.textContent = "$0.00";
    if (topSellerEl) topSellerEl.textContent = "—";
    if (bySellerEl) bySellerEl.innerHTML = `<div class="admin-empty">Sin datos suficientes.</div>`;
    if (byCurrencyEl) byCurrencyEl.innerHTML = `<div class="admin-empty">Sin datos suficientes.</div>`;
    return;
  }

  const bySeller = new Map();
  const byCurrency = new Map();
  let totalUsdEq = 0;

  for (const f of list) {
    const currency = getInvoiceCurrency(f);
    const total = getInvoiceTotal(f);
    const rate = getCurrencyRate(currency);

    const fallbackRate = Number(f.rate ?? f.tasaAplicada ?? 1);
    const effectiveRate =
      currency === "USD"
        ? 1
        : rate > 1
          ? rate
          : fallbackRate > 1
            ? fallbackRate
            : rate;

    const usdEq =
      currency === "USD"
        ? total
        : effectiveRate > 0
          ? total / effectiveRate
          : total;

    totalUsdEq += usdEq;

    const seller = getInvoiceSeller(f);
    bySeller.set(seller, (bySeller.get(seller) || 0) + usdEq);

    const currEntry = byCurrency.get(currency) || { count: 0, total: 0, usdEq: 0 };
    currEntry.count += 1;
    currEntry.total += total;
    currEntry.usdEq += usdEq;
    byCurrency.set(currency, currEntry);
  }

  const sellersSorted = [...bySeller.entries()].sort((a, b) => b[1] - a[1]);
  const avgTicket = totalUsdEq / list.length;

  if (totalCountEl) totalCountEl.textContent = String(list.length);
  if (totalUsdEl) totalUsdEl.textContent = `$${totalUsdEq.toFixed(2)}`;
  if (avgTicketEl) avgTicketEl.textContent = `$${avgTicket.toFixed(2)}`;
  if (topSellerEl) topSellerEl.textContent = sellersSorted[0]?.[0] || "—";

  if (bySellerEl) {
    bySellerEl.innerHTML = sellersSorted
      .map(
        ([seller, amount]) =>
          `<div class="ip-seller-chip"><strong>${escapeHtml(seller)}</strong><span>$${amount.toFixed(2)} USD</span></div>`
      )
      .join("");
  }

  if (byCurrencyEl) {
    byCurrencyEl.innerHTML = [...byCurrency.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .map(
        ([curr, info]) =>
          `<div class="ip-seller-chip"><strong>${escapeHtml(curr)}</strong><span>${info.count} factura(s) · ${escapeHtml(formatMoney(info.total, curr))}</span></div>`
      )
      .join("");
  }
}

function applyAnalyticsFilters() {
  const isOwner = currentAdminDoc?.role === "owner";
  const filtered = getFilteredAnalyticsInvoices(invoiceState.facturas);
  renderAnalytics(filtered, invoiceState.config);
  renderProductAnalytics(filtered, isOwner, costosCache);
  renderAnalyticsCharts(filtered);
}

function resolveInvoiceDateIso(factura) {
  const raw = String(factura?.date || factura?.fecha || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  const dmy = raw.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;

  const ts = factura?.createdAt;
  const dt =
    typeof ts?.toDate === "function"
      ? ts.toDate()
      : typeof ts?.seconds === "number"
        ? new Date(ts.seconds * 1000)
        : null;
  if (!dt || Number.isNaN(dt.getTime())) return "";

  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getAnalyticsRangeDays(invoices = []) {
  const fromVal = document.getElementById("analyticsDateFrom")?.value || "";
  const toVal = document.getElementById("analyticsDateTo")?.value || "";

  const parseDay = (iso) => {
    const [y, m, d] = String(iso).split("-").map(Number);
    if (!y || !m || !d) return null;
    return Date.UTC(y, m - 1, d);
  };

  let startMs = parseDay(fromVal);
  let endMs = parseDay(toVal);

  if (!startMs || !endMs) {
    for (const inv of invoices) {
      const iso = resolveInvoiceDateIso(inv);
      const ms = parseDay(iso);
      if (!ms) continue;
      if (!startMs || ms < startMs) startMs = ms;
      if (!endMs || ms > endMs) endMs = ms;
    }
  }

  if (!startMs || !endMs) return 30;
  const diffDays = Math.floor((Math.max(startMs, endMs) - Math.min(startMs, endMs)) / 86_400_000) + 1;
  return Math.max(1, diffDays);
}

function renderProductAnalytics(invoices = [], isOwner = false, costsMap = costosCache) {
  const effectiveCosts = costsMap instanceof Map ? costsMap : costosCache;
  const topContainer = document.getElementById("analyticsTopProducts");
  const profitCard = document.getElementById("analyticsProfitCard");
  const profitContainer = document.getElementById("analyticsBestProfit");
  if (!topContainer) return;

  const statsMap = new Map();

  for (const inv of invoices) {
    const lines = Array.isArray(inv?.lines) ? inv.lines : [];
    const rate = getCurrencyRate(inv?.currency || "USD");

    for (const line of lines) {
      const productId = resolveLineProductId(line);
      const qty = Number(line?.qty ?? line?.cantidad) || 0;
      const lineTotal = Number(line?.total ?? qty * (Number(line?.unitPrice) || 0)) || 0;
      const usdEq = rate > 0 ? lineTotal / rate : lineTotal;

      const current = statsMap.get(productId) || {
        productId,
        name: getProductLabelById(productId, line?.product || productId),
        qty: 0,
        usdEq: 0,
        unitSumUsd: 0,
        samples: 0
      };
      current.qty += qty;
      current.usdEq += usdEq;
      if (qty > 0) {
        current.unitSumUsd += usdEq / qty;
        current.samples += 1;
      }
      statsMap.set(productId, current);
    }
  }

  const ranked = Array.from(statsMap.values()).sort((a, b) => b.usdEq - a.usdEq);
  const rangeDays = getAnalyticsRangeDays(invoices);

  topContainer.innerHTML = ranked.length
    ? `<table class="admin-table admin-table--compact">
        <thead>
          <tr>
            <th>Producto</th>
            <th>Unidades</th>
            <th>Ingresos USD eq.</th>
            <th>Stock rest.</th>
            <th>Cobertura</th>
          </tr>
        </thead>
        <tbody>
          ${ranked
            .slice(0, 8)
            .map((r) => {
              const invItem = inventarioCache.get(r.productId);
              const stockActual = invItem ? Number(invItem.stockActual) || 0 : null;
              const dailyPace = r.qty / rangeDays;

              let coverageText = "—";
              if (stockActual === null) {
                coverageText = "Sin inv.";
              } else if (stockActual <= 0) {
                coverageText = "0 días";
              } else if (dailyPace <= 0) {
                coverageText = "∞";
              } else {
                coverageText = `${(stockActual / dailyPace).toFixed(1)} días`;
              }

              return `<tr>
                <td>${escapeHtml(r.name)} <small class="admin-muted">(${escapeHtml(r.productId)})</small></td>
                <td>${escapeHtml(r.qty)}</td>
                <td>$${r.usdEq.toFixed(2)}</td>
                <td>${escapeHtml(stockActual === null ? "—" : stockActual)}</td>
                <td>${escapeHtml(coverageText)}</td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>`
    : `<p class="admin-empty">Sin líneas de productos para mostrar.</p>`;

  if (!profitCard || !profitContainer) return;
  if (!isOwner || effectiveCosts.size === 0) {
    profitCard.hidden = true;
    return;
  }

  const costById = new Map();
  effectiveCosts.forEach((c, docId) => {
    const pid = String(c.productId || docId || "").trim();
    if (pid) costById.set(pid, Number(c.costoTotalUsd) || 0);
  });

  const profitRows = Array.from(statsMap.entries())
    .filter(([productId]) => costById.has(productId))
    .map(([productId, r]) => {
      const costUnit = costById.get(productId) || 0;
      const avgSaleUnit = r.samples > 0 ? r.unitSumUsd / r.samples : 0;
      const profitUnit = avgSaleUnit - costUnit;
      const profitTotal = profitUnit * r.qty;
      const ratio = costUnit > 0 ? profitUnit / costUnit : 0;
      return { ...r, costUnit, avgSaleUnit, profitUnit, profitTotal, ratio };
    })
    .sort((a, b) => b.profitTotal - a.profitTotal);

  profitCard.hidden = false;
  if (!profitRows.length) {
    profitContainer.innerHTML = `<p class="admin-empty">Configura costos en Precio Costo para calcular beneficios.</p>`;
    return;
  }

  const leader = profitRows[0];
  profitContainer.innerHTML = `
    <p style="margin-top:0;">
      <strong>Líder:</strong> ${escapeHtml(leader.name)} (${escapeHtml(leader.productId)})<br/>
      <strong>Beneficio unitario:</strong> $${leader.profitUnit.toFixed(2)} (Venta prom. $${leader.avgSaleUnit.toFixed(2)} − Costo $${leader.costUnit.toFixed(2)})<br/>
      <strong>Beneficio acumulado:</strong> $${leader.profitTotal.toFixed(2)} · <strong>Ratio B/C:</strong> ${(leader.ratio * 100).toFixed(1)}%
    </p>
  `;
}

function applyInvoiceToSheet(factura) {
  if (!factura) return;

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && val != null) el.value = val;
  };

  const deliveryNum = String(factura.deliveryNumber || factura.numero || "");
  const dateIso = resolveInvoiceDateIso(factura);
  const seller = String(factura.seller || factura.vendedor || "InstaPower").trim() || "InstaPower";
  const currency = normalizeCurrency(factura.currency || factura.moneda || "USD");

  setVal("invNroEntrega", deliveryNum);
  setVal("invNumero", deliveryNum);
  setVal("invFecha", dateIso);
  setVal("invNombre", factura.clientName ?? "");
  setVal("invDireccion", factura.clientAddress ?? "");
  setVal("invTelefono", factura.clientPhone ?? "");
  setVal("invCedula", factura.clientId ?? "");
  setVal("invVendedor", seller);
  setVal("invMoneda", currency);

  const rawRate = Number(factura.rate);
  const savedRate = Number.isFinite(rawRate) && rawRate > 0 ? rawRate : getCurrencyRate(currency);
  const factor = currency === "USD" ? 1 : savedRate > 0 ? savedRate : 1;

  const shippingDoc = Number(factura.shipping) || 0;
  setVal("invFlete", (shippingDoc / factor).toFixed(2));

  const linesArr = Array.isArray(factura.lines) ? factura.lines : [];
    invoiceState.lines = linesArr.map((l) => ({
    productId: resolveLineProductId(l),
    producto: String(l?.product ?? ""),
    cantidad: Number(l?.qty) || 0,
    descripcion: String(l?.description ?? ""),
    precio: (Number(l?.unitPrice) || 0) / factor
  }));

  syncSheetMeta();
  renderInvoiceTotals();

  const wordsEl = document.getElementById("sheetWords") || document.getElementById("sheetTotalWords");
  if (wordsEl && factura.amountInWords) {
    wordsEl.textContent = String(factura.amountInWords);
  }
}

function formatDeliveryNumber(num) {
  const n = Math.max(1, Number(num) || 1);
  return String(n).padStart(4, "0");
}

function getNextDeliveryNumber(facturas = []) {
  let maxNum = 0;
  for (const f of facturas) {
    const raw = String(f?.deliveryNumber ?? f?.numero ?? f?.nroEntrega ?? "").trim();
    const match = raw.match(/\d+/);
    if (match) {
      const val = parseInt(match[0], 10);
      if (Number.isFinite(val) && val > maxNum) maxNum = val;
    }
  }
  return formatDeliveryNumber(maxNum + 1);
}

function setDeliveryNumberInput(value) {
  const formatted = formatDeliveryNumber(value);
  const el = document.getElementById("invNroEntrega") || document.getElementById("invNumero");
  if (el) el.value = formatted;
  syncSheetMeta();
}
function getFilteredAnalyticsInvoices(facturas = invoiceState.facturas) {
  const from = document.getElementById("analyticsDateFrom")?.value || "";
  const to = document.getElementById("analyticsDateTo")?.value || "";
  const seller = (document.getElementById("analyticsSellerFilter")?.value || "").trim();
  const productIdFilter = (document.getElementById("analyticsProductFilter")?.value || "").trim();

  return (Array.isArray(facturas) ? facturas : []).filter((f) => {
    const iso = resolveInvoiceDateIso(f);
    if (from && (!iso || iso < from)) return false;
    if (to && (!iso || iso > to)) return false;

    if (seller && getInvoiceSeller(f) !== seller) return false;

    if (productIdFilter) {
      const lines = Array.isArray(f?.lines) ? f.lines : [];
      const matchesProduct = lines.some((l) => resolveLineProductId(l) === productIdFilter);
      if (!matchesProduct) return false;
    }

    return true;
  });
}

function populateAnalyticsFilterOptions(facturas = []) {
  const sellerSel = document.getElementById("analyticsSellerFilter");
  const prodSel = document.getElementById("analyticsProductFilter");

  if (sellerSel) {
    const prev = sellerSel.value;
    const sellers = [...new Set(facturas.map((f) => getInvoiceSeller(f)))].sort((a, b) =>
      a.localeCompare(b, "es")
    );
    sellerSel.innerHTML =
      `<option value="">Todos los vendedores</option>` +
      sellers.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
    if (sellers.includes(prev)) sellerSel.value = prev;
  }

  if (prodSel) {
    const prev = prodSel.value;
    const products = new Map();

    for (const f of facturas) {
      for (const l of Array.isArray(f?.lines) ? f.lines : []) {
        const id = resolveLineProductId(l);
        if (!products.has(id)) {
          products.set(id, getProductLabelById(id, l?.product || id));
        }
      }
    }

    const sorted = [...products.entries()].sort((a, b) => a[1].localeCompare(b[1], "es"));
    prodSel.innerHTML =
      `<option value="">Todos los productos</option>` +
      sorted
        .map(([id, label]) => `<option value="${escapeHtml(id)}">${escapeHtml(label)} (${escapeHtml(id)})</option>`)
        .join("");
    if (products.has(prev)) prodSel.value = prev;
  }
}

function renderAnalyticsCharts(facturas = []) {
  const areaEl = document.getElementById("chartRevenueArea");
  const donutEl = document.getElementById("chartCurrencyDonut");
  const barsEl = document.getElementById("chartSellerBars");
  const trendEl = document.getElementById("chartProductsTrend");
  if (!areaEl && !donutEl && !barsEl && !trendEl) return;

  const palette = ["#00e676", "#38bdf8", "#a855f7", "#f59e0b", "#fb7185", "#2dd4bf"];

  // 1. Área: ingresos USD eq. por fecha
  if (areaEl) {
    const byDate = new Map();
    for (const f of facturas) {
      const iso = resolveInvoiceDateIso(f) || "Sin fecha";
      const currency = getInvoiceCurrency(f);
      const total = getInvoiceTotal(f);
      const rate = getCurrencyRate(currency);
      const usdEq = currency === "USD" ? total : rate > 0 ? total / rate : total;
      byDate.set(iso, (byDate.get(iso) || 0) + usdEq);
    }
    const points = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    if (!points.length) {
      areaEl.innerHTML = `<p class="admin-empty">Sin datos para el rango seleccionado.</p>`;
    } else {
      const w = 520, h = 210, padL = 44, padR = 16, padT = 16, padB = 34;
      const maxVal = Math.max(...points.map((p) => p[1]), 1);
      const stepX = points.length > 1 ? (w - padL - padR) / (points.length - 1) : 0;
      const coords = points.map(([label, val], i) => ({
        label,
        val,
        x: padL + (points.length > 1 ? i * stepX : (w - padL - padR) / 2),
        y: padT + (1 - val / maxVal) * (h - padT - padB)
      }));
      const linePath = coords.map((c, i) => `${i ? "L" : "M"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
      const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(h - padB).toFixed(1)} L${coords[0].x.toFixed(1)},${(h - padB).toFixed(1)} Z`;

      areaEl.innerHTML = `<div class="ip-chart-wrap"><svg viewBox="0 0 ${w} ${h}">
        <defs>
          <linearGradient id="ipAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#00e676" stop-opacity="0.45"/>
            <stop offset="100%" stop-color="#00e676" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        <line x1="${padL}" y1="${h - padB}" x2="${w - padR}" y2="${h - padB}" stroke="#2b303a"/>
        <path d="${areaPath}" fill="url(#ipAreaGrad)"/>
        <path d="${linePath}" fill="none" stroke="#00e676" stroke-width="2.5"/>
        ${coords
          .map(
            (c) => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="#00e676"/>
            <text x="${c.x.toFixed(1)}" y="${h - 10}" fill="#9aa4b2" font-size="10" text-anchor="middle">${escapeHtml(c.label.slice(5))}</text>`
          )
          .join("")}
      </svg></div>`;
    }
  }

  // 2. Anillo: distribución por moneda
  if (donutEl) {
    const byCurr = new Map();
    for (const f of facturas) {
      const curr = getInvoiceCurrency(f);
      const total = getInvoiceTotal(f);
      const rate = getCurrencyRate(curr);
      const usdEq = curr === "USD" ? total : rate > 0 ? total / rate : total;
      byCurr.set(curr, (byCurr.get(curr) || 0) + usdEq);
    }
    const entries = [...byCurr.entries()].sort((a, b) => b[1] - a[1]);
    const sum = entries.reduce((acc, [, v]) => acc + v, 0);
    if (!sum) {
      donutEl.innerHTML = `<p class="admin-empty">Sin datos de moneda.</p>`;
    } else {
      const r = 64, c = 2 * Math.PI * r;
      let offset = 0;
      const circles = entries
        .map(([curr, val], i) => {
          const frac = val / sum;
          const dash = frac * c;
          const color = palette[i % palette.length];
          const seg = `<circle cx="95" cy="95" r="${r}" fill="none" stroke="${color}" stroke-width="22"
            stroke-dasharray="${dash.toFixed(1)} ${(c - dash).toFixed(1)}"
            stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 95 95)"/>`;
          offset += dash;
          return seg;
        })
        .join("");

      donutEl.innerHTML = `<div class="ip-chart-wrap" style="flex-direction:column;">
        <svg viewBox="0 0 190 190" style="max-width:190px;">${circles}
          <text x="95" y="100" fill="#ffffff" font-size="14" font-weight="700" text-anchor="middle">$${sum.toFixed(0)}</text>
        </svg>
        <div class="ip-chart-legend">
          ${entries
            .map(
              ([curr, val], i) =>
                `<span><i class="ip-chart-dot" style="background:${palette[i % palette.length]}"></i>${escapeHtml(curr)} ${((val / sum) * 100).toFixed(0)}%</span>`
            )
            .join("")}
        </div>
      </div>`;
    }
  }

  // 3. Barras: ventas por vendedor
  if (barsEl) {
    const bySeller = new Map();
    for (const f of facturas) {
      const s = getInvoiceSeller(f);
      const curr = getInvoiceCurrency(f);
      const total = getInvoiceTotal(f);
      const rate = getCurrencyRate(curr);
      const usdEq = curr === "USD" ? total : rate > 0 ? total / rate : total;
      bySeller.set(s, (bySeller.get(s) || 0) + usdEq);
    }
    const rows = [...bySeller.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const maxVal = Math.max(...rows.map((r) => r[1]), 1);
    barsEl.innerHTML = rows.length
      ? `<div style="display:grid;gap:0.65rem;">
          ${rows
            .map(
              ([name, val], i) => `<div>
                <div style="display:flex;justify-content:space-between;font-size:0.86rem;margin-bottom:0.25rem;">
                  <span>${escapeHtml(name)}</span><strong>$${val.toFixed(2)}</strong>
                </div>
                <div style="height:10px;background:#0d1117;border-radius:999px;overflow:hidden;">
                  <div style="height:100%;width:${((val / maxVal) * 100).toFixed(1)}%;background:${palette[i % palette.length]};border-radius:999px;"></div>
                </div>
              </div>`
            )
            .join("")}
        </div>`
      : `<p class="admin-empty">Sin datos por vendedor.</p>`;
  }

  //4. Barras horizontales / tendencia top productos
  if (trendEl) {
    const byProd = new Map();
    for (const f of facturas) {
      const curr = getInvoiceCurrency(f);
      const rate = getCurrencyRate(curr);
      for (const l of Array.isArray(f?.lines) ? f.lines : []) {
        const productId = resolveLineProductId(l);
        const qty = Number(l?.qty ?? l?.cantidad) || 0;
        const total = Number(l?.total ?? qty * (Number(l?.unitPrice) || 0)) || 0;
        const usdEq = curr === "USD" ? total : rate > 0 ? total / rate : total;
        const cur = byProd.get(productId) || {
          productId,
          name: getProductLabelById(productId, l?.product || productId),
          qty: 0,
          usdEq: 0
        };
        cur.qty += qty;
        cur.usdEq += usdEq;
        byProd.set(productId, cur);
      }
    }
    const top = [...byProd.values()].sort((a, b) => b.usdEq - a.usdEq).slice(0, 5);
    const maxUsd = Math.max(...top.map((t) => t.usdEq), 1);
    trendEl.innerHTML = top.length
      ? `<div style="display:grid;gap:0.65rem;">
          ${top
            .map(
              (t, i) => `<div>
                <div style="display:flex;justify-content:space-between;font-size:0.86rem;margin-bottom:0.25rem;">
                  <span>${escapeHtml(t.name)} <small style="opacity:.7">(${escapeHtml(t.productId)})</small> (${t.qty} und.)</span><strong>$${t.usdEq.toFixed(2)}</strong>
                </div>
                <div style="height:10px;background:#0d1117;border-radius:999px;overflow:hidden;">
                  <div style="height:100%;width:${((t.usdEq / maxUsd) * 100).toFixed(1)}%;background:${palette[(i + 2) % palette.length]};border-radius:999px;"></div>
                </div>
              </div>`
            )
            .join("")}
        </div>`
      : `<p class="admin-empty">Sin productos en el filtro actual.</p>`;
  }
}

function bindAnalyticsFilters() {
  const ids = ["analyticsDateFrom", "analyticsDateTo", "analyticsSellerFilter", "analyticsProductFilter"];
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el && el.dataset.bound !== "true") {
      el.dataset.bound = "true";
      el.addEventListener("change", applyAnalyticsFilters);
    }
  });
  function buildAnalyticsPrintMeta(scope, invoicesCount) {
  const from = document.getElementById("analyticsDateFrom")?.value || "";
  const to = document.getElementById("analyticsDateTo")?.value || "";
  const seller = (document.getElementById("analyticsSellerFilter")?.value || "").trim();
  const product = (document.getElementById("analyticsProductFilter")?.value || "").trim();

  const today = new Date().toLocaleString("es-VE");
  if (scope === "all") {
    return `Alcance: Completo (${invoicesCount} factura(s)) · Generado: ${today}`;
  }

  const parts = [];
  if (from || to) parts.push(`Fecha: ${from || "inicio"} a ${to || "hoy"}`);
  if (seller) parts.push(`Vendedor: ${seller}`);
  if (product) parts.push(`Producto: ${product}`);
  const detail = parts.length ? parts.join(" · ") : "Sin filtros aplicados";
  return `Alcance: Filtrado (${invoicesCount} factura(s)) · ${detail} · Generado: ${today}`;
}

  const resetBtn = document.getElementById("analyticsResetFiltersBtn");
  if (resetBtn && resetBtn.dataset.bound !== "true") {
    resetBtn.dataset.bound = "true";
    resetBtn.addEventListener("click", () => {
      ids.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
      applyAnalyticsFilters();
    });
  }
}

function buildAnalyticsPrintMeta(scope, invoicesCount) {
  const from = document.getElementById("analyticsDateFrom")?.value || "";
  const to = document.getElementById("analyticsDateTo")?.value || "";
  const seller = (document.getElementById("analyticsSellerFilter")?.value || "").trim();
  const product = (document.getElementById("analyticsProductFilter")?.value || "").trim();

  const today = new Date().toLocaleString("es-VE");
  if (scope === "all") {
    return `Alcance: Completo (${invoicesCount} factura(s)) · Generado: ${today}`;
  }

  const parts = [];
  if (from || to) parts.push(`Fecha: ${from || "inicio"} a ${to || "hoy"}`);
  if (seller) parts.push(`Vendedor: ${seller}`);
  if (product) parts.push(`Producto: ${product}`);
  const detail = parts.length ? parts.join(" · ") : "Sin filtros aplicados";
  return `Alcance: Filtrado (${invoicesCount} factura(s)) · ${detail} · Generado: ${today}`;
}

const ANALYTICS_PDF_COOLDOWN_MS = 7000;

function bindAnalyticsPdfExport() {
  const btn = document.getElementById("analyticsExportPdfBtn");
  const scopeSel = document.getElementById("analyticsPdfScope");
  if (!btn || btn.dataset.bound === "true") return;

  btn.dataset.bound = "true";
  const originalText = btn.textContent || "Exportar PDF";
  let isExporting = false;
  let cooldownTimer = null;
  let cleanupTimer = null;

  btn.addEventListener("click", () => {
    if (isExporting || btn.disabled) return;

    isExporting = true;
    btn.disabled = true;
    if (scopeSel) scopeSel.disabled = true;
    btn.textContent = "Guardando...";

    const scope = scopeSel?.value || "filtered";
    const isOwner = currentAdminDoc?.role === "owner";
    const sourceInvoices = Array.isArray(invoiceState.facturas) ? invoiceState.facturas : [];
    const targetInvoices =
      scope === "all" ? sourceInvoices : getFilteredAnalyticsInvoices(sourceInvoices);

    // Respeta siempre el rol actual (owner vs admin normal)
    renderAnalytics(targetInvoices, invoiceState.config);
    renderProductAnalytics(targetInvoices, isOwner, costosCache);
    renderAnalyticsCharts(targetInvoices);

    const metaEl = document.getElementById("analyticsPrintMeta");
    if (metaEl) {
      metaEl.textContent = buildAnalyticsPrintMeta(scope, targetInvoices.length);
    }

    const originalTitle = document.title;
    const stamp = new Date().toISOString().slice(0, 10);
    document.title = `Instapower Analitica ${scope === "all" ? "Completa" : "Filtrada"} ${stamp}`;

    let restoredView = false;
    const restoreView = () => {
      if (restoredView) return;
      restoredView = true;
      document.title = originalTitle;
      document.body.classList.remove("printing-analytics");
      if (scope === "all") {
        applyAnalyticsFilters();
      }
      window.removeEventListener("afterprint", restoreView);
    };

    document.body.classList.add("printing-analytics");
    window.addEventListener("afterprint", restoreView, { once: true });

    clearTimeout(cleanupTimer);
    cleanupTimer = setTimeout(restoreView, 15000);

    setTimeout(() => {
      try {
        void document.body.offsetHeight;
        if (typeof window.print === "function") {
          window.print();
        } else {
          restoreView();
        }
      } catch (err) {
        console.error("PRINT_ANALYTICS_ERR:", err);
        restoreView();
        clearTimeout(cooldownTimer);
        isExporting = false;
        btn.disabled = false;
        if (scopeSel) scopeSel.disabled = false;
        btn.textContent = originalText;
      }
    }, 120);

    clearTimeout(cooldownTimer);
    cooldownTimer = setTimeout(() => {
      restoreView();
      isExporting = false;
      btn.disabled = false;
      if (scopeSel) scopeSel.disabled = false;
      btn.textContent = originalText;
    }, ANALYTICS_PDF_COOLDOWN_MS);
  });
}

async function loadPageData(page) {
  try {
    const initialConfig = await loadConfiguracion();
    invoiceState.config = initialConfig;
    renderConfigForm(initialConfig);
  } catch (err) {
    console.warn("Config inicial no disponible:", err?.code || err);
  }

  subscribeConfiguracion((config) => {
    renderConfigForm(config);
    if (page === "facturacion") renderInvoiceTotals();
    if (page === "analitica" && invoiceState.facturas.length) {
      populateAnalyticsFilterOptions(invoiceState.facturas);
      applyAnalyticsFilters();
    }
  });

  switch (page) {
    case "facturacion": {
      const printInvoiceRaw = sessionStorage.getItem("ip_print_invoice");
      const wantsPrint = new URLSearchParams(window.location.search).get("print") === "1";

      const [clientes, vendedores, facturas] = await Promise.all([
        loadClientes(),
        loadVendedores(),
        loadFacturas(250),
        loadInventario().catch(() => {})
      ]);
      invoiceState.facturas = facturas;
      renderClientSelector(clientes);
      renderSellerSelector(vendedores);
      bindInvoiceActions();

      const savedClientRaw = sessionStorage.getItem("ip_selected_client");
      if (savedClientRaw) {
        sessionStorage.removeItem("ip_selected_client");
        try {
          fillClientFields(JSON.parse(savedClientRaw));
        } catch {}
      }

      syncSheetMeta();
      renderInvoiceTotals();

      if (printInvoiceRaw) {
        sessionStorage.removeItem("ip_print_invoice");
        try {
          const factura = JSON.parse(printInvoiceRaw);
          applyInvoiceToSheet(factura);
          if (wantsPrint) {
            const numero = String(factura.deliveryNumber || factura.numero || "0000");
            const fechaRaw = resolveInvoiceDateIso(factura);
            const fecha = fechaRaw.includes("-")
              ? fechaRaw.split("-").reverse().join("-")
              : fechaRaw.replaceAll("/", "-") || "sin-fecha";
            const vendedor = String(factura.seller || factura.vendedor || "InstaPower").trim() || "InstaPower";
            const safeVendedor = vendedor.replace(/[\\/:*?"<>|]/g, "-");

            const originalTitle = document.title;
            document.title = `Instapower Nº entrega ${numero} ${fecha} ${safeVendedor}`;
            const restoreTitle = () => {
              document.title = originalTitle;
              window.removeEventListener("afterprint", restoreTitle);
            };
            window.addEventListener("afterprint", restoreTitle);

            setTimeout(() => window.print(), 250);
          }
        } catch (err) {
          console.error("No se pudo cargar la factura para imprimir:", err);
        }
      } else {
        setDeliveryNumberInput(getNextDeliveryNumber(facturas));
      }
      break;
    }
    case "facturas": {
      bindInvoicesTableControls();
      renderInvoicesTable(await loadFacturas(250));
      break;
    }
    case "clientes": {
      bindClientsControls();
      renderClientsTable(await loadClientes());
      break;
    }
    case "vendedores": {
      bindSellersControls();
      renderSellersList(await loadVendedores());
      break;
    }
    case "precios": {
      bindInvoiceActions();
      renderConfigForm(await loadConfiguracion());
      break;
    }
    case "costos": {
      await bindCostosPage();
      break;
    }
    case "inventario": {
      await bindInventarioPage();
      break;
    }
    case "analitica": {
      const isOwner = currentAdminDoc?.role === "owner";
      const [config, facturas, costos] = await Promise.all([
        loadConfiguracion(),
        loadFacturas(250),
        loadCostosProductos(isOwner),
        loadInventario().catch(() => {})
      ]);
      invoiceState.config = config;
      invoiceState.facturas = facturas;
      costosCache = costos;
      populateAnalyticsFilterOptions(facturas);
      bindAnalyticsFilters();
      bindAnalyticsPdfExport();
      applyAnalyticsFilters();
      break;
    }
    default:
      break;
  }
}

onAuthStateChanged(auth, async (user) => {
  const page = shell?.dataset.adminPage || document.body.dataset.adminPage || "";
  try {
    const adminProfile = await getAdminProfile(user);
    currentAdminDoc = adminProfile;

    if (!adminProfile) {
      if (user) await signOut(auth).catch(() => {});
      document.body.classList.remove("admin-authorized");
      document.body.classList.add("admin-locked");
      if (shell) shell.hidden = true;
      document.querySelectorAll('[data-owner-only="true"]').forEach((el) => {
        el.hidden = true;
      });
      if (page === "costos") {
        window.location.replace("./facturacion.html");
      }
      return;
    }

    const isOwner = adminProfile.role === "owner";
    document.querySelectorAll('[data-owner-only="true"]').forEach((el) => {
      el.hidden = !isOwner;
    });

    if (page === "costos" && !isOwner) {
      window.location.replace("./facturacion.html");
      return;
    }

    clearPasswordError();
    document.body.classList.remove("admin-locked");
    document.body.classList.add("admin-authorized");
    if (shell) shell.hidden = false;
    if (userBadge) userBadge.textContent = user?.email || "Admin";

    await loadPageData(page);
  } catch (err) {
    console.error("AUTH_STATE_ERR:", err);
    if (err?.code === "unavailable") {
      showPasswordError("Firestore cortó la conexión (ERR_CONNECTION_CLOSED). Revisa red/VPN/firewall.");
    }
  }
});