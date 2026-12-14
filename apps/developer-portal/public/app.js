(function () {
  var API_BASE = (window.location.pathname.indexOf("/portal") === 0)
    ? ""
    : "http://localhost:5000";

  function token() {
    return localStorage.getItem("portal_token") || "";
  }

  function authHeaders(extra) {
    var headers = Object.assign({}, extra || {});
    if (token()) headers["Authorization"] = "Bearer " + token();
    return headers;
  }

  function show(id, value) {
    document.getElementById(id).textContent =
      typeof value === "string" ? value : JSON.stringify(value, null, 2);
  }

  async function api(path, options) {
    var res = await fetch(API_BASE + path, options || {});
    var text = await res.text();
    try {
      return { status: res.status, body: JSON.parse(text) };
    } catch (e) {
      return { status: res.status, body: text };
    }
  }

  var tokenInput = document.getElementById("token");
  tokenInput.value = token();
  document.getElementById("auth-status").textContent = token() ? "Token saved." : "";

  document.getElementById("save-token").addEventListener("click", function () {
    localStorage.setItem("portal_token", tokenInput.value.trim());
    document.getElementById("auth-status").textContent = "Token saved.";
  });

  document.getElementById("load-overview").addEventListener("click", async function () {
    var result = await api("/analytics/overview", { headers: authHeaders() });
    show("overview-output", result);
  });

  document.getElementById("load-apis").addEventListener("click", async function () {
    var result = await api("/apis/published", { headers: authHeaders() });
    show("apis-output", result);
  });

  document.getElementById("load-keys").addEventListener("click", async function () {
    var result = await api("/api-keys", { headers: authHeaders() });
    show("keys-output", result);
  });

  document.getElementById("load-subscription").addEventListener("click", async function () {
    var orgId = document.getElementById("sub-org").value.trim();
    if (!orgId) {
      show("subscription-output", "Enter an organization ID first.");
      return;
    }
    var result = await api("/billing/subscriptions/organization/" + orgId, {
      headers: authHeaders(),
    });
    show("subscription-output", result);
  });

  document.getElementById("pg-send").addEventListener("click", async function () {
    var method = document.getElementById("pg-method").value;
    var path = document.getElementById("pg-path").value.trim() || "/analytics/overview";
    var bodyText = document.getElementById("pg-body").value.trim();
    var options = { method: method, headers: authHeaders() };
    if (bodyText && method !== "GET" && method !== "HEAD") {
      options.headers["Content-Type"] = "application/json";
      options.body = bodyText;
    }
    try {
      var result = await api(path, options);
      show("pg-output", result);
    } catch (error) {
      show("pg-output", "Request failed: " + error.message);
    }
  });
})();
