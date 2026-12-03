// js/main.js

document.addEventListener("DOMContentLoaded", async () => {
  const filterDays = typeof DEFAULT_FILTER_DAYS !== "undefined" && DEFAULT_FILTER_DAYS > 0 ? DEFAULT_FILTER_DAYS : 90;
  const overviewTitleEl = document.getElementById("overview-history-days");
  if (overviewTitleEl) overviewTitleEl.innerText = `(預設顯示近 ${filterDays} 天，可往前調整查詢)`;

  const today = new Date();
  const todayStr = getLocalYMD(today);
  const priorDate = new Date();
  priorDate.setDate(today.getDate() - filterDays);
  const priorStr = getLocalYMD(priorDate);

  ["overview-date-start", "single-drug-date-start", "export-date-start"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = priorStr;
  });

  ["overview-date-end", "single-drug-date-end", "export-date-end"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = todayStr;
  });

  const userStr = sessionStorage.getItem("currentSpecialDrugUser");
  if (userStr) {
    await initApp(JSON.parse(userStr));
  } else {
    await initLogin();
  }
});

async function initLogin() {
  document.getElementById("login-container").classList.remove("d-none-important");
  document.getElementById("app-container").classList.add("d-none-important");

  const initLoginData = await fetchData("getLoginInit");
  State.unitData = (initLoginData && initLoginData.units) || [];
  State.managersData = (initLoginData && initLoginData.managers) || [];

  document.getElementById("loading-msg").classList.add("d-none-important");
  const loginForm = document.getElementById("login-form");
  loginForm.classList.remove("d-none-important");

  const loginUnitSelect = document.getElementById("login-unit-select");
  if (loginUnitSelect) {
    let unitOpts = "";
    State.unitData.forEach((u, idx) => {
      if (u["單位名稱"]) {
        unitOpts += `<option value="${u["單位名稱"]}" ${idx === 0 ? "selected" : ""}>${u["單位名稱"]}</option>`;
      }
    });
    if (!unitOpts) {
      unitOpts = `<option value="急診藥局" selected>急診藥局</option><option value="住院藥局">住院藥局</option><option value="門診藥局">門診藥局</option>`;
    }
    loginUnitSelect.innerHTML = unitOpts;
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!checkNetwork()) return;

    const btn = loginForm.querySelector('button[type="submit"]');
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = "驗證中...";

    const userId = document.getElementById("employee-input").value.trim().toUpperCase();
    const password = document.getElementById("password-input").value.trim();
    const loginUnit = document.getElementById("login-unit-select").value;

    const res = await postData("login", { userId, password, unitName: loginUnit });
    if (res.status === "success" && res.data) {
      sessionStorage.setItem("currentSpecialDrugUser", JSON.stringify(res.data));
      window.location.reload();
    } else {
      alert(res.message || "登入失敗，請確認員工編號、密碼與在職狀態！");
      btn.disabled = false;
      btn.innerText = originalText;
    }
  });
}

function logout() {
  sessionStorage.removeItem("currentSpecialDrugUser");
  window.location.reload();
}

async function initApp(user) {
  document.getElementById("login-container").classList.add("d-none-important");
  document.getElementById("app-container").classList.remove("d-none-important");
  renderUserHeader(user);

  document.getElementById("overview-content").innerHTML = '<div class="alert alert-info">正在從 D1 載入特控藥品資料...</div>';

  const initData = await fetchData("getInitData");
  if (!initData) {
    document.getElementById("overview-content").innerHTML = '<div class="alert alert-danger">資料載入失敗，請檢查網路連線或重新整理。</div>';
    return;
  }

  State.unitData = initData.units || [];
  State.managersData = initData.managers || [];
  State.allSpecialDrugs = initData.allSpecialDrugs || [];
  State.activeSpecialDrugs = initData.activeSpecialDrugs || [];
  State.applications = initData.applications || [];
  State.dispenseLogs = initData.dispenseLogs || [];

  rebuildSpecialDrugMenus();
  populateUnitSelects(user.unit);
  populateManagerSelect();

  if (typeof renderOverview === "function") renderOverview();
  if (typeof renderSpecialDrugManageTable === "function") renderSpecialDrugManageTable();
  if (typeof populateExportDrugSelect === "function") populateExportDrugSelect();
}

