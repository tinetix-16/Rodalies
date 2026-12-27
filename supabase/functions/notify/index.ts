// Avisos push de Rodalies: se ejecuta cada 2 min (pg_cron). Retrasos, cancelaciones y "ya puedes reclamar" solo de los
// trenes concretos que el usuario ha configurado (en sus días); de trayectos y líneas solo incidencias de toda la línea. Los secretos (VAPID, clave del cron) viven en la tabla privada app_secrets.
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

// PostgREST devuelve como mucho 1000 filas por consulta: se pagina para no perder usuarios cuando haya muchos.
async function allRows(q: (a: number, b: number) => PromiseLike<{ data: A[] | null }>): Promise<A[]> {
  const out: A[] = [];
  for (let f = 0; ; f += 1000) {
    const { data } = await q(f, f + 999);
    if (!data || !data.length) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

Deno.serve(async (req) => {
  const T0 = Date.now();
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: sec } = await sb.from("app_secrets").select("name,value");
  const S: A = {};
  (sec || []).forEach((r: A) => (S[r.name] = r.value));
  if (!S.cron_secret || req.headers.get("x-cron-secret") !== S.cron_secret) return new Response("forbidden", { status: 403 });
  const url = new URL(req.url);
  const dry = url.searchParams.get("dry") === "1";
  const testUser = url.searchParams.get("test");
  webpush.setVapidDetails(BASE, S.vapid_public, S.vapid_private);

  let SUBS: A = null; // usuario -> suscripciones, cargadas de una vez
  async function sendTo(uid: string, msgs: A[]) {
    const subs = SUBS ? SUBS[uid] || [] : (await sb.from("push_subscriptions").select("*").eq("user_id", uid)).data;
    let sent = 0;
    for (const s of subs || []) {
      for (const m of msgs) {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title: m.title, body: m.body, tag: m.tag || m.key, url: m.url || "./" }),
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
    const n = await sendTo(testUser, [{ title: "Rodalies", body: "Aviso de prueba: las notificaciones funcionan.", key: "test" + Date.now() }]);
    return Response.json({ test: true, sent: n });
  }

  const now = Date.now();
  const mp = madridParts(now);
  const date = `${mp.year}-${mp.month}-${mp.day}`;
  const nowMin = (+mp.hour) * 60 + (+mp.minute) + (+mp.second) / 60;
  const dow = new Date(date + "T12:00:00Z").getUTCDay() || 7;

  const favs = await allRows((a, b) => sb.from("favorites").select("*").eq("notify", true).order("id").range(a, b));
  const todayFavs = (favs || []).filter((f: A) => !f.days || !f.days.length || f.days.includes(dow));
  const recRows = await allRows((a, b) => sb.from("recent_trains").select("id,user_id,train_num,line,dest,delay_dest").eq("service_date", date).order("id").range(a, b));

  const prefRows = await allRows((a, b) => sb.from("notif_prefs").select("*").order("user_id").range(a, b));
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
      const trains = new Set<string>();
      let wide = false;
      for (const ie of a.informedEntity || []) {
        let l: string | null = null;
        if (ie.trip?.tripId) { const pt = parseTrip(ie.trip.tripId, ie.trip.routeId || ""); if (pt.n) trains.add(pt.n); } else if (ie.routeId) wide = true;
        const rid = ie.routeId || ie.trip?.routeId;
        if (rid) { const r = String(rid).replace(/^\d+T\d+/, ""); if (/^R/.test(r)) l = r; }
        if (!l && ie.trip?.tripId) l = parseTrip(ie.trip.tripId, "").l;
        if (l) lines.add(l);
      }
      const head = tr(a.headerText) || tr(a.descriptionText);
      if (head && lines.size) alerts.push({ id: String(e.id || head.slice(0, 40)), lines, trains, wide, text: head });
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
  const trainsOf: A = {};
  const addLines = (uid: string, ls: string[], num?: string) => { const s = (linesOf[uid] = linesOf[uid] || new Set()); ls.forEach((l) => s.add(l)); if (num) (trainsOf[uid] = trainsOf[uid] || new Set()).add(String(num)); };

  for (const f of todayFavs) {
    const P = pf(f.user_id);
    const md = P.delay_min || 10;
    if (f.kind === "train") {
      for (const x of (byNum[f.train_num] || []).filter((q: A) => !f.line || q.l === f.line)) {
        addLines(f.user_id, [x.l], x.n);
        const st = stat(x);
        if (nowMin > x.arr + Math.max(st.d, 0) + 15) continue;
        const nm = `Tren ${x.n} (${x.l}) ${sname(x.p[0][0])} → ${sname(x.p[x.p.length - 1][0])}`;
        if (st.cancel) { if (P.cancels) push(f.user_id, { key: `${f.id}|${date}|${x.l}|${x.n}|C`, title: "Tren cancelado", body: `${nm}, ${hh(x.dep)}` }); }
        else if (st.d >= md && P.delays) push(f.user_id, { key: `${f.id}|${date}|${x.l}|${x.n}|D`, title: `Retraso de ${st.d} min`, body: `${nm}, sale a las ${hh(x.dep)}` });
      }
    } else if (f.kind === "route") {
      // Trayectos: no avisan de retrasos de cada tren (serían decenas al día); solo aportan sus líneas para las incidencias de línea
      const os = new Set(byName[norm(f.origin)] || []), ds = f.dest ? new Set(byName[norm(f.dest)] || []) : null;
      for (const x of list) {
        if (f.line && x.l !== f.line) continue;
        for (let k = 0; k < x.p.length - 1; k++) {
          if (!os.has(x.p[k][0])) continue;
          if (ds) { let j = -1; for (let q = k + 1; q < x.p.length; q++) if (ds.has(x.p[q][0])) { j = q; break; } if (j < 0) continue; }
          addLines(f.user_id, [x.l]);
          break;
        }
      }
    } else if (f.kind === "line") {
      addLines(f.user_id, [f.line]);
    }
  }
  // "Ya puedes reclamar": trenes tuyos (favoritos en sus días, o recientes de hoy) que llegan con 15 min o más (plazo de 24 h para Devolució Xpress)
  const claimSrc: A[] = [];
  for (const f of todayFavs) if (f.kind === "train") claimSrc.push({ uid: f.user_id, num: f.train_num, line: f.line, dest: null });
  for (const r of recRows || []) claimSrc.push({ uid: r.user_id, num: r.train_num, line: r.line, dest: r.dest });
  const claimed = new Set<string>();
  for (const c of claimSrc) {
    if (!pf(c.uid).claims) continue;
    for (const x of (byNum[c.num] || []).filter((q: A) => !c.line || q.l === c.line)) {
      const ck = `${c.uid}|${x.l}|${x.n}`;
      if (claimed.has(ck)) continue;
      claimed.add(ck);
      let j = x.p.length - 1;
      if (c.dest) { const dn = norm(c.dest); for (let q = x.p.length - 1; q > 0; q--) if (norm(sname(x.p[q][0])) === dn) { j = q; break; } }
      const st = stat(x);
      if (st.cancel) continue;
      const d = Math.round(delayAt(x, j) ?? st.d);
      if (d < 15) continue;
      const real = x.p[j][1] + d;
      if (nowMin < real - 3 || nowMin > real + 240) continue;
      push(c.uid, {
        key: `${c.uid}|R|${date}|${x.l}|${x.n}`,
        title: "Ya puedes reclamar",
        body: `Tren ${x.n} (${x.l}) llegó a ${sname(x.p[j][0])} con ${d} min de retraso. Tienes 24 h (hasta las ${hh(real)} de mañana) para pedir la devolución.`,
        url: `./#reclamar-${x.n}-${x.l}`,
      });
    }
  }
  // Recientes de hoy: guardar el retraso en destino que va viendo el servidor (aunque la app esté cerrada); nunca se pisa con "sin dato"
  let recUpd = 0;
  for (const r of recRows || []) {
    const xs = (byNum[r.train_num] || []).filter((q: A) => !r.line || q.l === r.line);
    const x = xs[0]; if (!x) continue;
    let j = x.p.length - 1;
    if (r.dest) { const dn = norm(r.dest); for (let q = x.p.length - 1; q > 0; q--) if (norm(sname(x.p[q][0])) === dn) { j = q; break; } }
    if (!live[x.l + "|" + x.n]) continue;
    const dv = delayAt(x, j) ?? stat(x).d;
    if (dv == null) continue;
    const v = Math.round(dv);
    if (v === r.delay_dest) continue;
    if (!dry) await sb.from("recent_trains").update({ delay_dest: v }).eq("id", r.id);
    recUpd++;
  }
  // Historial de retraso por estación SOLO de los trenes que están en Recientes: se guarda el retraso con que pasó por cada parada y no se pisa después (aunque lo recupere)
  let hUpd = 0;
  try {
    const recKeys = new Set<string>();
    for (const r of recRows || []) for (const q of (byNum[r.train_num] || [])) if (!r.line || q.l === r.line) recKeys.add(q.l + "|" + q.n);
    const sdate = nowMin < 240 ? new Date(new Date(date + "T12:00:00Z").getTime() - 86400000).toISOString().slice(0, 10) : date;
    const snow = nowMin < 240 ? nowMin + 1440 : nowMin;
    const hrows = await allRows((a, b) => sb.from("stop_delays").select("line,train_num,sd").eq("service_date", sdate).order("line").order("train_num").range(a, b));
    const hm: A = {};
    for (const r of hrows || []) hm[r.line + "|" + r.train_num] = r.sd || {};
    const up: A[] = [];
    for (const k of Object.keys(live)) {
      if (!recKeys.has(k)) continue;
      const rec = live[k]; if (!rec || !rec.sd) continue;
      const i = k.indexOf("|"), l = k.slice(0, i), n = k.slice(i + 1);
      const x = (byNum[n] || []).find((q: A) => q.l === l); if (!x) continue;
      const old = hm[k] || {}, nw: A = { ...old };
      let ch = false;
      for (const si of Object.keys(rec.sd)) {
        const r = x.p.find((q: A) => q[0] === +si); if (!r) continue;
        const v = Math.round(rec.sd[si] * 10) / 10;
        const passAt = r[2] + v;
        if (old[si] === undefined || passAt > snow || snow - passAt < 3) { if (old[si] !== v) { nw[si] = v; ch = true; } }
      }
      if (ch) up.push({ service_date: sdate, line: l, train_num: n, sd: nw, updated_at: new Date().toISOString() });
    }
    if (!dry) {
      for (let q = 0; q < up.length; q += 200) await sb.from("stop_delays").upsert(up.slice(q, q + 200), { onConflict: "service_date,line,train_num" });
      const old3 = new Date(new Date(sdate + "T12:00:00Z").getTime() - 3 * 86400000).toISOString().slice(0, 10);
      await sb.from("stop_delays").delete().lt("service_date", old3);
    }
    hUpd = up.length;
  } catch (e: A) { errs.push("hist:" + String(e.message || e)); }
  // Incidencias: solo las de toda una línea de tus favoritos, o las de un tren que tengas configurado (nunca las de cualquier tren)
  for (const uid of Object.keys(linesOf)) {
    if (!pf(uid).incidents) continue;
    for (const a of alerts) {
      const mine = [...a.lines].filter((l: string) => linesOf[uid].has(l));
      if (a.wide && mine.length) {
        push(uid, { key: `A|${a.id}`, title: `Incidencia ${mine.join(", ")}`, body: a.text.slice(0, 220) });
      } else if (trainsOf[uid] && [...a.trains].some((n: string) => trainsOf[uid].has(n))) {
        const n = [...a.trains].find((q: string) => trainsOf[uid].has(q));
        push(uid, { key: `A|${a.id}`, title: `Incidencia en tu tren ${n}`, body: a.text.slice(0, 220) });
      }
    }
  }

  // Retraso generalizado: si en una línea de tus favoritos van muy tarde varios trenes a la vez, es una incidencia de línea
  const wideLate: A = {};
  const run: A = {};
  for (const x of list) {
    if (nowMin < x.dep - 2 || nowMin > x.arr + 10) continue;
    const st = stat(x);
    if (st.cancel) continue;
    const r = (run[x.l] = run[x.l] || { n: 0, late: 0, mx: 0 });
    r.n++;
    if (st.d >= 15) { r.late++; r.mx = Math.max(r.mx, st.d); }
  }
  for (const l of Object.keys(run)) if (run[l].late >= 4 && run[l].late / run[l].n >= 0.4) wideLate[l] = run[l];
  for (const uid of Object.keys(linesOf)) {
    if (!pf(uid).incidents) continue;
    for (const l of Object.keys(wideLate)) {
      if (!linesOf[uid].has(l)) continue;
      const r = wideLate[l];
      push(uid, { key: `W|${l}|${date}|${Math.floor(now / (3 * 3600e3))}`, title: `${l}: retrasos generalizados`, body: `${r.late} de ${r.n} trenes en circulación van con 15+ min de retraso (hasta ${r.mx} min).` });
    }
  }

  // Caducidad de horarios: aviso diario a los administradores cuando quedan 7 días o menos
  let expLeft: number | null = null;
  try {
    const lastD = Object.keys(meta.dates).sort().pop() as string;
    const left = Math.round((new Date(lastD + "T12:00:00Z").getTime() - new Date(date + "T12:00:00Z").getTime()) / 86400000);
    expLeft = left;
    if (left <= 7) {
      const { data: adm2 } = await sb.from("app_admins").select("user_id");
      for (const a of adm2 || []) push(a.user_id, { key: `E|${lastD}|${date}`, title: "Horarios a punto de caducar", body: `Los horarios llegan hasta el ${lastD.split("-").reverse().join("/")} (${left} días). Revisa la actualización automática o fuérzala desde Administración.`, url: "./" });
    }
  } catch (e: A) { errs.push("exp:" + String(e.message || e)); }
  // Vigilancia del feed de Renfe: si deja de responder, se registra y se avisa a los administradores (máx. 1 vez/hora)
  // De 1:00 a 5:00 (Madrid) no hay trenes y el feed va vacío: no es una avería.
  const nightHour = +madridParts(now).hour;
  const isNight = nightHour >= 1 && nightHour < 5;
  if (!ntu && !errs.length && !isNight) errs.push("trip_updates sin datos");
  if (errs.length && !dry) {
    await sb.from("feed_log").insert({ err: errs.join(" | ").slice(0, 300) });
    const { data: rec } = await sb.from("feed_log").select("id").eq("alerted", true).gt("ts", new Date(now - 3600e3).toISOString()).limit(1);
    // Solo se avisa si falla de forma sostenida: 3 comprobaciones seguidas (cron cada 2 min) en los últimos ~5 min
    const { data: recent } = await sb.from("feed_log").select("id").gt("ts", new Date(now - 5.5 * 60e3).toISOString());
    const sustained = (recent || []).length >= 3;
    if (sustained && (!rec || !rec.length)) {
      const { data: adm } = await sb.from("app_admins").select("user_id");
      for (const a of adm || []) await sendTo(a.user_id, [{ title: "Feed de Renfe con problemas", body: errs.join(" | ").slice(0, 160), key: "feed" + now, url: "./" }]);
      await sb.from("feed_log").update({ alerted: true }).eq("alerted", false).gt("ts", new Date(now - 60e3).toISOString());
    }
  }
  if (!dry) await sb.from("feed_log").delete().lt("ts", new Date(now - 14 * 864e5).toISOString());

  const subAll = await allRows((a, b) => sb.from("push_subscriptions").select("*").order("id").range(a, b));
  SUBS = {};
  for (const r of subAll) (SUBS[r.user_id] = SUBS[r.user_id] || []).push(r);
  const logAll = await allRows((a, b) => sb.from("notif_log").select("user_id,key").order("user_id").order("key").range(a, b));
  const doneSet = new Set(logAll.map((r: A) => r.user_id + "\u0001" + r.key));
  let sent = 0, total = 0, skipped = 0;
  const work: A[] = [];
  for (const uid of Object.keys(byUser)) {
    if (!SUBS[uid]) continue;
    const seen = new Set<string>();
    const P = pf(uid);
    if (P.qh_on) {
      const f0 = +P.qh_from, t0 = +P.qh_to;
      const inT = f0 <= t0 ? nowMin >= f0 && nowMin < t0 : nowMin >= f0 || nowMin < t0;
      if (!(P.qh_days || []).includes(dow) || !inT) continue;
    }
    const fresh = byUser[uid].filter((m: A) => !doneSet.has(uid + "\u0001" + m.key) && !seen.has(m.key) && seen.add(m.key));
    total += fresh.length;
    if (fresh.length && !dry) work.push({ uid, top: fresh.slice(0, 5) });
  }
  // Envío en paralelo (de 10 en 10) y con límite de tiempo: lo que no dé tiempo sale en la siguiente pasada (2 min), porque no se marca como enviado.
  for (let q = 0; q < work.length; q += 10) {
    if (Date.now() - T0 > 100e3) { skipped = work.length - q; break; }
    await Promise.all(work.slice(q, q + 10).map(async (w: A) => {
      const n = await sendTo(w.uid, w.top);
      sent += n;
      if (n > 0) await sb.from("notif_log").insert(w.top.map((m: A) => ({ user_id: w.uid, key: m.key })));
    }));
  }
  if (!dry) await sb.from("notif_log").delete().lt("sent_at", new Date(now - 3 * 864e5).toISOString());
  return Response.json({ date, nowMin: Math.round(nowMin), favs: todayFavs.length, ntu, alerts: alerts.length, pending: total, sent, recUpd, hUpd, expLeft, errs, dry, skipped, ms: Date.now() - T0 });
});
