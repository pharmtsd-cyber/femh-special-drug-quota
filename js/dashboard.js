// js/dashboard.js

function renderOverview() {
  const filterCode = document.getElementById("overview-drug-filter")?.value || "ALL";
  const pidFilter = (document.getElementById("overview-pid-filter")?.value || "").trim().toUpperCase();
  const container = document.getElementById("overview-content");
  if (!container) return;
  container.innerHTML = "";

  let drugsToRender = State.activeSpecialDrugs;
  if (filterCode !== "ALL") {
    drugsToRender = State.activeSpecialDrugs.filter(d => String(d["藥品代碼"]).toUpperCase() === filterCode);
  }

  drugsToRender.forEach(drug => {
    const code = String(drug["藥品代碼"]).toUpperCase();
    const priceCode = String(drug["批價代碼"] || "").toUpperCase();
    const totalPatients = new Set();
    let totalAppQty = 0;

    State.applications.forEach(app => {
      const appPid = String(app["病歷號"] || "").toUpperCase();
      if (pidFilter && !appPid.includes(pidFilter)) return;
      if (String(app["藥品代碼"]).toUpperCase() === code && app["作廢"] !== "Y" && app["異動"] !== "作廢") {
        totalPatients.add(appPid);
        totalAppQty += parseInt(app["申請數量"] || 0, 10);
      }
    });

    let totalDispensed = 0;
    let totalReturned = 0;
    State.dispenseLogs.forEach(log => {
      const logPid = String(log["病歷號"] || "").toUpperCase();
      if (pidFilter && !logPid.includes(pidFilter)) return;
      if (String(log["藥品代碼"]).toUpperCase() === code && log["作廢"] !== "Y" && log["異動"] !== "作廢") {
        totalDispensed += parseInt(log["調劑數量"] || 0, 10);
        totalReturned += parseInt(log["退藥數量"] || 0, 10);
      }
    });

    container.innerHTML += `
      <div class="card shadow-sm border-0 mb-4" id="overview-card-${code}">
        <div class="card-header bg-white border-bottom border-primary border-3 py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <h5 class="mb-0 fw-bold text-primary">
            <i class="bi bi-box-seam me-2"></i>${drug["藥品名稱"]}
            <span class="badge bg-light text-dark border ms-1">藥品碼: ${code}</span>
            <span class="badge bg-success ms-1">批價碼: ${priceCode || "-"}</span>
          </h5>
        </div>
        <div class="card-body">
          <div class="row text-center g-3 mb-4">
            <div class="col-6 col-md-3 border-end">
              <div class="text-muted small">申請人數</div><h3 class="text-dark mt-1">${totalPatients.size} 人</h3>
            </div>
            <div class="col-6 col-md-3 border-md-end">
              <div class="text-muted small">累計申請</div><h3 class="text-info mt-1">${totalAppQty} 支</h3>
            </div>
            <div class="col-6 col-md-3 border-end">
              <div class="text-muted small">調劑發出</div><h3 class="text-success mt-1">${totalDispensed} 支</h3>
            </div>
            <div class="col-6 col-md-3">
              <div class="text-muted small">退回數量</div><h3 class="text-danger mt-1">${totalReturned} 支</h3>
            </div>
          </div>
          <div style="height: 200px; width: 100%; margin-bottom: 20px;"><canvas id="chart-overview-line-${code}" data-chart-code="${code}"></canvas></div>
          <div style="height: 300px; width: 100%;"><canvas id="chart-overview-${code}" data-chart-code="${code}"></canvas></div>
        </div>
      </div>
    `;
  });

  setTimeout(() => {
    drugsToRender.forEach(drug => drawMixedChart(String(drug["藥品代碼"]).toUpperCase(), "overview"));
  }, 100);
}

