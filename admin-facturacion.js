// =========================================================
// PIEZA 2: MÓDULO JAVASCRIPT (FIREBASE AUTH + FIRESTORE + FACTURACIÓN PDF)
// Guardar como: admin-facturacion.js
// Enlazar en index.html antes de </body> con:
// <script type="module" src="./admin-facturacion.js"></script>
// =========================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  getDocs,
  deleteDoc,
  query,
  orderBy,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// Configuración Firebase (instapowersc-cb30c)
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

// =========================================================
// ESTADO GLOBAL DE CONFIGURACIÓN, CLIENTES Y RECIBO
// =========================================================
const defaultConfig = {
  rateBs: 65.0,
  rateCop: 4200,
  ups10Usd: 35,
  ups10Eur: 55,
  ups10May: "consultar",
  ups20Usd: 50,
  ups20Eur: 72,
  ups20May: "consultar",
  twsUsd: 8,
  twsEur: 12,
  twsMay: 6,
  lastDeliveryNumber: 0
};

let appConfig = { ...defaultConfig };
let savedClients = [];
let invoiceLines = [];

// =========================================================
// REFERENCIAS AL DOM
// =========================================================
const openAdminModalBtn = document.getElementById("openAdminModalBtn");
const headerAdminLoggedMenu = document.getElementById("headerAdminLoggedMenu");
const headerToggleConfigBtn = document.getElementById("headerToggleConfigBtn");
const headerLogoutBtn = document.getElementById("headerLogoutBtn");

const adminAuthModal = document.getElementById("adminAuthModal");
const adminAuthBackdrop = document.getElementById("adminAuthBackdrop");
const closeAdminAuthBtn = document.getElementById("closeAdminAuthBtn");
const adminLoginForm = document.getElementById("adminLoginForm");
const adminEmailInput = document.getElementById("adminEmailInput");
const adminPasswordInput = document.getElementById("adminPasswordInput");
const adminAuthError = document.getElementById("adminAuthError");

const adminDashboard = document.getElementById("adminDashboard");
const adminCurrentUserEmail = document.getElementById("adminCurrentUserEmail");
const adminLogoutBtn = document.getElementById("adminLogoutBtn");
const toggleConfigBtn = document.getElementById("toggleConfigBtn");
const adminConfigPanel = document.getElementById("adminConfigPanel");
const saveCloudConfigBtn = document.getElementById("saveCloudConfigBtn");

// Inputs de tasas y precios
const cfgRateBs = document.getElementById("cfgRateBs");
const cfgRateCop = document.getElementById("cfgRateCop");
const cfgUps10Usd = document.getElementById("cfgUps10Usd");
const cfgUps10Eur = document.getElementById("cfgUps10Eur");
const cfgUps10May = document.getElementById("cfgUps10May");
const cfgUps20Usd = document.getElementById("cfgUps20Usd");
const cfgUps20Eur = document.getElementById("cfgUps20Eur");
const cfgUps20May = document.getElementById("cfgUps20May");
const cfgTwsUsd = document.getElementById("cfgTwsUsd");
const cfgTwsEur = document.getElementById("cfgTwsEur");
const cfgTwsMay = document.getElementById("cfgTwsMay");

// Inputs de captura de facturación
const savedClientSelect = document.getElementById("savedClientSelect");
const invDateInput = document.getElementById("invDateInput");
const invClientName = document.getElementById("invClientName");
const invClientAddress = document.getElementById("invClientAddress");
const invClientPhone = document.getElementById("invClientPhone");
const invClientId = document.getElementById("invClientId");
const invDeliveryNum = document.getElementById("invDeliveryNum");
const invSeller = document.getElementById("invSeller");
const invCurrencySelect = document.getElementById("invCurrencySelect");
const invProductSelect = document.getElementById("invProductSelect");
const invItemQty = document.getElementById("invItemQty");
const invItemDesc = document.getElementById("invItemDesc");
const invItemPrice = document.getElementById("invItemPrice");
const invShippingFee = document.getElementById("invShippingFee");

const addInvoiceLineBtn = document.getElementById("addInvoiceLineBtn");
const registerClientBtn = document.getElementById("registerClientBtn");
const clearReceiptLinesBtn = document.getElementById("clearReceiptLinesBtn");
const deleteLastInvoiceBtn = document.getElementById("deleteLastInvoiceBtn");
const savePdfInvoiceBtn = document.getElementById("savePdfInvoiceBtn");

