// Avisos push de Rodalies: se ejecuta cada 2 min (pg_cron) y avisa de retrasos, cancelaciones e incidencias
// en los favoritos de cada usuario. Los secretos (VAPID, clave del cron) viven en la tabla privada app_secrets.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const BASE = "https://tinetix-16.github.io/Rodalies/";
const UP = {
  "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1",
  accept: "application/json,*/*",
};
// deno-lint-ignore no-explicit-any
type A = any;
let ST: A = null, STAT = 0;
async function statics() {
  if (ST && Date.now() - STAT < 3 * 3600e3) return ST;
  const h = Math.floor(Date.now() / 3600e3);
  const [meta, trips, pats] = await Promise.all(
    ["meta.json", "trips.json", "patterns.json"].map((f) => fetch(BASE + f + "?h=" + h).then((r) => r.json())),
  );
  ST = { meta, trips, pats };
  STAT = Date.now();
  return ST;
}
function madridParts(ms: number) {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const o: A = {};
  p.forEach((x) => (o[x.type] = x.value));
  return o;
}
function mdMin(epoch: number, date: string) {
  const o = madridParts(epoch * 1000);
  const ld = Date.UTC(+o.year, +o.month - 1, +o.day) / 864e5;
  const sd = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 864e5;
  return (ld - sd) * 1440 + (+o.hour) * 60 + (+o.minute) + (+o.second) / 60;
}
function parseTrip(tid: string, rid: string) {
  let n: string | null = null, l: string | null = null;
  let m = /(\d{3,6})R([A-Z]*\d+[A-Z]*)$/.exec(tid || "");
  if (m) { n = m[1]; l = "R" + m[2]; } else { m = /(\d{4,6})$/.exec(tid || ""); if (m) n = m[1]; }
  if (rid) { const r = String(rid).replace(/^\d+T\d+/, ""); if (/^R/.test(r)) l = r; }
  return { n, l };
}
const norm = (s: string) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
async function getJson(path: string) {
  const r = await fetch("https://gtfsrt.renfe.com/" + path, { headers: UP });
  if (!r.ok) throw new Error(path + " HTTP " + r.status);
  return await r.json();
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: sec } = await sb.from("app_secrets").select("name,value");
  const S: A = {};
  (sec || []).forEach((r: A) => (S[r.name] = r.value));
  if (!S.cron_secret || req.headers.get("x-cron-secret") !== S.cron_secret) return new Response("forbidden", { status: 403 });
  const url = new URL(req.url);
  const dry = url.searchParams.get("dry") === "1";
  const testUser = url.searchParams.get("test");
  webpush.setVapidDetails(BASE, S.vapid_public, S.vapid_private);

  async function sendTo(uid: string, msgs: A[]) {
    const { data: subs } = await sb.from("push_subscriptions").select("*").eq("user_id", uid);
    let sent = 0;
    for (const s of subs || []) {
      for (const m of msgs) {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title: m.title, body: m.body, tag: m.tag || m.key, url: m.url || "/Rodalies/" }),
            { TTL: 900, urgency: "high" },
          );
          sent++;
        } catch (e: A) {
          if (e.statusCode === 404 || e.statusCode === 410) { await sb.from("push_subscriptions").delete().eq("id", s.id); break; }
        }
      }
    }
    return sent;
  }

  if (testUser) {
    const n = await sendTo(testUser, [{ title: "🚆 Rodalies", body: "Aviso de prueba: las notificaciones funcionan.", key: "test" + Date.now() }]);
    return Response.json({ test: true, sent: n });
  }

  const now = Date.now();
  const mp = madridParts(now);
  const date = `${mp.year}-${mp.month}-${mp.day}`;
  const nowMin = (+mp.hour) * 60 + (+mp.minute) + (+mp.second) / 60;
  const dow = new Date(date + "T12:00:00Z").getUTCDay() || 7;

  const { data: favs } = await sb.from("favorites").select("*").eq("notify", true);
  const todayFavs = (favs || []).filter((f: A) => !f.days || !f.days.length || f.days.includes(dow));
  if (!todayFavs.length) return Response.json({ favs: 0 });

  const { data: prefRows } = await sb.from("notif_prefs").select("*");
  const PR: A = {};
  (prefRows || []).forEach((r: A) => (PR[r.user_id] = r));
  const pf = (uid: string) => ({ delays: true, cancels: true, incidents: true, claims: true, qh_on: false, qh_from: 420, qh_to: 1320, qh_days: [1, 2, 3, 4, 5, 6, 7], delay_min: 10, ...(PR[uid] || {}) });

  const { meta, trips, pats: patList } = await statics();
  const pats: A = {};
  patList.forEach((q: A) => (pats[q[0]] = q[1]));
  const sv: A = {};
  (meta.dates[date] || []).forEach((s: string) => (sv[s] = 1));
  const list: A[] = [], byNum: A = {};
  trips.forEach((t: A) => {
    if (!sv[t[2]]) return;
    const p = pats[t[3]];
    const x = { n: t[0], l: t[1], p, dep: p[0][2], arr: p[p.length - 1][1] };
    list.push(x);
    (byNum[x.n] = byNum[x.n] || []).push(x);
  });
  const idx: A = {};
  meta.stops.forEach((s: A, i: number) => (idx[String(s[0])] = i));
  const byName: A = {};
  meta.stops.forEach((s: A, i: number) => { (byName[norm(s[1])] = byName[norm(s[1])] || []).push(i); });
  const sname = (i: number) => meta.stops[i][1];

  // Estado en vivo (misma lógica que la web)
  const live: A = {};
  const errs: string[] = [];
  let ntu = 0;
  try {
    const tu = await getJson("trip_updates.json");
    const nowS = now / 1000;
    for (const e of tu.entity || []) {
      const u = e.tripUpdate; if (!u || !u.trip) continue; ntu++;
      const pt = parseTrip(u.trip.tripId, u.trip.routeId);
      const c = pt.n ? byNum[pt.n] || [] : [];
      const x = c.find((q: A) => !pt.l || q.l === pt.l) || c[0];
      if (!x) continue;
      const rel = u.trip.scheduleRelationship || "SCHEDULED";
      const rec: A = (live[x.l + "|" + x.n] = { cancel: rel === "CANCELED" || rel === "CANCELLED", sd: {}, cur: null });
      let curSet = false, last: number | null = null;
      for (const s of u.stopTimeUpdate || []) {
        const si = s.stopId != null ? idx[String(s.stopId)] : null;
        const r = si != null ? x.p.find((q: A) => q[0] === si) : null;
        const a = s.arrival, d = s.departure;
        let dl: number | null = null;
        if (a && a.delay != null) dl = +a.delay / 60;
        else if (d && d.delay != null) dl = +d.delay / 60;
        else if (r && a && a.time != null) dl = mdMin(+a.time, date) - r[1];
        else if (r && d && d.time != null) dl = mdMin(+d.time, date) - r[2];
        if (dl == null) continue;
        if (si != null) rec.sd[si] = dl;
        last = dl;
        const te = +((d && d.time) || (a && a.time) || 0);
        if (!curSet && te >= nowS - 60) { rec.cur = dl; curSet = true; }
      }
      if (!curSet && last != null) rec.cur = last;
    }
  } catch (e: A) { errs.push(String(e.message || e)); }

  // Incidencias
  const alerts: A[] = [];
  try {
    const al = await getJson("alerts.json");
    const nowS = now / 1000;
    const tr = (t: A) => (t?.translation?.find((x: A) => String(x.language || "").startsWith("es"))?.text) || t?.translation?.[0]?.text || "";
    for (const e of al.entity || []) {
      const a = e.alert; if (!a) continue;
      const per = a.activePeriod || [];
      if (per.length && !per.some((p: A) => (!p.start || +p.start <= nowS) && (!p.end || +p.end >= nowS))) continue;
      const lines = new Set<string>();
      for (const ie of a.informedEntity || []) {
        let l: string | null = null;
        const rid = ie.routeId || ie.trip?.routeId;
        if (rid) { const r = String(rid).replace(/^\d+T\d+/, ""); if (/^R/.test(r)) l = r; }
        if (!l && ie.trip?.tripId) l = parseTrip(ie.trip.tripId, "").l;
        if (l) lines.add(l);
      }
      const head = tr(a.headerText) || tr(a.descriptionText);
      if (head && lines.size) alerts.push({ id: String(e.id || head.slice(0, 40)), lines, text: head });
    }
  } catch (e: A) { errs.push(String(e.message || e)); }

  const delayAt = (x: A, k: number) => {
    const r = live[x.l + "|" + x.n]; if (!r) return null;
    let d: number | null = null;
    for (let q = 0; q <= k && q < x.p.length; q++) { const v = r.sd[x.p[q][0]]; if (v != null) d = v; }
    return d;
  };
  const stat = (x: A) => {
    const r = live[x.l + "|" + x.n];
    if (!r) return { cancel: false, d: 0 };
    return { cancel: !!r.cancel, d: r.cur != null ? Math.round(r.cur) : 0 };
  };
  const hh = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;

  // Mensajes por usuario
  const byUser: A = {};
  const push = (uid: string, m: A) => ((byUser[uid] = byUser[uid] || []).push(m));
  const linesOf: A = {};
  const addLines = (uid: string, ls: string[]) => { const s = (linesOf[uid] = linesOf[uid] || new Set()); ls.forEach((l) => s.add(l)); };

  for (const f of todayFavs) {
    const P = pf(f.user_id);
    const md = P.delay_min || 10;
    if (f.kind === "train") {
      for (const x of (byNum[f.train_num] || []).filter((q: A) => !f.line || q.l === f.line)) {
        addLines(f.user_id, [x.l]);
        const st = stat(x);
        if (nowMin > x.arr + Math.max(st.d, 0) + 15) continue;
        const nm = `Tren ${x.n} (${x.l}) ${sname(x.p[0][0])} → ${sname(x.p[x.p.length - 1][0])}`;
        if (st.cancel) { if (P.cancels) push(f.user_id, { key: `${f.id}|${date}|${x.l}|${x.n}|C`, title: "🚫 Tren cancelado", body: `${nm}, ${hh(x.dep)}` }); }
        else if (st.d >= md && P.delays) push(f.user_id, { key: `${f.id}|${date}|${x.l}|${x.n}|D${Math.floor(st.d / 10) * 10}`, title: `⏱ Retraso de ${st.d} min`, body: `${nm}, sale a las ${hh(x.dep)}` });
      }
    } else if (f.kind === "route") {
      const os = new Set(byName[norm(f.origin)] || []), ds = f.dest ? new Set(byName[norm(f.dest)] || []) : null;
      const found: A[] = [];
      for (const x of list) {
        if (f.line && x.l !== f.line) continue;
        for (let k = 0; k < x.p.length - 1; k++) {
          if (!os.has(x.p[k][0])) continue;
          let j = -1;
          if (ds) { for (let q = k + 1; q < x.p.length; q++) if (ds.has(x.p[q][0])) { j = q; break; } if (j < 0) continue; }
          const t = x.p[k][2];
          addLines(f.user_id, [x.l]);
          const d = delayAt(x, k) ?? 0;
          if (t + Math.max(d, 0) < nowMin - 2 || t > nowMin + 120) break;
          const st = stat(x);
          if (st.cancel) { if (P.cancels) found.push({ key: `${f.id}|${date}|${x.l}|${x.n}|C`, txt: `${hh(t)} cancelado` }); }
          else if (Math.round(d) >= md && P.delays) found.push({ key: `${f.id}|${date}|${x.l}|${x.n}|D${Math.floor(Math.round(d) / 10) * 10}`, txt: `${hh(t)} con ${Math.round(d)} min de retraso` });
          break;
        }
      }
      const title = `📍 ${f.label || f.origin + (f.dest ? " → " + f.dest : "")}`;
      found.forEach((m) => push(f.user_id, { key: m.key, title, body: m.txt }));
    } else if (f.kind === "line") {
      addLines(f.user_id, [f.line]);
      let nd = 0, mx = 0;
      for (const x of list) {
        if (x.l !== f.line) continue;
        if (x.dep > nowMin + 90 || x.arr < nowMin - 5) continue;
        const st = stat(x);
        if (st.cancel) { if (P.cancels) push(f.user_id, { key: `${f.id}|${date}|${x.l}|${x.n}|C`, title: `🚫 ${f.line}: tren cancelado`, body: `Tren ${x.n}, ${sname(x.p[0][0])} → ${sname(x.p[x.p.length - 1][0])}, ${hh(x.dep)}` }); }
        else if (st.d >= md && P.delays) { nd++; mx = Math.max(mx, st.d); }
      }
      if (nd) push(f.user_id, { key: `${f.id}|${date}|L|${Math.floor(now / 1800e3)}`, title: `⏱ ${f.line}: retrasos`, body: `${nd} tren${nd > 1 ? "es" : ""} con retraso de ${md}+ min (hasta ${mx} min)` });
    }
  }
  // "Ya puedes reclamar": trenes tuyos que llegan con 15 min o más (plazo de 24 h para Devolució Xpress)
  for (const f of todayFavs) {
    if (!pf(f.user_id).claims) continue;
    const cands: A[] = [];
    if (f.kind === "train") {
      for (const x of (byNum[f.train_num] || []).filter((q: A) => !f.line || q.l === f.line)) cands.push({ x, j: x.p.length - 1 });
    } else if (f.kind === "route" && f.dest) {
      const os = new Set(byName[norm(f.origin)] || []), ds = new Set(byName[norm(f.dest)] || []);
      for (const x of list) {
        if (f.line && x.l !== f.line) continue;
        for (let k = 0; k < x.p.length - 1; k++) {
          if (!os.has(x.p[k][0])) continue;
          let j = -1;
          for (let q = k + 1; q < x.p.length; q++) if (ds.has(x.p[q][0])) { j = q; break; }
          if (j >= 0) cands.push({ x, j });
          break;
        }
      }
    }
    let n = 0;
    for (const { x, j } of cands) {
      const st = stat(x);
      if (st.cancel) continue;
      const d = Math.round(delayAt(x, j) ?? st.d);
      if (d < 15) continue;
      const real = x.p[j][1] + d;
      if (nowMin < real - 3 || nowMin > real + 240) continue;
      if (f.kind === "route" && n++ >= 1) break;
      push(f.user_id, {
        key: `${f.user_id}|R|${date}|${x.l}|${x.n}`,
        title: "💶 Ya puedes reclamar",
        body: `Tren ${x.n} (${x.l}) llegó a ${sname(x.p[j][0])} con ${d} min de retraso. Tienes 24 h (hasta las ${hh(real)} de mañana) para pedir la devolución.`,
        url: `/Rodalies/#reclamar-${x.n}-${x.l}`,
      });
    }
  }
  // Incidencias de las líneas que usa cada usuario
  for (const uid of Object.keys(linesOf)) {
    if (!pf(uid).incidents) continue;
    for (const a of alerts) {
      if ([...a.lines].some((l: string) => linesOf[uid].has(l))) {
        push(uid, { key: `A|${a.id}`, title: `⚠️ Incidencia ${[...a.lines].filter((l: string) => linesOf[uid].has(l)).join(", ")}`, body: a.text.slice(0, 220) });
      }
    }
  }

  // Vigilancia del feed de Renfe: si deja de responder, se registra y se avisa a los administradores (máx. 1 vez/hora)
  if (!ntu && !errs.length) errs.push("trip_updates sin datos");
  if (errs.length && !dry) {
    await sb.from("feed_log").insert({ err: errs.join(" | ").slice(0, 300) });
    const { data: rec } = await sb.from("feed_log").select("id").eq("alerted", true).gt("ts", new Date(now - 3600e3).toISOString()).limit(1);
    if (!rec || !rec.length) {
      const { data: adm } = await sb.from("app_admins").select("user_id");
      for (const a of adm || []) await sendTo(a.user_id, [{ title: "🛠️ Feed de Renfe con problemas", body: errs.join(" | ").slice(0, 160), key: "feed" + now, url: "/Rodalies/" }]);
      await sb.from("feed_log").update({ alerted: true }).eq("alerted", false).gt("ts", new Date(now - 60e3).toISOString());
    }
  }
  if (!dry) await sb.from("feed_log").delete().lt("ts", new Date(now - 14 * 864e5).toISOString());

  const { data: subRows } = await sb.from("push_subscriptions").select("user_id");
  const hasSub = new Set((subRows || []).map((r: A) => r.user_id));
  let sent = 0, total = 0;
  for (const uid of Object.keys(byUser)) {
    if (!hasSub.has(uid)) continue;
    const keys = [...new Set(byUser[uid].map((m: A) => m.key))] as string[];
    const { data: ex } = await sb.from("notif_log").select("key").eq("user_id", uid).in("key", keys);
    const done = new Set((ex || []).map((r: A) => r.key));
    const seen = new Set<string>();
    const P = pf(uid);
    if (P.qh_on) {
      const f0 = +P.qh_from, t0 = +P.qh_to;
      const inT = f0 <= t0 ? nowMin >= f0 && nowMin < t0 : nowMin >= f0 || nowMin < t0;
      if (!(P.qh_days || []).includes(dow) || !inT) continue;
    }
    const fresh = byUser[uid].filter((m: A) => !done.has(m.key) && !seen.has(m.key) && seen.add(m.key));
    total += fresh.length;
    if (!fresh.length || dry) continue;
    const top = fresh.slice(0, 5);
    const n = await sendTo(uid, top);
    sent += n;
    if (n > 0) await sb.from("notif_log").insert(top.map((m: A) => ({ user_id: uid, key: m.key })));
  }
  if (!dry) await sb.from("notif_log").delete().lt("sent_at", new Date(now - 3 * 864e5).toISOString());
  return Response.json({ date, nowMin: Math.round(nowMin), favs: todayFavs.length, ntu, alerts: alerts.length, pending: total, sent, errs, dry });
});