function drawMixedChart(code, prefix) {
  const canvasId = `chart-${prefix}-${code}`;
  const canvasLineId = `chart-${prefix}-line-${code}`;
  const ctx = document.getElementById(canvasId);
  const ctxLine = document.getElementById(canvasLineId);
  if (!ctx) return;

  if (State.chartInstances[canvasId]) State.chartInstances[canvasId].destroy();
  if (State.chartInstances[canvasLineId]) State.chartInstances[canvasLineId].destroy();

  const datePrefix = prefix === "overview" ? "overview" : "single-drug";
  const startRaw = document.getElementById(`${datePrefix}-date-start`)?.value;
  const endRaw = document.getElementById(`${datePrefix}-date-end`)?.value;
  if (!startRaw || !endRaw) return;

  const startDate = new Date(startRaw.replace(/-/g, "/"));
  const endDate = new Date(endRaw.replace(/-/g, "/"));
  startDate.setHours(0, 0, 0, 0);
  endDate.setHours(0, 0, 0, 0);

  const diffDays = Math.round((endDate - startDate) / (1000 * 60 * 60 * 24));
  if (diffDays < 0 || diffDays > 730) return;

  const labels = [];
  const curr = new Date(startDate);
  while (curr <= endDate) {
    labels.push(formatAsDate(curr));
    curr.setDate(curr.getDate() + 1);
  }

  const dataApp = [];
  const dataDisp = [];
  const dataRet = [];
  const dataActual = [];
  const dataPat = [];

  labels.forEach(dateLabel => {
    let dApp = 0;
    let dDisp = 0;
    let dRet = 0;
    const patSet = new Set();

    State.applications.forEach(app => {
      if (String(app["藥品代碼"]).toUpperCase() === code && app["作廢"] !== "Y" && app["異動"] !== "作廢" && formatAsDate(app["收單時間"]) === dateLabel) {
        dApp += parseInt(app["申請數量"] || 0, 10);
        patSet.add(String(app["病歷號"] || "").toUpperCase());
      }
    });

    State.dispenseLogs.forEach(log => {
      if (String(log["藥品代碼"]).toUpperCase() === code && log["作廢"] !== "Y" && log["異動"] !== "作廢" && formatAsDate(log["調劑時間"]) === dateLabel) {
        dDisp += parseInt(log["調劑數量"] || 0, 10);
        dRet += parseInt(log["退藥數量"] || 0, 10);
        patSet.add(String(log["病歷號"] || "").toUpperCase());
      }
    });

    dataApp.push(dApp);
    dataDisp.push(dDisp);
    dataRet.push(dRet);
    dataActual.push(dDisp - dRet);
    dataPat.push(patSet.size);
  });

  if (ctxLine) {
    State.chartInstances[canvasLineId] = new Chart(ctxLine, {
      type: "line",
      data: {
        labels,
        datasets: [
          { label: "每日人數 (人)", data: dataPat, borderColor: "#fd7e14", backgroundColor: "rgba(253, 126, 20, 0.2)", borderWidth: 2, tension: 0.3, fill: true }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "top" }, tooltip: { mode: "index", intersect: false } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 } } }
      }
    });
  }

  State.chartInstances[canvasId] = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        { type: "line", label: "實際用量 (支)", data: dataActual, borderColor: "#6f42c1", backgroundColor: "#6f42c1", borderWidth: 2, tension: 0.3, order: 1 },
        { type: "bar", label: "申請量", data: dataApp, backgroundColor: "rgba(13, 202, 240, 0.7)", order: 2 },
        { type: "bar", label: "調劑量", data: dataDisp, backgroundColor: "rgba(25, 135, 84, 0.7)", order: 2 },
        { type: "bar", label: "退藥量", data: dataRet, backgroundColor: "rgba(220, 53, 69, 0.7)", order: 2 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "top" }, tooltip: { mode: "index", intersect: false } },
      scales: { y: { beginAtZero: true } }
    }
  });
}

