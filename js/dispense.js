// js/dispense.js

let isProcessingDispense = false;

window.openDispenseForm = function() {
  const drug = getSelectedSpecialDrug();
  if (!drug) return;
  const user = JSON.parse(sessionStorage.getItem("currentSpecialDrugUser") || "{}");

  const drugCode = String(drug["藥品代碼"]).toUpperCase();
  const priceCode = String(drug["批價代碼"] || "").toUpperCase();

  document.getElementById("disp-form-drug-name").innerText = `${drug["藥品名稱"]} (藥品碼: ${drugCode} / 批價碼: ${priceCode || "-"})`;
  document.getElementById("disp-back-drug-name").innerText = drug["藥品名稱"];
  document.getElementById("disp-pharmacist-id").value = user.id || "";
  document.getElementById("disp-pharmacist-name").value = user.name || "";
  populateUnitSelects(user.unit);

  const today = new Date();
  const startDate = new Date();
  startDate.setDate(today.getDate() - parseInt(drug["管制天數"] || 14, 10));

  document.getElementById("disp-hist-pid").value = "";
  document.getElementById("disp-hist-start").value = getLocalYMD(startDate);
  document.getElementById("disp-hist-end").value = getLocalYMD(today);

  document.getElementById("disp-check-result").classList.add("d-none-important");
  document.getElementById("barcode-input").value = "";
  document.getElementById("disp-note-input").value = "";

  const dispRadio = document.getElementById("disp-type-disp");
  if (dispRadio) {
    dispRadio.checked = true;
    dispRadio.dispatchEvent(new Event("change"));
  }

  switchView("dispense");
  renderDispenseHistory();
  document.getElementById("barcode-input").focus();
};

window.renderDispenseHistory = function() {
  const tbody = document.getElementById("disp-history-table");
  if (!tbody) return;

  const pidFilter = (document.getElementById("disp-hist-pid")?.value || "").trim().toUpperCase();
  const startStr = (document.getElementById("disp-hist-start")?.value || "").replace(/-/g, "/");
  const endStr = (document.getElementById("disp-hist-end")?.value || "").replace(/-/g, "/");
  const drugCode = String(State.currentSelectedDrugCode || "").toUpperCase();

  const sortedLogs = [...State.dispenseLogs].sort((a, b) => {
    const timeA = new Date(`${formatAsDate(a["調劑時間"])} ${formatAsTime(a["調劑時間"]) || "00:00:00"}`);
    const timeB = new Date(`${formatAsDate(b["調劑時間"])} ${formatAsTime(b["調劑時間"]) || "00:00:00"}`);
    return timeB - timeA;
  });

  let html = "";
  sortedLogs.forEach(log => {
    if (String(log["藥品代碼"]).toUpperCase() !== drugCode) return;
    const logPid = String(log["病歷號"] || "").toUpperCase();
    if (pidFilter && !logPid.includes(pidFilter)) return;

    const logDateStr = formatAsDate(log["調劑時間"]);
    if (startStr && logDateStr < startStr) return;
    if (endStr && logDateStr > endStr) return;

    const isVoid = log["作廢"] === "Y" || log["異動"] === "作廢";
    const logTypeStr = log["調劑類別"] || log["選擇調劑或退藥"] || "調劑";
    const isDispense = String(logTypeStr).includes("調劑");
    const displayBadgeStr = isDispense ? "調劑" : "退藥";

    let displayQty = log["數量"];
    if (displayQty === undefined || displayQty === "") {
      const dQty = parseInt(log["調劑數量"] || 0, 10);
      const rQty = parseInt(log["退藥數量"] || 0, 10);
      displayQty = isDispense ? -dQty : rQty;
    }

    const basisId = log["申請單號"];
    const basisHtml = basisId
      ? `<button class="btn btn-sm ${isVoid ? "btn-outline-secondary" : "btn-outline-primary"} py-0 px-2 fw-bold" onclick="showAppDetails('${basisId}')">${basisId.substring(0, 12)}</button>`
      : '<span class="small text-muted">-</span>';

    let noHtml = log["領藥號"] || "-";
    if (!isDispense && log["退藥號"]) {
      noHtml = `${log["領藥號"] || "-"}<br><span class="text-danger small">退: ${log["退藥號"]}</span>`;
    }

    const logId = log["調劑流水號"];
    const actionButtons = isVoid
      ? '<span class="badge bg-secondary opacity-75">已作廢</span>'
      : `<button class="btn btn-sm btn-outline-danger" onclick="openActionModal('DIS', 'VOID', '${logId}')">作廢</button>`;

    const rowClass = isVoid ? "bg-light text-muted text-decoration-line-through opacity-75" : "";
    html += `
      <tr class="${rowClass}">
        <td class="small">${logDateStr} ${formatAsTime(log["調劑時間"])}</td>
        <td class="fw-bold ${isVoid ? "" : "text-primary"}">${logPid}</td>
        <td><span class="badge ${isVoid ? "bg-secondary" : isDispense ? "bg-success" : "bg-danger"}">${displayBadgeStr}</span></td>
        <td class="fw-bold ${isVoid ? "" : isDispense ? "text-success" : "text-danger"}">${displayQty > 0 ? "+" : ""}${displayQty}</td>
        <td class="small text-muted">${noHtml}</td>
        <td>${basisHtml}</td>
        <td class="small">${log["處理單位"] || "-"} / ${log["藥師姓名"] || "-"}</td>
        <td>${actionButtons}</td>
      </tr>
    `;
  });

  tbody.innerHTML = html || '<tr><td colspan="8" class="text-center text-muted py-3">區間內查無符合紀錄</td></tr>';
};

