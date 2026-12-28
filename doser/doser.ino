// Dosatore a pompe peristaltiche. WiFi, pagine, aggiornamento, avvisi, copie MQTT e ESP-NOW stanno nella libreria node.
#include <coralchemy.h>
#include <Wire.h>
#include <esp_timer.h>
#include "secrets.h"
#include "core.h"
#include "lamp.h"
#include "tests.h"
#include "en.h"
#include "page.h"
#ifndef MQTT_URI
#define MQTT_URI ""
#endif
#ifndef NOTIFY_URL
#define NOTIFY_URL ""
#endif
#ifndef LAMP_TOPIC
#define LAMP_TOPIC ""
#endif
#ifndef LAMP_IP
#define LAMP_IP ""
#endif
#ifndef DEVICE_LANG
#define DEVICE_LANG "it"
#endif
#ifndef UI_URL
#define UI_URL ""
#endif
#define FW "0.5.0"
#ifndef TZ_RULE
#define TZ_RULE ""
#endif
static_assert(sizeof(AP_PASS) >= 9, "AP_PASS in secrets.h: almeno 8 caratteri");

// Pompa n = PUMP[n], IN1 del suo DRV8871; IN2 a GND; 4,7 kohm fra IN1 e GND.
// Mai GPIO2/8/9 (avvio), 6 (pull-up JTAG) o 21 (TX, alto all'avvio): la pompa partirebbe da sola. GPIO20 può avere un pull-up debole: per ultimo.
const int PUMP[MAXP] = {4, 5, 3, 10, 0, 1, 7, 20};
const int SDA_PIN = 6, SCL_PIN = 2;  // I2C sui pin che all'avvio devono stare alti
const uint32_t CAL_MS = 180000, CAL_DAYS = 30;  // tre minuti: anche a 1 ml/min l'errore di lettura resta piccolo

Preferences prefs;
Cfg cfg[MAXP];
Ledger led[MAXP];
Care care[MAXP];
char NAME[MAXP][33] = {"Pompa 1", "Pompa 2", "Pompa 3", "Pompa 4", "Pompa 5", "Pompa 6", "Pompa 7", "Pompa 8"};
int np = 2;  // pompe montate, si cambia dalla pagina
float litres = 0;  // netti, si impostano dalla pagina
float effect[MAXP];  // aumento dato da 1 ml in 100 litri, dall'etichetta; 0 = ignoto
Tests tests;
bool calReady[MAXP];
uint32_t calFirst[MAXP];
uint32_t pauseEnd = 0;  // programmi sospesi fino a quest'ora, secondi dall'epoch; 0 = attivi, UINT32_MAX = finché non si riprende
String look[MAXP];  // aspetto nella pagina, oggetto JSON deciso dall'interfaccia: qui si conserva e basta
String model[MAXP];       // sigla della pompa montata, scelta nella pagina; vuota = ignota
uint32_t expected[MAXP];  // portata nominale del modello, ul al minuto: serve solo ad avvisare
float maNormal[MAXP], maRun[MAXP];  // corrente a regime: salvata con la taratura, e media dell'ultima corsa di servizio

uint32_t utcMin() { return time(nullptr) / 60; }
uint32_t localMin() { return minuteNumber(localNow()); }
String mlText(uint32_t ul) { String s(ul / 1000.0, 2); if (!strcmp(nodeLang, "it")) s.replace(".", ","); return s + " ml"; }
String title(int p) { return String(p + 1) + " · " + NAME[p]; }

// ---------- memoria ----------
struct Key { char k[3]; Key(char kind, int p) : k{kind, (char)('0' + p), 0} {} };
template <typename T> bool save(char kind, int p, const T &v, T &live) {
  if (prefs.putBytes(Key(kind, p).k, &v, sizeof v) != sizeof v) { logf("%s: scrittura in memoria fallita", NAME[p]); return false; }
  live = v;
  return true;
}
bool saveCfg(int p, Cfg c) { c.rev = cfg[p].rev + 1; return save('c', p, c, cfg[p]); }
bool saveLed(int p, const Ledger &l) { return save('l', p, l, led[p]); }
bool saveCare(int p, const Care &c) { return save('t', p, c, care[p]); }
template <typename T> void load(char kind, int p, T &v) {
  const Key k(kind, p);
  const size_t n = prefs.getBytesLength(k.k);
  if (n == sizeof v) prefs.getBytes(k.k, &v, sizeof v);
  else if (n) notify("%s: dati salvati da un'altra versione, ignorati. Controlla le impostazioni", NAME[p]);
}
bool saveName(int p, const String &n) {
  if (!prefs.putString(Key('n', p).k, n)) return false;
  strlcpy(NAME[p], n.c_str(), sizeof NAME[p]);
  return true;
}
// Porta i contatori al giorno corrente. Va chiamata prima di ogni decisione su una dose.
void jumpCheck();
bool today(int p) {
  jumpCheck();
  Ledger l = led[p];
  return !rollDay(l, cfg[p], localMin(), utcMin()) || saveLed(p, l);
}

// ---------- storici ----------
const int HISTN = 3000;  // 30 giorni con 100 dosi al giorno in tutto
HistRow hist[HISTN];
uint32_t histSeq = 0;
Series<6, 432> sens;  // letture degli altri nodi: ogni 10 minuti, 3 giorni
void dosePublish();
void sensPublish();
Store doseCopy = {"coralchemy/doser/history", sizeof hist, [](uint8_t *d, int n) { return n % (int)sizeof(HistRow) ? 0 : histMerge(hist, HISTN, histSeq, (HistRow *)d, n / sizeof(HistRow)); }, dosePublish};
Store sensCopy = {"coralchemy/doser/sensors", sens.HEAD + (int)sizeof sens.row, [](uint8_t *d, int n) { return sens.merge(d, n); }, sensPublish};
void dosePublish() { storePublish(doseCopy, "", 0, hist, HISTN, histSeq); }
void sensPublish() { storePublish(sensCopy, sens.cols, sens.HEAD, sens.row, sens.CAP, sens.seq); }
void histAdd(uint32_t at, int p, uint32_t ul, uint8_t kind) {
  hist[histSeq++ % HISTN] = {at, (uint16_t)((ul + 5) / 10), (uint8_t)p, kind};
  dosePublish();
}
void sensTick() {
  static uint32_t last;
  if (!timeOk || millis() < 90000 || (last && millis() - last < 600000)) return;
  Series<6, 432>::Row row;
  row.at = time(nullptr);
  for (float &v : row.v) v = NAN;
  bool any = false;
  for (const Reading &r : readings) {
    if (!r.used || millis() - r.at > 60000 || isnan(r.v.value)) continue;
    char key[sizeof(SeriesCol)];
    snprintf(key, sizeof key, "%s/%s", r.node, r.v.name);
    int c = sens.col(key);
    if (c < 0) c = sens.reuse(key, row);
    if (c >= 0) { row.v[c] = r.v.value; any = true; }
  }
  if (!any) return;
  last = millis();
  sens.row[sens.seq++ % sens.CAP] = row;
  sensPublish();
}

