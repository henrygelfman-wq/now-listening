import { bindings } from "./bindings.server";

// Everything is stored under the signed-in account, so opening the site up never exposes one person's planner to another.
const PATH = /^(config|tasks|school|classes|goals|habits|days|workouts|film)\/[\w-]{1,80}$/;
const MAX_DOC = 256 * 1024;
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

async function whoami(): Promise<{ id: string } | { fail: Response }> {
  const r = await fetch("https://fnf.internal/user");
  if (r.status === 401 || r.status === 403) return { fail: json({ error: "signin" }, 401) };
  if (!r.ok) return { fail: json({ error: "account" }, 502) };
  const body = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  const raw = body?.id ?? body?.user_id ?? body?.userId ?? body?.sub ?? body?.email;
  if ((typeof raw !== "string" && typeof raw !== "number") || raw === "") {
    // Field names only, never values.
    console.error("account profile has no id; fields:", Object.keys(body ?? {}).join(","));
    return { fail: json({ error: "account_id" }, 502) };
  }
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("planner:" + raw));
  return { id: [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 40) };
}

type Row = { path: string; data: string | null; rev: number };
const out = (rows: Row[]) => rows.map((x) => [x.path, x.data === null ? null : JSON.parse(x.data), x.rev]);

export async function readData(request: Request) {
  if (request.headers.get("x-planner") !== "1") return json({ error: "bad_request" }, 400);
  const me = await whoami();
  if ("fail" in me) return me.fail;
  const db = bindings().DB;
  if (!db) return json({ error: "storage" }, 503);
  const since = Math.max(0, Number(new URL(request.url).searchParams.get("since")) || 0);
  const load = () =>
    db.batch<Row>([
      db.prepare("SELECT '' AS path, NULL AS data, rev FROM revs WHERE user_id = ?").bind(me.id),
      db.prepare("SELECT path, data, rev FROM docs WHERE user_id = ? AND rev > ? ORDER BY rev").bind(me.id, since),
    ]);
  let [rev, docs] = await load();
  if (!rev.results.length) {
    // First visit. Only the very first account receives the planner that was moved here from the earlier version.
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO revs (user_id, rev) VALUES (?, 1)").bind(me.id),
      db.prepare("UPDATE docs SET user_id = ?, rev = 1 WHERE user_id = 'import' AND (SELECT COUNT(*) FROM revs) = 1").bind(me.id),
    ]);
    [rev, docs] = await load();
  }
  return json({ u: me.id, rev: rev.results[0]?.rev ?? 0, docs: out(docs.results) });
}

export async function writeData(request: Request) {
  if (request.headers.get("x-planner") !== "1" || request.headers.get("sec-fetch-site") === "cross-site")
    return json({ error: "bad_request" }, 400);
  const me = await whoami();
  if ("fail" in me) return me.fail;
  const db = bindings().DB;
  if (!db) return json({ error: "storage" }, 503);
  const body = (await request.json().catch(() => null)) as { u?: unknown; writes?: unknown } | null;
  if (body?.u !== me.id) return json({ wrong: true }, 409);
  const list = body.writes;
  if (!Array.isArray(list) || !list.length || list.length > 40) return json({ error: "bad_request" }, 400);
  const writes: { p: string; v: string | null; r: number }[] = [];
  for (const w of list as Record<string, unknown>[]) {
    const v = w?.v === null ? null : typeof w?.v === "object" && !Array.isArray(w.v) ? JSON.stringify(w.v) : undefined;
    if (typeof w?.p !== "string" || !PATH.test(w.p) || v === undefined || !Number.isInteger(w.r)) return json({ error: "bad_request" }, 400);
    if (v && v.length > MAX_DOC) return json({ error: "too_large" }, 413);
    writes.push({ p: w.p, v, r: w.r as number });
  }
  // One transaction. A write lands only if this device had seen the latest version; otherwise the newer copy goes back to be merged.
  const res = await db.batch<Row>([
    db.prepare("INSERT INTO revs (user_id, rev) VALUES (?, 2) ON CONFLICT(user_id) DO UPDATE SET rev = rev + 1 RETURNING rev").bind(me.id),
    ...writes.map((w) =>
      db
        .prepare(
          "INSERT INTO docs (user_id, path, data, rev) SELECT ?1, ?2, ?3, (SELECT rev FROM revs WHERE user_id = ?1) " +
            "WHERE COALESCE((SELECT rev FROM docs WHERE user_id = ?1 AND path = ?2), 0) = ?4 " +
            "ON CONFLICT(user_id, path) DO UPDATE SET data = excluded.data, rev = excluded.rev",
        )
        .bind(me.id, w.p, w.v, w.r),
    ),
    db
      .prepare(`SELECT path, data, rev FROM docs WHERE user_id = ? AND path IN (${writes.map(() => "?").join(",")})`)
      .bind(me.id, ...writes.map((w) => w.p)),
  ]);
  return json({ rev: res[0].results[0].rev, docs: out(res[res.length - 1].results) });
}
