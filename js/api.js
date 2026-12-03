// js/api.js

async function fetchData(action, params = {}) {
  try {
    const query = new URLSearchParams({ action, ...params, t: Date.now() });
    const response = await fetch(`${WORKER_API_URL}?${query.toString()}`, {
      method: "GET",
      cache: "no-store"
    });
    const result = await response.json();
    if (result.status === "success") return result.data;
    console.error(`GET ${action} 錯誤:`, result.message);
    return null;
  } catch (error) {
    console.error(`API 連線錯誤 (${action}):`, error);
    return null;
  }
}

async function postData(action, dataObj) {
  try {
    const response = await fetch(WORKER_API_URL, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json;charset=utf-8" },
      body: JSON.stringify({ action, data: dataObj })
    });
    return await response.json();
  } catch (error) {
    console.error(`POST ${action} 錯誤:`, error);
    return { status: "error", message: "網路連線異常" };
  }
}
