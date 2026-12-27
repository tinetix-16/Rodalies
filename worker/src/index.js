// Intermediario gratuito para los feeds GTFS-RT de Renfe (añade CORS).
// Caché compartida de 15 s en el borde: mil usuarios piden lo mismo y Renfe solo recibe una petición cada 15 s por feed.
// Cuenta las peticiones (aprox.) en Supabase para el panel de Estadísticas (claves públicas: la RPC solo suma un contador).
const OK = ['trip_updates.json', 'vehicle_positions.json', 'alerts.json'];
const SB_URL = 'https://rvcangdcgkjqjctjtpaj.supabase.co';
const SB_KEY = 'sb_publishable_D1NmE7TPhibnfUpiCoyMeg_yZoB_vFt';
const TTL = 15;
const UP = {
  'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
  accept: 'application/json,*/*',
};
let hits = 0, lastFlush = Date.now();
function count(ctx) {
  hits++;
  if (hits < 25 && Date.now() - lastFlush < 60000) return;
  const n = hits;
  hits = 0;
  lastFlush = Date.now();
  ctx.waitUntil(
    fetch(SB_URL + '/rest/v1/rpc/bump_feed_hits', {
      method: 'POST',
      headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ p_n: n }),
    }).catch(() => {}),
  );
}
export default {
  async fetch(req, env, ctx) {
    const name = new URL(req.url).pathname.split('/').pop();
    const cors = { 'access-control-allow-origin': '*' };
    try {
      if (OK.includes(name)) count(ctx);
      if (name === 'debug') {
        let out = '';
        for (const f of OK) {
          const r = await fetch('https://gtfsrt.renfe.com/' + f, { headers: UP });
          const t = await r.text();
          out += `${f}: HTTP ${r.status}, ${t.length} caracteres, tipo ${r.headers.get('content-type')}\n${t.slice(0, 200)}\n\n`;
        }
        return new Response(out, { headers: { ...cors, 'content-type': 'text/plain; charset=utf-8' } });
      }
      if (!OK.includes(name)) return new Response('Worker de Rodalies funcionando. Prueba /debug', { headers: cors });
      const cache = caches.default;
      const ck = new Request('https://feed.cache/' + name);
      const hit = await cache.match(ck);
      if (hit) return new Response(hit.body, { status: 200, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'public, max-age=' + TTL, 'x-cache': 'HIT' } });
      const r = await fetch('https://gtfsrt.renfe.com/' + name, { headers: UP });
      if (!r.ok) return new Response(r.body, { status: r.status, headers: { ...cors, 'content-type': 'application/json' } });
      const body = await r.text();
      ctx.waitUntil(cache.put(ck, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + TTL } })));
      return new Response(body, { status: 200, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'public, max-age=' + TTL, 'x-cache': 'MISS' } });
    } catch (e) {
      return new Response('Error: ' + e.message, { status: 502, headers: cors });
    }
  },
};
