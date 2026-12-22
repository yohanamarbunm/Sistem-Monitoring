# SISHUM article-fetch security boundary

## Status

Article content extraction uses server-side direct HTTP through
`fetchPublicUrl`; it does not call the Apify Website Content Crawler and does
not configure Apify Proxy or another proxy. Apify Google News Scraper remains
the discovery provider.

The direct-fetch helper validates public HTTP/HTTPS URLs, performs DNS A/AAAA
preflight checks, follows redirects manually only after validating each target,
and enforces redirect, timeout, and response-size limits. This does not fully
resolve SSRF: the Worker-compatible `fetch` runtime resolves the hostname again
and cannot pin its connection to the addresses SISHUM checked. DNS rebinding is
therefore still possible. The implementation also cannot guarantee that every
publisher permits direct requests or returns a complete article.

Before claiming SSRF is resolved, use an approved egress control that performs
DNS resolution and the outbound connection as one controlled operation. It
must reject private and special-use A/AAAA addresses, bind the connection to a
validated address while preserving host and TLS behavior, validate every
redirect before following it, and enforce response-size and timeout limits.
Verify that control in the actual deployment runtime. Do not bypass CAPTCHA,
access controls, or publisher restrictions.

## Retrying article extraction

The retry action uses candidate URLs already present in the browser tab and
does not launch Google News search, create an Apify search run, or fetch a
search dataset again. The server still validates URLs and applies historical
deduplication, relevance, publication-date, and verified-insert checks.

Retry candidates are stored in the current tab's `sessionStorage` so they can
be recovered after reload in that tab. This is not durable server storage:
closing the tab/session or switching devices loses candidates that were never
inserted. If a candidate is unavailable, the application cannot recreate it
without running discovery again. No database schema change is made.

Direct fetches and all their results remain subject to normal site responses:
403, 429, server errors, timeouts, oversized responses, and pages that expose
only summaries are reported without treating a summary as full article text.
Mock tests do not verify live-site accessibility or the production network
boundary.
