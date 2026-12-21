import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchPublicUrl,
  resolvePublicAddresses,
  validatePublicUrl,
} from "@/lib/server-url-safety.server";

function dnsError(code: string) {
  return Object.assign(new Error(code), { code });
}

describe("server URL safety", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("accepts a DNS name with only an IPv4 record", async () => {
    await expect(
      resolvePublicAddresses("news.example.org", {
        resolve4: vi.fn().mockResolvedValue(["8.8.8.8"]),
        resolve6: vi.fn().mockRejectedValue(dnsError("ENODATA")),
      }),
    ).resolves.toEqual(["8.8.8.8"]);
  });

  it("accepts a DNS name with only an IPv6 record", async () => {
    await expect(
      resolvePublicAddresses("news.example.org", {
        resolve4: vi.fn().mockRejectedValue(dnsError("ENODATA")),
        resolve6: vi.fn().mockResolvedValue(["2001:4860:4860::8888"]),
      }),
    ).resolves.toEqual(["2001:4860:4860::8888"]);
  });

  it("rejects a hostname if any DNS answer is private", async () => {
    const lookup = vi.fn().mockResolvedValue(["8.8.8.8", "10.0.0.5"]);
    await expect(validatePublicUrl("https://news.example.org/", 1000, lookup)).rejects.toThrow(
      /non-publik/,
    );
  });

  it("validates every redirect destination before following it", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(null, { status: 302, headers: { location: "http://127.0.0.1/private" } }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      fetchPublicUrl("https://news.example.org/", {
        lookup: async () => ["8.8.8.8"],
      }),
    ).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports the final validated URL after following redirects", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "/final" } }))
      .mockResolvedValueOnce(new Response("article"));
    vi.stubGlobal("fetch", fetchMock);
    const onFinalUrl = vi.fn();

    const response = await fetchPublicUrl("https://news.example.org/start", {
      lookup: async () => ["8.8.8.8"],
      onFinalUrl,
    });
    await response.text();

    expect(onFinalUrl).toHaveBeenCalledOnce();
    expect(onFinalUrl).toHaveBeenCalledWith("https://news.example.org/final");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects oversized responses from the declared content length", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("too large", { headers: { "content-length": "9" } })),
    );

    await expect(
      fetchPublicUrl("https://news.example.org/", {
        lookup: async () => ["8.8.8.8"],
        maxResponseBytes: 4,
      }),
    ).rejects.toThrow(/ukuran respons/i);
  });

  it("enforces the size limit while streaming a body without content length", async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(5));
        controller.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body)));

    const response = await fetchPublicUrl("https://news.example.org/", {
      lookup: async () => ["8.8.8.8"],
      maxResponseBytes: 4,
    });
    await expect(response.arrayBuffer()).rejects.toThrow(/ukuran respons/i);
  });

  it("keeps the timeout active while a response body is being read", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((_url, options) => {
        const body = new ReadableStream({
          start(controller) {
            options.signal.addEventListener("abort", () => {
              controller.error(new Error("aborted"));
            });
          },
        });
        return Promise.resolve(new Response(body));
      }),
    );

    const response = await fetchPublicUrl("https://news.example.org/", {
      lookup: async () => ["8.8.8.8"],
      timeoutMs: 20,
    });
    await expect(response.text()).rejects.toThrow();
  });
});
