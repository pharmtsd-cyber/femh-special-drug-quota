// js/drug_manage.js

let currentCustomCategories = [];
let dragStartIndex = null;
let masterSearchTimer = null;

window.handleDragStart = function(e, index) {
  dragStartIndex = index;
  e.target.style.opacity = "0.5";
  e.dataTransfer.effectAllowed = "move";
};

window.handleDragOver = function(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  return false;
};

window.handleDragEnter = function(e) {
  e.preventDefault();
  const target = e.target.closest(".custom-drag-item");
  if (target) target.classList.add("border-primary", "border-2");
};

window.handleDragLeave = function(e) {
  const target = e.target.closest(".custom-drag-item");
  if (target) target.classList.remove("border-primary", "border-2");
};

window.handleDrop = function(e, dropIndex) {
  e.stopPropagation();
  e.preventDefault();
  const target = e.target.closest(".custom-drag-item");
  if (target) target.classList.remove("border-primary", "border-2");

  if (dragStartIndex !== null && dragStartIndex !== dropIndex) {
    const draggedItem = currentCustomCategories.splice(dragStartIndex, 1)[0];
    currentCustomCategories.splice(dropIndex, 0, draggedItem);
    renderCustomCategories();
  }
  return false;
};

window.handleDragEnd = function(e) {
  e.target.style.opacity = "1";
  document.querySelectorAll(".custom-drag-item").forEach(el => el.classList.remove("border-primary", "border-2"));
  dragStartIndex = null;
};

window.validateCustomCategories = function() {
  const globalMaxDays = parseInt(document.getElementById("drug-global-max-days")?.value || 0, 10);
  const globalMaxQty = parseInt(document.getElementById("drug-global-max-qty")?.value || 0, 10);

  document.querySelectorAll(".custom-cat-days").forEach(input => {
    const over = parseInt(input.value, 10) > globalMaxDays;
    input.classList.toggle("is-invalid", over);
    input.classList.toggle("border-danger", over);
    input.previousElementSibling?.classList.toggle("text-danger", over);
    input.previousElementSibling?.classList.toggle("fw-bold", over);
  });

  document.querySelectorAll(".custom-cat-qty").forEach(input => {
    const over = parseInt(input.value, 10) > globalMaxQty;
    input.classList.toggle("is-invalid", over);
    input.classList.toggle("border-danger", over);
    input.previousElementSibling?.classList.toggle("text-danger", over);
    input.previousElementSibling?.classList.toggle("fw-bold", over);
  });
};

window.renderCustomCategories = function() {
  const container = document.getElementById("custom-categories-container");
  if (!container) return;
  container.innerHTML = "";

  if (currentCustomCategories.length === 0) {
    currentCustomCategories.push({ name: "初次申請", desc: "系統預設", defDays: 3, defQty: 3, type: "INITIAL" });
  }

  currentCustomCategories.forEach((cat, idx) => {
    const dragAttrs = `draggable="true" ondragstart="handleDragStart(event, ${idx})" ondragend="handleDragEnd(event)"`;
    const dropAttrs = `ondragover="handleDragOver(event)" ondragenter="handleDragEnter(event)" ondragleave="handleDragLeave(event)" ondrop="handleDrop(event, ${idx})"`;

    container.innerHTML += `
      <div class="custom-drag-item border rounded p-2 mb-2 bg-light position-relative shadow-sm" style="cursor: grab;" ${dragAttrs} ${dropAttrs}>
        <div class="position-absolute top-50 start-0 translate-middle-y ms-1 text-secondary"><i class="bi bi-grip-vertical fs-5"></i></div>
        <button type="button" class="btn btn-sm btn-danger position-absolute top-0 end-0 m-1" onclick="removeCustomCategory(${idx})" title="刪除此選項"><i class="bi bi-x"></i></button>
        <div class="row g-2 me-4 ps-3">
          <div class="col-sm-5">
            <label class="small text-muted fw-bold mb-0">選項文字</label>
            <input type="text" class="form-control form-control-sm border-primary fw-bold" value="${cat.name}" oninput="currentCustomCategories[${idx}].name = this.value">
          </div>
          <div class="col-sm-7">
            <label class="small text-muted fw-bold mb-0">選項描述</label>
            <input type="text" class="form-control form-control-sm border-info" value="${cat.desc || ""}" oninput="currentCustomCategories[${idx}].desc = this.value">
          </div>
          <div class="col-6">
            <label class="small text-muted mb-0">預設天數</label>
            <input type="number" class="form-control form-control-sm custom-cat-days" value="${cat.defDays || 3}" oninput="currentCustomCategories[${idx}].defDays = this.value; validateCustomCategories();">
          </div>
          <div class="col-6">
            <label class="small text-muted mb-0">預設數量</label>
            <input type="number" class="form-control form-control-sm custom-cat-qty" value="${cat.defQty || 3}" oninput="currentCustomCategories[${idx}].defQty = this.value; validateCustomCategories();">
          </div>
          <div class="col-12 mt-1">
            <label class="small text-muted mb-0">類別屬性卡控</label>
            <select class="form-select form-select-sm border-warning fw-bold" onchange="currentCustomCategories[${idx}].type = this.value; renderCustomCategories();">
              <option value="INITIAL" ${cat.type === "INITIAL" ? "selected" : ""}>🔵 初次類別</option>
              <option value="EXTENSION" ${cat.type === "EXTENSION" ? "selected" : ""}>🟢 一般延伸</option>
              <option value="BREAK" ${cat.type === "BREAK" ? "selected" : ""}>🔴 突破限制</option>
            </select>
          </div>
        </div>
      </div>
    `;
  });
  validateCustomCategories();
};