// ---------- lampada: solo da mostrare e per avvisare ----------
Alert lampHot, lampDark;
void lampTake(const char *json) {
  Packet p; NodeInfo n;
  if (!lampRead(json, p, n)) return;
  IPAddress ip;
  if (ip.fromString(LAMP_IP)) for (int i = 0; i < 4; i++) n.ip[i] = ip[i];
  linkStore(readings, p, millis());
  nodeAdd(n);
  alertWhile(lampHot, n.level == 2, 12, "Lampada in protezione termica: la vasca è al buio");
}
void lampTick() {
  if (!*LAMP_TOPIC || !timeOk) return;
  for (int c = 0; c < 6; c++)
    if (!strcmp(sens.cols[c], "lamp/Luce"))
      alertWhile(lampDark, lightMissing(sens.row, sens.CAP, sens.seq, c, time(nullptr)), 24, "Lampada: da un'ora quasi spenta, ieri a quest'ora era accesa. Se non è voluto controllala; al buio valuta di fermare il carbonio");
}

// ---------- INA3221, shunt 0,1 ohm, uno ogni tre pompe: 0x40 (A0 a GND), 0x41 (VS), 0x42 (SDA) ----------
const int INA_N = (MAXP + 2) / 3;
struct Ina { bool ok = false, seen = false; uint8_t bad = 0; Alert alert; } ina[INA_N];
float mA[MAXP];

