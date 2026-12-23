#!/usr/bin/env python3
"""Compila i firmware veri del progetto con lo strato imitato. Ricompila solo ciò che è cambiato; scrive solo in OUT."""
import glob, os, re, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
SIM = os.path.dirname(os.path.abspath(__file__)); P = os.path.dirname(SIM)
T = os.environ.get('REEFWRIGHT_TOOLS', os.path.expanduser('~/.cache/reefwright-tools')); OUT = os.environ.get('SIM_OUT', os.path.expanduser('~/.cache/reefwright-sim'))
ESP = sorted(glob.glob(T + '/data/packages/esp32/hardware/esp32/*'))[-1]; IDF = sorted(glob.glob(T + '/data/packages/esp32/tools/esp32c3-libs/*'))[-1]
# 32 bit come l'ESP: long, puntatori e strutture salvate hanno le stesse misure.
ARCH = ['-target', 'x86-linux-musl']
FLAGS = ARCH + ['-O1', '-w', '-std=gnu++20', '-DWEBSERVER_DIGEST_AUTH=0', '-DARDUINO=10819', '-DARDUINOJSON_ENABLE_PROGMEM=0', '-include', SIM + '/shim/sim.h'] + ['-I' + d for d in (SIM + '/shim', OUT + '/inc', OUT + '/core', P + '/node/src', T + '/user/libraries/ArduinoJson/src')]
# WebServer, String, Print, Stream, IPAddress e socket sono quelli veri del core ESP32; il resto è in shim/.
CORE = 'WString Print Stream StreamString IPAddress base64 HashBuilder HEXBuilder'.split()
FAKE = '''Arduino WiFi Network NetworkManager NetworkUdp FS ESPmDNS DNSServer Preferences Update HTTPClient Wire WiFiUdp Adafruit_ADS1X15 esp_timer esp_now esp_ota_ops
 esp_task_wdt esp_random esp_system esp32-hal-log mqtt_client pgmspace sdkconfig esp_netif_ip_addr lwip/sockets lwip/netdb lwip/netif lwip/ip_addr MD5Builder'''.split()
REAL = CORE + 'SHA1Builder NetworkClient NetworkServer WebServer Parsing middleware/MiddlewareChain middleware/AuthenticationMiddleware middleware/CorsMiddleware detail/mimetable'.split()

def put(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if not os.path.exists(path) or open(path).read() != text: open(path, 'w').write(text)
def copy(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if not os.path.exists(dst) or open(src, 'rb').read() != open(dst, 'rb').read(): shutil.copyfile(src, dst)
def prepare():
    for f in [c + e for c in CORE for e in ('.cpp', '.h')] + ['Printable.h', 'Client.h', 'Server.h', 'stdlib_noniso.c', 'stdlib_noniso.h']: copy(f'{ESP}/cores/esp32/{f}', f'{OUT}/core/{f}')
    for f in glob.glob(ESP + '/cores/esp32/libb64/*'): copy(f, OUT + '/inc/libb64/' + os.path.basename(f))
    for f in glob.glob(ESP + '/libraries/Hash/src/SHA1Builder.*') + glob.glob(ESP + '/libraries/Network/src/NetworkClient.*') + glob.glob(ESP + '/libraries/Network/src/NetworkServer.*'): copy(f, OUT + '/core/' + os.path.basename(f))
    w = ESP + '/libraries/WebServer/src/'
    for f in glob.glob(w + '**/*', recursive=True):
        if os.path.isfile(f): copy(f, OUT + '/core/' + f[len(w):])
    copy(IDF + '/include/http_parser/http_parser.h', OUT + '/inc/http_parser.h')
    for h in FAKE: put(f'{OUT}/inc/{h}.h', '#include "sim.h"\n')
    put(OUT + '/inc/world.inc', ''.join(f'W_FIELD({n}, {k})\n' for n, k, _ in world()))
    # I firmware si copiano accanto a un secrets.h finto: quello vero, se c'è, non viene mai letto.
    for name, src, pins, extra in (('doser', 'doser', 'PUMP', '#include "week.h"\n'), ('probes', 'probes', 'nullptr', '')):
        for f in glob.glob(f'{P}/{src}/*.h') + glob.glob(f'{P}/{src}/*.ino'):
            if os.path.basename(f) != 'secrets.h': copy(f, f'{OUT}/{name}.d/{os.path.basename(f)}')
        copy(SIM + '/secrets.h', f'{OUT}/{name}.d/secrets.h'); copy(SIM + '/week.h', f'{OUT}/{name}.d/week.h')
        put(f'{OUT}/{name}.d/main.cpp', f'#include "Arduino.h"\n#include "{src}.ino"\nint NODE = {int(name == "probes")};\nconst int *SIM_PINS = {pins};\n{extra}')
def world():
    return [(m[1], int(m[2]), float(m[3])) for m in re.finditer(r'^([a-z]\w*) (\d+) (\S+)$', open(SIM + '/world.def').read(), re.M)]
def newest(*pats): return max((os.path.getmtime(f) for p in pats for f in glob.glob(p, recursive=True) if os.path.isfile(f)), default=0)
def stale(out, *deps): return not os.path.exists(out) or os.path.getmtime(out) < newest(*deps)
def cc(job):
    out, src, args, deps = job
    if not stale(out, src, *deps): return ''
    os.makedirs(os.path.dirname(out), exist_ok=True)
    r = subprocess.run([T + '/cxx', *args, '-c', src, '-o', out], capture_output=True, text=True)
    return f'== {src}\n{r.stderr[:6000]}\n' if r.returncode else ''
def main():
    prepare()
    shim = [SIM + '/shim/sim.h', OUT + '/inc/**/*.h', OUT + '/inc/*.inc']; nodo = [P + '/node/src/*']; o = OUT + '/obj/'
    jobs = [(o + r.replace('/', '_') + '.o', f'{OUT}/core/{r}.cpp', FLAGS + (['-Dbind=sim_bind'] if r == 'NetworkServer' else []), shim) for r in REAL]
    c = ['-x', 'c', *ARCH, '-O1', '-w', '-I' + SIM + '/shim/c', '-I' + OUT + '/core', '-I' + OUT + '/inc']
    jobs += [(o + 'noniso.o', OUT + '/core/stdlib_noniso.c', c, []), (o + 'cdecode.o', OUT + '/inc/libb64/cdecode.c', c, []), (o + 'cencode.o', OUT + '/inc/libb64/cencode.c', c, [])]
    jobs += [(o + 'sim.o', SIM + '/shim/sim.cpp', FLAGS, shim), (o + 'nodo.o', P + '/node/src/reefwright.cpp', FLAGS, shim + nodo)]
    common = [j[0] for j in jobs]
    jobs += [(o + 'lamp.o', SIM + '/lamp.cpp', FLAGS, shim + nodo)] + [(o + n + '.o', f'{OUT}/{n}.d/main.cpp', FLAGS, shim + nodo + [f'{OUT}/{n}.d/*']) for n in ('doser', 'probes')]
    with ThreadPoolExecutor(4) as ex:
        err = ''.join(ex.map(cc, jobs))
        if err: sys.exit(err)
        def link(n):
            if stale(f'{OUT}/{n}', o + n + '.o', *common):
                r = subprocess.run([T + '/cxx', *ARCH, '-static', o + n + '.o', *common, '-o', f'{OUT}/{n}'], capture_output=True, text=True)
                return r.stderr[:4000] if r.returncode else ''
            return ''
        err = ''.join(ex.map(link, ('doser', 'probes', 'lamp')))
        if err: sys.exit(err)
    return OUT
if __name__ == '__main__': print(main())