window.addCustomCategory = function() {
  currentCustomCategories.push({ name: "", desc: "", defDays: 3, defQty: 3, type: "EXTENSION" });
  renderCustomCategories();
};

window.removeCustomCategory = function(idx) {
  currentCustomCategories.splice(idx, 1);
  renderCustomCategories();
};

async function runDrugMasterSearch() {
  const q = (document.getElementById("drug-master-search")?.value || "").trim();
  const listEl = document.getElementById("drug-master-results");
  if (!listEl) return;

  listEl.innerHTML = '<div class="list-group-item small text-muted">搜尋藥品主檔中...</div>';
  listEl.classList.remove("d-none-important");

  const rows = await fetchData("searchDrugMaster", { q });
  if (!rows || rows.length === 0) {
    listEl.innerHTML = '<div class="list-group-item small text-muted">查無符合的藥品主檔資料</div>';
    return;
  }

listEl.innerHTML = rows.map(item => {
    const invCode = String(item.inv_code || "").trim();
    const pCode = String(item.price_code || "").trim();
    const dName = String(item.drug_name || "").trim();
    const escapedInv = invCode.replace(/'/g, "\\'");
    const escapedPrice = pCode.replace(/'/g, "\\'");
    const escapedName = dName.replace(/"/g, "&quot;").replace(/'/g, "\\'");
    return `
      <button type="button" class="list-group-item list-group-item-action py-2 px-3 text-start"
              onclick="selectDrugFromMaster('${escapedInv}', '${escapedPrice}', '${escapedName}')">
        <div class="fw-bold text-primary small">
          藥品代碼 (inv_code)：${invCode || "-"}
          <span class="text-success ms-2">批價代碼 (price_code)：${pCode || "-"}</span>
        </div>
        <div class="small text-dark">${dName}</div>
      </button>
    `;
  }).join("");
}

window.selectDrugFromMaster = function(invCode, priceCode, drugName) {
  const codeInput = document.getElementById("drug-code");
  const priceInput = document.getElementById("drug-price-code");
  const nameInput = document.getElementById("drug-name");
  const listEl = document.getElementById("drug-master-results");

  if (codeInput && !codeInput.readOnly) codeInput.value = String(invCode || "").trim().toUpperCase();
  if (priceInput) priceInput.value = String(priceCode || "").trim().toUpperCase();
  if (nameInput) nameInput.value = drugName || "";
  if (listEl) listEl.classList.add("d-none-important");
};

function renderSpecialDrugManageTable() {
  const tableBody = document.getElementById("drug-table-body");
  if (!tableBody) return;
  const drugs = State.allSpecialDrugs || [];
  tableBody.innerHTML = "";

  if (drugs.length === 0) {
    tableBody.innerHTML = '<tr><td colspan="7" class="text-center py-3 text-muted">目前無特控藥品設定。</td></tr>';
    return;
  }

  drugs.forEach(drug => {
    if (!drug["藥品代碼"]) return;
    const isActive = String(drug["啟用狀態"]).toUpperCase() === "Y";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="fw-bold">${drug["藥品代碼"]}</td>
      <td class="fw-bold text-success">${drug["批價代碼"] || "-"}</td>
      <td>${drug["藥品名稱"]}</td>
      <td>${drug["管制天數"]} 天</td>
      <td class="text-danger fw-bold">${drug["每次最大申請天數"] || 0}天 / ${drug["每次最大申請量"] || 0}支</td>
      <td><span class="badge ${isActive ? "bg-success" : "bg-danger"}">${isActive ? "啟用" : "停用"}</span></td>
      <td><button class="btn btn-sm btn-outline-primary btn-edit-drug" data-code="${drug["藥品代碼"]}">編輯</button></td>
    `;
    tableBody.appendChild(tr);
  });

  document.querySelectorAll(".btn-edit-drug").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const code = String(e.target.getAttribute("data-code")).toUpperCase();
      const drug = State.allSpecialDrugs.find(d => String(d["藥品代碼"]).toUpperCase() === code);
      if (!drug) return;

      document.getElementById("drug-code").value = drug["藥品代碼"];
      document.getElementById("drug-price-code").value = drug["批價代碼"] || "";
      document.getElementById("drug-name").value = drug["藥品名稱"];
      document.getElementById("drug-control-days").value = drug["管制天數"] || 14;
      document.getElementById("drug-global-max-days").value = drug["每次最大申請天數"] || 5;
      document.getElementById("drug-global-max-qty").value = drug["每次最大申請量"] || 6;
      document.getElementById("drug-status").value = String(drug["啟用狀態"] || "Y").toUpperCase();
      document.getElementById("drug-code").setAttribute("readonly", true);

      try {
        currentCustomCategories = drug["自訂類別"] ? JSON.parse(drug["自訂類別"]) : [];
      } catch (_) {
        currentCustomCategories = [];
      }
      renderCustomCategories();
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const searchInp = document.getElementById("drug-master-search");
  if (searchInp) {
    searchInp.addEventListener("input", () => {
      clearTimeout(masterSearchTimer);
      masterSearchTimer = setTimeout(runDrugMasterSearch, 200);
    });
    searchInp.addEventListener("focus", runDrugMasterSearch);
  }

  document.getElementById("drug-global-max-days")?.addEventListener("input", validateCustomCategories);
  document.getElementById("drug-global-max-qty")?.addEventListener("input", validateCustomCategories);

  const drugForm = document.getElementById("drug-form");
  if (!drugForm) return;

  drugForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!checkNetwork()) return;

    const btnSave = document.getElementById("btn-save-drug");
    btnSave.disabled = true;
    btnSave.innerText = "儲存中...";

    const globalMaxDays = parseInt(document.getElementById("drug-global-max-days").value || 0, 10);
    const globalMaxQty = parseInt(document.getElementById("drug-global-max-qty").value || 0, 10);
    const validCats = currentCustomCategories.filter(c => c.name.trim() !== "");

    if (!validCats.some(c => c.type === "INITIAL")) {
      alert("⛔ 儲存失敗！必須至少設定一個「🔵 初次類別」。");
      btnSave.disabled = false;
      btnSave.innerText = "儲存特控藥品設定";
      return;
    }

    for (const cat of validCats) {
      if (parseInt(cat.defDays, 10) > globalMaxDays || parseInt(cat.defQty, 10) > globalMaxQty) {
        alert(`⛔ 儲存失敗！選項【${cat.name}】預設值不可超過全局上限！`);
        btnSave.disabled = false;
        btnSave.innerText = "儲存特控藥品設定";
        return;
      }
    }

    const dataObj = {
      "藥品代碼": document.getElementById("drug-code").value.trim().toUpperCase(),
      "批價代碼": document.getElementById("drug-price-code").value.trim().toUpperCase(),
      "藥品名稱": document.getElementById("drug-name").value.trim(),
      "管制天數": document.getElementById("drug-control-days").value,
      "每次最大申請天數": document.getElementById("drug-global-max-days").value,
      "每次最大申請量": document.getElementById("drug-global-max-qty").value,
      "啟用狀態": document.getElementById("drug-status").value,
      "自訂類別": JSON.stringify(validCats)
    };

    const res = await postData("saveSpecialDrug", dataObj);
    if (res.status === "success") {
      alert("✅ 特控藥品設定已儲存！");
      const latestDrugs = await fetchData("getAllSpecialDrugs");
      if (Array.isArray(latestDrugs)) {
        State.allSpecialDrugs = latestDrugs;
        State.activeSpecialDrugs = latestDrugs.filter(d => String(d["啟用狀態"]).toUpperCase() === "Y");
        rebuildSpecialDrugMenus();
        renderSpecialDrugManageTable();
        populateExportDrugSelect();
      }
      document.getElementById("btn-clear-drug").click();
    } else {
      alert(`錯誤：${res.message}`);
    }

    btnSave.disabled = false;
    btnSave.innerText = "儲存特控藥品設定";
  });

  document.getElementById("btn-clear-drug")?.addEventListener("click", () => {
    drugForm.reset();
    document.getElementById("drug-code").removeAttribute("readonly");
    document.getElementById("drug-master-results")?.classList.add("d-none-important");
    currentCustomCategories = [];
    renderCustomCategories();
  });
});