function renderUserHeader(user) {
  const userInfoEl = document.getElementById("user-info");
  if (userInfoEl) {
    userInfoEl.innerHTML = `${user.name} (${user.id}) <span class="badge bg-info text-dark ms-1">${user.unit || "未設單位"}</span>`;
  }
}

function rebuildSpecialDrugMenus() {
  const menuContainer = document.getElementById("dynamic-drug-menu");
  const overviewFilter = document.getElementById("overview-drug-filter");

  if (overviewFilter) {
    const prev = overviewFilter.value || "ALL";
    overviewFilter.innerHTML = '<option value="ALL">全部特控藥品</option>';
    State.activeSpecialDrugs.forEach(drug => {
      const code = String(drug["藥品代碼"]).toUpperCase();
      const priceCode = String(drug["批價代碼"] || "").toUpperCase();
      const name = drug["藥品名稱"];
      overviewFilter.innerHTML += `<option value="${code}">${name} (${priceCode || code})</option>`;
    });
    if ([...overviewFilter.options].some(o => o.value === prev)) {
      overviewFilter.value = prev;
    }
  }

  if (!menuContainer) return;
  if (State.activeSpecialDrugs.length > 0) {
    menuContainer.innerHTML = '<div class="px-3 pt-3 pb-1 text-secondary small fw-bold">特控藥品專區</div>';
    State.activeSpecialDrugs.forEach(drug => {
      const code = String(drug["藥品代碼"]).toUpperCase();
      const priceCode = String(drug["批價代碼"] || "").toUpperCase();
      const name = drug["藥品名稱"];
      menuContainer.innerHTML += `
        <li class="nav-item">
          <a href="javascript:void(0)" class="nav-link drug-menu-item" id="menu-${code}" onclick="openDrugDashboard('${code}', this)">
            <i class="bi bi-capsule me-1"></i> ${name} <span class="small text-info">(${priceCode || code})</span>
          </a>
        </li>
      `;
    });
  } else {
    menuContainer.innerHTML = '<div class="px-3 pt-3 pb-1 text-secondary small">尚無啟用中的特控藥品</div>';
  }
}

function populateUnitSelects(selectedUnit = "") {
  const user = JSON.parse(sessionStorage.getItem("currentSpecialDrugUser") || "{}");
  const currentUnit = selectedUnit || user.unit || (State.unitData[0] && State.unitData[0]["單位名稱"]) || "";

  const buildUnitRadios = (groupId, radioName) => {
    const grp = document.getElementById(groupId);
    if (!grp) return;
    let html = "";
    State.unitData.forEach((u, idx) => {
      const uName = u["單位名稱"];
      if (!uName) return;
      const checked = uName === currentUnit ? "checked" : "";
      html += `
        <input type="radio" class="btn-check" name="${radioName}" id="${radioName}-${idx}" value="${uName}" autocomplete="off" ${checked} onchange="updateCurrentUserUnit(this.value)">
        <label class="btn btn-outline-primary btn-sm" for="${radioName}-${idx}">${uName}</label>
      `;
    });
    grp.innerHTML = html;
  };

  buildUnitRadios("app-unit-group", "app-unit-radio");
  buildUnitRadios("disp-unit-group", "disp-unit-radio");
}

window.updateCurrentUserUnit = async function(newUnit) {
  if (!newUnit) return;
  const userStr = sessionStorage.getItem("currentSpecialDrugUser");
  if (!userStr) return;
  const user = JSON.parse(userStr);
  if (user.unit === newUnit) return;
  user.unit = newUnit;
  sessionStorage.setItem("currentSpecialDrugUser", JSON.stringify(user));
  renderUserHeader(user);

  document.querySelectorAll(`input[name="app-unit-radio"][value="${newUnit}"]`).forEach(r => { r.checked = true; });
  document.querySelectorAll(`input[name="disp-unit-radio"][value="${newUnit}"]`).forEach(r => { r.checked = true; });

  await postData("login", {
    userId: user.id,
    password: "",
    unitName: newUnit
  }).catch(() => {});
};

