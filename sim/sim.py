#!/usr/bin/env python3
"""Ecosistema simulato. sim.py prove [nomi] | start [velocità] | mondo campo[.n] [valore]. Ogni prova gira in una rete isolata sua, senza uscita."""
import base64, http.client, http.server, json, mmap, os, random, re, shutil, signal, socket, struct, subprocess, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
import build
SIM, P, OUT = build.SIM, build.P, build.OUT
IP = {'doser': '10.77.0.11', 'probes': '10.77.0.12', 'lamp': '10.77.0.13', 'casa': '10.77.0.2', 'portale': '192.168.4.1'}
NODI = ['doser', 'probes', 'lamp']
PW = {'doser': 'prova-sim', 'portale': 'prova-sim', 'probes': 'prova-sim'}
T0 = 1800000000  # 15/01/2027, 09:00 in Italia

class World:
    """world.bin: gli stessi campi di world.def. w.router_up = 0, w.fault[1] = 2."""
    def __init__(s, path, new=None):
        f, off = build.world(), 0; at = {}
        for n, k, _ in f: at[n] = (off, k); off += 8 * k
        if new is not None:
            with open(path, 'wb') as h: h.write(b''.join(struct.pack('<d', new.get(n, d)) * k for n, k, d in f))
        fd = os.open(path, os.O_RDWR); object.__setattr__(s, '_m', mmap.mmap(fd, off)); object.__setattr__(s, '_at', at); os.close(fd)
    def __getattr__(s, n):
        o, k = s._at[n]
        return Vec(s._m, o, k) if k > 1 else struct.unpack_from('<d', s._m, o)[0]
    def __setattr__(s, n, v): struct.pack_into('<d', s._m, s._at[n][0], v)
class Vec:
    def __init__(s, m, o, k): s.m, s.o, s.k = m, o, k
    def __getitem__(s, i): return struct.unpack_from('<d', s.m, s.o + 8 * i)[0]
    def __setitem__(s, i, v): struct.pack_into('<d', s.m, s.o + 8 * i, v)
    def __iter__(s): return (s[i] for i in range(s.k))

