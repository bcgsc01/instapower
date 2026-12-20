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
