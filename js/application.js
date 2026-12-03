// js/application.js

let lockedStartDateStr = "";
let globalMaxDays = 0;
let globalMaxQty = 0;
let cycleRemainingDays = 0;
let cycleRemainingQty = 0;

function openApplicationForm() {
  const drug = getSelectedSpecialDrug();
  if (!drug) return;
  const user = JSON.parse(sessionStorage.getItem("currentSpecialDrugUser") || "{}");

  const drugCode = String(drug["藥品代碼"]).toUpperCase();
  const priceCode = String(drug["批價代碼"] || "").toUpperCase();

  document.getElementById("app-form-drug-name").innerText = `${drug["藥品名稱"]} (藥品碼: ${drugCode} / 批價碼: ${priceCode || "-"})`;
  document.getElementById("app-back-drug-name").innerText = drug["藥品名稱"];

  globalMaxDays = parseInt(drug["每次最大申請天數"] || 5, 10);
  globalMaxQty = parseInt(drug["每次最大申請量"] || 6, 10);

  document.getElementById("app-drug-info-card").innerHTML = `
    <div class="row text-center g-2">
      <div class="col-4 border-end"><div class="text-muted small">管制天數</div><div class="fw-bold fs-5 text-primary">${drug["管制天數"]} 天</div></div>
      <div class="col-4 border-end"><div class="text-muted small">每次最大天數</div><div class="fw-bold fs-5 text-danger">${globalMaxDays} 天</div></div>
      <div class="col-4"><div class="text-muted small">每次最大數量</div><div class="fw-bold fs-5 text-danger">${globalMaxQty} 支</div></div>
    </div>
  `;

  const form = document.getElementById("app-form");
  if (form) form.reset();

  const hiddenFields = document.getElementById("app-hidden-fields");
  if (hiddenFields) hiddenFields.classList.add("d-none-important");

  document.getElementById("app-pharmacist-id").value = user.id || "";
  document.getElementById("app-pharmacist-name").value = user.name || "";
  populateUnitSelects(user.unit);

  const today = new Date();
  const startDate = new Date();
  startDate.setDate(today.getDate() - parseInt(drug["管制天數"] || 14, 10));

  document.getElementById("app-hist-pid").value = "";
  document.getElementById("app-hist-start").value = getLocalYMD(startDate);
  document.getElementById("app-hist-end").value = getLocalYMD(today);

  let customCats = [];
  try {
    if (drug["自訂類別"]) customCats = JSON.parse(drug["自訂類別"]);
  } catch (_) {}

  if (!customCats.some(c => c.type === "INITIAL")) {
    customCats.unshift({ name: "初次申請", desc: "系統防呆預設", defDays: 3, defQty: 3, type: "INITIAL" });
  }

  let html = "";
  customCats.forEach((c, idx) => {
    html += `
      <input type="radio" class="btn-check" name="app-type" id="opt-custom-${idx}" value="${c.name}" autocomplete="off" disabled
             data-desc="${c.desc || ""}" data-def-days="${c.defDays || 3}" data-def-qty="${c.defQty || 3}" data-cat-type="${c.type}">
      <label class="btn btn-outline-primary" for="opt-custom-${idx}">${c.name}</label>
    `;
  });
  document.getElementById("app-type-group").innerHTML = html;
  document.getElementById("app-type-desc").innerHTML = '<i class="bi bi-info-circle text-muted"></i> 請先輸入病歷號並按 Enter 檢核';

  switchView("application");
  document.getElementById("app-patient-id").focus();
  renderAppHistory();
}