class Rotto(Exception): pass
class Casa:
    """Una casa simulata: rete, broker, nodi e mondo fisico. Tutti i tempi sono secondi virtuali."""
    def __init__(s, dir, golden=None, **mondo):
        s.dir = dir; os.makedirs(dir, exist_ok=True)
        if golden:
            for f in os.listdir(golden):
                if f.startswith(('nvs', 'broker.')): shutil.copy(golden + '/' + f, dir)
        s.w = World(dir + '/world.bin', {'epoch0': T0, 'rbase': time.monotonic_ns() / 1e3, **mondo}); s.proc = {}; s.note = []
        if golden: s.w.rate[1] = 3900  # la pompa 2 è un po' più lenta, come quando è stata tarata
    def accendi(s, *nodi):
        for n in nodi: s.proc[n] = subprocess.Popen([f'{OUT}/{n}', s.dir], stdout=open(f'{s.dir}/{n}.log', 'a'), stderr=open(s.dir + '/errori', 'a'))
        return s
    def chiudi(s):
        for p in s.proc.values(): p.kill()
        for i in range(3):
            if s.w.alive[i]:
                try: os.kill(int(s.w.alive[i]), signal.SIGKILL)
                except OSError: pass
    @property
    def ora(s): return (s.w.vbase + (time.monotonic_ns() / 1e3 - s.w.rbase) * s.w.speed) / 1e6
    def corri(s, sec, volte):  # attesa accelerata: le richieste web vogliono invece tempi umani
        prima = s.w.speed
        for v in (volte, prima):
            m = time.monotonic_ns() / 1e3; b = s.w.vbase + (m - s.w.rbase) * s.w.speed; s.w.clock_rev += 1; s.w.rbase = m; s.w.vbase = b; s.w.speed = v; s.w.clock_rev += 1
            if v == volte: s.passa(sec)
    def passa(s, sec):
        fine = s.ora + sec
        while s.ora < fine: time.sleep(min(.05, (fine - s.ora) / s.w.speed + 1e-4))
    def aspetta(s, cosa, sec, f):
        fine = s.ora + sec; ultimo = None
        while s.ora < fine:
            try:
                if v := f(): return v
            except (OSError, http.client.HTTPException, KeyError, IndexError, ValueError, StopIteration) as e: ultimo = e
            time.sleep(.01)
        raise Rotto(f'dopo {sec} s: {cosa}' + (f' ({ultimo!r})' if ultimo else ''))
    def http(s, nodo, path, body=None, auth=True, marca=True, metodo=None, tipo='application/json', attesa=40, origine=None):
        c = http.client.HTTPConnection(IP[nodo], 80, timeout=attesa / s.w.speed + .5); h = {}
        if auth: h['Authorization'] = 'Basic ' + base64.b64encode(f"admin:{PW[nodo] if auth is True else auth}".encode()).decode()
        if marca: h['X-Coralchemy'] = '1'
        if origine: h['Origin'] = origine
        if body is not None and not isinstance(body, bytes): body = json.dumps(body).encode()
        if body is not None: h['Content-Type'] = tipo
        try: c.request(metodo or ('POST' if body is not None else 'GET'), path, body, h); r = c.getresponse(); t = r.read()
        finally: c.close()
        t = t.decode('utf8', 'replace')  # come i browser
        try: return r.status, json.loads(t)
        except ValueError: return r.status, t
    def fai(s, nodo, path, **body):
        """Un comando con tutti i popup confermati uno per volta, come fa la pagina."""
        passi = 0
        while True:
            c, j = s.http(nodo, path, body)
            if c != 409: return c, j, passi
            body['confirm'] = j['confirm']; passi += 1
    def ok(s, nodo, path, **body):
        c, j, _ = s.fai(nodo, path, **body)
        if c != 200: raise Rotto(f'{path} {body}: {c} {j}')
        return j
    def stato(s, nodo='doser'):
        c, j = s.http(nodo, '/api/state')
        if c != 200: raise ValueError(c)
        return j
    def pompa(s, i): return s.stato()['pumps'][i]
    def programma(s, i, **x):
        p = s.pompa(i); b = {k: p[k] for k in ('rev', 'name', 'on', 'cap', 'daily', 'doses', 'start', 'end', 'label_max')}; b.update(x)
        return s.ok('doser', '/api/config', pump=i, **b)
    def dose(s, i, ml): return s.fai('doser', '/api/dose', pump=i, ml=ml, id=str(random.random()))
    def pronto(s, nodo='doser', sec=120): return s.aspetta(f'{nodo} con ora', sec, lambda: (j := s.stato(nodo))['time_ok'] and j)
    def ferma(s, sec=400): return s.aspetta('pompe ferme', sec, lambda: not (j := s.stato())['busy'] and j)
    def vasca(s, i=0): return s.w.tank[i] / 1000  # ml veri
    def corrente(s, nodo, si):
        n = NODI.index(nodo); s.w.power[n] = si
        if not si:
            while s.w.alive[n]: time.sleep(.001)
    def avvisi(s): return [json.loads(l.split(' ', 2)[2])['text'] for l in open(s.dir + '/notes')] if os.path.exists(s.dir + '/notes') else []
    def log(s, nodo): return open(f'{s.dir}/{nodo}.log', errors='replace').read()
    def vero(s, cosa, x):
        if not x: raise Rotto(cosa)
    def circa(s, cosa, a, b, tol):
        s.note.append(f'{cosa} {a:.3f}');
        if abs(a - b) > tol: raise Rotto(f'{cosa}: {a:.3f}, atteso {b:.3f} ± {tol}')
def consegne(dir):
    r = []
    if os.path.exists(dir + '/deliveries'):
        for l in open(dir + '/deliveries'): v, p, ul = l.split(); r.append((float(v) / 1e6, int(p), float(ul)))
    return r
def finestra(cons, p, ore=23):
    """Massimo vero, in ml, caduto in vasca in un arco di tante ore."""
    c = [(t, u) for t, q, u in cons if q == p]; best = s = i = 0
    for t, u in c:
        s += u
        while c[i][0] <= t - ore * 3600: s -= c[i][1]; i += 1
        best = max(best, s)
    return best / 1000

