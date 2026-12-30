// Sonde dell'acquario: pH DFRobot Gravity V2 e NTC su ADS1115. WiFi, pagine, avvisi, storico e messaggi fra nodi stanno in node/.
#include <coralchemy.h>
#include <Adafruit_ADS1X15.h>
#include <Wire.h>
#include <esp_timer.h>
#include "secrets.h"
#include "core.h"
#include "en.h"
#include "page.h"
#ifndef MQTT_URI
#define MQTT_URI ""
#endif
#ifndef NOTIFY_URL
#define NOTIFY_URL ""
#endif
#ifndef DEVICE_LANG
#define DEVICE_LANG "it"
#endif
#ifndef UI_URL
#define UI_URL ""
#endif
#ifndef AP_PASS
#define AP_PASS WIFI_PASSWORD
#endif
#ifndef TZ_RULE
#define TZ_RULE ""
#endif
static_assert(sizeof(AP_PASS) >= 9, "AP_PASS in secrets.h: almeno 8 caratteri");

#define FW "1.2.0"
#ifndef HOST
#define HOST "coralchemy-probes"  // si può cambiare in secrets.h
#endif
const int SDA_PIN = 8, SCL_PIN = 9, ADS_ADDR = 0x48;
const int WIN = 30;                          // secondi di finestra per l'oscillazione
const uint32_t CAL_MS = 30 * 60000UL;        // la taratura guidata si chiude da sola
const uint32_t FAULT_MS = 60000, REMIND_DAYS = 30;

Preferences prefs;
Adafruit_ADS1115 ads;
bool adsOk = false;
Cal cal;
uint32_t calAt = 0;                          // 0 = data sconosciuta
Point points[2];
uint32_t calSince = 0;                       // taratura guidata in corso: il pH non esce da qui
bool calOn = false;
float volts[4] = {NAN, NAN, NAN, NAN}, win[4][WIN], value[NPROBES];
int winN = 0, winI = 0;
struct State { bool on = true, fault = false; uint32_t okAt = 0; Limit limit; Alarm alarm; Alert faultAlert, limitAlert; } st[NPROBES];

typedef Series<4, 432> Hist;                 // un campione ogni 10 minuti, 3 giorni
Hist hist;
int histMerge(uint8_t *d, int n) { return hist.merge(d, n); }
void histPublish();
Store histCopy = {"coralchemy/probes/history", Hist::HEAD + Hist::CAP * (int)sizeof(Hist::Row), histMerge, histPublish};
void histPublish() { storePublish(histCopy, hist.cols, Hist::HEAD, hist.row, Hist::CAP, hist.seq); }

String num(float x, int d) { return isnan(x) ? String("null") : String(x, d); }
String it(float x, int d) { if (isnan(x)) return "nessuna"; String s(x, d); if (!strcmp(nodeLang, "it")) s.replace(".", ","); return s; }
bool shown(int i) { return st[i].on && !(calOn && PROBES[i].ch == PH_CH); }  // durante la taratura la sonda è nelle buste: per tutti è spenta