// Celdas del recibo
const recDateCell = document.getElementById("recDateCell");
const recDeliveryCell = document.getElementById("recDeliveryCell");
const recNameCell = document.getElementById("recNameCell");
const recAddressCell = document.getElementById("recAddressCell");
const recPhoneCell = document.getElementById("recPhoneCell");
const recSellerCell = document.getElementById("recSellerCell");
const recIdCell = document.getElementById("recIdCell");
const receiptItemsBody = document.getElementById("receiptItemsBody");
const recSubtotalCell = document.getElementById("recSubtotalCell");
const recAmountWordsCell = document.getElementById("recAmountWordsCell");
const recShippingCell = document.getElementById("recShippingCell");
const recTotalCell = document.getElementById("recTotalCell");
const recentInvoicesList = document.getElementById("recentInvoicesList");

// =========================================================
// CONVERSOR DE NÚMEROS A LETRAS EN ESPAÑOL
// =========================================================
function unidadesALetras(num) {
  const mapa = [
    "", "UN", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE",
    "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISEIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE",
    "VEINTE", "VEINTIUN", "VEINTIDOS", "VEINTITRES", "VEINTICUATRO", "VEINTICINCO", "VEINTISEIS", "VEINTISIETE", "VEINTIOCHO", "VEINTINUEVE"
  ];
  return mapa[num] || "";
}