function populateManagerSelect() {
  const managerSelect = document.getElementById("app-manager");
  if (!managerSelect) return;
  let mgrHtml = '<option value="">-- 請選擇單位主管 --</option>';
  (State.managersData || []).forEach(mgr => {
    if (mgr["姓名"]) {
      mgrHtml += `<option value="${mgr["姓名"]}">${mgr["姓名"]} (${mgr["員工編號"]})</option>`;
    }
  });
  managerSelect.innerHTML = mgrHtml;
}

function switchView(viewId, element = null) {
  document.querySelectorAll(".view-section").forEach(el => el.classList.add("d-none-important"));
  const viewEl = document.getElementById(`view-${viewId}`);
  if (viewEl) viewEl.classList.remove("d-none-important");

  if (element) {
    document.querySelectorAll(".sidebar .nav-link").forEach(el => el.classList.remove("active"));
    element.classList.add("active");
  }

  if (viewId === "export" && typeof populateExportDrugSelect === "function") {
    populateExportDrugSelect();
  }

  const sidebar = document.getElementById("sidebar-menu-wrapper");
  if (sidebar && window.innerWidth < 992) {
    const bsCollapse = bootstrap.Collapse.getInstance(sidebar);
    if (bsCollapse) bsCollapse.hide();
  }
}

window.showAppDetails = function(appId) {
  const app = State.applications.find(a => a["申請單號"] === appId || a["收單時間"] === appId);
  const contentDiv = document.getElementById("appDetailContent");

  if (!app) {
    contentDiv.innerHTML = '<div class="alert alert-warning"><i class="bi bi-exclamation-triangle"></i> 找不到對應的申請單紀錄，可能已被作廢。</div>';
  } else {
    contentDiv.innerHTML = `
      <table class="table table-bordered table-sm mb-0 align-middle">
        <tbody>
          <tr><th class="bg-light text-end" width="32%">申請單號</th><td class="text-secondary font-monospace small">${app["申請單號"] || "-"}</td></tr>
          <tr><th class="bg-light text-end">病歷號</th><td class="fw-bold text-primary fs-6">${app["病歷號"]}</td></tr>
          <tr><th class="bg-light text-end">特控藥品代碼</th><td class="fw-bold">${app["藥品代碼"]}</td></tr>
          <tr><th class="bg-light text-end">批價代碼</th><td class="fw-bold text-success">${app["批價代碼"] || "-"}</td></tr>
          <tr><th class="bg-light text-end">申請類別</th><td><span class="badge bg-info text-dark">${app["申請類別"]}</span></td></tr>
          <tr><th class="bg-light text-end">申請數量</th><td><span class="text-muted">${app["申請天數"]} 天</span> / <span class="fw-bold text-danger fs-6">${app["申請數量"]} 支</span></td></tr>
          <tr><th class="bg-light text-end">啟用日期</th><td class="fw-bold text-success">${formatAsDate(app["啟用日期"]) || "-"}</td></tr>
          <tr><th class="bg-light text-end">建單時間</th><td class="small text-muted">${formatAsDate(app["收單時間"])} ${formatAsTime(app["收單時間"])}</td></tr>
          <tr><th class="bg-light text-end">藥師 / 單位</th><td>${app["藥師姓名"]} <span class="text-muted small">(${app["處理單位"]})</span></td></tr>
          <tr><th class="bg-light text-end">單位主管簽核</th><td>${app["主管核准人"] ? `<span class="badge bg-warning text-dark"><i class="bi bi-pen"></i> ${app["主管核准人"]}</span>` : '<span class="text-muted small">無</span>'}</td></tr>
          <tr><th class="bg-light text-end">備註說明</th><td>${app["申請備註"] || '<span class="text-muted small">-</span>'}</td></tr>
        </tbody>
      </table>
    `;
  }
  bootstrap.Modal.getOrCreateInstance(document.getElementById("appDetailModal")).show();
};

