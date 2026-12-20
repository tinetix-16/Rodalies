// Intermediario gratuito para los feeds GTFS-RT de Renfe (añade CORS).
const OK = ['trip_updates.json', 'vehicle_positions.json', 'alerts.json'];
export default {
  async fetch(req) {
    const name = new URL(req.url).pathname.split('/').pop();
    const cors = { 'access-control-allow-origin': '*' };
    if (!OK.includes(name)) return new Response('ok', { headers: cors });
    const r = await fetch('https://gtfsrt.renfe.com/' + name, { cf: { cacheTtl: 10, cacheEverything: true } });
    return new Response(r.body, {
      status: r.status,
      headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'public, max-age=10' },
    });
  },
};
