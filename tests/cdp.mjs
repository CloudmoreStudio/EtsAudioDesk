import fs from "node:fs";

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitFor(fn, label, timeout = 15000, interval = 150) {
  const started = Date.now();
  let lastError = null;
  while (Date.now() - started < timeout) {
    try {
      const result = await fn();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await sleep(interval);
  }
  throw new Error(`等待超时：${label}${lastError ? `（${lastError.message}）` : ""}`);
}

export class CdpClient {
  constructor(webSocketDebuggerUrl) {
    this.socket = new WebSocket(webSocketDebuggerUrl);
    this.nextId = 0;
    this.pending = new Map();
    this.closed = false;
    this.socket.onmessage = (event) => {
      let message;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (!message.id || !this.pending.has(message.id)) return;
      const { resolve, reject } = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (message.error) {
        reject(
          new Error(
            `${message.error.message || "CDP error"}${message.error.data ? `: ${message.error.data}` : ""}`
          )
        );
      } else {
        resolve(message.result || {});
      }
    };
    this.socket.onclose = () => {
      this.closed = true;
      for (const { reject } of this.pending.values()) {
        reject(new Error("CDP 连接已关闭"));
      }
      this.pending.clear();
    };
    this.socket.onerror = () => {
      for (const { reject } of this.pending.values()) {
        reject(new Error("CDP WebSocket 连接失败"));
      }
      this.pending.clear();
    };
  }

  static async connect(port, timeout = 15000) {
    const version = await waitFor(async () => {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/json/version`);
        return response.ok ? response.json() : null;
      } catch {
        return null;
      }
    }, "Chromium 调试端口", timeout, 200);
    const client = new CdpClient(version.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("CDP open 超时")), 5000);
      client.socket.onopen = () => {
        clearTimeout(timer);
        resolve();
      };
      client.socket.onerror = () => {
        clearTimeout(timer);
        reject(new Error("CDP 无法连接"));
      };
    });
    return client;
  }

  send(method, params = {}, sessionId) {
    if (this.closed) return Promise.reject(new Error("CDP 连接已关闭"));
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const message = { id, method, params };
      if (sessionId) message.sessionId = sessionId;
      try {
        this.socket.send(JSON.stringify(message));
      } catch (error) {
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  close() {
    if (!this.closed) this.socket.close();
    this.closed = true;
  }
}

export async function evaluate(client, sessionId, expression) {
  const response = await client.send(
    "Runtime.evaluate",
    {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true
    },
    sessionId
  );
  if (response.exceptionDetails) {
    const detail =
      response.exceptionDetails.exception && response.exceptionDetails.exception.description
        ? response.exceptionDetails.exception.description
        : response.exceptionDetails.text;
    throw new Error(`页面脚本异常：${detail} :: ${String(expression).slice(0, 180)}`);
  }
  return response.result ? response.result.value : undefined;
}

export async function attach(client, targetId) {
  const result = await client.send("Target.attachToTarget", {
    targetId,
    flatten: true
  });
  return result.sessionId;
}

export async function createPage(client, { url, width, height } = {}) {
  const { targetId } = await client.send("Target.createTarget", { url: "about:blank" });
  const sessionId = await attach(client, targetId);
  await client.send("Page.enable", {}, sessionId);
  await client.send("Runtime.enable", {}, sessionId);
  if (width && height) {
    await client.send(
      "Emulation.setDeviceMetricsOverride",
      { width, height, deviceScaleFactor: 1, mobile: false },
      sessionId
    );
  }
  if (url) await navigate(client, sessionId, url);
  return { targetId, sessionId };
}

export async function navigate(client, sessionId, url) {
  const result = await client.send("Page.navigate", { url }, sessionId);
  if (result.errorText) throw new Error(`导航失败：${result.errorText} (${url})`);
  await waitFor(
    async () =>
      (await evaluate(client, sessionId, "document.readyState").catch(() => "")) === "complete",
    `页面加载 ${url}`,
    15000
  );
  await sleep(100);
}

export async function captureScreenshot(client, sessionId, filePath) {
  const { data } = await client.send(
    "Page.captureScreenshot",
    { format: "png", fromSurface: true, captureBeyondViewport: false },
    sessionId
  );
  fs.writeFileSync(filePath, Buffer.from(data, "base64"));
}

export async function clickByMouse(client, sessionId, selector, index = 0) {
  const point = await evaluate(
    client,
    sessionId,
    `(() => {
      const nodes = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
      const el = nodes[${Number(index)}];
      if (!el) return { error: "not found" };
      el.scrollIntoView({ block: "center", inline: "center" });
      const rect = el.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height };
    })()`
  );
  if (point.error) throw new Error(`找不到可点击元素：${selector} [${index}]`);
  if (point.width < 1 || point.height < 1) {
    throw new Error(`元素尺寸为 0，无法点击：${selector} [${index}]`);
  }
  await client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y }, sessionId);
  await client.send(
    "Input.dispatchMouseEvent",
    { type: "mousePressed", x: point.x, y: point.y, button: "left", buttons: 1, clickCount: 1 },
    sessionId
  );
  await client.send(
    "Input.dispatchMouseEvent",
    { type: "mouseReleased", x: point.x, y: point.y, button: "left", buttons: 0, clickCount: 1 },
    sessionId
  );
}