window.openActionModal = function(recordType, action, recordId) {
  const userStr = sessionStorage.getItem("currentSpecialDrugUser");
  if (!userStr) return alert("請先登入！");
  const user = JSON.parse(userStr);

  const modal = new bootstrap.Modal(document.getElementById("recordActionModal"));
  document.getElementById("record-action-form").reset();

  const pkField = recordType === "APP" ? "申請單號" : "調劑流水號";
  const targetArr = recordType === "APP" ? State.applications : State.dispenseLogs;
  const record = targetArr.find(r => r[pkField] === recordId || r["申請單號"] === recordId);

  if (!record) return alert("找不到該筆資料！");

  document.getElementById("action-type").value = action;
  document.getElementById("action-record-type").value = recordType;
  document.getElementById("action-record-id").value = record[pkField] || recordId;
  document.getElementById("action-emp-id").value = user.id;
  document.getElementById("action-emp-name").value = user.name;

  const unitSelect = document.getElementById("action-unit");
  unitSelect.innerHTML = '<option value="" disabled>-- 請選擇單位 --</option>';
  State.unitData.forEach(u => {
    if (u["單位名稱"]) {
      unitSelect.innerHTML += `<option value="${u["單位名稱"]}">${u["單位名稱"]}</option>`;
    }
  });

  const currentUnitEl = document.querySelector(`input[name="${recordType === "APP" ? "app" : "disp"}-unit-radio"]:checked`);
  unitSelect.value = currentUnitEl ? currentUnitEl.value : (user.unit || "");

  document.getElementById("action-modal-header").className = "modal-header text-white bg-danger";
  document.getElementById("action-modal-title").innerHTML = `<i class="bi bi-trash"></i> 作廢資料 [${record[pkField] || recordId}]`;
  document.getElementById("btn-submit-action").className = "btn btn-danger w-100 fw-bold shadow-sm";
  document.getElementById("btn-submit-action").innerText = "確認作廢此筆紀錄";
  document.getElementById("action-dynamic-fields").innerHTML = `<div class="col-12"><div class="alert alert-warning fw-bold mb-0">⚠️ 警告：作廢後，此筆紀錄將不再列入任何額度統計與計算，無法還原。</div></div>`;

  modal.show();
};

document.addEventListener("DOMContentLoaded", () => {
  const actionForm = document.getElementById("record-action-form");
  if (!actionForm) return;

  actionForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!checkNetwork()) return;

    const recordType = document.getElementById("action-record-type").value;
    const recordId = document.getElementById("action-record-id").value;
    const btn = document.getElementById("btn-submit-action");
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> 處理中...';

    const now = new Date();
    const updatePayload = {
      "異動": "作廢",
      "作廢": "Y",
      "異動單位": document.getElementById("action-unit").value,
      "異動藥師員工編號": document.getElementById("action-emp-id").value,
      "異動藥師姓名": document.getElementById("action-emp-name").value,
      "異動時間": `${formatAsDate(now)} ${formatAsTime(now)}`,
      "異動備註": document.getElementById("action-note").value.trim()
    };

    const keyColumn = recordType === "APP" ? "申請單號" : "調劑流水號";
    const apiPayload = {
      table: recordType === "APP" ? "SpecialDrugApplications" : "SpecialDrugDispenseLogs",
      keyColumn,
      keyValue: recordId,
      updateData: updatePayload
    };

    const res = await postData("updateRecord", apiPayload);
    if (res.status === "success") {
      const targetArray = recordType === "APP" ? State.applications : State.dispenseLogs;
      const record = targetArray.find(r => r[keyColumn] === recordId);
      if (record) Object.assign(record, updatePayload);

      if (typeof renderAppHistory === "function") renderAppHistory();
      if (typeof renderDispenseHistory === "function") renderDispenseHistory();
      if (typeof refreshSingleDrugDashboard === "function") refreshSingleDrugDashboard();
      if (typeof renderOverview === "function") renderOverview();

      bootstrap.Modal.getInstance(document.getElementById("recordActionModal")).hide();
      alert("✅ 資料已成功作廢！");
    } else {
      alert(`❌ 作廢失敗：${res.message}`);
    }

    btn.disabled = false;
    btn.innerText = originalText;
  });
});