document.addEventListener("DOMContentLoaded", () => {
  const barcodeInput = document.getElementById("barcode-input");
  if (barcodeInput) {
    barcodeInput.addEventListener("keypress", async (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (isProcessingDispense) return;

      const str = barcodeInput.value.trim().toUpperCase();
      if (!str) return;

      const drug = getSelectedSpecialDrug();
      const expectedPriceCode = String((drug && drug["批價代碼"]) || "").trim().toUpperCase();

      if (!expectedPriceCode) {
        showDispenseResult("error", "⛔ 此特控藥品尚未設定「批價代碼」，無法進行條碼檢核寫入！");
        barcodeInput.value = "";
        return;
      }

      const parts = str.split(";");
      if (parts.length < 4) {
        showDispenseResult("error", "⛔ 條碼格式錯誤！請刷入完整條碼。");
        barcodeInput.value = "";
        return;
      }

      const pid = parts[0].trim();
      const scannedPriceCode = parts[1].trim();
      const no = parts[2].trim();
      const qty = parseInt(parts[3].trim(), 10) || 1;

      // 嚴格比對批價代碼，對不到即阻擋不可寫入
      if (scannedPriceCode !== expectedPriceCode) {
        showDispenseResult("error", `⛔ 批價代碼不符！條碼批價代碼為【${scannedPriceCode}】，目前特控藥品批價代碼為【${expectedPriceCode}】，不可寫入！`);
        barcodeInput.value = "";
        return;
      }

      const typeEl = document.querySelector('input[name="disp-type"]:checked');
      const type = typeEl ? typeEl.value : "調劑";
      const note = document.getElementById("disp-note-input")?.value.trim() || "";

      let retNo = "";
      if (type === "退藥") {
        retNo = prompt("🔄 您選擇了【退藥作業】\n請輸入「退藥號」：");
        if (!retNo) {
          barcodeInput.value = "";
          return;
        }
      }

      isProcessingDispense = true;
      barcodeInput.disabled = true;

      await executeDispenseFlow(pid, qty, type, no, retNo.trim(), note, "條碼", str);

      isProcessingDispense = false;
      barcodeInput.disabled = false;
      barcodeInput.value = "";
      if (document.getElementById("disp-note-input")) document.getElementById("disp-note-input").value = "";
      barcodeInput.focus();
    });
  }

  document.querySelectorAll('input[name="disp-type"]').forEach(radio => {
    radio.addEventListener("change", (e) => {
      const isReturn = e.target.value === "退藥";
      const scanCard = document.getElementById("disp-scan-card");
      const scanBody = document.getElementById("disp-scan-body");
      const scanTitle = document.getElementById("disp-scan-title");
      const barcodeInp = document.getElementById("barcode-input");
      const noteInp = document.getElementById("disp-note-input");

      if (isReturn) {
        scanCard?.classList.replace("border-success", "border-danger");
        scanBody?.classList.replace("bg-success", "bg-danger");
        if (scanTitle) {
          scanTitle.classList.replace("text-success", "text-danger");
          scanTitle.innerHTML = '<i class="bi bi-upc-scan"></i> 條碼掃描區 (🔴 退藥模式 - 批價碼嚴格檢核)';
        }
        barcodeInp?.classList.replace("border-success", "border-danger");
        noteInp?.classList.add("border-danger");
        noteInp?.classList.remove("border-success");
      } else {
        scanCard?.classList.replace("border-danger", "border-success");
        scanBody?.classList.replace("bg-danger", "bg-success");
        if (scanTitle) {
          scanTitle.classList.replace("text-danger", "text-success");
          scanTitle.innerHTML = '<i class="bi bi-upc-scan"></i> 條碼掃描區 (🟢 調劑模式 - 批價碼嚴格檢核)';
        }
        barcodeInp?.classList.replace("border-danger", "border-success");
        noteInp?.classList.add("border-success");
        noteInp?.classList.remove("border-danger");
      }
    });
  });

  const manualForm = document.getElementById("manual-dispense-form");
  if (manualForm) {
    manualForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (isProcessingDispense) return;

      const typeEl = document.querySelector('input[name="disp-type"]:checked');
      const type = typeEl ? typeEl.value : "調劑";
      const pid = document.getElementById("manual-pid").value.trim().toUpperCase();
      const qty = parseInt(document.getElementById("manual-qty").value, 10);
      const no = document.getElementById("manual-no").value.trim();
      const retNo = document.getElementById("manual-ret-no")?.value.trim() || "";
      const note = document.getElementById("manual-note").value.trim();

      isProcessingDispense = true;
      const submitBtn = manualForm.querySelector('button[type="submit"]');
      const originalBtnText = submitBtn.innerText;
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>檢核中...';

      const ok = await executeDispenseFlow(pid, qty, type, no || "手動無單號", retNo, note, "手動", "");

      isProcessingDispense = false;
      submitBtn.disabled = false;
      submitBtn.innerText = originalBtnText;

      if (ok) {
        bootstrap.Modal.getInstance(document.getElementById("manualDispenseModalElement")).hide();
        manualForm.reset();
      }
    });
  }
});

