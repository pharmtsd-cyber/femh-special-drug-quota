// js/export.js

function populateExportDrugSelect() {
  const select = document.getElementById("export-drug-filter");
  if (!select) return;
  const prev = select.value || "ALL";
  select.innerHTML = '<option value="ALL">全部特控藥品</option>';
  State.allSpecialDrugs.forEach(d => {
    const code = String(d["藥品代碼"]).toUpperCase();
    const pCode = String(d["批價代碼"] || "").toUpperCase();
    select.innerHTML += `<option value="${code}">${d["藥品名稱"]} (${pCode || code})</option>`;
  });
  if ([...select.options].some(o => o.value === prev)) select.value = prev;
}

function getFilteredExportRows(type) {
  const drugFilter = document.getElementById("export-drug-filter")?.value || "ALL";
  const startDate = (document.getElementById("export-date-start")?.value || "").replace(/-/g, "/");
  const endDate = (document.getElementById("export-date-end")?.value || "").replace(/-/g, "/");
  const excludeVoid = !!document.getElementById("export-exclude-void")?.checked;

  if (type === "APP") {
    return State.applications.filter(app => {
      const code = String(app["藥品代碼"] || "").toUpperCase();
      if (drugFilter !== "ALL" && code !== drugFilter) return false;
      const dt = formatAsDate(app["申請日期"] || app["收單時間"]);
      if (startDate && dt < startDate) return false;
      if (endDate && dt > endDate) return false;
      const isVoid = app["作廢"] === "Y" || app["異動"] === "作廢";
      if (excludeVoid && isVoid) return false;
      return true;
    });
  }

  return State.dispenseLogs.filter(log => {
    const code = String(log["藥品代碼"] || "").toUpperCase();
    if (drugFilter !== "ALL" && code !== drugFilter) return false;
    const dt = formatAsDate(log["調劑日期"] || log["調劑時間"]);
    if (startDate && dt < startDate) return false;
    if (endDate && dt > endDate) return false;
    const isVoid = log["作廢"] === "Y" || log["異動"] === "作廢";
    if (excludeVoid && isVoid) return false;
    return true;
  });
}

window.downloadApplicationsExcel = function() {
  if (typeof XLSX === "undefined") {
    alert("Excel 匯出套件載入失敗，請重新整理頁面！");
    return;
  }
  const rows = getFilteredExportRows("APP").map(app => ({
    "申請單號": app["申請單號"] || "",
    "病歷號": app["病歷號"] || "",
    "藥品代碼": app["藥品代碼"] || "",
    "批價代碼": app["批價代碼"] || "",
    "申請類別": app["申請類別"] || "",
    "申請天數": app["申請天數"] ?? 0,
    "申請數量": app["申請數量"] ?? 0,
    "處理單位": app["處理單位"] || "",
    "啟用日期": formatAsDate(app["啟用日期"]),
    "申請日期": formatAsDate(app["申請日期"]),
    "收單時間": app["收單時間"] || "",
    "單位主管核准人": app["主管核准人"] || "",
    "申請備註": app["申請備註"] || "",
    "藥師員工編號": app["藥師員工編號"] || "",
    "藥師姓名": app["藥師姓名"] || "",
    "作廢狀態": (app["作廢"] === "Y" || app["異動"] === "作廢") ? "已作廢" : "有效",
    "異動單位": app["異動單位"] || "",
    "異動藥師員工編號": app["異動藥師員工編號"] || "",
    "異動藥師姓名": app["異動藥師姓名"] || "",
    "異動時間": app["異動時間"] || "",
    "異動備註": app["異動備註"] || ""
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ "訊息": "查無符合條件之申請單資料" }]);
  XLSX.utils.book_append_sheet(wb, ws, "申請單清單");
  XLSX.writeFile(wb, `特控藥品_申請單清單_${getLocalYMD()}.xlsx`);
};

window.downloadDispenseLogsExcel = function() {
  if (typeof XLSX === "undefined") {
    alert("Excel 匯出套件載入失敗，請重新整理頁面！");
    return;
  }
  const rows = getFilteredExportRows("DIS").map(log => ({
    "調劑流水號": log["調劑流水號"] || "",
    "申請單號": log["申請單號"] || "",
    "數量": log["數量"] ?? 0,
    "病歷號": log["病歷號"] || "",
    "藥品代碼": log["藥品代碼"] || "",
    "批價代碼": log["批價代碼"] || "",
    "調劑類別": log["調劑類別"] || "",
    "選擇調劑或退藥": log["選擇調劑或退藥"] || "",
    "調劑數量": log["調劑數量"] ?? 0,
    "退藥數量": log["退藥數量"] ?? 0,
    "手動或條碼": log["手動或條碼"] || "",
    "領藥號": log["領藥號"] || "",
    "退藥號": log["退藥號"] || "",
    "處理單位": log["處理單位"] || "",
    "調劑日期": formatAsDate(log["調劑日期"]),
    "調劑時間": log["調劑時間"] || "",
    "調劑退藥理由": log["調劑退藥理由"] || "",
    "藥師員工編號": log["藥師員工編號"] || "",
    "藥師姓名": log["藥師姓名"] || "",
    "作廢狀態": (log["作廢"] === "Y" || log["異動"] === "作廢") ? "已作廢" : "有效",
    "異動單位": log["異動單位"] || "",
    "異動藥師員工編號": log["異動藥師員工編號"] || "",
    "異動藥師姓名": log["異動藥師姓名"] || "",
    "異動時間": log["異動時間"] || "",
    "異動備註": log["異動備註"] || "",
    "掃描條碼": log["掃描條碼"] || ""
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ "訊息": "查無符合條件之調劑紀錄資料" }]);
  XLSX.utils.book_append_sheet(wb, ws, "調劑紀錄清單");
  XLSX.writeFile(wb, `特控藥品_調劑紀錄清單_${getLocalYMD()}.xlsx`);
};