// ---------- letture ----------
// 64 campioni, media del 50% centrale: toglie spike e rumore. Circa 75 ms per canale a 860 campioni al secondo.
const int OVERSAMPLE = 64;
float readV(int ch) {
  int16_t v[OVERSAMPLE];
  static const uint16_t MUX[4] = {ADS1X15_REG_CONFIG_MUX_SINGLE_0, ADS1X15_REG_CONFIG_MUX_SINGLE_1, ADS1X15_REG_CONFIG_MUX_SINGLE_2, ADS1X15_REG_CONFIG_MUX_SINGLE_3};
  for (int k = 0; k < OVERSAMPLE; k++) {
    ads.startADCReading(MUX[ch], false);  // readADC_SingleEnded attende senza timeout: con l'ADS che non converte il C3 si pianta
    const uint32_t t0 = millis();
    while (!ads.conversionComplete()) if (millis() - t0 > 20) return NAN;
    v[k] = ads.getLastConversionResults();
  }
  for (int i = 1; i < OVERSAMPLE; i++)
    for (int j = i; j > 0 && v[j - 1] > v[j]; j--) { const int16_t t = v[j]; v[j] = v[j - 1]; v[j - 1] = t; }
  int32_t sum = 0;
  for (int k = OVERSAMPLE / 4; k < OVERSAMPLE * 3 / 4; k++) sum += v[k];
  return sum / (OVERSAMPLE / 2.0f) * ads.computeVolts(1);  // computeVolts(1) = volt per passo
}
bool adsThere() { Wire.beginTransmission(ADS_ADDR); return Wire.endTransmission() == 0; }  // la libreria non si accorge se il chip sparisce e ridà valori vecchi
bool adsStart() {
  if (!adsThere() || !ads.begin(ADS_ADDR)) return false;
  ads.setGain(GAIN_ONE);  // 4,096 V: copre NTC (3,3 V) e Gravity (0-3 V)
  ads.setDataRate(RATE_ADS1115_860SPS);
  return true;
}
float span(int c) {
  float lo = 99, hi = -99;
  for (int i = 0; i < winN; i++) if (!isnan(win[c][i])) { lo = min(lo, win[c][i]); hi = max(hi, win[c][i]); }
  return hi >= lo ? hi - lo : NAN;
}
void readAll() {
  static Alert alert;
  static uint32_t lastTry;
  static int missed;
  if (!adsOk && millis() - lastTry > 10000) {
    lastTry = millis();
    if ((adsOk = adsStart())) { missed = 0; notify("Sonde: il convertitore ADS1115 risponde di nuovo"); }
  }
  const bool there = adsOk && adsThere();
  if (adsOk && !there && ++missed >= 5) { adsOk = false; logf("ADS1115 non risponde"); }
  if (there) missed = 0;
  alertWhile(alert, !adsOk, 6, "Sonde: il convertitore ADS1115 non risponde, pH e temperatura non disponibili");
  for (int c = 0; c < 4; c++) win[c][winI] = volts[c] = there ? readV(c) : NAN;
  winI = (winI + 1) % WIN;
  if (there) { if (winN < WIN) winN++; } else winN = winI = 0;  // la finestra di stabilità riparte da capo
  for (int i = 0; i < NPROBES; i++) value[i] = probeValue(i, volts, cal);
}

// ---------- avvisi e stato ----------
bool calLate() { return calAt && timeOk && time(nullptr) - calAt > REMIND_DAYS * 86400; }
void watch() {
  int level = adsOk ? 0 : 2;
  String text;
  for (int i = 0; i < NPROBES; i++) {
    State &s = st[i];
    const Probe &p = PROBES[i];
    if (!shown(i)) { s.fault = false; s.okAt = millis(); s.alarm = {}; s.limitAlert = s.faultAlert = {}; continue; }
    if (!isnan(value[i])) s.okAt = millis();
    const bool was = s.fault;
    s.fault = millis() - s.okAt > FAULT_MS;
    if (was && !s.fault) notify("Sonde: %s di nuovo leggibile, %s %s", tr(p.name), it(value[i], p.decimals).c_str(), p.unit);
    alertWhile(s.faultAlert, s.fault && adsOk, 6, "Sonde: %s non leggibile, sonda staccata o guasta", p.name);
    if (alarmStep(s.alarm, s.limit, value[i], millis()) && !s.alarm.state) notify("Sonde: %s rientrato, %s %s", tr(p.name), it(value[i], p.decimals).c_str(), p.unit);
    alertWhile(s.limitAlert, s.alarm.state != 0, 6, "Sonde: %s %s, ora %s %s", tr(p.name), s.alarm.state > 0 ? tr("troppo alto") : tr("troppo basso"), it(value[i], p.decimals).c_str(), p.unit);
    if (s.fault) level = 2; else if (s.alarm.state && level < 1) level = 1;
    text += (text.length() ? ", " : "") + (i ? String("") : String(tr(p.name)) + " ") + (isnan(value[i]) ? String(tr("non leggibile")) : it(value[i], p.decimals)) + (*p.unit ? String(" ") + p.unit : String(""));
  }
  if (calOn) text += (text.length() ? ", " : "") + String(tr("taratura pH in corso"));
  if (!level && (calLate() || probeHealth(cal))) level = 1;
  static Alert late;
  alertWhile(late, calLate(), 24 * 7, "Sonde: sono passati più di %lu giorni dalla taratura del pH", (unsigned long)REMIND_DAYS);
  nodeStatus(level, "%s", text.length() ? text.c_str() : tr("Monitoraggio spento"));
}
void linkTick() {
  Packet p = {};
  for (int i = 0; i < NPROBES; i++) {
    if (!shown(i)) continue;
    Value &v = p.v[p.count++];
    linkText(v.name, PROBES[i].name); linkText(v.unit, PROBES[i].unit);
    v.decimals = PROBES[i].decimals; v.value = value[i];
  }
  if (p.count) linkSend(p);
}
void histTick() {
  static uint32_t last;
  if (!timeOk || millis() < 90000 || (last && millis() - last < 600000)) return;
  Hist::Row row = {(uint32_t)time(nullptr), {NAN, NAN, NAN, NAN}};
  bool any = false;
  for (int i = 0; i < NPROBES; i++) {
    if (!shown(i) || isnan(value[i])) continue;
    const int c = hist.col(PROBES[i].key);
    if (c >= 0) { row.v[c] = value[i]; any = true; }
  }
  if (!any) return;
  last = millis();
  hist.row[hist.seq++ % Hist::CAP] = row;
  histPublish();
}

