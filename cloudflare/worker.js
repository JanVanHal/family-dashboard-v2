/* Zero-OAuth Family Dashboard Sync Worker (Cloudflare Workers + KV)
 * Bind a KV namespace named `SYNC_KV` in Worker Settings -> Variables & Secrets.
 */

const ARRAY_TABLES = [
  "events",
  "shop",
  "chores",
  "todos",
  "messages",
  "members",
  "info",
  "favourites",
  "budget",
  "imports"
];

const SCALAR_FIELDS = ["dashboardName", "place", "palette", "theme", "layout"];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Sync-Key"
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS }
  });
}

function itemStamp(item) {
  return Math.max(Number(item?.updatedAt) || 0, Number(item?.deletedAt) || 0);
}

function mergeArray(existing = [], incoming = []) {
  const map = new Map();
  for (const item of existing) {
    if (item && item.id) map.set(String(item.id), item);
  }
  for (const item of incoming) {
    if (!item || !item.id) continue;
    const id = String(item.id);
    const prev = map.get(id);
    if (!prev || itemStamp(item) >= itemStamp(prev)) {
      map.set(id, item);
    }
  }
  return Array.from(map.values());
}

function mergeMeals(existing = {}, incoming = {}) {
  const out = { ...(existing && typeof existing === "object" ? existing : {}) };
  if (!incoming || typeof incoming !== "object") return out;
  for (const [key, val] of Object.entries(incoming)) {
    if (!val || typeof val !== "object") continue;
    const prev = out[key];
    if (!prev || itemStamp(val) >= itemStamp(prev)) {
      out[key] = val;
    }
  }
  return out;
}

function mergeData(existing = {}, incoming = {}) {
  const merged = {};
  for (const table of ARRAY_TABLES) {
    merged[table] = mergeArray(existing[table], incoming[table]);
  }
  merged.meals = mergeMeals(existing.meals, incoming.meals);

  const prevTs = existing._fieldTs && typeof existing._fieldTs === "object" ? existing._fieldTs : {};
  const nextTs = incoming._fieldTs && typeof incoming._fieldTs === "object" ? incoming._fieldTs : {};
  const mergedTs = { ...prevTs };

  for (const field of SCALAR_FIELDS) {
    const r = Number(prevTs[field]) || 0;
    const l = Number(nextTs[field]) || 0;
    if (l >= r && incoming[field] !== undefined) {
      merged[field] = incoming[field];
      mergedTs[field] = l || Date.now();
    } else if (existing[field] !== undefined) {
      merged[field] = existing[field];
      mergedTs[field] = r;
    }
  }
  merged._fieldTs = mergedTs;
  return merged;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return jsonResponse({ ok: true });
    }

    if (url.pathname !== "/sync") {
      return jsonResponse({ error: "Not found" }, 404);
    }

    const syncKey = (request.headers.get("X-Sync-Key") || "").trim();
    if (syncKey.length < 6) {
      return jsonResponse({ error: "Missing or short X-Sync-Key (min 6 chars)" }, 400);
    }

    const kvKey = `sync:${syncKey}`;

    if (request.method === "GET") {
      const stored = await env.SYNC_KV.get(kvKey, "json");
      if (!stored) {
        return jsonResponse({ exists: false, revision: 0, updatedAt: 0, data: null });
      }
      return jsonResponse({
        exists: true,
        revision: stored.revision || 1,
        updatedAt: stored.updatedAt || 0,
        data: stored.data || {}
      });
    }

    if (request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "Invalid JSON body" }, 400);
      }

      const stored = (await env.SYNC_KV.get(kvKey, "json")) || { revision: 0, data: {} };
      const mergedData = mergeData(stored.data || {}, body?.data || {});
      const revision = (Number(stored.revision) || 0) + 1;
      const updatedAt = Date.now();

      await env.SYNC_KV.put(kvKey, JSON.stringify({ revision, updatedAt, data: mergedData }));
      return jsonResponse({ ok: true, revision, updatedAt, data: mergedData });
    }

    if (request.method === "DELETE") {
      await env.SYNC_KV.delete(kvKey);
      return jsonResponse({ ok: true, cleared: true });
    }

    return jsonResponse({ error: "Method not allowed" }, 405);
  }
};
