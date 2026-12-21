import { resolve4, resolve6 } from "node:dns/promises";
import { isPublicArticleUrl } from "./news-discovery";

const MAX_REDIRECTS = 5;
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const NO_ADDRESS_CODES = new Set(["ENODATA", "ENOTFOUND", "EAI_NODATA"]);

export async function resolvePublicAddresses(hostname, resolvers = { resolve4, resolve6 }) {
  const [ipv4, ipv6] = await Promise.allSettled([
    resolvers.resolve4(hostname),
    resolvers.resolve6(hostname),
  ]);
  const results = [ipv4, ipv6];
  const addresses = [];

  for (const result of results) {
    if (result.status === "fulfilled") {
      addresses.push(...result.value);
    } else if (!NO_ADDRESS_CODES.has(result.reason?.code)) {
      throw new Error("DNS lookup URL gagal.");
    }
  }

  if (addresses.length === 0) {
    throw new Error("Hostname URL tidak memiliki alamat DNS.");
  }
  return addresses;
}

function withTimeout(promise, timeoutMs, message) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function validatePublicUrl(value, timeoutMs = 12000, lookup = resolvePublicAddresses) {
  if (!isPublicArticleUrl(value)) {
    throw new Error("URL tidak valid atau mengarah ke jaringan privat.");
  }

  const url = new URL(value);
  if (url.hostname.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(url.hostname)) {
    return url.toString();
  }

  const addresses = await withTimeout(
    lookup(url.hostname),
    timeoutMs,
    "DNS lookup URL melewati batas waktu.",
  );
  if (
    addresses.some(
      (address) =>
        !isPublicArticleUrl(`http://${address.includes(":") ? `[${address}]` : address}/`),
    )
  ) {
    throw new Error("Hostname URL mengarah ke alamat non-publik.");
  }
  // This is a DNS preflight only. Standard fetch resolves the hostname again and cannot pin
  // its connection to these checked addresses in the current Worker-compatible runtime.
  return url.toString();
}

function createBoundedBody(response, controller, timeout, maxBytes) {
  const reader = response.body.getReader();
  let receivedBytes = 0;
  let settled = false;
  const clearDeadline = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timeout);
  };

  const body = new ReadableStream({
    async pull(streamController) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          clearDeadline();
          streamController.close();
          return;
        }
        receivedBytes += value.byteLength;
        if (receivedBytes > maxBytes) {
          controller.abort();
          await reader.cancel();
          clearDeadline();
          streamController.error(new Error("Ukuran respons melebihi batas."));
          return;
        }
        streamController.enqueue(value);
      } catch (error) {
        clearDeadline();
        streamController.error(error);
      }
    },
    async cancel(reason) {
      controller.abort();
      clearDeadline();
      await reader.cancel(reason);
    },
  });

  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

export async function fetchPublicUrl(value, options = {}) {
  const timeoutMs = options.timeoutMs ?? 12000;
  const maxBytes = options.maxResponseBytes ?? MAX_RESPONSE_BYTES;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;
  const lookup = options.lookup ?? resolvePublicAddresses;
  let current = await validatePublicUrl(value, timeoutMs, lookup);

  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
    await validatePublicUrl(current, timeoutMs, lookup);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(current, {
        method: options.method,
        headers: options.headers,
        body: options.body,
        redirect: "manual",
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }

    if (response.status >= 300 && response.status < 400) {
      clearTimeout(timeout);
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (!location) throw new Error("Redirect tidak memiliki lokasi tujuan.");
      if (redirectCount === maxRedirects) throw new Error("Jumlah redirect melebihi batas.");
      current = await validatePublicUrl(new URL(location, current).toString(), timeoutMs, lookup);
      continue;
    }

    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > maxBytes) {
      controller.abort();
      clearTimeout(timeout);
      await response.body?.cancel();
      throw new Error("Ukuran respons melebihi batas.");
    }
    options.onFinalUrl?.(current);
    if (!response.body) {
      clearTimeout(timeout);
      return response;
    }
    return createBoundedBody(response, controller, timeout, maxBytes);
  }

  throw new Error("Permintaan URL tidak dapat diselesaikan.");
}