// ---------- pompe ----------
struct Run { bool active = false, service = false, manual = false; int p = 0; uint32_t ul = 0, flow = 0, day = 0, min = 0, start = 0, ms = 0; } run;
volatile bool timerDone = false, stopNow = false;
volatile uint32_t stopAt = 0;
esp_timer_handle_t offTimer = nullptr;
void pumpsOff() { for (int g : PUMP) digitalWrite(g, LOW); }
void stopPumps() { pumpsOff(); if (!stopNow) { stopAt = millis(); stopNow = true; } }  // da qualunque task; il conto lo chiude il loop
// Arresto su una porta sua: il server delle pagine serve un client alla volta e uno lento lo farebbe aspettare.
// Senza password come /api/stop; X-Coralchemy e origine uguale all'indirizzo della scheda tengono fuori gli altri siti.
void stopTask(void *) {
  NetworkServer srv(81);
  srv.begin();
  for (;;) {
    NetworkClient c = srv.accept();
    if (!c) { vTaskDelay(pdMS_TO_TICKS(20)); continue; }
    String h;
    for (const uint32_t t = millis(); millis() - t < 400 && h.length() < 1500 && h.indexOf("\r\n\r\n") < 0;) {
      if (c.available()) h += (char)c.read(); else vTaskDelay(1);
    }
    String low = h; low.toLowerCase();
    const auto field = [&](const char *k) { const int i = low.indexOf(String("\r\n") + k + ":"); if (i < 0) return String(); const int b = i + strlen(k) + 3; String v = h.substring(b, h.indexOf("\r\n", b)); v.trim(); return v; };
    String host = field("host"); const String origin = field("origin");
    if (host.lastIndexOf(':') > 0) host = host.substring(0, host.lastIndexOf(':'));
    const bool same = origin == "http://" + host || origin.startsWith("http://" + host + ":");
    const bool go = h.startsWith("POST /stop ") && field("x-coralchemy").length() && (same || !origin.length());
    if (go) stopPumps();
    c.print(String("HTTP/1.1 ") + (go || h.startsWith("OPTIONS ") ? "204 OK" : "403 No") + (same ? "\r\nAccess-Control-Allow-Origin: " + origin + "\r\nAccess-Control-Allow-Headers: X-Coralchemy\r\nAccess-Control-Allow-Methods: POST" : String()) + "\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    c.stop();
  }
}
// Tasto BOOT = ferma subito, anche se rete e loop sono bloccati. Due letture di fila contro i disturbi delle pompe.
const int BUTTON = 9;
void buttonTick(void *) {
  static bool was;
  const bool down = !digitalRead(BUTTON);
  if (down && was) stopPumps();
  was = down;
}

void tankUse(int p, uint32_t ul) {
  Care c = care[p];
  if (!c.sizeUl || !c.leftUl) return;
  const uint32_t before = c.leftUl, low = c.sizeUl / 10;
  c.leftUl -= min(ul, c.leftUl);
  saveCare(p, c);
  if (!c.leftUl) notify("%s: tanica stimata vuota. La pompa può spingere aria: le dosi contate possono non arrivare", NAME[p]);
  else if (before > low && c.leftUl <= low) notify("%s: tanica quasi vuota, restano circa %.0f ml", NAME[p], c.leftUl / 1000.0);
}

const char *startRun(int p, uint32_t ul, uint32_t ms, uint32_t slot, bool service) {
  if (run.active) return "una pompa è già in funzione";
  const uint32_t endMin = utcMin() + (ms + 59999) / 60000;  // le 23 ore partono da quando la dose finisce
  if (!service) {
    if (!timeOk) return "ora sconosciuta";
    if (!today(p)) return "memoria guasta: dose rifiutata";
    if (const char *e = doseError(cfg[p], led[p], utcMin(), ul)) return e;
    // La dose si scrive come fatta prima di partire: un riavvio a metà può dare meno, mai di più.
    Ledger l = led[p];
    ledgerAdd(l, endMin, ul);
    l.outUl += ul;
    l.openUl = ul;
    l.openAt = l.lastAt = time(nullptr);
    if (slot) l.lastSlot = slot;
    if (!saveLed(p, l)) return "memoria guasta: dose rifiutata";
  }
  timerDone = false;
  // Lo spegnimento è di un timer a parte: vale anche se il loop è fermo.
  if (esp_timer_start_once(offTimer, (uint64_t)ms * 1000) != ESP_OK) return "timer di spegnimento guasto";
  run = {true, service, !slot, p, ul, cfg[p].flow, led[p].day, endMin, millis(), ms};
  digitalWrite(PUMP[p], HIGH);
  if (service) logf("%s: corsa di servizio, %lu s", NAME[p], ms / 1000);
  else logf("%s: %s %.2f ml, oggi %.2f, blocco a %.2f", NAME[p], slot ? tr("dose") : tr("dose manuale"), ul / 1000.0, led[p].outUl / 1000.0, cfg[p].capUl / 1000.0);
  return nullptr;
}
// giveBack: torna disponibile quanto sicuramente non è uscito. Con un guasto no: non si sa.
uint32_t endRun(const char *why, bool giveBack) {
  if (!run.active) return 0;
  pumpsOff();
  esp_timer_stop(offTimer);
  const bool whole = timerDone;
  const uint32_t ran = min((stopNow ? stopAt : millis()) - run.start, run.ms);
  run.active = false;
  uint32_t out = runOut(ran, run.flow, run.service ? UINT32_MAX : run.ul);
  if (!whole) logf("%s: fermata dopo %.1f s, %s", NAME[run.p], ran / 1000.0, tr(why));
  if (run.service) { if (whole) calReady[run.p] = true; }
  else {
    if (whole) out = run.ul;
    Ledger l = led[run.p];
    l.openUl = 0;
    if (giveBack && !whole) refund(l, run.day, run.min, run.ul - out);
    saveLed(run.p, l);
  }
  tankUse(run.p, out);
  if (!run.service) histAdd(time(nullptr), run.p, out, run.manual ? H_MANUAL : H_PLAN);
  return out;
}
const char *FAULT[] = {"", "pompa scollegata, non assorbe corrente", "pompa bloccata, controlla tubo e rulli", "PERICOLO: la pompa può girare da sola. Stacca subito i 12 V e togli il tubo dalla vasca"};
Alert faultAlert[MAXP];
void setFault(int p, Fault f) {
  if (cfg[p].fault != f) {
    Cfg c = cfg[p]; c.fault = f; c.on = 0;
    if (!saveCfg(p, c)) { cfg[p].fault = f; cfg[p].on = 0; }
    faultAlert[p].on = false;
  }
  if (run.active && run.p == p) endRun(tr(FAULT[f]), false);
}
void faultTick() {
  for (int p = 0; p < np; p++) alertWhile(faultAlert[p], cfg[p].fault, cfg[p].fault == F_LEAK ? 1 : 12, "%s: %s. Programma spento", NAME[p], tr(FAULT[cfg[p].fault]));
}

bool inaRead(int m, uint8_t reg, int16_t &v) {
  Wire.beginTransmission(0x40 + m); Wire.write(reg);
  if (Wire.endTransmission(false) || Wire.requestFrom(0x40 + m, 2) != 2) return false;
  const uint8_t h = Wire.read(), l = Wire.read();
  v = (int16_t)(h << 8 | l);
  return true;
}
void inaProbe() {
  for (int m = 0; m < INA_N && m * 3 < np; m++) {
    int16_t id;
    if (!ina[m].ok && inaRead(m, 0xFE, id) && id == 0x5449) { ina[m].ok = ina[m].seen = true; ina[m].bad = 0; logf("INA3221 %d presente", m + 1); }
    alertWhile(ina[m].alert, !ina[m].ok, 24, "Controllo pompe %d %s: blocchi e distacchi non vengono segnalati", m + 1, ina[m].seen ? tr("non risponde") : tr("assente"));
  }
}
void currentTick() {
  static double sum; static uint32_t n, of;  // media della corsa di servizio in corso
  static uint8_t odd[MAXP], leak[MAXP];  // odd si somma fra una corsa e l'altra: anche le dosi brevi vengono controllate
  for (int p = 0; p < np; p++) {
    Ina &i = ina[p / 3];
    int16_t raw;
    mA[p] = NAN;
    if (!i.ok) continue;
    if (!inaRead(p / 3, p % 3 * 2 + 1, raw)) { if (++i.bad >= 20) i.ok = false; continue; }
    i.bad = 0;
    mA[p] = raw * 0.05f;  // 40 uV per passo, tre bit bassi vuoti
    if (run.active && run.p == p && !timerDone) {
      leak[p] = 0;
      const uint32_t ran = millis() - run.start;
      const Fault f = currentFault(mA[p], ran, run.service ? 0 : maNormal[p]);  // in taratura la pompa può essere nuova
      if (run.service && ran >= 2000) {
        if (of != run.start) { of = run.start; sum = n = 0; }
        sum += mA[p]; maRun[p] = sum / ++n;
      }
      if (f) odd[p]++; else if (ran >= 500) odd[p] = 0;
      if (odd[p] >= 5) { odd[p] = 0; setFault(p, f ? f : F_OPEN); }
    } else if (mA[p] > 60) { if (++leak[p] >= 5) { leak[p] = 0; if (cfg[p].fault != F_LEAK) setFault(p, F_LEAK); } }
    else leak[p] = 0;
  }
}

// ---------- pausa ----------
// Le dosi fino a quel minuto locale contano come passate: non partono più, nemmeno se in ritardo di poco.
bool skipUntil(int p, uint32_t m) {
  Ledger l = led[p];
  if (l.lastSlot >= m) return true;
  l.lastSlot = m;
  if (saveLed(p, l)) return true;
  led[p].lastSlot = m;
  return false;
}
bool resume(uint32_t m) {  // m: minuto locale in cui finisce la pausa; solo con l'ora nota
  if (!prefs.putUInt("pause", 0)) return false;
  pauseEnd = 0;
  for (int p = 0; p < np; p++) if (cfg[p].on) skipUntil(p, m);
  logf("programmi ripresi");
  return true;
}
bool paused() {
  if (pauseEnd && pauseEnd != UINT32_MAX && timeOk && (uint32_t)time(nullptr) >= pauseEnd) {
    const time_t end = pauseEnd; struct tm t; localtime_r(&end, &t);
    resume(minuteNumber(t));
  }
  return pauseEnd;
}

// ---------- API ----------
bool pumpBody(JsonDocument &d, int &p) {
  if (!body(d)) return false;
  p = d["pump"] | -1;
  if (p >= 0 && p < np) return true;
  bad("pompa inesistente");
  return false;
}
bool toUl(JsonVariant v, uint32_t &ul, float maxMl = UL_MAX / 1000.0f) {
  if (!v.is<float>()) return false;
  const float x = v;
  if (!(x >= 0 && x <= maxMl)) return false;
  ul = lroundf(x * 1000);
  return true;
}
const char *nameError(const String &n, int p) {
  if (!n.length() || n.length() >= sizeof NAME[p]) return "nome: da 1 a 32 caratteri";
  for (char c : n) if ((uint8_t)c < 32) return "nome non valido";
  for (int i = 0; i < np; i++) if (i != p && n.equalsIgnoreCase(NAME[i])) return "un'altra pompa ha già questo nome";
  return nullptr;
}
void apiState() {
  JsonDocument d;
  const struct tm t = localNow();
  const uint32_t now = time(nullptr), m = utcMin();
  char b[24]; strftime(b, sizeof b, "%d/%m %H:%M", &t);
  d["fw"] = FW; d["lang"] = nodeLang; d["time_ok"] = timeOk; d["time"] = b; d["minute"] = t.tm_hour * 60 + t.tm_min; d["now"] = timeOk ? now : 0;
  d["busy"] = run.active; d["rssi"] = WiFi.RSSI(); d["uptime_s"] = millis() / 1000; d["max"] = MAXP; d["cal_s"] = CAL_MS / 1000; d["litres"] = litres;
  d["paused_s"] = !paused() ? 0 : pauseEnd == UINT32_MAX ? -1 : !timeOk ? -2 : pauseEnd > now ? (int)(pauseEnd - now) : -1;  // -1 = finché non si riprende, -2 = a tempo, ma manca l'ora
  bool all = true;
  for (int p = 0; p < np; p++) all = all && ina[p / 3].ok;
  d["ina"] = all;
  for (int p = 0; p < np; p++) {
    JsonObject o = d["pumps"].add<JsonObject>();
    const Cfg &c = cfg[p]; const Ledger &l = led[p];
    const bool r = run.active && run.p == p;
    const uint32_t ran = millis() - run.start;
    o["name"] = NAME[p]; o["kind"] = c.kind; o["on"] = (bool)c.on; o["rev"] = c.rev; o["cap"] = c.capUl / 1000.0; o["daily"] = c.dailyUl / 1000.0; o["doses"] = c.doses;
    o["start"] = c.startMin; o["end"] = c.endMin; o["label_max"] = c.labelUl / 1000.0; o["effect"] = effect[p]; o["flow"] = c.flow / 1000.0; o["fault"] = c.fault;
    o["used"] = l.outUl / 1000.0; o["counted"] = counted(l, m) / 1000.0; o["free"] = remaining(c, l, m) / 1000.0; o["last_at"] = l.lastAt;
    o["next_ok"] = !c.on || !timeOk || nextFits(c, l, localMin(), m);
    o["running"] = r; o["left_s"] = r && ran < run.ms ? (run.ms - ran) / 1000 : 0; o["cal_ready"] = calReady[p];
    o["look"] = serialized(look[p].length() ? look[p] : String("{}"));
    o["tank"] = care[p].sizeUl / 1000.0; o["tank_left"] = care[p].leftUl / 1000.0;
    o["model"] = model[p]; o["expected"] = expected[p] / 1000.0;
    if (calFirst[p]) o["cal_first"] = calFirst[p] * (CAL_MS / 60000) / 1000.0; else o["cal_first"] = nullptr;
    if (care[p].calAt && timeOk) o["cal_days"] = (now - care[p].calAt) / 86400; else o["cal_days"] = nullptr;
    if (isnan(mA[p])) o["ma"] = nullptr; else o["ma"] = mA[p];
  }
  d["readings"].to<JsonArray>();
  for (const Reading &r : readings) {
    if (!r.used) continue;
    JsonObject o = d["readings"].add<JsonObject>();
    o["node"] = r.node; o["name"] = r.v.name; o["unit"] = r.v.unit; o["dec"] = r.v.decimals; o["age_s"] = (millis() - r.at) / 1000;
    const float v = r.v.value;
    if (isnan(v)) o["value"] = nullptr; else o["value"] = v;
  }
  nodesJson(d["nodes"].to<JsonArray>());
  sendJson(200, d);
}
void done(const char *e) { if (e) bad(e); else apiState(); }
const char *BROKEN = "memoria guasta: non salvato";

// Prodotti che è meglio non dosare vicini, secondo i programmi accesi.
String pairText(int p, const Cfg &c) {
  String s;
  for (int i = 0; i < np && c.on; i++) {
    const uint32_t gap = i == p || !cfg[i].on ? 0 : pairGap(c.kind, cfg[i].kind);
    if (!gap) continue;
    if (gap == 1440) s += String(tr("Anche ")) + NAME[i] + tr(" è carbonio: le due dosi si sommano. ");
    else if (slotGap(c, cfg[i]) < gap) s += String(tr("Attenzione: esce a meno di ")) + gap + tr(" minuti da ") + NAME[i] + tr(", meglio distanziarli. ");
  }
  return s;
}
String configQuestion(int p, const Cfg &c, const Risk &r) {
  const Cfg &o = cfg[p];
  String q = title(p) + ". ";
  if (c.dailyUl != o.dailyUl || c.doses != o.doses) {
    q += tr("Ogni dose: da ") + mlText(perDose(o)) + tr(" a ") + mlText(perDose(c)) + tr(". Totale in un giorno: da ") + mlText(o.dailyUl) + tr(" a ") + mlText(c.dailyUl);
    if (r.twice) q += ", " + String((float)c.dailyUl / o.dailyUl, 1) + tr(" volte tanto");
    q += ". ";
  }
  if (c.capUl != o.capUl) q += tr("Blocco: da ") + mlText(o.capUl) + tr(" a ") + mlText(c.capUl) + ". ";
  if (c.on && !o.on) q += tr("Il programma si accende. ");
  if (c.on && o.on && (c.startMin != o.startMin || c.endMin != o.endMin)) q += tr("Cambiano gli orari: oggi può uscire di più del solito, mai oltre il blocco. ");
  if (r.high) q += tr("ATTENZIONE: il produttore di All-For-Reef indica di partire da ") + mlText(AFR_START * litres * 10) + tr(" al giorno. Vai oltre solo se è già la tua dose abituale. ");
  else if (r.fast && c.kind == K_AFR) q += tr("ATTENZIONE: il produttore di All-For-Reef indica di aumentare al massimo di 2,5 ml ogni 100 litri a settimana. ");
  else if (r.fast) q += tr("ATTENZIONE: il carbonio cresce più del 25% in una settimana. Può togliere ossigeno alla vasca in poche ore: aumenta a piccoli passi. ");
  if (r.over) q += tr("Il blocco supera il massimo in etichetta per la tua vasca, ") + mlText(labelCap(c, litres)) + ". ";
  q += pairText(p, c);
  if (c.dailyUl > o.dailyUl && (isCarbon(c.kind) || c.kind == K_AFR))
    for (int i = 0; i < np; i++)
      if (i != p && cfg[i].on && (isCarbon(cfg[i].kind) || cfg[i].kind == K_AFR) && cfg[i].refAt && time(nullptr) - cfg[i].refAt < 7 * 86400) q += String(tr("Hai cambiato da meno di una settimana anche ")) + NAME[i] + tr(": tutti e due consumano ossigeno, meglio aumentarne uno per volta. ");
  return q;
}
void apiConfig() {
  JsonDocument d; int p; if (!pumpBody(d, p)) return;
  const Cfg o = cfg[p];
  Cfg c = o;
  if ((d["rev"] | -1) != o.rev) return bad("impostazioni cambiate nel frattempo: ricontrolla e salva di nuovo");
  if (!toUl(d["cap"], c.capUl) || !toUl(d["daily"], c.dailyUl) || !toUl(d["label_max"], c.labelUl)) return bad("volume non valido");
  if (!d["on"].is<bool>() || !d["doses"].is<uint16_t>() || !d["start"].is<uint16_t>() || !d["end"].is<uint16_t>()) return bad("richiesta non valida");
  c.on = d["on"].as<bool>(); c.doses = d["doses"]; c.startMin = d["start"]; c.endMin = d["end"];
  if (!timeOk && c.on) return bad("ora sconosciuta: per ora puoi solo spegnere il programma");
  const String name = d["name"] | "";
  if (const char *e = nameError(name, p)) return bad(e);
  if (const char *e = cfgError(c)) return bad(e);
  if (const char *e = afrError(c, litres)) return bad(e);
  const Risk r = risks(o, c, timeOk ? time(nullptr) : 0, litres);
  if (needsConfirm(o, c)) {
    const String act = c.on ? tr("Dosa ") + mlText(c.dailyUl) + tr(" al giorno") : String(tr("Salva"));
    if (!confirmed(d, 1, configQuestion(p, c, r), act.c_str(), r.any())) return;
  }
  const bool fresh = c.on && (!o.on || c.doses != o.doses || c.startMin != o.startMin || c.endMin != o.endMin);  // parte dalla prossima dose, non da una già passata
  if (fresh && (!today(p) || !skipUntil(p, localMin()))) return bad(BROKEN);
  if (!saveCfg(p, c)) return bad(BROKEN);
  if (name != NAME[p] && !saveName(p, name)) return bad(BROKEN);
  logf("%s: %s, %.2f ml in %u dosi, blocco a %.2f", NAME[p], c.on ? tr("acceso") : tr("spento"), c.dailyUl / 1000.0, c.doses, c.capUl / 1000.0);
  apiState();
}
void apiLiquid() {
  JsonDocument d; int p; if (!pumpBody(d, p)) return;
  Cfg c = cfg[p];
  const String name = d["name"] | "";
  if (const char *e = nameError(name, p)) return bad(e);
  if (!d["kind"].is<uint8_t>() || d["kind"].as<uint8_t>() >= K_COUNT || !toUl(d["label_max"], c.labelUl)) return bad("richiesta non valida");
  if (run.active && run.p == p) return bad("ferma prima la pompa");
  if (!confirmed(d, 1, tr("Pompa ") + String(p + 1) + tr(": da ") + NAME[p] + tr(" a ") + name + tr(". Il programma si spegne, dose, blocco e tanica tornano a zero. Nel tubo c'è ancora il liquido vecchio: svuotalo fuori dalla vasca."), tr("Cambia liquido"), true)) return;
  c.kind = d["kind"]; c.on = 0;
  if (c.kind == K_AFR && !c.labelUl) c.labelUl = AFR_MAX * 1000; c.dailyUl = c.capUl = c.refUl = c.refAt = 0;
  Care k = care[p]; k.sizeUl = k.leftUl = 0;
  effect[p] = 0; prefs.putFloat(Key('e', p).k, 0);
  look[p] = ""; prefs.remove(Key('v', p).k);  // il flacone disegnato non deve restare quello di prima
  // I contatori restano: cambiare liquido non deve servire ad azzerarli.
  if (!saveCfg(p, c) || !saveCare(p, k) || !saveName(p, name)) return bad(BROKEN);
  logf("pompa %d: liquido cambiato in %s", p + 1, NAME[p]);
  apiState();
}
void apiDose() {
  static String seen[4]; static int si;
  JsonDocument d; int p; uint32_t ul; if (!pumpBody(d, p)) return;
  const String id = d["id"] | "";
  if (!id.length() || id.length() > 40) return bad("richiesta non valida");
  for (const String &s : seen) if (s == id) return bad("dose già ricevuta: controlla gli ml usciti");
  if (!toUl(d["ml"], ul)) return bad("volume non valido");
  if (run.active) return bad("una pompa è già in funzione");
  if (!timeOk) return bad("ora sconosciuta");
  if (!today(p)) return bad(BROKEN);
  if (const char *e = doseError(cfg[p], led[p], utcMin(), ul)) return bad(e);
  String q = title(p) + tr(": dosare ora ") + mlText(ul) + tr("? Oggi ne sono usciti ") + mlText(led[p].outUl) + ". ";
  bool near = false;
  for (int i = 0; i < np; i++) {
    const uint32_t gap = i == p ? 0 : pairGap(cfg[p].kind, cfg[i].kind), ago = ((uint32_t)time(nullptr) - led[i].lastAt) / 60;
    if (gap && led[i].lastAt && ago < min(gap, (uint32_t)120)) { near = true; q += String(tr("Attenzione: ")) + NAME[i] + tr(" è uscito ") + ago + tr(" minuti fa, meglio aspettare. "); }
  }
  if (!confirmed(d, 1, q, (tr("Dosa ") + mlText(ul)).c_str(), near)) return;
  const char *e = startRun(p, ul, doseMs(ul, cfg[p].flow), 0, false);
  if (!e) seen[si++ % 4] = id;
  done(e);
}
void apiCalibrate() {
  JsonDocument d; int p; uint32_t ul, flow = 0; if (!pumpBody(d, p)) return;
  if (!calReady[p]) return bad("prima serve una corsa completa di 3 minuti");
  if (!toUl(d["ml"], ul)) return bad("misura non valida");
  const uint32_t got = ul;
  ul = (uint64_t)ul * 60000 / CAL_MS;
  if (ul < FLOW_MIN || ul > FLOW_MAX) return bad("misura fuori da 1,5-60 ml in 3 minuti: ripeti la corsa. Una pompa più veloce non è adatta");
  Cfg c = cfg[p];
  uint32_t first = calFirst[p];
  const Cal r = calibrate(c.flow, first, ul, flow);
  if (r != CAL_OK) {
    calFirst[p] = first; calReady[p] = false;
    logf("%s: misurati %.2f ml, serve un'altra corsa", NAME[p], got / 1000.0);
    return done(r == CAL_DIFFERENT ? tr("le due misure sono troppo diverse: togli l'aria dal tubo e ripeti") : nullptr);
  }
  const uint32_t old = c.flow;
  c.flow = flow;
  if (const char *e = cfgError(c)) return bad(e);
  const bool big = old && (flow > old * 6 / 5 || flow < old * 4 / 5);
  String q = title(p) + tr(": portata ") + (old ? tr("da ") + mlText(old) + tr(" a ") : tr("di ")) + mlText(flow) + tr(" al minuto. ");
  q += flow < old ? tr("Ogni dose durerà di più: se la misura è sbagliata, in vasca andrà più del dovuto.") : tr("La pompa girerà meno per ogni dose.");
  if (!old) q = title(p) + tr(": portata di ") + mlText(flow) + tr(" al minuto, media di due misure. Se è sbagliata, saranno sbagliate tutte le dosi.");
  const bool odd = flowOdd(flow, expected[p]);
  if (odd) q += tr(" ATTENZIONE: una pompa ") + model[p] + tr(" dà circa ") + mlText(expected[p]) + tr(" al minuto. Controlla la misura, l'aria nel tubo e il modello scelto.");
  if (!confirmed(d, 1, q, (tr("Usa ") + mlText(flow)).c_str(), big || odd)) return;
  Care k = care[p]; k.calAt = timeOk ? time(nullptr) : 0;
  if (!saveCfg(p, c)) return bad(BROKEN);
  saveCare(p, k);
  if (maRun[p] >= MA_OPEN) { maNormal[p] = maRun[p]; prefs.putFloat(Key('m', p).k, maNormal[p]); }
  calReady[p] = false; calFirst[p] = 0;
  logf("%s: portata %.2f ml/min, corrente %.0f mA, blocco oltre %.0f", NAME[p], flow / 1000.0, maNormal[p], stallLimit(maNormal[p]));
  apiState();
}
void apiReset() {
  JsonDocument d; int p; if (!pumpBody(d, p)) return;
  if (!timeOk) return bad("ora sconosciuta");
  if (run.active && run.p == p) return bad("ferma prima la pompa");
  if (!today(p)) return bad(BROKEN);
  const uint32_t n = counted(led[p], utcMin());
  if (!confirmed(d, 1, title(p) + tr(": azzerare il conteggio del blocco? Fra oggi e le ultime 23 ore risultano ") + mlText(n) + tr(". Il liquido già in vasca resta."), tr("Continua"), false, 2)) return;
  if (!confirmed(d, 2, tr("Dopo l'azzeramento potranno uscire altri ") + mlText(cfg[p].capUl) + ": " + mlText(n + cfg[p].capUl) + tr(" in tutto. Il programma non cambia."), (tr("Azzera ") + mlText(n)).c_str(), true)) return;
  Ledger l = led[p];
  l.usedUl = 0;
  for (uint32_t &x : l.ul) x = 0;
  if (!saveLed(p, l)) return bad(BROKEN);
  notify("%s: conteggio del blocco azzerato a mano, erano %.2f ml", NAME[p], n / 1000.0);
  apiState();
}
void apiTank() {
  JsonDocument d; int p; if (!pumpBody(d, p)) return;
  Care c = care[p];
  if (!toUl(d["size"], c.sizeUl, 50000) || !toUl(d["left"], c.leftUl, 50000) || c.leftUl > c.sizeUl) return bad("tanica: contenuto fra 0 e la capienza, massimo 50 litri");
  done(saveCare(p, c) ? nullptr : BROKEN);
}
void apiLook() {
  JsonDocument d; int p; if (!pumpBody(d, p)) return;
  if (!d["look"].is<JsonObject>()) return bad("richiesta non valida");
  String s; serializeJson(d["look"], s);
  if (s.length() > 280) return bad("aspetto troppo lungo");
  if (!prefs.putString(Key('v', p).k, s)) return bad(BROKEN);
  look[p] = s;
  apiState();
}
// Pompa montata. Un modello nuovo azzera la portata: con quella vecchia ogni dose sarebbe sbagliata, e il blocco conta i ml calcolati.
void apiModel() {
  JsonDocument d; int p; uint32_t flow; if (!pumpBody(d, p)) return;
  const String m = d["model"] | "";
  if (m.length() > 24 || !toUl(d["expected"], flow, FLOW_MAX / 1000.0f)) return bad("richiesta non valida");
  for (char c : m) if (!isalnum((unsigned char)c) && c != '-' && c != ' ' && c != ':' && c != '.') return bad("sigla non valida");
  if (run.active && run.p == p) return bad("ferma prima la pompa");
  Cfg c = cfg[p];
  if (c.flow && !confirmed(d, 1, title(p) + tr(": pompa ") + (m.length() ? m : String(tr("senza modello"))) + tr(". La taratura si azzera e il programma si spegne: va tarata di nuovo prima di dosare."), tr("Cambia pompa"), true)) return;
  c.flow = 0; c.on = 0;
  if (!saveCfg(p, c)) return bad(BROKEN);
  maNormal[p] = 0; prefs.remove(Key('m', p).k); calReady[p] = false; calFirst[p] = 0;
  model[p] = m; expected[p] = flow;
  if (m.length()) prefs.putString(Key('p', p).k, m); else prefs.remove(Key('p', p).k);
  prefs.putUInt(Key('x', p).k, flow);
  logf("%s: pompa %s", NAME[p], m.length() ? m.c_str() : tr("senza modello"));
  apiState();
}
// Aggiunge o toglie l'ultima pompa. Contatore e blocco restano in memoria: rimetterla non azzera nulla.
void apiPumps() {
  JsonDocument d; if (!body(d)) return;
  const int n = d["count"] | 0;
  if (n < 1 || n > MAXP || abs(n - np) != 1) return bad("numero di pompe non valido");
  if (n < np && (cfg[n].on || (run.active && run.p == n))) return bad("prima spegni il programma di questa pompa");
  if (!prefs.putInt("np", n)) return bad(BROKEN);
  np = n;
  logf("pompe montate: %d", np);
  apiState();
}
// Sospende o riprende tutti i programmi. minutes: 0 = riprendi, -1 = finché non si riprende. Dosi manuali e taratura restano possibili.
void apiPause() {
  JsonDocument d; if (!body(d)) return;
  const int n = d["minutes"] | -2;
  if (n < -1 || n > 30 * 1440) return bad("pausa: al massimo 30 giorni");
  if (n >= 0 && !timeOk) return bad("ora sconosciuta");
  const uint32_t end = n < 0 ? UINT32_MAX : n ? (uint32_t)time(nullptr) + n * 60 : 0;
  // Fermare non chiede nulla, dosare prima del previsto sì.
  if (paused() && end < pauseEnd && !confirmed(d, 1, n ? tr("Accorciare la pausa? I programmi riprendono prima.") : tr("Riprendere i programmi? Si riparte dalla prossima dose: quelle passate non vengono recuperate."), n ? tr("Accorcia") : tr("Riprendi"))) return;
  if (!n) return done(!pauseEnd || resume(localMin()) ? nullptr : BROKEN);
  if (!prefs.putUInt("pause", end)) return bad(BROKEN);
  pauseEnd = end;
  if (!run.service) endRun(tr("pausa"), true);
  if (n > 0) logf("programmi in pausa per %d minuti", n); else logf("programmi in pausa");
  apiState();
}
void apiLitres() {
  JsonDocument d; if (!body(d)) return;
  const float l = d["litres"] | -1.0f;
  if (!(l >= 0 && l <= 100000)) return bad("litri non validi");
  for (int p = 0; p < MAXP; p++) if (afrError(cfg[p], l)) return bad("con questi litri il blocco di All-For-Reef sarebbe troppo alto: prima abbassalo");
  if (litres > 0 && l > litres && !confirmed(d, 1, tr("Litri netti della vasca: da ") + String(litres, 0) + tr(" a ") + String(l, 0) + tr(". Salgono anche il massimo di All-For-Reef e le dosi suggerite: il valore è giusto?"), tr("Sì, salva"))) return;
  if (!prefs.putFloat("litres", l)) return bad(BROKEN);
  litres = l;
  apiState();
}
// ---------- test dell'acqua ----------
void apiTests() {
  JsonDocument d;
  JsonArray a = d["tests"].to<JsonArray>();
  for (int w = 0; w < W_COUNT; w++) {
    JsonObject o = a.add<JsonObject>();
    const WhatInfo &i = WHAT[w];
    o["name"] = tr(i.name); o["unit"] = i.unit; o["dec"] = i.dec; o["max"] = i.max; o["every"] = tests.every[w];
    JsonArray rows = o["rows"].to<JsonArray>();
    for (uint32_t k = 0; k < tests.n; k++) if (tests.row[k].what == w) { JsonArray r = rows.add<JsonArray>(); r.add(tests.row[k].at); r.add(serialized(String(tests.row[k].v, (unsigned)i.dec + 1))); }
    int pump = -1, many = 0;
    for (int p = 0; p < np; p++) if (raises(cfg[p].kind, w)) { pump = p; many++; }
    TestRow x, y;
    if (many != 1) continue;  // nessuna pompa, o più di una: il conto non sarebbe chiaro
    o["pump"] = pump;
    const bool afr = cfg[pump].kind == K_AFR;
    const float eff = afr ? afrEffect(w) : effect[pump];
    if (!(litres > 0)) { o["why"] = tr("Per calcolare il consumo inserisci i litri netti della vasca."); continue; }
    if (!(eff > 0)) { o["why"] = tr("Per calcolare il consumo inserisci di quanto 1 ml in 100 litri alza il valore: è scritto in etichetta."); continue; }
    if (testLast(tests, w, x, y) < 2) continue;
    const float given = mlBetween(hist, HISTN, histSeq, pump, x.at, y.at), use = usePerDay(x, y, given, litres, eff);
    if (given < 0) { o["why"] = tr("Non conosco tutte le dosi uscite fra gli ultimi due test: il calcolo parte dal prossimo."); continue; }
    if (isnan(use)) { o["why"] = tr("Servono due test distanti fra 1 e 30 giorni."); continue; }
    o["use"] = use; o["daily"] = dailyFor(use, cfg[pump].dailyUl / 1000.0f, litres, eff, afr);
    TestRow kx, ky, cx, cy;
    if (afr && testLast(tests, W_KH, kx, ky) == 2 && testLast(tests, W_CA, cx, cy) == 2 && ky.v < kx.v - .2f && cy.v > cx.v + 10) o["note"] = tr("Il KH scende mentre il calcio sale: non aumentare, ripeti prima i due test.");
    else if (afr) o["note"] = w == W_KH ? tr("Prima di cambiare la dose guarda anche il calcio: il produttore di All-For-Reef indica di regolarsi su quello.") : tr("Il produttore di All-For-Reef indica il calcio come guida per la dose.");
  }
  sendJson(200, d);
}
void apiTestAdd() {
  JsonDocument d; if (!body(d)) return;
  const int w = d["what"] | -1;
  if (w < 0 || w >= W_COUNT) return bad("test sconosciuto");
  Tests t = tests;
  if (d["every"].is<int>()) { const int e = d["every"]; if (e < 0 || e > 90) return bad("promemoria: da 0 a 90 giorni"); t.every[w] = e; }
  else if (d["remove"].is<uint32_t>()) { if (!testRemove(t, w, d["remove"])) return bad("test non trovato"); }
  else {
    if (!timeOk) return bad("ora sconosciuta");
    const float v = d["value"] | -1.0f;
    if (!(v >= 0 && v <= WHAT[w].max)) return bad("valore non credibile: controlla l'unità di misura");
    TestRow x, y;
    if (testLast(t, w, x, y) && y.v > 0 && fabsf(v - y.v) > y.v * .25f && !confirmed(d, 1, String(tr(WHAT[w].name)) + ": " + String(v, (unsigned)WHAT[w].dec) + " " + WHAT[w].unit + tr(", l'ultima volta era ") + String(y.v, (unsigned)WHAT[w].dec) + tr(". È una differenza grande: il valore è giusto?"), tr("Sì, salva"))) return;
    testAdd(t, w, v, time(nullptr));
  }
  if (prefs.putBytes("tests", &t, sizeof t) != sizeof t) return bad(BROKEN);
  tests = t;
  apiTests();
}
void testTick() {
  static Alert due[W_COUNT];
  for (int w = 0; w < W_COUNT && timeOk; w++) {
    TestRow x, y;
    const bool any = testLast(tests, w, x, y);
    alertWhile(due[w], tests.every[w] && any && time(nullptr) - y.at > tests.every[w] * 86400u, 24, "%s: è ora di rifare il test, l'ultimo è di %lu giorni fa", tr(WHAT[w].name), any ? (uint32_t)(time(nullptr) - y.at) / 86400 : 0);
  }
}

void routes() {
  server.on("/api/tests", HTTP_GET, apiTests);
  server.on("/api/tests", HTTP_POST, apiTestAdd);
  server.on("/api/effect", HTTP_POST, [] {
    JsonDocument d; int p; if (!pumpBody(d, p)) return;
    const float e = d["effect"] | -1.0f;
    if (!(e >= 0 && e <= 1000)) return bad("valore non valido");
    if (!prefs.putFloat(Key('e', p).k, e)) return bad(BROKEN);
    effect[p] = e;
    apiState();
  });
  server.on("/api/state", HTTP_GET, apiState);
  server.on("/api/config", HTTP_POST, apiConfig);
  server.on("/api/liquid", HTTP_POST, apiLiquid);
  server.on("/api/dose", HTTP_POST, apiDose);
  server.on("/api/calibrate", HTTP_POST, apiCalibrate);
  server.on("/api/reset", HTTP_POST, apiReset);
  server.on("/api/tank", HTTP_POST, apiTank);
  server.on("/api/look", HTTP_POST, apiLook);
  server.on("/api/model", HTTP_POST, apiModel);
  server.on("/api/pumps", HTTP_POST, apiPumps);
  server.on("/api/litres", HTTP_POST, apiLitres);
  server.on("/api/pause", HTTP_POST, apiPause);
  server.on("/api/service", HTTP_POST, [] {
    JsonDocument d; int p; if (!pumpBody(d, p)) return;
    if (run.active) return bad("una pompa è già in funzione");
    if (!confirmed(d, 1, title(p) + tr(": gira 3 minuti e questi ml non vengono contati nel blocco. Metti l'uscita del tubo in un bicchiere graduato, non in vasca. Per tarare, il tubo deve essere già pieno."), tr("Tubo nel bicchiere, avvia"), true)) return;
    calReady[p] = false; maRun[p] = 0;
    done(startRun(p, 0, CAL_MS, 0, true));
  });
  server.on("/api/stop", HTTP_POST, [] {  // senza password: fermare deve riuscire sempre
    if (!server.hasHeader("X-Coralchemy")) return sendJson(403, "{\"error\":\"manca X-Coralchemy\"}");
    endRun(tr("comando"), true);
    apiState();
  });
  server.on("/api/clear", HTTP_POST, [] {
    JsonDocument d; int p; if (!pumpBody(d, p)) return;
    Cfg c = cfg[p]; c.fault = F_NONE;
    done(saveCfg(p, c) ? nullptr : BROKEN);
  });
  server.on("/api/history", HTTP_GET, [] {
    const int p = server.arg("pump").toInt();
    if (p < 0 || p >= np) return bad("pompa inesistente");
    static uint32_t t[HIST_DAYS][2];
    histDays(hist, HISTN, histSeq, p, dayNumber(localNow()), t);
    String s = "{\"days\":[";
    for (int i = 0; i < HIST_DAYS; i++) s += String(i ? ",[" : "[") + String(t[i][0] / 100.0, 2) + "," + String(t[i][1] / 100.0, 2) + "]";
    sendJson(200, s + "]}");
  });
  server.on("/api/doses", HTTP_GET, [] {
    pages("", histSeq, HISTN, [](int i) { const HistRow &h = hist[i]; return String(h.at) + "," + h.pump + "," + String(h.cl / 100.0, 2) + "," + h.kind; });
  });
  server.on("/api/sensors", HTTP_GET, [] {
    JsonDocument d;
    JsonArray a = d.to<JsonArray>();
    for (auto &c : sens.cols) if (c[0]) a.add(c);
    String k; serializeJson(d, k);
    pages("\"cols\":" + k + ",", sens.seq, sens.CAP, [](int i) {
      String s = String(sens.row[i].at);
      for (int c = 0; c < 6 && sens.cols[c][0]; c++) s += "," + (isnan(sens.row[i].v[c]) ? String("null") : String(sens.row[i].v[c], 2));
      return s;
    });
  });
}

// ---------- avvio e ciclo ----------
void setup() {
  for (int g : PUMP) { digitalWrite(g, LOW); pinMode(g, OUTPUT); digitalWrite(g, LOW); }
  for (float &x : mA) x = NAN;
  Serial.begin(115200);
  if (!prefs.begin("doser", false)) logf("memoria non disponibile");
  np = constrain(prefs.getInt("np", np), 1, MAXP);
  litres = prefs.getFloat("litres", litres);
  pauseEnd = prefs.getUInt("pause", 0);
  for (int p = 0; p < MAXP; p++) { effect[p] = prefs.getFloat(Key('e', p).k, 0); if (!(effect[p] >= 0 && effect[p] <= 1000)) effect[p] = 0; maNormal[p] = prefs.getFloat(Key('m', p).k, 0); look[p] = prefs.getString(Key('v', p).k, ""); model[p] = prefs.getString(Key('p', p).k, ""); expected[p] = prefs.getUInt(Key('x', p).k, 0); }
  if (prefs.getBytesLength("tests") == sizeof tests) prefs.getBytes("tests", &tests, sizeof tests);
  if (!testsOk(tests)) { logf("registro dei test illeggibile, azzerato"); tests = Tests{}; }

  esp_timer_create_args_t a = {};
  a.callback = [](void *) { pumpsOff(); timerDone = true; };
  a.name = "off";
  if (esp_timer_create(&a, &offTimer) != ESP_OK) logf("timer di spegnimento guasto: nessuna dose");
  pinMode(BUTTON, INPUT_PULLUP);
  esp_timer_handle_t button;
  a.callback = buttonTick; a.name = "stop";
  if (esp_timer_create(&a, &button) != ESP_OK || esp_timer_start_periodic(button, 50000) != ESP_OK) logf("tasto di arresto non disponibile");
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setTimeOut(20);

  routes();
  storeAdd(doseCopy);
  storeAdd(sensCopy);
  nodeListen(LAMP_TOPIC, lampTake);
  NodeConfig c;
  c.host = "coralchemy-doser"; c.title = "Dosatore"; c.ap = "Coralchemy Doser"; c.node = "doser"; c.fw = FW; c.lang = DEVICE_LANG; c.words = EN; c.nWords = sizeof EN / sizeof *EN; c.password = AP_PASS; c.tz = TZ_RULE; c.mini = PAGE;
  c.uiUrl = UI_URL; c.mqttUri = MQTT_URI; c.notifyUrl = NOTIFY_URL;
  c.beforeRestart = [] { endRun(tr("riavvio"), true); pumpsOff(); };
  c.busy = [] { return run.active; };
  nodeBegin(c);
  if (xTaskCreate(stopTask, "stop", 6144, nullptr, 2, nullptr) != pdPASS) logf("arresto rapido non disponibile");

  // Dopo nodeBegin: da qui gli avvisi partono davvero.
  for (int p = 0; p < MAXP; p++) {
    if (prefs.isKey(Key('n', p).k)) prefs.getString(Key('n', p).k, NAME[p], sizeof NAME[p]);
    load('c', p, cfg[p]); load('l', p, led[p]); load('t', p, care[p]);
    if (cfgError(cfg[p])) { notify("%s: impostazioni non valide, azzerate", NAME[p]); cfg[p] = Cfg{}; }
    if (!led[p].openUl) continue;
    Ledger l = led[p];
    notify("%s: dose interrotta da un riavvio. Contati %.2f ml, possono esserne usciti meno", NAME[p], l.openUl / 1000.0);
    tankUse(p, l.openUl);
    histAdd(l.openAt, p, l.openUl, H_CUT);
    l.openUl = 0;
    saveLed(p, l);
  }
}

// Prima ora valida dopo l'accensione: le dosi precedenti non scadono per il tempo passato da spento.
void offCheck() {
  const uint32_t seen = prefs.getUInt("seen", 0), m = utcMin();
  bool counts = false;
  for (int p = 0; p < MAXP; p++) {
    Ledger l = led[p];
    if (!seen || m <= seen + OFF_TRUST_MIN) continue;
    counts = offShift(l, seen, m) || counts;
    if (!saveLed(p, l)) led[p] = l;
  }
  if (counts) notify("Dosatore spento per circa %.1f ore: per prudenza le dosi di prima contano ancora nel blocco, qualcuna può saltare", (m - seen) / 60.0);
}
// Orologio saltato: non si sa più che giorno è davvero, quindi il massimo vale come raggiunto.
void clockExhaust() {
  notify("L'orologio ha fatto un salto: per prudenza nessun'altra dose per 23 ore");
  for (int p = 0; p < MAXP; p++) {
    Ledger l = led[p];
    rollDay(l, cfg[p], localMin(), utcMin());
    exhaust(l, cfg[p], utcMin());
    l.lastSlot = localMin();
    if (!saveLed(p, l)) led[p] = l;
  }
}
void jumpCheck() {
  static bool checked;
  static uint32_t savedAt;
  if (!timeOk) return;
  if (!checked) { checked = true; offCheck(); }
  if (clockJump()) clockExhaust();
  if (!savedAt || millis() - savedAt >= 600000) { savedAt = millis() | 1; prefs.putUInt("seen", utcMin()); }  // sempre dopo i controlli
}
Alert memAlert[MAXP];
bool memBad[MAXP];
void doseTick() {
  static Alert noTime, still, skipped[MAXP], idle[MAXP];
  alertWhile(noTime, !timeOk && millis() > 900000, 12, "Ora sconosciuta da 15 minuti: nessuna dose parte finché non torna internet");
  jumpCheck();
  const bool pause = paused();
  alertWhile(still, pause, 24, "Dosaggio in pausa: le dosi programmate non partono");
  if (!timeOk || run.active) return;
  for (int p = 0; p < np; p++) {
    const bool ok = today(p);
    alertWhile(memAlert[p], !ok, 12, "%s: memoria guasta, il dosaggio è fermo", NAME[p]);
    memBad[p] = !ok;
    if (!ok) continue;  // il vecchio contatore resta valido: si riprova
    const uint32_t days = led[p].lastAt ? (time(nullptr) - led[p].lastAt) / 86400 : 0;
    alertWhile(idle[p], cfg[p].on && !pause && isCarbon(cfg[p].kind) && days >= 3, 24, "%s: carbonio fermo da %lu giorni, valuta di ripartire da metà dose", NAME[p], days);
    if (!cfg[p].on || run.active) continue;
    Ledger l = led[p];
    uint32_t missed;
    const uint32_t slot = takeSlot(cfg[p], l, localMin(), missed);
    if (pause) {  // le dosi della pausa si segnano come passate: alla ripresa niente arretrati né avvisi
      if (slot || missed) skipUntil(p, localMin());
      continue;
    }
    if (missed) {
      notify("%s: %lu dosi saltate, non vengono recuperate", NAME[p], missed);
      if (!saveLed(p, l)) led[p] = l;
    }
    if (!slot) continue;
    const uint32_t ul = perDose(cfg[p]);
    if (const char *e = startRun(p, ul, doseMs(ul, cfg[p].flow), slot, false)) {
      led[p].lastSlot = slot;
      // Col blocco raggiunto se ne saltano molte di fila: un avviso ogni 12 ore, le altre nel registro.
      if (!alertWhile(skipped[p], true, 12, "%s: dose saltata, %s", NAME[p], tr(e))) logf("%s: dose saltata, %s", NAME[p], tr(e));
    } else skipped[p].on = false;
  }
}
void calTick() {
  static Alert late[MAXP];
  for (int p = 0; p < np && timeOk; p++) {
    const uint32_t days = care[p].calAt ? ((uint32_t)time(nullptr) - care[p].calAt) / 86400 : 0;
    alertWhile(late[p], cfg[p].on && days > CAL_DAYS && days < 10000, 24 * 14, "%s: tarata %lu giorni fa. Rifai la misura: il tubo si consuma e la portata cambia", NAME[p], days);
  }
}
void statusTick() {
  int level = 0;
  for (int p = 0; p < np; p++) {
    if (cfg[p].fault) return nodeStatus(2, "%s: guasto", NAME[p]);
    if (memBad[p]) return nodeStatus(2, "Memoria guasta, dosaggio fermo");
    if ((care[p].sizeUl && care[p].leftUl <= care[p].sizeUl / 10) || !ina[p / 3].ok) level = 1;
  }
  if (!timeOk) return nodeStatus(1, "Ora sconosciuta, dosaggio fermo");
  if (run.active) return nodeStatus(level, "In funzione: %s", NAME[run.p]);
  if (paused()) return nodeStatus(1, "Dosaggio in pausa");
  uint32_t next = UINT32_MAX;
  for (int p = 0; p < np; p++) if (cfg[p].on) next = min(next, nextDue(cfg[p], localMin()));
  if (next == UINT32_MAX) nodeStatus(level, "Programmi spenti");
  else nodeStatus(level, "Prossima dose alle %02lu:%02lu", next % 1440 / 60, next % 60);
}

void loop() {
  static uint32_t fast, slow, minute;
  if (run.active && timerDone) endRun("", false);
  if (stopNow) { endRun(tr("arresto immediato"), true); stopNow = false; }
  nodeLoop();
  if (millis() - fast >= 100) { fast = millis(); currentTick(); }
  if (millis() - slow >= 1000) { slow = millis(); doseTick(); faultTick(); statusTick(); sensTick(); }
  if (!minute || millis() - minute >= 60000) { minute = millis() | 1; inaProbe(); lampTick(); testTick(); calTick(); }
}