function renderAppHistory() {
  const tbody = document.getElementById("app-history-table");
  if (!tbody) return;

  const pidFilter = (document.getElementById("app-hist-pid")?.value || "").trim().toUpperCase();
  const startStr = (document.getElementById("app-hist-start")?.value || "").replace(/-/g, "/");
  const endStr = (document.getElementById("app-hist-end")?.value || "").replace(/-/g, "/");
  const sortBy = document.getElementById("app-hist-sort")?.value || "logTime";
  const drug = getSelectedSpecialDrug();
  const drugCode = String(State.currentSelectedDrugCode || "").toUpperCase();

  let cutoffDate = new Date(0);
  if (drug) {
    cutoffDate = new Date();
    cutoffDate.setHours(0, 0, 0, 0);
    cutoffDate.setDate(cutoffDate.getDate() - parseInt(drug["管制天數"] || 14, 10));
  }

  const sortedApps = [...State.applications].sort((a, b) => {
    if (sortBy === "actDate") {
      const dateA = new Date(formatAsDate(a["啟用日期"] || a["收單時間"]));
      const dateB = new Date(formatAsDate(b["啟用日期"] || b["收單時間"]));
      if (dateB.getTime() !== dateA.getTime()) return dateB - dateA;
    }
    const timeA = new Date(`${formatAsDate(a["收單時間"])} ${formatAsTime(a["收單時間"]) || "00:00:00"}`);
    const timeB = new Date(`${formatAsDate(b["收單時間"])} ${formatAsTime(b["收單時間"]) || "00:00:00"}`);
    return timeB - timeA;
  });

  let html = "";
  sortedApps.forEach(app => {
    if (String(app["藥品代碼"]).toUpperCase() !== drugCode) return;
    const appPid = String(app["病歷號"] || "").toUpperCase();
    if (pidFilter && !appPid.includes(pidFilter)) return;

    const actDateStr = formatAsDate(app["啟用日期"]) || formatAsDate(app["收單時間"]);
    if (startStr && actDateStr < startStr) return;
    if (endStr && actDateStr > endStr) return;

    const checkDate = new Date(actDateStr);
    checkDate.setHours(0, 0, 0, 0);
    const isWithinControl = checkDate >= cutoffDate;
    const isVoid = app["作廢"] === "Y" || app["異動"] === "作廢";
    const rowClass = isVoid ? "bg-light text-muted text-decoration-line-through opacity-75" : isWithinControl ? "table-warning" : "";
    const badgeHtml = !isVoid && isWithinControl ? '<br><span class="badge bg-danger mt-1"><i class="bi bi-shield-lock"></i> 管制期內</span>' : "";
    const appId = app["申請單號"] || app["收單時間"];

    const actionButtons = isVoid
      ? '<span class="badge bg-secondary opacity-75">已作廢</span>'
      : `<button class="btn btn-sm btn-outline-danger" onclick="openActionModal('APP', 'VOID', '${appId}')">作廢</button>`;

    html += `
      <tr class="${rowClass}">
        <td class="small">${formatAsDate(app["收單時間"])} ${formatAsTime(app["收單時間"])}</td>
        <td class="fw-bold ${isVoid ? "" : isWithinControl ? "text-danger" : "text-success"}">${actDateStr || "-"}${badgeHtml}</td>
        <td class="fw-bold ${isVoid ? "" : "text-primary"}">${appPid}</td>
        <td><span class="badge ${isVoid ? "bg-secondary" : "bg-info text-dark"}">${app["申請類別"]}</span></td>
        <td class="fw-bold">${app["申請天數"]} 天 / ${app["申請數量"]} 支</td>
        <td class="small">${app["處理單位"] || "-"} / ${app["藥師姓名"] || "-"}</td>
        <td>${actionButtons}</td>
      </tr>
    `;
  });

  tbody.innerHTML = html || '<tr><td colspan="7" class="text-center text-muted py-3">查無符合紀錄</td></tr>';
}