// ---------- API ----------
// Formato letto da Home Assistant: non cambiare nomi né null.
void apiLegacy() {
  String j = "{\"adc\":" + String(adsOk ? "true" : "false") + ",\"temp\":" + num(shown(1) ? value[1] : NAN, 2) + ",\"ph\":" + num(shown(0) ? value[0] : NAN, 2) + ",\"v\":[";
  for (int c = 0; c < 4; c++) j += num(volts[c], 4) + (c < 3 ? "," : "],\"span\":[");
  for (int c = 0; c < 4; c++) j += num(span(c), 4) + (c < 3 ? "," : "]");
  j += String(",\"ph_on\":") + (shown(0) ? "true" : "false") + ",\"temp_on\":" + (shown(1) ? "true" : "false") + "}";
  sendJson(200, j);
}
bool sane(const char *s) { for (; *s; s++) if (!isalnum((unsigned char)*s)) return false; return true; }  // le colonne arrivano anche dal broker
void put(JsonVariant o, float x) { if (isnan(x)) o.set(nullptr); else o.set(x); }
void apiState() {
  JsonDocument d;
  const struct tm t = localNow();
  char b[24]; strftime(b, sizeof b, "%d/%m %H:%M", &t);
  d["fw"] = FW; d["lang"] = nodeLang; d["time_ok"] = timeOk; d["time"] = b; d["now"] = timeOk ? (uint32_t)time(nullptr) : 0;
  d["adc"] = adsOk; d["rssi"] = WiFi.RSSI(); d["uptime_s"] = (uint32_t)(esp_timer_get_time() / 1000000);
  for (int i = 0; i < NPROBES; i++) {
    JsonObject o = d["probes"].add<JsonObject>();
    const State &s = st[i];
    const Probe &p = PROBES[i];
    o["key"] = p.key; o["name"] = p.name; o["unit"] = p.unit; o["dec"] = p.decimals; o["on"] = s.on; o["fault"] = s.fault || !adsOk; o["alarm"] = s.alarm.state; o["ch"] = p.ch;
    put(o["value"].to<JsonVariant>(), value[i]); put(o["lo"].to<JsonVariant>(), s.limit.lo); put(o["hi"].to<JsonVariant>(), s.limit.hi); o["hyst"] = s.limit.hyst; o["minutes"] = s.limit.minutes; o["min"] = p.lo; o["max"] = p.hi;
  }
  for (int c = 0; c < 4; c++) { put(d["v"][c].to<JsonVariant>(), volts[c]); put(d["span"][c].to<JsonVariant>(), span(c)); }
  JsonObject c = d["cal"].to<JsonObject>();
  c["on"] = calOn; c["left_s"] = calOn ? (CAL_MS - min(CAL_MS, (uint32_t)(millis() - calSince))) / 1000 : 0;
  c["stable"] = winN >= WIN && span(PH_CH) <= STABLE_V; c["samples"] = winN;
  c["v7"] = cal.v7; c["v4"] = cal.v4; c["toff"] = cal.tOff; c["slope"] = slopePct(cal); c["offset"] = offsetMv(cal); c["health"] = probeHealth(cal); c["remind"] = REMIND_DAYS;
  if (calAt && timeOk) c["days"] = (uint32_t)(time(nullptr) - calAt) / 86400; else c["days"] = nullptr;
  for (const Point &p : points) { JsonObject o = c["points"].add<JsonObject>(); o["ok"] = p.ok; o["ph"] = p.ph; o["v"] = p.v; }
  nodesJson(d["nodes"].to<JsonArray>());
  sendJson(200, d);
}
void done(const char *e) { if (e) bad(e); else apiState(); }

