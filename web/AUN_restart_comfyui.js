import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

// Adds a top-level "Restart ComfyUI" command to the Comfy menu. It calls the
// ComfyUI-Manager reboot endpoint directly, then waits for the server to come
// back and reloads the page. Supports both the classic and v2 Manager routes.

const COMMAND_ID = "AUN.Comfy.Restart";
const REBOOT_ROUTES = ["/manager/reboot", "/v2/manager/reboot"];
let restarting = false;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postReboot(route) {
  return api.fetchApi(route, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: "{}",
  });
}

async function isServerBack() {
  const urls = [api.apiURL("/system_stats"), "/system_stats"];
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) return true;
    } catch (_) {}
  }
  return false;
}

async function waitForRestartAndReload(timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs;
  await delay(1200);
  while (Date.now() < deadline) {
    if (await isServerBack()) {
      location.reload();
      return;
    }
    await delay(1500);
  }
  restarting = false;
}

async function restartComfyUI() {
  if (restarting) return;
  restarting = true;
  let started = false;
  let lastMessage = "";
  for (const route of REBOOT_ROUTES) {
    try {
      const res = await postReboot(route);
      if (res.ok || res.status === 204) {
        started = true;
        break;
      }
      if (res.status === 404 || res.status === 405) continue;
      let detail = "";
      try {
        detail = (await res.text()).trim();
      } catch (_) {}
      lastMessage = detail || `HTTP ${res.status}`;
      if (res.status === 400 || res.status === 403) break;
    } catch (err) {
      // Manager may drop the HTTP connection while the server restarts.
      started = true;
      break;
    }
  }
  if (!started) {
    restarting = false;
    window.alert(
      `Could not restart ComfyUI: ${
        lastMessage || "ComfyUI-Manager reboot endpoint unavailable"
      }`,
    );
    return;
  }
  waitForRestartAndReload();
}

app.registerExtension({
  name: "AUN.RestartComfyUI",
  commands: [
    {
      id: COMMAND_ID,
      label: "Restart ComfyUI",
      menubarLabel: "Restart ComfyUI",
      icon: "pi pi-refresh",
      tooltip: "Restart the ComfyUI server",
      function: () => restartComfyUI(),
    },
  ],
  menuCommands: [
    {
      path: [],
      commands: [COMMAND_ID],
    },
  ],
});