document.addEventListener("DOMContentLoaded", () => {
  const inputAppPid = document.getElementById("app-patient-id");
  const inputAppDays = document.getElementById("app-days");
  const inputAppQty = document.getElementById("app-qty");
  const btnSubmitApp = document.getElementById("btn-submit-app");
  if (!inputAppPid) return;

  const runPidCheck = () => {
    const pid = inputAppPid.value.trim().toUpperCase();
    inputAppPid.value = pid;
    const drugCode = String(State.currentSelectedDrugCode || "").toUpperCase();
    const drug = getSelectedSpecialDrug();
    if (!pid || !drugCode || !drug) return;

    const hiddenFields = document.getElementById("app-hidden-fields");
    if (hiddenFields) hiddenFields.classList.remove("d-none-important");

    document.getElementById("app-hist-pid").value = pid;
    document.getElementById("app-hist-start").value = "";
    document.getElementById("app-hist-end").value = "";
    renderAppHistory();

    const radios = document.querySelectorAll('input[name="app-type"]');
    radios.forEach(r => { r.disabled = true; r.checked = false; });

    inputAppDays.value = "";
    inputAppQty.value = "";
    inputAppDays.readOnly = true;
    inputAppQty.readOnly = true;
    document.getElementById("lbl-max-days").innerText = "";
    document.getElementById("lbl-max-qty").innerText = "";
    document.getElementById("app-start-date").value = "";
    document.getElementById("app-start-date").readOnly = true;
    btnSubmitApp.disabled = true;

    const controlDays = parseInt(drug["管制天數"] || 14, 10);
    const cutoffDate = new Date();
    cutoffDate.setHours(0, 0, 0, 0);
    cutoffDate.setDate(cutoffDate.getDate() - controlDays);

    let latestApp = null;
    let absoluteMaxEndDate = new Date(0);
    let hasUsedBreakInControlPeriod = false;

    State.applications.forEach(app => {
      if (String(app["病歷號"]).toUpperCase() === pid && String(app["藥品代碼"]).toUpperCase() === drugCode && app["作廢"] !== "Y" && app["異動"] !== "作廢") {
        const appDate = new Date(formatAsDate(app["申請日期"] || app["收單時間"]));
        appDate.setHours(0, 0, 0, 0);
        if (appDate >= cutoffDate) {
          const sDate = new Date(formatAsDate(app["啟用日期"] || app["申請日期"] || app["收單時間"]));
          const eDate = new Date(sDate);
          eDate.setDate(eDate.getDate() + parseInt(app["申請天數"] || 0, 10));
          if (eDate > absoluteMaxEndDate) absoluteMaxEndDate = eDate;

          const currentTime = new Date(`${formatAsDate(app["收單時間"])} ${formatAsTime(app["收單時間"]) || "00:00:00"}`);
          const latestTime = latestApp ? new Date(`${formatAsDate(latestApp["收單時間"])} ${formatAsTime(latestApp["收單時間"]) || "00:00:00"}`) : new Date(0);
          if (!latestApp || currentTime > latestTime) latestApp = app;

          const breakCatNames = Array.from(radios).filter(r => r.getAttribute("data-cat-type") === "BREAK").map(r => r.value);
          if (breakCatNames.includes(app["申請類別"]) || String(app["申請類別"]).includes("複陽")) {
            hasUsedBreakInControlPeriod = true;
          }
        }
      }
    });

    lockedStartDateStr = "";
    window.currentAbsoluteMaxEndDate = absoluteMaxEndDate;

    if (!latestApp) {
      radios.forEach(r => {
        if (r.getAttribute("data-cat-type") === "INITIAL") r.disabled = false;
      });
      document.getElementById("app-type-desc").innerHTML = '<i class="bi bi-check-circle text-success fw-bold"></i> 查無近期有效紀錄，請點選「初次類別」。';
    } else {
      const latestActDateStr = formatAsDate(latestApp["啟用日期"]) || formatAsDate(latestApp["收單時間"]);
      lockedStartDateStr = latestActDateStr.replace(/\//g, "-");

      let cycleTotalQty = 0;
      let cycleTotalDays = 0;
      State.applications.forEach(app => {
        if (String(app["病歷號"]).toUpperCase() === pid && String(app["藥品代碼"]).toUpperCase() === drugCode && app["作廢"] !== "Y" && app["異動"] !== "作廢") {
          const thisActDateStr = formatAsDate(app["啟用日期"]) || formatAsDate(app["收單時間"]);
          if (thisActDateStr === latestActDateStr) {
            cycleTotalQty += parseInt(app["申請數量"] || 0, 10);
            cycleTotalDays += parseInt(app["申請天數"] || 0, 10);
          }
        }
      });

      cycleRemainingQty = Math.max(0, globalMaxQty - cycleTotalQty);
      cycleRemainingDays = Math.max(0, globalMaxDays - cycleTotalDays);
      const isMaxedOut = cycleRemainingQty <= 0 || cycleRemainingDays <= 0;

      radios.forEach(r => {
        const catType = r.getAttribute("data-cat-type");
        if (catType === "BREAK") r.disabled = hasUsedBreakInControlPeriod;
        else if (catType === "EXTENSION") r.disabled = isMaxedOut;
        else r.disabled = true;
      });

      if (isMaxedOut && hasUsedBreakInControlPeriod) {
        document.getElementById("app-type-desc").innerHTML = '<i class="bi bi-x-circle text-danger fw-bold"></i> 本次療程已達額度且管制期內已使用過突破類別，無法再次申請！';
        if (hiddenFields) hiddenFields.classList.add("d-none-important");
      } else if (isMaxedOut) {
        document.getElementById("app-type-desc").innerHTML = '<i class="bi bi-exclamation-triangle text-danger fw-bold"></i> 展延額度已用盡，僅可選擇突破類別建立新療程。';
      } else {
        document.getElementById("app-type-desc").innerHTML = '<i class="bi bi-info-circle text-primary fw-bold"></i> 已找到近期紀錄，可選擇展延或突破類別。';
      }
    }
  };

  inputAppPid.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runPidCheck();
    }
  });

  inputAppPid.addEventListener("input", () => {
    const hiddenFields = document.getElementById("app-hidden-fields");
    if (hiddenFields) hiddenFields.classList.add("d-none-important");
    document.querySelectorAll('input[name="app-type"]').forEach(r => { r.disabled = true; r.checked = false; });
    btnSubmitApp.disabled = true;
    document.getElementById("app-type-desc").innerHTML = '<i class="bi bi-info-circle text-muted"></i> 請先輸入病歷號並按 Enter 檢核';
  });

  document.getElementById("app-type-group").addEventListener("change", (e) => {
    if (e.target.name !== "app-type") return;
    const typeEl = e.target;
    const desc = typeEl.getAttribute("data-desc");
    const catType = typeEl.getAttribute("data-cat-type");
    const cDefDays = parseInt(typeEl.getAttribute("data-def-days") || 3, 10);
    const cDefQty = parseInt(typeEl.getAttribute("data-def-qty") || 3, 10);

    document.getElementById("app-type-desc").innerHTML = `<i class="bi bi-info-circle"></i> 說明：${desc || "-"}`;
    btnSubmitApp.disabled = false;

    const needsManager = typeEl.value.includes("主管") || typeEl.value.includes("複陽") || catType === "BREAK";
    document.getElementById("manager-input-group").style.display = needsManager ? "block" : "none";
    document.getElementById("app-manager").required = needsManager;

    inputAppDays.readOnly = false;
    inputAppQty.readOnly = false;

    if (catType === "EXTENSION" && lockedStartDateStr) {
      inputAppDays.value = Math.min(cDefDays, cycleRemainingDays);
      inputAppQty.value = Math.min(cDefQty, cycleRemainingQty);
      document.getElementById("lbl-max-days").innerText = `(最多再展延 ${cycleRemainingDays})`;
      document.getElementById("lbl-max-qty").innerText = `(最多再展延 ${cycleRemainingQty})`;
      document.getElementById("app-start-date").value = lockedStartDateStr;
      document.getElementById("app-start-date").readOnly = true;
    } else {
      inputAppDays.value = cDefDays;
      inputAppQty.value = cDefQty;
      document.getElementById("lbl-max-days").innerText = `(上限 ${globalMaxDays})`;
      document.getElementById("lbl-max-qty").innerText = `(上限 ${globalMaxQty})`;
      document.getElementById("app-start-date").readOnly = false;

      const today = new Date();
      if (catType === "BREAK" && window.currentAbsoluteMaxEndDate > today) {
        document.getElementById("app-start-date").value = getLocalYMD(window.currentAbsoluteMaxEndDate);
      } else {
        document.getElementById("app-start-date").value = getLocalYMD(today);
      }
    }
  });

  document.getElementById("app-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!checkNetwork()) return;

    const drug = getSelectedSpecialDrug();
    if (!drug) return;

    const typeEl = document.querySelector('input[name="app-type"]:checked');
    if (!typeEl) { alert("請選擇申請類別！"); return; }
    const catType = typeEl.getAttribute("data-cat-type");

    const reqDays = parseInt(inputAppDays.value, 10);
    const reqQty = parseInt(inputAppQty.value, 10);

    if (catType === "EXTENSION") {
      if (reqDays > cycleRemainingDays || reqQty > cycleRemainingQty) {
        alert(`⛔ 展延申請超額！最多僅能再展延 ${cycleRemainingDays} 天 / ${cycleRemainingQty} 支`);
        return;
      }
    } else if (reqDays > globalMaxDays || reqQty > globalMaxQty) {
      alert(`⛔ 申請天數或數量不可超過上限（${globalMaxDays} 天 / ${globalMaxQty} 支）！`);
      return;
    }

    const unitEl = document.querySelector('input[name="app-unit-radio"]:checked');
    if (!unitEl) { alert("請選擇處理單位！"); return; }
    await updateCurrentUserUnit(unitEl.value);

    const startDateRaw = document.getElementById("app-start-date").value;
    const startDateStr = startDateRaw ? startDateRaw.replace(/-/g, "/") : formatAsDate(new Date());

    if (catType === "BREAK" && new Date(startDateStr) < window.currentAbsoluteMaxEndDate) {
      alert(`⛔ 啟用日期不可早於前次療程結束日（${formatAsDate(window.currentAbsoluteMaxEndDate)}）！`);
      return;
    }

    btnSubmitApp.disabled = true;
    btnSubmitApp.innerText = "傳送中...";

    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const hh = String(now.getHours()).padStart(2, "0");
    const min = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    const generatedAppId = `APP-${yyyy}${mm}${dd}-${hh}${min}${ss}`;

    const dataObj = {
      "申請單號": generatedAppId,
      "病歷號": inputAppPid.value.trim().toUpperCase(),
      "藥品代碼": String(drug["藥品代碼"]).toUpperCase(),
      "批價代碼": String(drug["批價代碼"] || "").toUpperCase(),
      "申請類別": typeEl.value,
      "啟用日期": startDateStr,
      "申請天數": reqDays,
      "申請數量": reqQty,
      "處理單位": unitEl.value,
      "申請日期": formatAsDate(now),
      "收單時間": `${formatAsDate(now)} ${formatAsTime(now)}`,
      "主管核准人": document.getElementById("app-manager").value,
      "申請備註": document.getElementById("app-note").value.trim(),
      "藥師員工編號": document.getElementById("app-pharmacist-id").value.trim().toUpperCase(),
      "藥師姓名": document.getElementById("app-pharmacist-name").value.trim()
    };

    const res = await postData("submitApplication", dataObj);
    if (res.status === "success") {
      alert("✅ 特控藥品申請單已成功送出！");
      State.applications.unshift(dataObj);
      renderAppHistory();
      document.getElementById("app-form").reset();
      document.getElementById("app-hidden-fields").classList.add("d-none-important");
      btnSubmitApp.innerText = "確認送出申請";
    } else {
      alert(`錯誤：${res.message}`);
      btnSubmitApp.disabled = false;
      btnSubmitApp.innerText = "確認送出申請";
    }
  });
});