const char *saveCal(const Cal &c, bool dated) {
  if (const char *e = calError(c)) return e;
  if (!prefs.putFloat("v7", c.v7) || !prefs.putFloat("v4", c.v4) || !prefs.putFloat("toff", c.tOff)) {
    prefs.putFloat("v7", cal.v7); prefs.putFloat("v4", cal.v4); prefs.putFloat("toff", cal.tOff);  // mai metà taratura vecchia e metà nuova
    return "memoria guasta: non salvato";
  }
  cal = c;
  if (dated) { calAt = timeOk ? time(nullptr) : 0; prefs.putUInt("calat", calAt); }
  logf("taratura: V7 %.4f, V4 %.4f, temperatura %+.2f, pendenza %.0f%%", c.v7, c.v4, c.tOff, slopePct(c));
  return nullptr;
}
void calEnd() { calOn = false; points[0] = points[1] = {}; }
bool toFloat(JsonVariant v, float &x) { if (!v.is<float>()) return false; x = v; return isfinite(x); }
bool toLimit(JsonVariant v, float &x) { if (v.isNull()) { x = NAN; return true; } return toFloat(v, x); }

void apiProbe() {
  JsonDocument d; if (!body(d)) return;
  int i = 0;
  while (i < NPROBES && strcmp(PROBES[i].key, d["key"] | "")) i++;
  if (i == NPROBES) return bad("misura inesistente");
  Limit l;
  if (!d["on"].is<bool>() || !toLimit(d["lo"], l.lo) || !toLimit(d["hi"], l.hi) || !toFloat(d["hyst"], l.hyst) || !d["minutes"].is<uint16_t>()) return bad("richiesta non valida");
  l.minutes = d["minutes"];
  if (const char *e = limitError(l, PROBES[i])) return bad(e);
  const bool on = d["on"];
  if (st[i].on && !on && !confirmed(d, 1, String(tr("Spegnere ")) + tr(PROBES[i].name) + tr("? Sparisce anche da Home Assistant e dagli altri dispositivi, e non arrivano più avvisi."), tr("Spegni"))) return;
  const char k[] = {'l', (char)('0' + i), 0};
  if (!prefs.putBytes(k, &l, sizeof l) || !prefs.putBool(PROBES[i].onKey, on)) return bad("memoria guasta: non salvato");
  st[i].on = on; st[i].limit = l; st[i].alarm = {};
  logf("%s: %s, minimo %s, massimo %s, dopo %u minuti", PROBES[i].name, on ? tr("acceso") : tr("spento"), it(l.lo, 2).c_str(), it(l.hi, 2).c_str(), l.minutes);
  apiState();
}
void apiCalStart() {
  JsonDocument d; if (!body(d)) return;
  if (!adsOk) return bad("convertitore assente");
  if (!confirmed(d, 1, tr("Iniziare la taratura? Per tutta la durata il pH sparisce da Home Assistant, dal dosatore e dallo storico, e i suoi avvisi tacciono."), tr("Inizia"))) return;
  calEnd(); calOn = true; calSince = millis();
  logf("taratura guidata iniziata");
  apiState();
}
void apiCalPoint() {
  JsonDocument d; if (!body(d)) return;
  const int n = d["step"] | 0;
  float ph;
  if (!calOn) return bad("taratura non iniziata");
  if ((n != 1 && n != 2) || !toFloat(d["ph"], ph)) return bad("richiesta non valida");
  float v = 0;
  for (int i = 0; i < winN; i++) v += win[PH_CH][i];  // media della finestra: più ferma dell'ultima lettura
  v = winN ? v / winN : NAN;
  if (const char *e = pointError(points[2 - n], ph, v, span(PH_CH), winN)) return bad(e);
  points[n - 1] = {ph, v, true};
  winN = winI = 0;  // per la busta dopo servono 30 secondi nuovi
  logf("busta %d: pH %.2f, %.4f V", n, ph, v);
  apiState();
}
void apiCalSave() {
  JsonDocument d; if (!body(d)) return;
  if (!calOn) return bad("taratura non iniziata");
  Cal c = cal;
  if (const char *e = calFromPoints(points[0], points[1], c)) return bad(e);
  const float now = isnan(value[0]) ? NAN : phValue(volts[PH_CH], c);
  if (!confirmed(d, 1, tr("Salvare la taratura? Pendenza ") + it(slopePct(c), 0) + "%" + (probeHealth(c) == 2 ? tr(": la sonda è da cambiare") : probeHealth(c) ? tr(": la sonda sta invecchiando") : tr(": sonda in buono stato")) + tr(". Con la taratura nuova la lettura attuale diventa pH ") + it(now, 2) + ".", tr("Salva taratura"))) return;
  const char *e = saveCal(c, true);
  if (!e) calEnd();
  done(e);
}
void apiCalCancel() { if (!allowed()) return; calEnd(); logf("taratura annullata: resta quella di prima"); apiState(); }
void apiCalTemp() {
  JsonDocument d; if (!body(d)) return;
  float ref; Cal c = cal;
  if (!toFloat(d["ref"], ref) || isnan(value[1])) return bad("temperatura non disponibile o non valida");
  c.tOff += ref - value[1];
  if (const char *e = calError(c)) return bad(e);
  if (!confirmed(d, 1, tr("Correggere la temperatura da ") + it(value[1], 2) + tr(" a ") + it(ref, 2) + " °C?", tr("Correggi"))) return;
  done(saveCal(c, false));
}
void apiCalSet() {
  JsonDocument d; if (!body(d)) return;
  Cal c;  // senza valori = fabbrica
  const bool factory = d["factory"] | false;
  if (!factory && (!toFloat(d["v7"], c.v7) || !toFloat(d["v4"], c.v4) || !toFloat(d["toff"], c.tOff))) return bad("richiesta non valida");
  if (const char *e = calError(c)) return bad(e);
  if (!confirmed(d, 1, tr("Sostituire la taratura? V7 da ") + it(cal.v7, 4) + tr(" a ") + it(c.v7, 4) + tr(", V4 da ") + it(cal.v4, 4) + tr(" a ") + it(c.v4, 4) + tr(", temperatura da ") + it(cal.tOff, 2) + tr(" a ") + it(c.tOff, 2) + ".", tr("Sostituisci"), true)) return;
  done(saveCal(c, false));
}

