#!/usr/bin/env python3
"""Convierte el GTFS de Renfe Cercanías (solo Rodalies de Catalunya, ids '51…')
en los tres JSON ligeros que usa la web: meta.json, trips.json y patterns.json.

Uso: python3 tools/build_data.py --raw RAW_DIR --out . [--start AAAA-MM-DD] [--days 21] [--zip-sha HASH]
"""
import argparse, datetime as dt, json, os, re, sys
import pandas as pd
try:
    from zoneinfo import ZoneInfo
except ImportError:
    ZoneInfo = None

ap = argparse.ArgumentParser()
ap.add_argument('--raw', required=True)
ap.add_argument('--out', default='.')
ap.add_argument('--start')
ap.add_argument('--days', type=int, default=21)
ap.add_argument('--generated')
ap.add_argument('--zip-sha', default='')
a = ap.parse_args()

today = dt.datetime.now(ZoneInfo('Europe/Madrid')).date() if ZoneInfo else dt.date.today()
start = dt.date.fromisoformat(a.start) if a.start else today
generated = a.generated or today.isoformat()

def clean(d):
    d.columns = [c.strip() for c in d.columns]
    for c in d.columns:
        d[c] = d[c].fillna('').str.strip()
    return d

def rd(name):
    return clean(pd.read_csv(os.path.join(a.raw, name), dtype=str, skipinitialspace=True))

def rd_filtered(name, col, keep):
    parts = []
    for ch in pd.read_csv(os.path.join(a.raw, name), dtype=str, skipinitialspace=True, chunksize=1_000_000):
        ch = clean(ch)
        parts.append(ch[ch[col].isin(keep)])
    return pd.concat(parts, ignore_index=True)

r = rd('routes.txt'); t = rd('trips.txt'); cal = rd('calendar.txt'); stops = rd('stops.txt')
rod = r[r.route_id.str.startswith('51')]
line_of = dict(zip(rod.route_id, rod.route_short_name))
colors = {}
for x in rod.itertuples():
    colors.setdefault(x.route_short_name, x.route_color)

days = [start + dt.timedelta(i) for i in range(a.days)]
wd = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
cal_r = cal[cal.service_id.str.startswith('51')]
datemap = {}
for d in days:
    ds = d.strftime('%Y%m%d')
    sv = cal_r[(cal_r.start_date <= ds) & (cal_r.end_date >= ds) & (cal_r[wd[d.weekday()]] == '1')].service_id.tolist()
    datemap[d.isoformat()] = sv
used = sorted({s for v in datemap.values() for s in v})
print('servicios usados', len(used), '| días con servicio', sum(1 for v in datemap.values() if v), 'de', len(days))

t = t[t.route_id.isin(rod.route_id) & t.service_id.isin(used)]
keep = set(t.trip_id)
st = rd_filtered('stop_times.txt', 'trip_id', keep).copy()
st['seq'] = st.stop_sequence.astype(int)
st = st.sort_values(['trip_id', 'seq'])

def mins(x):
    h, m, s = map(int, x.split(':'))
    return int(round(h * 60 + m + s / 60))

st['a'] = st.arrival_time.map(mins); st['d'] = st.departure_time.map(mins)
sid = {}
def stopidx(s):
    if s not in sid:
        sid[s] = len(sid)
    return sid[s]

pat = {}; pats = []; trips = []
tinfo = t.set_index('trip_id')
for tid, grp in st.groupby('trip_id', sort=False):
    row = tinfo.loc[tid]; line = line_of[row.route_id]
    m = re.match(r'^\d{4}[A-Z](\d+)', tid)
    if not m:
        continue
    num = m.group(1)
    p = [[stopidx(s), a_, d_] for s, a_, d_ in zip(grp.stop_id, grp.a, grp.d)]
    key = (line, num, json.dumps(p))
    if key not in pat:
        pat[key] = len(pats); pats.append([pat[key], p])
    wc = int(row.wheelchair_accessible) if str(row.get('wheelchair_accessible', '')).strip() in ('1', '2') else 0
    trips.append([num, line, row.service_id, pat[key], wc])

# Comprobaciones: no publicar datos vacíos o rotos
days_ok = sum(1 for v in datemap.values() if v)
if len(trips) < 1000 or days_ok < min(3, len(days)):
    sys.exit('Datos sospechosos (%d trenes, %d días con servicio): no se escribe nada.' % (len(trips), days_ok))

names = stops.set_index('stop_id')
stoplist = [None] * len(sid)
for s, i in sid.items():
    n = names.loc[s]
    wb = int(n.wheelchair_boarding) if str(n.get('wheelchair_boarding', '')).strip() in ('1', '2') else 0
    stoplist[i] = [s, n.stop_name, round(float(n.stop_lat), 5), round(float(n.stop_lon), 5), wb]
meta = {"generated": generated, "dates": datemap, "stops": stoplist, "colors": colors}
if a.zip_sha:
    meta["zip_sha"] = a.zip_sha
os.makedirs(a.out, exist_ok=True)
json.dump(meta, open(os.path.join(a.out, 'meta.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
with open(os.path.join(a.out, 'trips.json'), 'w') as f:
    f.write('[\n' + ',\n'.join(json.dumps(x, separators=(',', ':')) for x in trips) + '\n]')
with open(os.path.join(a.out, 'patterns.json'), 'w') as f:
    f.write('[\n' + ',\n'.join(json.dumps(x, separators=(',', ':')) for x in pats) + '\n]')
print('OK:', len(trips), 'trenes,', len(pats), 'patrones,', len(stoplist), 'estaciones; ventana', days[0], '→', days[-1])
