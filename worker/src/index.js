// Intermediario gratuito para los feeds GTFS-RT de Renfe (añade CORS).
const OK = ['trip_updates.json', 'vehicle_positions.json', 'alerts.json'];
const UP = {
  'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
  accept: 'application/json,*/*',
};
export default {
  async fetch(req) {
    const name = new URL(req.url).pathname.split('/').pop();
    const cors = { 'access-control-allow-origin': '*' };
    try {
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
      const r = await fetch('https://gtfsrt.renfe.com/' + name, { headers: UP, cf: { cacheTtl: 10, cacheEverything: true } });
      return new Response(r.body, {
        status: r.status,
        headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'public, max-age=10' },
      });
    } catch (e) {
      return new Response('Error: ' + e.message, { status: 502, headers: cors });
    }
  },
};