void setup() {
  Serial.begin(115200);
  for (float &x : value) x = NAN;
  if (!prefs.begin("cal", false)) logf("memoria della taratura non disponibile");
  cal.v7 = prefs.getFloat("v7", cal.v7); cal.v4 = prefs.getFloat("v4", cal.v4); cal.tOff = prefs.getFloat("toff", cal.tOff);
  if (calError(cal)) { cal = Cal{}; logf("taratura salvata non valida: uso quella di fabbrica"); }
  calAt = prefs.getUInt("calat", 0);
  for (int i = 0; i < NPROBES; i++) {
    const char k[] = {'l', (char)('0' + i), 0};
    st[i].on = prefs.getBool(PROBES[i].onKey, true);
    if (prefs.getBytesLength(k) == sizeof(Limit)) prefs.getBytes(k, &st[i].limit, sizeof(Limit));
    if (limitError(st[i].limit, PROBES[i])) st[i].limit = Limit{};
    st[i].okAt = millis();
    hist.col(PROBES[i].key);
  }
  logf("taratura: V7 %.4f, V4 %.4f, temperatura %+.2f", cal.v7, cal.v4, cal.tOff);
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setTimeOut(20);
  adsOk = adsStart();
  logf("ADS1115 %s", adsOk ? tr("presente") : tr("assente"));

  server.on("/api", HTTP_GET, apiLegacy);
  server.on("/api/state", HTTP_GET, apiState);
  server.on("/api/history", HTTP_GET, [] {
    String k = "\"cols\":[";
    for (int c = 0; c < 4 && hist.cols[c][0]; c++) k += String(c ? ",\"" : "\"") + (sane(hist.cols[c]) ? hist.cols[c] : "?") + "\"";
    pages(k + "],", hist.seq, Hist::CAP, [](int i) {
      String s = String(hist.row[i].at);
      for (int c = 0; c < 4 && hist.cols[c][0]; c++) s += "," + num(hist.row[i].v[c], 2);
      return s;
    });
  });
  server.on("/api/probe", HTTP_POST, apiProbe);
  server.on("/api/cal/start", HTTP_POST, apiCalStart);
  server.on("/api/cal/point", HTTP_POST, apiCalPoint);
  server.on("/api/cal/save", HTTP_POST, apiCalSave);
  server.on("/api/cal/cancel", HTTP_POST, apiCalCancel);
  server.on("/api/cal/temp", HTTP_POST, apiCalTemp);
  server.on("/api/cal/set", HTTP_POST, apiCalSet);
  storeAdd(histCopy);

  NodeConfig c;
  c.host = HOST; c.title = "Sonde"; c.ap = "Coralchemy Probes"; c.fw = FW; c.node = "probes"; c.lang = DEVICE_LANG; c.words = EN; c.nWords = sizeof EN / sizeof *EN; c.password = AP_PASS; c.tz = TZ_RULE; c.mini = PAGE;
  c.altUser = "ota"; c.updateNoHeader = true;  // curl -u ota:<password> -F f=@probes.ino.bin http://coralchemy-probes.local/update
  c.uiFile = "probes.js"; c.uiReady = "PROBES_READY"; c.uiUrl = UI_URL; c.mqttUri = MQTT_URI; c.notifyUrl = NOTIFY_URL;
  c.ssid = WIFI_SSID; c.pass = WIFI_PASSWORD;
  c.txPower = WIFI_POWER_19_5dBm;  // antenna PCB debole: senza non si associa
  c.offlineRestartMin = 30;
  nodeBegin(c);
}

void loop() {
  static uint32_t lastRead, lastLink, lastLog;
  nodeLoop();
  if (millis() - lastRead >= 1000) { lastRead = millis(); readAll(); watch(); }
  if (calOn && millis() - calSince > CAL_MS) { calEnd(); logf("taratura scaduta dopo 30 minuti: resta quella di prima"); }
  if (millis() - lastLink >= 10000) { lastLink = millis(); linkTick(); }
  if (!lastLog || millis() - lastLog >= 600000) {
    lastLog = millis() | 1;
    logf("pH %s, temperatura %s, A0 %.4f A1 %.4f A2 %.4f A3 %.4f", num(value[0], 2).c_str(), num(value[1], 2).c_str(), volts[0], volts[1], volts[2], volts[3]);
  }
  histTick();
}
