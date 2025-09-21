## Web Search MVP Plan

### Overview
- Goal: Enable reliable business lookup (name, address, phone, URL) and keep secrets server-side.
- Pattern: Realtime function tool in the browser → Next.js API route → external search provider → normalized results.

### Architecture
- Browser: Realtime agent calls `webSearch` tool; tool returns `backgroundResult`.
- Server: `POST /api/search` validates inputs, calls provider (Tavily/SerpAPI/Bing) with server API key, normalizes results.
- Optional: `webResearch` tool (via `/api/responses` + hosted `web_search`) for narrative answers with citations.

### Server API (Next.js)

- File: `src/app/api/search/route.ts`
- Runtime: `export const runtime = 'nodejs'`
- Input (Zod):
  - `query: string` (min length 3)
  - `location?: string`
  - `maxResults?: number` (1–10; default 5)
- Behavior:
  - Select provider via `process.env.SEARCH_PROVIDER` (`tavily` default; `serpapi`/`bing` later).
  - Call provider with server-side API key.
  - Normalize output to:
    - `{ title, url, address, phone, snippet, source }[]`
  - Return `{ provider, results }`
- Safety:
  - Rate limit (5/min per IP).
  - Request timeout (e.g., 10s) and single retry on 429/5xx with backoff.
  - Minimal logs; no secrets in logs; sanitize query.
  - 500 on missing keys or provider failure.

### Realtime Tool (browser)

- File: `src/app/tools/webSearch.ts`
- Definition:
  - Name: `webSearch`
  - Description: "Search for businesses and return name, address, phone, and URL."
  - Params (Zod): `{ query: string, location?: string, maxResults?: number }`
- Execute:
  - `fetch('/api/search', { method: 'POST', body: JSON.stringify(params) })`
  - On success, `return backgroundResult(data)` to avoid blocking speech.
  - No secrets; thin wrapper.

### Agent Updates

- File: `src/app/page.tsx`
- Add `webSearch` to tools array.
- Update instructions:
  - "Use `webSearch` to find 3–5 options. Present name, address, phone briefly. Ask which to call next."
  - "When calling, use `makePhoneCall` with `businessName`, `objective`, `questions`, and optional persona/callerName."
  - "Announce before running tools, e.g., 'One moment while I look that up.'"

### Provider Configuration

- Env:
  - `SEARCH_PROVIDER=tavily` (default)
  - `TAVILY_API_KEY=...` (or `SERPAPI_KEY` for SerpAPI, etc.)
- API returns `{ provider, results }` for transparency/debugging.

### Optional (deferred)

- `webResearch` tool for cited summaries (not for phone/address):
  - Browser tool calls `/api/responses` with:
    - `{ tools: [{ type: 'web_search', filters?, user_location? }], input: query }`
  - Use for news/policy; keep `webSearch` for business lookup.

### Non-Goals (MVP)

- No provider calls from the browser; no client-stored secrets.
- No multi-provider aggregation/ranking/caching.
- No deep agentic search loops (open_page/find_in_page).
- No DB persistence for search results.

### Security & Ops

- All secrets on server; `runtime = 'nodejs'` on API route.
- Zod validation on inputs; limit `maxResults`.
- Rate limiting; safe logs; 5xx masking for provider errors.
- Timeouts and single retry with backoff on server.

### Testing

1. Set env:
   - `SEARCH_PROVIDER=tavily`
   - `TAVILY_API_KEY=...`
2. Start app: `npm run dev`
3. In the UI: "Find gluten-free pizza near me."
   - Expect 3–5 results with name/address/phone.
4. Select one; "Call this place…"
   - Ensure `makePhoneCall` payload includes `businessName`, `objective`, `questions`.
5. Verify status polling and (optionally) cancel flow.

### Future Enhancements

- Add domain allowlists (optional param) passed through to provider/Responses when present.
- Basic in-memory caching (1–5 min) if rate limits or latency become issues.
- Additional providers by extending the server switch.