function openDrugDashboard(code, element = null) {
  const upperCode = String(code).toUpperCase();
  const drug = State.activeSpecialDrugs.find(d => String(d["藥品代碼"]).toUpperCase() === upperCode);
  if (!drug) return;

  State.currentSelectedDrugCode = upperCode;
  switchView("drug-dashboard", element);

  const controlDays = parseInt(drug["管制天數"] || 14, 10);
  const today = new Date();
  const startDate = new Date();
  startDate.setDate(today.getDate() - controlDays);

  const startInput = document.getElementById("single-drug-date-start");
  const endInput = document.getElementById("single-drug-date-end");
  if (startInput) startInput.value = getLocalYMD(startDate);
  if (endInput) endInput.value = getLocalYMD(today);

  const priceCode = String(drug["批價代碼"] || "").toUpperCase();
  document.getElementById("current-drug-title").innerHTML = `${drug["藥品名稱"]} <span class="badge bg-light text-dark border fs-6">藥品碼: ${upperCode}</span> <span class="badge bg-success fs-6">批價碼: ${priceCode || "-"}</span>`;
  refreshSingleDrugDashboard();
}

function refreshSingleDrugDashboard() {
  const code = State.currentSelectedDrugCode;
  if (!code) return;

  const pidFilter = (document.getElementById("single-drug-pid-filter")?.value || "").trim().toUpperCase();
  const startDate = (document.getElementById("single-drug-date-start")?.value || "").replace(/-/g, "/");
  const endDate = (document.getElementById("single-drug-date-end")?.value || "").replace(/-/g, "/");
  const recordType = document.getElementById("single-drug-record-type")?.value || "ALL";
  const trackingContainer = document.getElementById("drug-dashboard-tracking");
  const chartsContainer = document.getElementById("drug-dashboard-charts");

  const trackingList = [];
  State.applications.forEach(app => {
    if (String(app["藥品代碼"]).toUpperCase() === code && app["作廢"] !== "Y" && app["異動"] !== "作廢") {
      const appPid = String(app["病歷號"] || "").toUpperCase();
      if (pidFilter && !appPid.includes(pidFilter)) return;
      const actDateStr = formatAsDate(app["啟用日期"]) || formatAsDate(app["收單時間"]);
      if (startDate && actDateStr < startDate) return;
      if (endDate && actDateStr > endDate) return;

      const basisId = app["申請單號"] || app["收單時間"];
      let usedQty = 0;
      State.dispenseLogs.forEach(log => {
        if (String(log["藥品代碼"]).toUpperCase() === code && log["作廢"] !== "Y" && log["異動"] !== "作廢" && log["申請單號"] === basisId) {
          usedQty += parseInt(log["調劑數量"] || 0, 10);
          usedQty -= parseInt(log["退藥數量"] || 0, 10);
        }
      });

      const maxQty = parseInt(app["申請數量"] || 0, 10);
      const rem = maxQty - usedQty;
      if (rem > 0) {
        trackingList.push({ pid: appPid, actDate: actDateStr, maxQty, remQty: rem, basisId });
      }
    }
  });

  let trackingHtml = `
    <div class="card shadow-sm border-warning mb-4">
      <div class="card-header bg-warning bg-opacity-25 border-warning fw-bold text-dark d-flex justify-content-between align-items-center">
        <span><i class="bi bi-person-lines-fill"></i> 剩餘額度追蹤清單</span>
        <span class="badge bg-danger fs-6">共 ${trackingList.length} 筆未領完</span>
      </div>
      <div class="card-body p-0" style="max-height: 240px; overflow-y: auto;">
        <div class="table-responsive">
          <table class="table table-hover align-middle text-center mb-0">
            <thead class="table-light small"><tr><th>病歷號</th><th>啟用日期</th><th>申請量</th><th>剩餘量</th><th>申請單號</th></tr></thead>
            <tbody>
  `;
  if (trackingList.length > 0) {
    trackingList.sort((a, b) => new Date(a.actDate) - new Date(b.actDate));
    trackingList.forEach(t => {
      trackingHtml += `<tr><td class="fw-bold text-primary">${t.pid}</td><td>${t.actDate}</td><td>${t.maxQty} 支</td><td class="fw-bold text-danger">${t.remQty} 支</td><td class="small font-monospace text-muted">${t.basisId.substring(0, 14)}</td></tr>`;
    });
  } else {
    trackingHtml += '<tr><td colspan="5" class="text-muted py-3">此條件下無尚未領完的申請紀錄</td></tr>';
  }
  trackingHtml += "</tbody></table></div></div></div>";

  const drug = getSelectedSpecialDrug();
  const priceCode = drug ? String(drug["批價代碼"] || "").toUpperCase() : "";
  const totalPatients = new Set();
  let totalAppQty = 0;
  State.applications.forEach(app => {
    const appPid = String(app["病歷號"] || "").toUpperCase();
    if (pidFilter && !appPid.includes(pidFilter)) return;
    if (String(app["藥品代碼"]).toUpperCase() === code && app["作廢"] !== "Y" && app["異動"] !== "作廢") {
      totalPatients.add(appPid);
      totalAppQty += parseInt(app["申請數量"] || 0, 10);
    }
  });
  let totalDispensed = 0;
  let totalReturned = 0;
  State.dispenseLogs.forEach(log => {
    const logPid = String(log["病歷號"] || "").toUpperCase();
    if (pidFilter && !logPid.includes(pidFilter)) return;
    if (String(log["藥品代碼"]).toUpperCase() === code && log["作廢"] !== "Y" && log["異動"] !== "作廢") {
      totalDispensed += parseInt(log["調劑數量"] || 0, 10);
      totalReturned += parseInt(log["退藥數量"] || 0, 10);
    }
  });

if (trackingContainer) {
    trackingContainer.innerHTML = trackingHtml;
  }

  if (chartsContainer && drug) {
    chartsContainer.innerHTML = `
      <div class="card shadow-sm border-0">
        <div class="card-header bg-white border-bottom border-primary border-3 py-3">
          <h5 class="mb-0 fw-bold text-primary"><i class="bi bi-bar-chart-line me-2"></i>${drug["藥品名稱"]} (藥品碼: ${code} / 批價碼: ${priceCode || "-"})</h5>
        </div>
        <div class="card-body">
          <div class="row text-center g-3 mb-4">
            <div class="col-6 col-md-3 border-end"><div class="text-muted small">申請人數</div><h3 class="text-dark mt-1">${totalPatients.size} 人</h3></div>
            <div class="col-6 col-md-3 border-md-end"><div class="text-muted small">累計申請</div><h3 class="text-info mt-1">${totalAppQty} 支</h3></div>
            <div class="col-6 col-md-3 border-end"><div class="text-muted small">調劑發出</div><h3 class="text-success mt-1">${totalDispensed} 支</h3></div>
            <div class="col-6 col-md-3"><div class="text-muted small">退回數量</div><h3 class="text-danger mt-1">${totalReturned} 支</h3></div>
          </div>
          <div style="height: 200px; width: 100%; margin-bottom: 20px;"><canvas id="chart-single-line-${code}"></canvas></div>
          <div style="height: 300px; width: 100%;"><canvas id="chart-single-${code}"></canvas></div>
        </div>
      </div>
    `;
    setTimeout(() => drawMixedChart(code, "single"), 100);
  }

  const tableContainer = document.getElementById("single-drug-records-table");
  if (!tableContainer) return;

  const records = [];
  if (recordType === "ALL" || recordType === "APP") {
    State.applications.forEach(app => {
      if (String(app["藥品代碼"]).toUpperCase() === code) {
        const appPid = String(app["病歷號"] || "").toUpperCase();
        if (pidFilter && !appPid.includes(pidFilter)) return;
        const dt = formatAsDate(app["收單時間"]);
        if (startDate && dt < startDate) return;
        if (endDate && dt > endDate) return;
        records.push({ type: "APP", date: dt, time: formatAsTime(app["收單時間"]) || "00:00:00", data: app });
      }
    });
  }

  if (recordType === "ALL" || recordType === "DIS") {
    State.dispenseLogs.forEach(log => {
      if (String(log["藥品代碼"]).toUpperCase() === code) {
        const logPid = String(log["病歷號"] || "").toUpperCase();
        if (pidFilter && !logPid.includes(pidFilter)) return;
        const dt = formatAsDate(log["調劑時間"]);
        if (startDate && dt < startDate) return;
        if (endDate && dt > endDate) return;
        records.push({ type: "DIS", date: dt, time: formatAsTime(log["調劑時間"]) || "00:00:00", data: log });
      }
    });
  }

  records.sort((a, b) => new Date(`${b.date} ${b.time}`) - new Date(`${a.date} ${a.time}`));

  let html = `<table class="table table-hover align-middle text-center mb-0"><thead class="table-light small"><tr><th>時間</th><th>病歷號</th><th>動作</th><th>數量</th><th>單號 / 領藥號</th><th>單位 / 藥師</th><th>異動</th></tr></thead><tbody>`;
  records.forEach(r => {
    const pid = String(r.data["病歷號"] || "").toUpperCase();
    const user = r.data["藥師姓名"] || "-";
    const unit = r.data["處理單位"] || "-";
    const isVoid = r.data["作廢"] === "Y" || r.data["異動"] === "作廢";
    const rowClass = isVoid ? "bg-light text-muted text-decoration-line-through opacity-75" : "";
    const logId = r.type === "APP" ? r.data["申請單號"] : r.data["調劑流水號"];
    const actionButtons = isVoid
      ? '<span class="badge bg-secondary opacity-75">已作廢</span>'
      : `<button class="btn btn-sm btn-outline-danger" onclick="openActionModal('${r.type}', 'VOID', '${logId}')">作廢</button>`;

    if (r.type === "APP") {
      html += `<tr class="${rowClass}">
        <td class="small">${r.date} ${r.time}</td>
        <td class="fw-bold ${isVoid ? "" : "text-primary"}">${pid}</td>
        <td><span class="badge ${isVoid ? "bg-secondary" : "bg-info text-dark"}">${r.data["申請類別"]}</span></td>
        <td class="fw-bold ${isVoid ? "" : "text-primary"}">+${r.data["申請數量"]}</td>
        <td class="small font-monospace">${r.data["申請單號"] || "-"}</td>
        <td class="small">${unit} / ${user}</td>
        <td>${actionButtons}</td>
      </tr>`;
    } else {
      const isDisp = parseInt(r.data["調劑數量"], 10) > 0 || parseInt(r.data["數量"], 10) < 0;
      const actionStr = isVoid
        ? `<span class="badge bg-secondary">${isDisp ? "調劑" : "退藥"}</span>`
        : isDisp ? '<span class="badge bg-success">調劑</span>' : '<span class="badge bg-danger">退藥</span>';
      const qty = isDisp ? (r.data["調劑數量"] || Math.abs(r.data["數量"])) : (r.data["退藥數量"] || Math.abs(r.data["數量"]));
      const qtyClass = isVoid ? "" : isDisp ? "text-success" : "text-danger";
      const sign = isDisp ? "-" : "+";
      let noHtml = r.data["領藥號"] || "-";
      if (!isDisp && r.data["退藥號"]) noHtml += `<br><span class="text-danger small">退: ${r.data["退藥號"]}</span>`;

      html += `<tr class="${rowClass}">
        <td class="small">${r.date} ${r.time}</td>
        <td class="fw-bold ${isVoid ? "" : "text-primary"}">${pid}</td>
        <td>${actionStr}</td>
        <td class="fw-bold ${qtyClass}">${sign}${qty}</td>
        <td class="small font-monospace">${noHtml}</td>
        <td class="small">${unit} / ${user}</td>
        <td>${actionButtons}</td>
      </tr>`;
    }
  });
  html += "</tbody></table>";
  tableContainer.innerHTML = records.length > 0 ? html : '<div class="text-center text-muted py-4">區間內無作業紀錄</div>';
}