function decenasALetras(num) {
  if (num < 30) return unidadesALetras(num);
  const decenas = ["", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
  const d = Math.floor(num / 10);
  const u = num % 10;
  return u === 0 ? decenas[d] : `${decenas[d]} Y ${unidadesALetras(u)}`;
}

function centenasALetras(num) {
  if (num === 100) return "CIEN";
  if (num < 100) return decenasALetras(num);
  const centenas = ["", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"];
  const c = Math.floor(num / 100);
  const resto = num % 100;
  return resto === 0 ? centenas[c] : `${centenas[c]} ${decenasALetras(resto)}`;
}

function seccionALetras(num, singular, plural) {
  if (num === 0) return "";
  if (num === 1) return singular;
  return `${numeroEnteroALetras(num)} ${plural}`;
}

function numeroEnteroALetras(num) {
  if (num === 0) return "CERO";
  const millones = Math.floor(num / 1000000);
  const restoMillones = num % 1000000;
  const miles = Math.floor(restoMillones / 1000);
  const cientos = restoMillones % 1000;

  const partes = [];
  if (millones > 0) {
    partes.push(seccionALetras(millones, "UN MILLON", "MILLONES"));
  }
  if (miles > 0) {
    partes.push(miles === 1 ? "MIL" : `${centenasALetras(miles)} MIL`);
  }
  if (cientos > 0) {
    partes.push(centenasALetras(cientos));
  }
  return partes.join(" ").trim();
}

function montoALetras(monto, moneda) {
  const valor = Math.max(0, Number(monto) || 0);
  const entero = Math.floor(valor);
  const centavos = Math.round((valor - entero) * 100);
  const letrasEntero = numeroEnteroALetras(entero);

  const etiquetas = {
    USD: entero === 1 ? "DOLAR AMERICANO" : "DOLARES AMERICANOS",
    BS: entero === 1 ? "BOLIVAR" : "BOLIVARES",
    COP: entero === 1 ? "PESO COLOMBIANO" : "PESOS COLOMBIANOS"
  };

  const sufijo = etiquetas[moneda] || "DOLARES AMERICANOS";
  if (centavos > 0) {
    const centStr = String(centavos).padStart(2, "0");
    return `${letrasEntero} CON ${centStr}/100 ${sufijo}`;
  }
  return `${letrasEntero} ${sufijo}`;
}

// =========================================================
// FORMATO DE MONEDA Y AUTOCOMPLETADO DE PRECIOS
// =========================================================
function formatMoney(amount, currency) {
  const val = Number(amount) || 0;
  const formatted = val.toLocaleString("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  if (currency === "BS") return `Bs. ${formatted}`;
  if (currency === "COP") return `COP ${formatted}`;
  return `USD ${formatted}`;
}

function getUnitPriceForProduct(productCode, currency) {
  const rateBs = Number(appConfig.rateBs) || 1;
  const rateCop = Number(appConfig.rateCop) || 1;

  if (productCode === "MiniUps1") {
    if (currency === "BS") return Number((appConfig.ups10Eur * rateBs).toFixed(2));
    if (currency === "COP") return Number((appConfig.ups10Usd * rateCop).toFixed(2));
    return Number(appConfig.ups10Usd);
  }
  if (productCode === "MiniUps2") {
    if (currency === "BS") return Number((appConfig.ups20Eur * rateBs).toFixed(2));
    if (currency === "COP") return Number((appConfig.ups20Usd * rateCop).toFixed(2));
    return Number(appConfig.ups20Usd);
  }
  if (productCode === "TWS895B") {
    if (currency === "BS") return Number((appConfig.twsEur * rateBs).toFixed(2));
    if (currency === "COP") return Number((appConfig.twsUsd * rateCop).toFixed(2));
    return Number(appConfig.twsUsd);
  }
  return 0;
}

function getDefaultDescriptionForProduct(productCode) {
  if (productCode === "MiniUps1") return "Mini UPS TTN 10.400 mAh / 18W (Negro)";
  if (productCode === "MiniUps2") return "Mini UPS TTN 20.000 mAh / 18W (Blanco)";
  if (productCode === "TWS895B") return "Audífonos Inalámbricos TWS 895B Bluetooth";
  return "";
}

function applyProductPreset() {
  if (!invProductSelect) return;
  const code = invProductSelect.value;
  const currency = invCurrencySelect ? invCurrencySelect.value : "USD";
  if (!code || code === "Custom") return;

  if (invItemDesc) invItemDesc.value = getDefaultDescriptionForProduct(code);
  if (invItemPrice) invItemPrice.value = getUnitPriceForProduct(code, currency).toFixed(2);
}

// =========================================================
// SINCRONIZACIÓN DE CONFIGURACIÓN CON CATÁLOGO PÚBLICO
// =========================================================
function fillConfigInputs() {
  if (cfgRateBs) cfgRateBs.value = appConfig.rateBs;
  if (cfgRateCop) cfgRateCop.value = appConfig.rateCop;
  if (cfgUps10Usd) cfgUps10Usd.value = appConfig.ups10Usd;
  if (cfgUps10Eur) cfgUps10Eur.value = appConfig.ups10Eur;
  if (cfgUps10May) cfgUps10May.value = appConfig.ups10May;
  if (cfgUps20Usd) cfgUps20Usd.value = appConfig.ups20Usd;
  if (cfgUps20Eur) cfgUps20Eur.value = appConfig.ups20Eur;
  if (cfgUps20May) cfgUps20May.value = appConfig.ups20May;
  if (cfgTwsUsd) cfgTwsUsd.value = appConfig.twsUsd;
  if (cfgTwsEur) cfgTwsEur.value = appConfig.twsEur;
  if (cfgTwsMay) cfgTwsMay.value = appConfig.twsMay;

  const nextNum = (Number(appConfig.lastDeliveryNumber) || 0) + 1;
  if (invDeliveryNum) {
    invDeliveryNum.value = String(nextNum).padStart(4, "0");
  }
}

function syncPublicCatalogPrices() {
  const upsSwatches = document.querySelectorAll(".ups-swatch");
  upsSwatches.forEach((btn) => {
    if (btn.dataset.color === "Negro") {
      btn.dataset.price = `$${appConfig.ups10Usd}`;
      btn.dataset.bsPrice = `€${appConfig.ups10Eur} BCV (Tasa Euro)`;
      btn.dataset.wholesale = String(appConfig.ups10May);
      btn.dataset.msg = `Hola InstaPower, deseo pedir el Mini UPS TTN 10.400 mAh color Negro (Promo $${appConfig.ups10Usd} divisas / €${appConfig.ups10Eur} BCV tasa Euro en Bs).`;
      btn.dataset.btn = `Pedir Mini UPS Negro ($${appConfig.ups10Usd} / €${appConfig.ups10Eur} BCV)`;
      if (btn.classList.contains("active")) {
        const upsPriceVal = document.getElementById("upsPriceVal");
        const upsBsPriceVal = document.getElementById("upsBsPriceVal");
        const upsWholesaleVal = document.getElementById("upsWholesaleVal");
        const upsWaBtn = document.getElementById("upsWhatsappBtn");
        if (upsPriceVal) upsPriceVal.textContent = btn.dataset.price;
        if (upsBsPriceVal) upsBsPriceVal.textContent = "En Bs: " + btn.dataset.bsPrice;
        if (upsWholesaleVal) upsWholesaleVal.textContent = btn.dataset.wholesale;
        if (upsWaBtn) {
          upsWaBtn.textContent = btn.dataset.btn;
          upsWaBtn.href = "https://wa.me/584221236799?text=" + encodeURIComponent(btn.dataset.msg);
        }
      }
    } else if (btn.dataset.color === "Blanco") {
      btn.dataset.price = `$${appConfig.ups20Usd}`;
      btn.dataset.bsPrice = `€${appConfig.ups20Eur} BCV (Tasa Euro)`;
      btn.dataset.wholesale = String(appConfig.ups20May);
      btn.dataset.msg = `Hola InstaPower, deseo pedir el Mini UPS TTN 20.000 mAh color Blanco (Promo $${appConfig.ups20Usd} divisas / €${appConfig.ups20Eur} BCV tasa Euro en Bs).`;
      btn.dataset.btn = `Pedir Mini UPS Blanco ($${appConfig.ups20Usd} / €${appConfig.ups20Eur} BCV)`;
      if (btn.classList.contains("active")) {
        const upsPriceVal = document.getElementById("upsPriceVal");
        const upsBsPriceVal = document.getElementById("upsBsPriceVal");
        const upsWholesaleVal = document.getElementById("upsWholesaleVal");
        const upsWaBtn = document.getElementById("upsWhatsappBtn");
        if (upsPriceVal) upsPriceVal.textContent = btn.dataset.price;
        if (upsBsPriceVal) upsBsPriceVal.textContent = "En Bs: " + btn.dataset.bsPrice;
        if (upsWholesaleVal) upsWholesaleVal.textContent = btn.dataset.wholesale;
        if (upsWaBtn) {
          upsWaBtn.textContent = btn.dataset.btn;
          upsWaBtn.href = "https://wa.me/584221236799?text=" + encodeURIComponent(btn.dataset.msg);
        }
      }
    }
  });
}

// =========================================================
// RENDERIZADO EN VIVO DEL RECIBO (MÍNIMO 6 FILAS COMO PLANTILLA)
// =========================================================
function formatDisplayDate(isoDate) {
  if (!isoDate) return "—";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function renderReceiptPreview() {
  const currency = invCurrencySelect ? invCurrencySelect.value : "USD";
  const shipping = Math.max(0, Number(invShippingFee?.value) || 0);

  if (recDateCell) recDateCell.textContent = formatDisplayDate(invDateInput?.value);
  if (recDeliveryCell) recDeliveryCell.textContent = invDeliveryNum?.value.trim() || "—";
  if (recNameCell) recNameCell.textContent = invClientName?.value.trim() || "—";
  if (recAddressCell) recAddressCell.textContent = invClientAddress?.value.trim() || "—";
  if (recPhoneCell) recPhoneCell.textContent = invClientPhone?.value.trim() || "—";
  if (recSellerCell) recSellerCell.textContent = invSeller?.value.trim() || "InstaPower";
  if (recIdCell) recIdCell.textContent = invClientId?.value.trim() || "—";

  let subtotal = 0;
  const totalRows = Math.max(6, invoiceLines.length);
  let rowsHtml = "";

  for (let i = 0; i < totalRows; i++) {
    const line = invoiceLines[i];
    if (line) {
      const lineTotal = line.qty * line.unitPrice;
      subtotal += lineTotal;
      rowsHtml += `
        <tr>
          <td>${line.product}</td>
          <td class="num-cell">${line.qty}</td>
          <td>${line.description}</td>
          <td class="num-cell">${formatMoney(line.unitPrice, currency)}</td>
          <td class="num-cell">${formatMoney(lineTotal, currency)}</td>
        </tr>
      `;
    } else {
      rowsHtml += `
        <tr>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
          <td class="num-cell">${formatMoney(0, currency)}</td>
        </tr>
      `;
    }
  }

  if (receiptItemsBody) receiptItemsBody.innerHTML = rowsHtml;

  const grandTotal = subtotal + shipping;
  if (recSubtotalCell) recSubtotalCell.textContent = formatMoney(subtotal, currency);
  if (recShippingCell) recShippingCell.textContent = formatMoney(shipping, currency);
  if (recTotalCell) recTotalCell.textContent = formatMoney(grandTotal, currency);
  if (recAmountWordsCell) recAmountWordsCell.textContent = montoALetras(grandTotal, currency);
}

// =========================================================
// OPERACIONES FIRESTORE (CONFIGURACIÓN, CLIENTES, FACTURAS)
// =========================================================
async function loadCloudConfig() {
  try {
    const configRef = doc(db, "configuracion", "general");
    const snap = await getDoc(configRef);
    if (snap.exists()) {
      appConfig = { ...defaultConfig, ...snap.data() };
    } else if (auth.currentUser) {
      await setDoc(configRef, defaultConfig);
      appConfig = { ...defaultConfig };
    }
    fillConfigInputs();
    syncPublicCatalogPrices();
    applyProductPreset();
    renderReceiptPreview();
  } catch (err) {
    console.error("Error cargando configuración de Firestore:", err);
  }
}

async function saveCloudConfig() {
  try {
    appConfig = {
      ...appConfig,
      rateBs: Number(cfgRateBs?.value) || defaultConfig.rateBs,
      rateCop: Number(cfgRateCop?.value) || defaultConfig.rateCop,
      ups10Usd: Number(cfgUps10Usd?.value) || defaultConfig.ups10Usd,
      ups10Eur: Number(cfgUps10Eur?.value) || defaultConfig.ups10Eur,
      ups10May: cfgUps10May?.value.trim() || "consultar",
      ups20Usd: Number(cfgUps20Usd?.value) || defaultConfig.ups20Usd,
      ups20Eur: Number(cfgUps20Eur?.value) || defaultConfig.ups20Eur,
      ups20May: cfgUps20May?.value.trim() || "consultar",
      twsUsd: Number(cfgTwsUsd?.value) || defaultConfig.twsUsd,
      twsEur: Number(cfgTwsEur?.value) || defaultConfig.twsEur,
      twsMay: Number(cfgTwsMay?.value) || defaultConfig.twsMay
    };

    await setDoc(doc(db, "configuracion", "general"), appConfig, { merge: true });
    syncPublicCatalogPrices();
    applyProductPreset();
    renderReceiptPreview();
    alert("Tasas y precios guardados correctamente en la nube.");
  } catch (err) {
    console.error("Error guardando configuración:", err);
    alert("No se pudo guardar la configuración. Verifique permisos de Firestore.");
  }
}

async function loadClientsFromCloud() {
  try {
    const q = query(collection(db, "clientes"), orderBy("nombre", "asc"));
    const snapshot = await getDocs(q);
    savedClients = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

    if (savedClientSelect) {
      savedClientSelect.innerHTML = `<option value="">-- Nuevo cliente o seleccionar (${savedClients.length}) --</option>`;
      savedClients.forEach((client) => {
        const opt = document.createElement("option");
        opt.value = client.id;
        opt.textContent = `${client.nombre} (${client.ciRif || "S/I"})`;
        savedClientSelect.appendChild(opt);
      });
    }
  } catch (err) {
    console.error("Error cargando clientes:", err);
  }
}

async function registerClientInCloud() {
  const nombre = invClientName?.value.trim();
  const direccion = invClientAddress?.value.trim() || "";
  const telefono = invClientPhone?.value.trim() || "";
  const ciRif = invClientId?.value.trim() || "";

  if (!nombre) {
    alert("Ingrese al menos el nombre del cliente antes de registrar.");
    return;
  }

  try {
    const docId = ciRif ? ciRif.replace(/[^a-zA-Z0-9]/g, "").toUpperCase() : undefined;
    const clientPayload = {
      nombre,
      direccion,
      telefono,
      ciRif,
      updatedAt: serverTimestamp()
    };

    if (docId) {
      await setDoc(doc(db, "clientes", docId), clientPayload, { merge: true });
    } else {
      await addDoc(collection(db, "clientes"), clientPayload);
    }

    await loadClientsFromCloud();
    alert(`Cliente "${nombre}" registrado y sincronizado en la nube.`);
  } catch (err) {
    console.error("Error registrando cliente:", err);
    alert("Error al registrar cliente en Firestore.");
  }
}

async function loadRecentInvoices() {
  if (!recentInvoicesList) return;
  try {
    const q = query(collection(db, "facturas"), orderBy("createdAt", "desc"), limit(10));
    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      recentInvoicesList.innerHTML = `<p class="card-text">Aún no hay facturas registradas en la nube.</p>`;
      return;
    }

    recentInvoicesList.innerHTML = snapshot.docs
      .map((d) => {
        const inv = d.data();
        return `
          <div class="history-item-row">
            <span><strong>Entrega #${inv.deliveryNumber || "—"}</strong> · ${inv.date || ""} · ${inv.clientName || "Cliente"}</span>
            <span class="text-accent strong">${formatMoney(inv.total, inv.currency)}</span>
          </div>
        `;
      })
      .join("");
  } catch (err) {
    console.error("Error cargando historial:", err);
  }
}

async function saveInvoiceAndExportPdf() {
  const clientName = invClientName?.value.trim();
  if (!clientName) {
    alert("Ingrese el nombre del cliente antes de generar la factura.");
    return;
  }
  if (invoiceLines.length === 0) {
    alert("Añada al menos un producto al recibo antes de guardar el PDF.");
    return;
  }

  const currency = invCurrencySelect ? invCurrencySelect.value : "USD";
  const shipping = Math.max(0, Number(invShippingFee?.value) || 0);
  const subtotal = invoiceLines.reduce((acc, item) => acc + item.qty * item.unitPrice, 0);
  const total = subtotal + shipping;
  const deliveryNumber = invDeliveryNum?.value.trim() || String((Number(appConfig.lastDeliveryNumber) || 0) + 1).padStart(4, "0");
  const numericCorrelative = parseInt(deliveryNumber, 10) || (Number(appConfig.lastDeliveryNumber) || 0) + 1;

  try {
    await addDoc(collection(db, "facturas"), {
      deliveryNumber,
      correlative: numericCorrelative,
      date: invDateInput?.value || "",
      clientName,
      clientAddress: invClientAddress?.value.trim() || "",
      clientPhone: invClientPhone?.value.trim() || "",
      clientId: invClientId?.value.trim() || "",
      seller: invSeller?.value.trim() || "InstaPower",
      currency,
      lines: invoiceLines,
      subtotal,
      shipping,
      total,
      amountInWords: montoALetras(total, currency),
      createdBy: auth.currentUser?.email || "admin",
      createdAt: serverTimestamp()
    });

    appConfig.lastDeliveryNumber = numericCorrelative;
    await setDoc(
      doc(db, "configuracion", "general"),
      { lastDeliveryNumber: numericCorrelative },
      { merge: true }
    );

    renderReceiptPreview();
    await loadRecentInvoices();

    const originalTitle = document.title;
    document.title = `Recibo_InstaPower_${deliveryNumber}_${clientName.replace(/\s+/g, "_")}`;
    window.print();
    document.title = originalTitle;

    if (invDeliveryNum) {
      invDeliveryNum.value = String(numericCorrelative + 1).padStart(4, "0");
    }
  } catch (err) {
    console.error("Error guardando factura:", err);
    alert("Error al guardar la factura en la nube.");
  }
}

async function deleteLastInvoiceFromCloud() {
  try {
    const q = query(collection(db, "facturas"), orderBy("createdAt", "desc"), limit(1));
    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      alert("No hay facturas registradas para borrar.");
      return;
    }

    const lastDoc = snapshot.docs[0];
    const lastData = lastDoc.data();
    const confirmed = window.confirm(
      `¿Desea eliminar de la nube la última factura (Entrega #${lastData.deliveryNumber || "—"} - ${lastData.clientName || "Cliente"}) y retroceder el correlativo?`
    );
    if (!confirmed) return;

    await deleteDoc(doc(db, "facturas", lastDoc.id));

    const prevCorrelative = Math.max(0, (Number(lastData.correlative) || Number(appConfig.lastDeliveryNumber) || 1) - 1);
    appConfig.lastDeliveryNumber = prevCorrelative;
    await setDoc(
      doc(db, "configuracion", "general"),
      { lastDeliveryNumber: prevCorrelative },
      { merge: true }
    );

    if (invDeliveryNum) {
      invDeliveryNum.value = String(prevCorrelative + 1).padStart(4, "0");
    }
    renderReceiptPreview();
    await loadRecentInvoices();
    alert("Última factura eliminada y correlativo restaurado.");
  } catch (err) {
    console.error("Error borrando última factura:", err);
    alert("No se pudo eliminar la última factura.");
  }
}

// =========================================================
// BLOQUEO / DESBLOQUEO VISUAL DE LA UI ADMINISTRATIVA
// =========================================================
function lockAdminUi() {
  document.body.classList.remove("admin-authenticated");
  if (adminDashboard) {
    adminDashboard.hidden = true;
    adminDashboard.setAttribute("hidden", "");
    adminDashboard.style.setProperty("display", "none", "important");
  }
  if (headerAdminLoggedMenu) {
    headerAdminLoggedMenu.hidden = true;
    headerAdminLoggedMenu.setAttribute("hidden", "");
    headerAdminLoggedMenu.style.setProperty("display", "none", "important");
  }
  if (adminCurrentUserEmail) {
    adminCurrentUserEmail.textContent = "—";
  }
  if (openAdminModalBtn) {
    openAdminModalBtn.hidden = false;
    openAdminModalBtn.removeAttribute("hidden");
    openAdminModalBtn.style.removeProperty("display");
    openAdminModalBtn.textContent = "🔒 Admin";
  }
  if (recentInvoicesList) {
    recentInvoicesList.innerHTML = `<p class="card-text">Inicie sesión para visualizar el historial sincronizado.</p>`;
  }
  invoiceLines = [];
}

function unlockAdminUi(user) {
  document.body.classList.add("admin-authenticated");
  if (adminDashboard) {
    adminDashboard.hidden = false;
    adminDashboard.removeAttribute("hidden");
    adminDashboard.style.setProperty("display", "block", "important");
  }
  if (headerAdminLoggedMenu) {
    headerAdminLoggedMenu.hidden = false;
    headerAdminLoggedMenu.removeAttribute("hidden");
    headerAdminLoggedMenu.style.setProperty("display", "inline-flex", "important");
  }
  if (adminCurrentUserEmail) {
    adminCurrentUserEmail.textContent = user.email || "Administrador";
  }
  if (openAdminModalBtn) {
    openAdminModalBtn.hidden = true;
    openAdminModalBtn.setAttribute("hidden", "");
    openAdminModalBtn.style.setProperty("display", "none", "important");
  }
}

// =========================================================
// EVENTOS DE INTERFAZ Y AUTENTICACIÓN FIREBASE
// =========================================================
function openAuthModal() {
  if (!adminAuthModal) return;
  adminAuthModal.classList.add("open");
  adminAuthModal.setAttribute("aria-hidden", "false");
}

function closeAuthModal() {
  if (!adminAuthModal) return;
  adminAuthModal.classList.remove("open");
  adminAuthModal.setAttribute("aria-hidden", "true");
  if (adminAuthError) adminAuthError.hidden = true;
}

function handleToggleConfigPanel() {
  if (!auth.currentUser) {
    openAuthModal();
    return;
  }
  unlockAdminUi(auth.currentUser);
  if (adminConfigPanel) {
    adminConfigPanel.hidden = false;
    adminConfigPanel.removeAttribute("hidden");
    adminConfigPanel.style.display = "";
    adminConfigPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

async function handleAdminLogout() {
  try {
    await signOut(auth);
    lockAdminUi();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    console.error("Error al cerrar sesión:", err);
    alert("No se pudo cerrar sesión. Intente nuevamente.");
  }
}

if (openAdminModalBtn) {
  openAdminModalBtn.addEventListener("click", () => {
    if (auth.currentUser && adminDashboard) {
      unlockAdminUi(auth.currentUser);
      adminDashboard.scrollIntoView({ behavior: "smooth" });
    } else {
      openAuthModal();
    }
  });
}

if (closeAdminAuthBtn) closeAdminAuthBtn.addEventListener("click", closeAuthModal);
if (adminAuthBackdrop) adminAuthBackdrop.addEventListener("click", closeAuthModal);

if (adminLoginForm) {
  adminLoginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = adminEmailInput?.value.trim() || "";
    const pass = adminPasswordInput?.value || "";

    try {
      if (adminAuthError) adminAuthError.hidden = true;
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      adminLoginForm.reset();
      closeAuthModal();
      unlockAdminUi(cred.user);
    } catch (err) {
      console.error("Error de autenticación:", err);
      if (adminAuthError) {
        adminAuthError.textContent = "Correo o contraseña incorrectos, o usuario no autorizado.";
        adminAuthError.hidden = false;
      }
    }
  });
}

if (toggleConfigBtn && adminConfigPanel) {
  toggleConfigBtn.addEventListener("click", () => {
    adminConfigPanel.hidden = !adminConfigPanel.hidden;
  });
}

if (headerToggleConfigBtn) {
  headerToggleConfigBtn.addEventListener("click", handleToggleConfigPanel);
}

if (headerLogoutBtn) {
  headerLogoutBtn.addEventListener("click", handleAdminLogout);
}

if (adminLogoutBtn) {
  adminLogoutBtn.addEventListener("click", handleAdminLogout);
}

if (saveCloudConfigBtn) {
  saveCloudConfigBtn.addEventListener("click", saveCloudConfig);
}

if (savedClientSelect) {
  savedClientSelect.addEventListener("change", () => {
    const selected = savedClients.find((c) => c.id === savedClientSelect.value);
    if (!selected) return;
    if (invClientName) invClientName.value = selected.nombre || "";
    if (invClientAddress) invClientAddress.value = selected.direccion || "";
    if (invClientPhone) invClientPhone.value = selected.telefono || "";
    if (invClientId) invClientId.value = selected.ciRif || "";
    renderReceiptPreview();
  });
}

if (invProductSelect) {
  invProductSelect.addEventListener("change", applyProductPreset);
}

if (invCurrencySelect) {
  invCurrencySelect.addEventListener("change", () => {
    applyProductPreset();
    renderReceiptPreview();
  });
}

if (addInvoiceLineBtn) {
  addInvoiceLineBtn.addEventListener("click", () => {
    const product = invProductSelect?.value || "Producto";
    const qty = Math.max(1, parseInt(invItemQty?.value, 10) || 1);
    const description = invItemDesc?.value.trim() || getDefaultDescriptionForProduct(product) || "Equipo InstaPower";
    const unitPrice = Math.max(0, Number(invItemPrice?.value) || 0);

    invoiceLines.push({ product, qty, description, unitPrice });
    renderReceiptPreview();
  });
}

if (clearReceiptLinesBtn) {
  clearReceiptLinesBtn.addEventListener("click", () => {
    invoiceLines = [];
    renderReceiptPreview();
  });
}

if (registerClientBtn) {
  registerClientBtn.addEventListener("click", registerClientInCloud);
}

if (savePdfInvoiceBtn) {
  savePdfInvoiceBtn.addEventListener("click", saveInvoiceAndExportPdf);
}

if (deleteLastInvoiceBtn) {
  deleteLastInvoiceBtn.addEventListener("click", deleteLastInvoiceFromCloud);
}

[invDateInput, invClientName, invClientAddress, invClientPhone, invClientId, invDeliveryNum, invSeller, invShippingFee].forEach(
  (el) => {
    if (el) el.addEventListener("input", renderReceiptPreview);
  }
);

if (invDateInput && !invDateInput.value) {
  const today = new Date();
  invDateInput.value = today.toISOString().split("T")[0];
}

// Bloqueo inicial antes de verificar sesión
lockAdminUi();

// Observador único de sesión de Firebase Auth
onAuthStateChanged(auth, async (user) => {
  if (user) {
    unlockAdminUi(user);
    try {
      await loadCloudConfig();
      await loadClientsFromCloud();
      await loadRecentInvoices();
      renderReceiptPreview();
    } catch (err) {
      console.error("Error cargando datos del administrador:", err);
    }
  } else {
    lockAdminUi();
    try {
      await loadCloudConfig();
    } catch (err) {
      console.error("Error cargando configuración pública:", err);
    }
  }
  const STORAGE_VENDEDORES_KEY = "instapower_vendedores_v1";
const VENDEDORES_POR_DEFECTO = ["Brandon", "InstaPower"];

function obtenerVendedores() {
  try {
    const guardados = JSON.parse(localStorage.getItem(STORAGE_VENDEDORES_KEY));
    if (Array.isArray(guardados) && guardados.length > 0) {
      return guardados;
    }
  } catch (e) {
    // Si hay error de parseo, usa los valores por defecto
  }
  return [...VENDEDORES_POR_DEFECTO];
}

function guardarVendedores(lista) {
  localStorage.setItem(STORAGE_VENDEDORES_KEY, JSON.stringify(lista));
}

function renderizarVendedores(vendedorSeleccionado = "") {
  const vendedores = obtenerVendedores();
  const selectEl = document.getElementById("vendedorSelect");
  const listaAdminEl = document.getElementById("listaVendedoresAdmin");

  if (selectEl) {
    selectEl.innerHTML = '<option value="">Selecciona un vendedor...</option>';
    vendedores.forEach((nombre) => {
      const opt = document.createElement("option");
      opt.value = nombre;
      opt.textContent = nombre;
      if (nombre === vendedorSeleccionado) {
        opt.selected = true;
      }
      selectEl.appendChild(opt);
    });
  }

  if (listaAdminEl) {
    listaAdminEl.innerHTML = "";
    vendedores.forEach((nombre, index) => {
      const li = document.createElement("li");
      li.textContent = nombre + " ";

      const btnEliminar = document.createElement("button");
      btnEliminar.type = "button";
      btnEliminar.textContent = "Eliminar";
      btnEliminar.addEventListener("click", () => {
        const actualizada = obtenerVendedores().filter((_, i) => i !== index);
        guardarVendedores(actualizada);
        renderizarVendedores(selectEl ? selectEl.value : "");
      });

      li.appendChild(btnEliminar);
      listaAdminEl.appendChild(li);
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderizarVendedores();

  const agregarBtn = document.getElementById("agregarVendedorBtn");
  const nuevoInput = document.getElementById("nuevoVendedorInput");
  const selectEl = document.getElementById("vendedorSelect");

  if (agregarBtn && nuevoInput) {
    agregarBtn.addEventListener("click", () => {
      const nombre = nuevoInput.value.trim();
      if (!nombre) return;

      const actual = obtenerVendedores();
      if (!actual.includes(nombre)) {
        actual.push(nombre);
        guardarVendedores(actual);
      }
      nuevoInput.value = "";
      renderizarVendedores(nombre);
      actualizarReciboVendedor(nombre);
    });
  }

  if (selectEl) {
    selectEl.addEventListener("change", (e) => {
      actualizarReciboVendedor(e.target.value);
    });
  }
});

function actualizarReciboVendedor(nombre) {
  // Ajusta este selector al id o celda donde muestras el vendedor en #printableReceiptArea
  const celdaRecibo = document.getElementById("reciboVendedor");
  if (celdaRecibo) {
    celdaRecibo.textContent = nombre;
  }
}
});