class Ui(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a): super().__init__(*a, directory=P)
    def log_message(s, *a): pass
    def end_headers(s): s.send_header('Access-Control-Allow-Origin', '*'); super().end_headers()  # come GitHub Pages: serve a font e moduli
def servi_ui(ip, porta=80):
    h = http.server.ThreadingHTTPServer((ip, porta), Ui); threading.Thread(target=h.serve_forever, daemon=True).start()
def rete():
    for c in ['link set lo up', *(f'addr add {i}/24 dev lo' for i in IP.values())]: subprocess.run(['ip', *c.split()], check=True)
    servi_ui(IP['casa'])

def una(nome, dir, golden):
    import scenarios
    rete(); t = time.time(); casa = None; r = {'nome': nome, 'ok': True, 'note': []}
    def nuova(**k):
        nonlocal casa
        if golden != '-': k = {'epoch0': T0 + 2 * 86400, **k}  # due giorni dopo la configurazione: contatori puliti
        casa = Casa(dir, golden if golden != '-' else None, **k); return casa
    try: scenarios.PROVE[nome](nuova)
    except Exception as e:
        r['ok'] = False; r['note'].append(str(e) if isinstance(e, Rotto) else f'{type(e).__name__}: {e} (riga {e.__traceback__.tb_next.tb_lineno if e.__traceback__.tb_next else "?"})')
    if casa: r['note'] = casa.note + r['note']; casa.chiudi()
    r['s'] = round(time.time() - t, 1); print(json.dumps(r))
def prove(nomi):
    import scenarios
    build.main(); base = os.path.join(OUT, 'prove', time.strftime('%H%M%S')); tutte = list(scenarios.PROVE)
    nomi = nomi or tutte; esiti = []
    def lancia(n, golden):
        r = subprocess.run(['unshare', '-Urn', sys.executable, __file__, '_una', n, f'{base}/{n}', golden], capture_output=True, text=True, timeout=170)
        try: e = json.loads(r.stdout.strip().splitlines()[-1])
        except (IndexError, ValueError): e = {'nome': n, 'ok': False, 'note': [r.stderr[-600:]], 's': 0}
        esiti.append(e); print(f"{'ok    ' if e['ok'] else 'ERRORE'} {n:<16} {e['s']:>5} s  " + '; '.join(e['note']), flush=True)
        return e
    # La prima configurazione, fatta davvero dal portale, è il punto di partenza di tutte le altre.
    if not lancia('primo_avvio', '-')['ok']: return 1
    # Il browser vero vuole la CPU per sé: in mezzo alle altre prove scadono i suoi tempi.
    with ThreadPoolExecutor(int(os.environ.get('SIM_JOBS', 6))) as ex: list(ex.map(lambda n: lancia(n, f'{base}/primo_avvio'), [n for n in nomi if n not in ('primo_avvio', 'pagine')]))
    if 'pagine' in nomi: lancia('pagine', f'{base}/primo_avvio')
    male = [e['nome'] for e in esiti if not e['ok']]
    print(f'{len(esiti) - len(male)} su {len(esiti)} riuscite' + (', errori: ' + ', '.join(male) if male else '') + f'. File: {base}')
    return bool(male)
if __name__ == '__main__':
    a = sys.argv[1:] or ['prove']
    if a[0] == '_una': una(*a[1:4])
    elif a[0] == 'prove': sys.exit(prove(a[1:]))
    elif a[0] in ('start', '_casa'): import start; start.main(a)
    elif a[0] == 'mondo':  # senza valore legge: mondo fault.0 2
        w = World(OUT + '/casa/world.bin'); n, _, i = a[1].partition('.'); v = getattr(w, n)
        if len(a) > 2:
            if isinstance(v, Vec): v[int(i or 0)] = float(a[2])
            else: setattr(w, n, float(a[2]))
        v = getattr(w, n); print(n, list(v) if isinstance(v, Vec) else v)