window.manualDispenseModal = function() {
  if (isProcessingDispense) return;
  const typeEl = document.querySelector('input[name="disp-type"]:checked');
  const type = typeEl ? typeEl.value : "調劑";
  const retGroup = document.getElementById("manual-ret-no-group");
  const retInput = document.getElementById("manual-ret-no");
  if (retGroup && retInput) {
    retGroup.style.display = type === "退藥" ? "block" : "none";
    retInput.required = type === "退藥";
  }
  document.getElementById("manual-dispense-form")?.reset();
  bootstrap.Modal.getOrCreateInstance(document.getElementById("manualDispenseModalElement")).show();
};

function showDispenseResult(status, htmlMsg) {
  const resDiv = document.getElementById("disp-check-result");
  resDiv.classList.remove("d-none-important");
  resDiv.className = status === "success"
    ? "alert alert-success fs-6 fw-bold shadow-sm mb-3"
    : "alert alert-danger fs-6 fw-bold shadow-sm mb-3";
  resDiv.innerHTML = `<i class="bi ${status === "success" ? "bi-check-circle-fill" : "bi-x-circle-fill"}"></i> ${htmlMsg}`;
}

async function executeDispenseFlow(pid, qty, type, no, retNo, note, inputMethod, rawBarcode = "") {
  if (!checkNetwork()) return false;
  const drug = getSelectedSpecialDrug();
  if (!drug) return false;

  const checkResult = performDispenseCalculation(pid, qty, type, no);
  if (!checkResult.success) {
    showDispenseResult("error", checkResult.msg);
    return false;
  }

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");

  const user = JSON.parse(sessionStorage.getItem("currentSpecialDrugUser") || "{}");
  const pharmacistId = document.getElementById("disp-pharmacist-id")?.value.trim().toUpperCase() || user.id || "";
  const pharmacistName = document.getElementById("disp-pharmacist-name")?.value.trim() || user.name || "";
  const unitEl = document.querySelector('input[name="disp-unit-radio"]:checked');
  const selectedUnit = unitEl ? unitEl.value : (user.unit || "");
  if (unitEl) await updateCurrentUserUnit(unitEl.value);

  const drugCode = String(drug["藥品代碼"]).toUpperCase();
  const priceCode = String(drug["批價代碼"] || "").toUpperCase();

  const basisIdsUsed = [];
  let splitIndex = 1;
  const createdRows = [];

  for (const plan of checkResult.deductionPlan) {
    const generatedDispId = `DIS-${yyyy}${mm}${dd}-${hh}${min}${ss}-${splitIndex++}`;
    const splitQty = plan.deductQty;
    const splitSignedQty = type === "調劑" ? -Math.abs(splitQty) : Math.abs(splitQty);
    basisIdsUsed.push(String(plan.basisId).substring(0, 12));

    const dataObj = {
      "調劑流水號": generatedDispId,
      "申請單號": plan.basisId,
      "數量": splitSignedQty,
      "病歷號": pid,
      "藥品代碼": drugCode,
      "批價代碼": priceCode,
      "調劑類別": type,
      "選擇調劑或退藥": type === "調劑" ? "調劑發藥" : "退藥作業",
      "調劑數量": type === "調劑" ? Math.abs(splitQty) : 0,
      "退藥數量": type === "退藥" ? Math.abs(splitQty) : 0,
      "手動或條碼": inputMethod,
      "領藥號": no,
      "退藥號": retNo,
      "處理單位": selectedUnit,
      "調劑日期": formatAsDate(now),
      "調劑時間": `${formatAsDate(now)} ${formatAsTime(now)}`,
      "調劑退藥理由": note,
      "藥師員工編號": pharmacistId,
      "藥師姓名": pharmacistName,
      "掃描條碼": rawBarcode
    };

    const res = await postData("submitDispense", dataObj);
    if (res.status !== "success") {
      State.dispenseLogs = State.dispenseLogs.filter(item => !createdRows.includes(item));
      renderDispenseHistory();
      showDispenseResult("error", `寫入 D1 失敗：${res.message}`);
      return false;
    }
    createdRows.push(dataObj);
    State.dispenseLogs.unshift(dataObj);
  }

  document.getElementById("disp-hist-pid").value = pid;
  document.getElementById("disp-hist-start").value = "";
  document.getElementById("disp-hist-end").value = "";
  renderDispenseHistory();

  const uniqueBasisIds = [...new Set(basisIdsUsed)].join(", ");
  if (type === "調劑") {
    const newRem = checkResult.totalAvailableRemaining - Math.abs(qty);
    showDispenseResult("success", `檢核通過！依據單號 [${uniqueBasisIds}] 扣除 ${qty} 支，剩餘可用 ${newRem} 支`);
  } else {
    showDispenseResult("success", `退藥檢核通過！已將 ${qty} 支補回原申請單 [${uniqueBasisIds}]`);
  }
  return true;
}

