"""Casa simulata da guardare nel browser: le pagine dei nodi escono dalla rete isolata solo verso 127.0.0.1."""
import glob, http.server, os, shutil, signal, socket, subprocess, sys, threading, time
import build, sim
PORTE = {'doser': 8101, 'probes': 8102}; UI = 8100
def travasa(a, b):
    try:
        while d := a.recv(65536): b.sendall(d)
    except OSError: pass
    for s in (a, b):
        try: s.shutdown(socket.SHUT_RDWR)
        except OSError: pass
def ponte(ascolta, verso):
    """Ogni connessione che arriva su ascolta prosegue verso il socket creato da verso()."""
    ascolta.listen(32)
    def ciclo():
        while True:
            a, _ = ascolta.accept()
            try: b = verso()
            except OSError: a.close(); continue
            for x in ((a, b), (b, a)): threading.Thread(target=travasa, args=x, daemon=True).start()
    threading.Thread(target=ciclo, daemon=True).start()
def unix(p): s = socket.socket(socket.AF_UNIX); s.connect(p); return s
class Ui(sim.Ui):
    def do_GET(s):  # i collegamenti fra dispositivi puntano agli indirizzi della rete isolata: qui diventano le porte locali
        f = os.path.basename(s.path.split('?')[0])
        if f not in ('doser.js', 'probes.js', 'common.js'): return super().do_GET()
        t = open(f'{build.P}/ui/{f}').read().replace('`http://${n.ip}/`', "({%s})[n.ip] || '#'" % ', '.join(f"'{sim.IP[n]}': 'http://127.0.0.1:{p}/'" for n, p in PORTE.items())).encode()
        s.send_response(200); s.send_header('Content-Type', 'text/javascript; charset=utf-8'); s.send_header('Content-Length', str(len(t))); s.end_headers(); s.wfile.write(t)
def main(a):
    if a[0] == '_casa':
        dir, vel = a[1], float(a[2]); sim.rete(); c = sim.Casa(dir, speed=vel, epoch0=time.time() - 1); c.w.rate[1] = 3900
        for n in PORTE:
            s = socket.socket(socket.AF_UNIX); s.bind(f'{dir}/{n}.sock'); ponte(s, lambda n=n: socket.create_connection((sim.IP[n], 80), 5))
        c.accendi(*sim.NODI); signal.pause()
    build.main(); vel = a[1] if len(a) > 1 else '1'
    oro = sorted(glob.glob(build.OUT + '/prove/*/primo_avvio/nvs0.doser.c1'))
    if not oro: print('prima configurazione del doser...'); sim.prove(['primo_avvio']); oro = sorted(glob.glob(build.OUT + '/prove/*/primo_avvio/nvs0.doser.c1'))
    dir = build.OUT + '/casa'; shutil.rmtree(dir, ignore_errors=True); os.makedirs(dir)
    for f in glob.glob(os.path.dirname(oro[-1]) + '/nvs*'): shutil.copy(f, dir)
    for k in ('nvs0.node.uiurl', 'nvs1.node.uiurl'): open(f'{dir}/{k}', 'wb').write(f'http://127.0.0.1:{UI}/ui/\0'.encode())
    p = subprocess.Popen(['unshare', '-Urn', sys.executable, sim.__file__, '_casa', dir, vel])
    for n, porta in PORTE.items():
        s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(('127.0.0.1', porta)); ponte(s, lambda n=n: unix(f'{dir}/{n}.sock'))
    h = http.server.ThreadingHTTPServer(('127.0.0.1', UI), Ui); threading.Thread(target=h.serve_forever, daemon=True).start()
    print(f'Dosatore  http://127.0.0.1:{PORTE["doser"]}/   utente admin, password {sim.PW["doser"]}\nSonde     http://127.0.0.1:{PORTE["probes"]}/   utente admin, password {sim.PW["probes"]}\nTempo x{vel}. Mondo: python3 sim.py mondo router_up 0   Ctrl+C per finire', flush=True)
    try: p.wait()
    except KeyboardInterrupt: pass
    p.kill()