function performDispenseCalculation(pid, qty, type, originalNo) {
  const drugCode = String(State.currentSelectedDrugCode || "").toUpperCase();
  const drug = getSelectedSpecialDrug();

  const allPatientApps = State.applications.filter(app =>
    String(app["病歷號"]).toUpperCase() === pid &&
    String(app["藥品代碼"]).toUpperCase() === drugCode &&
    app["作廢"] !== "Y" &&
    app["異動"] !== "作廢"
  );

  if (type === "退藥") {
    allPatientApps.sort((a, b) => {
      const dateA = new Date(formatAsDate(a["啟用日期"] || a["收單時間"]));
      const dateB = new Date(formatAsDate(b["啟用日期"] || b["收單時間"]));
      if (dateB.getTime() !== dateA.getTime()) return dateB - dateA;
      const timeA = new Date(`${formatAsDate(a["收單時間"])} ${formatAsTime(a["收單時間"]) || "00:00:00"}`);
      const timeB = new Date(`${formatAsDate(b["收單時間"])} ${formatAsTime(b["收單時間"]) || "00:00:00"}`);
      return timeB - timeA;
    });

    const appDispensed = [];
    let totalDispensed = 0;

    allPatientApps.forEach(app => {
      const basisId = app["申請單號"] || app["收單時間"];
      let netDispensed = 0;
      State.dispenseLogs.forEach(log => {
        if (String(log["病歷號"]).toUpperCase() === pid && String(log["藥品代碼"]).toUpperCase() === drugCode && log["作廢"] !== "Y" && log["異動"] !== "作廢" && log["申請單號"] === basisId) {
          netDispensed += parseInt(log["調劑數量"] || 0, 10);
          netDispensed -= parseInt(log["退藥數量"] || 0, 10);
        }
      });
      if (netDispensed > 0) {
        totalDispensed += netDispensed;
        appDispensed.push({ basisId, maxReturnable: netDispensed });
      }
    });

    if (qty > totalDispensed) {
      return { success: false, msg: `退藥失敗！欲退數量 (${qty}) 大於目前可退總發出量 (${totalDispensed})。` };
    }

    if (originalNo && originalNo !== "手動無單號") {
      const involvedBasisIds = new Set();
      State.dispenseLogs.forEach(log => {
        if (String(log["病歷號"]).toUpperCase() === pid && String(log["藥品代碼"]).toUpperCase() === drugCode && log["作廢"] !== "Y" && log["異動"] !== "作廢" && log["領藥號"] === originalNo) {
          involvedBasisIds.add(log["申請單號"]);
        }
      });
      appDispensed.sort((a, b) => (involvedBasisIds.has(b.basisId) ? 1 : 0) - (involvedBasisIds.has(a.basisId) ? 1 : 0));
    }

    let remainingQtyToReturn = qty;
    const returnPlan = [];
    for (const ad of appDispensed) {
      if (remainingQtyToReturn <= 0) break;
      const returnAmt = Math.min(ad.maxReturnable, remainingQtyToReturn);
      returnPlan.push({ basisId: ad.basisId, deductQty: returnAmt });
      remainingQtyToReturn -= returnAmt;
    }
    return { success: true, deductionPlan: returnPlan, totalAvailableRemaining: totalDispensed };
  }

  const controlDays = parseInt((drug && drug["管制天數"]) || 14, 10);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const validApps = allPatientApps.filter(app => {
    const actDateStr = formatAsDate(app["啟用日期"]) || formatAsDate(app["收單時間"]);
    const actDate = new Date(actDateStr);
    actDate.setHours(0, 0, 0, 0);
    const expireDate = new Date(actDate);
    expireDate.setDate(expireDate.getDate() + controlDays);
    return today >= actDate && today <= expireDate;
  });

  validApps.sort((a, b) => {
    const dateA = new Date(formatAsDate(a["啟用日期"] || a["收單時間"]));
    const dateB = new Date(formatAsDate(b["啟用日期"] || b["收單時間"]));
    if (dateA.getTime() !== dateB.getTime()) return dateB - dateA;
    const timeA = new Date(`${formatAsDate(a["收單時間"])} ${formatAsTime(a["收單時間"]) || "00:00:00"}`);
    const timeB = new Date(`${formatAsDate(b["收單時間"])} ${formatAsTime(b["收單時間"]) || "00:00:00"}`);
    return timeB - timeA;
  });

  let totalRem = 0;
  const appBalances = [];

  for (const app of validApps) {
    const basisId = app["申請單號"] || app["收單時間"];
    let usedQty = 0;
    State.dispenseLogs.forEach(log => {
      if (String(log["病歷號"]).toUpperCase() === pid && String(log["藥品代碼"]).toUpperCase() === drugCode && log["作廢"] !== "Y" && log["異動"] !== "作廢" && log["申請單號"] === basisId) {
        usedQty += parseInt(log["調劑數量"] || 0, 10);
        usedQty -= parseInt(log["退藥數量"] || 0, 10);
      }
    });
    const maxQty = parseInt(app["申請數量"] || 0, 10);
    const rem = maxQty - usedQty;
    if (rem > 0) {
      totalRem += rem;
      appBalances.push({ basisId, rem });
    }
  }

  if (totalRem === 0) {
    return { success: false, msg: `檢核失敗！病患 ${pid} 於管制期內查無已生效且有餘額之申請單。` };
  }
  if (qty > totalRem) {
    return { success: false, msg: `數量不足！刷入/輸入量 (${qty}) 大於目前可用總餘額 (${totalRem})。` };
  }

  let remainingQtyToDeduct = qty;
  const deductionPlan = [];
  for (const ab of appBalances) {
    if (remainingQtyToDeduct <= 0) break;
    const deductAmt = Math.min(ab.rem, remainingQtyToDeduct);
    deductionPlan.push({ basisId: ab.basisId, deductQty: deductAmt });
    remainingQtyToDeduct -= deductAmt;
  }

  return { success: true, deductionPlan, totalAvailableRemaining: totalRem };
}
