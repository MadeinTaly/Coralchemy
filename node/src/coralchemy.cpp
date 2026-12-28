#include "coralchemy.h"
#include "en.h"
#include <DNSServer.h>
#include <ESPmDNS.h>
#include <HTTPClient.h>
#include <Update.h>
#include <esp_now.h>
#include <esp_ota_ops.h>
#include <esp_task_wdt.h>
#include <esp_timer.h>
#include <lwip/sockets.h>
#include <WiFiUdp.h>
#if !ARDUINO_USB_CDC_ON_BOOT
#error "compila con CDCOnBoot=cdc: senza, Serial occupa GPIO20 e GPIO21"
#endif

WebServer server(80);
bool timeOk = false;
Reading readings[READINGS_MAX];

static NodeConfig cfg;
static Preferences prefs;
static DNSServer dns;
static bool portal = false, pendingVerify = false;
static int channel = 1;
static String wSsid, wPass, uiUrl;
static const long long EPOCH_MIN = 1700000000;
static bool guestOn = false;
static const uint8_t ALL[6] = {255, 255, 255, 255, 255, 255};

// ---------- lingua ----------
char nodeLang[3] = "it";
const char *tr(const char *s) {
  if (!strcmp(nodeLang, "it")) return s;
  for (int i = 0; i < cfg.nWords; i++) if (!strcmp(cfg.words[i].it, s)) return cfg.words[i].en;
  for (const Word &w : NODE_EN) if (!strcmp(w.it, s)) return w.en;
  return s;
}
static bool setLang(const char *l) {
  for (const char *k : {"it", "en", "de", "fr", "es"}) if (!strcmp(k, l)) { strcpy(nodeLang, k); return true; }
  return false;
}

// ---------- log ----------
static const int LOGN = 100;
static String logBuf[LOGN];
static uint32_t logSeq = 0;
struct tm localNow() { time_t now = time(nullptr); struct tm t; localtime_r(&now, &t); return t; }
static void logLine(const char *b) {
  char ts[24];
  if (timeOk) { struct tm t = localNow(); strftime(ts, sizeof ts, "%d/%m %H:%M:%S", &t); }
  else snprintf(ts, sizeof ts, "+%lus", millis() / 1000);
  logBuf[logSeq % LOGN] = String(ts) + " " + b;
  Serial.println(logBuf[logSeq++ % LOGN]);
}
void logf(const char *fmt, ...) {
  char b[200];
  va_list a; va_start(a, fmt); vsnprintf(b, sizeof b, tr(fmt), a); va_end(a);
  logLine(b);
}

// ---------- avvisi ----------
struct Note { char text[160]; };
static QueueHandle_t noteQ;
static volatile int noteRefused = 0;  // codice HTTP dell'ultimo avviso abbandonato: lo scrive il task, lo registra il loop
static void noteTask(void *) {
  Note n;
  for (;;) {
    xQueueReceive(noteQ, &n, portMAX_DELAY);
    JsonDocument d; d["text"] = n.text; d["topic"] = "Acquario";
    String s; serializeJson(d, s);
    for (int refused = 0;;) {
      int code = 0;
      if (WiFi.isConnected()) {
        HTTPClient h; h.setConnectTimeout(4000); h.setTimeout(4000);
        if (h.begin(cfg.notifyUrl)) { h.addHeader("Content-Type", "application/json"); code = h.POST(s); h.end(); }
      }
      if (code / 100 == 2) break;
      // Un rifiuto non passa da solo e terrebbe fermi gli avvisi dopo; rete assente e server in errore invece sì.
      if (code / 100 == 4 && code != 408 && code != 429 && ++refused >= 5) { noteRefused = code; break; }
      vTaskDelay(pdMS_TO_TICKS(30000));
    }
  }
}
bool notify(const char *fmt, ...) {
  Note n;
  va_list a; va_start(a, fmt); vsnprintf(n.text, sizeof n.text, tr(fmt), a); va_end(a);
  logf("avviso: %s", n.text);
  if (!noteQ || xQueueSend(noteQ, &n, 0) == pdTRUE) return true;
  logLine(tr("troppi avvisi in coda: questo resta solo nel registro"));
  return false;
}

bool alertWhile(Alert &a, bool active, int hours, const char *fmt, ...) {
  const uint32_t now = millis();
  if (!active) { a.on = false; return false; }
  if (a.on && (!hours || now - a.at < hours * 3600000UL)) return false;
  char b[150];
  va_list v; va_start(v, fmt); vsnprintf(b, sizeof b, tr(fmt), v); va_end(v);
  static uint32_t fullAt;  // coda piena: si riprova fra un minuto, senza riempire il registro
  if (fullAt && now - fullAt < 60000) return false;
  if (!notify("%s", b)) { fullAt = now | 1; return false; }
  fullAt = 0;
  a.on = true; a.at = now;
  return true;
}

// ---------- risposte ----------
void sendJson(int code, const String &s) { server.send(code, "application/json", s); }
void sendJson(int code, const JsonDocument &d) { String s; serializeJson(d, s); sendJson(code, s); }
void bad(const char *m) { m = tr(m); logf("rifiutato: %s", m); JsonDocument d; d["error"] = m; sendJson(400, d); }
static bool onPortal() { return portal && server.client().localIP() == WiFi.softAPIP(); }  // lì la password è già quella della rete
static bool passwordOk() {
  return onPortal() || server.authenticate("admin", cfg.password) || (cfg.altUser && server.authenticate(cfg.altUser, cfg.password));
}
bool allowed(bool header) {
  // L'intestazione propria impedisce a un altro sito di mandare comandi dal browser.
  if (header && !server.hasHeader("X-Coralchemy")) { sendJson(403, "{\"error\":\"manca X-Coralchemy\"}"); return false; }
  if (passwordOk()) return true;
  server.requestAuthentication();
  return false;
}
bool body(JsonDocument &d) {
  if (!allowed()) return false;
  if (!deserializeJson(d, server.arg("plain")) && d.is<JsonObject>()) return true;
  bad("richiesta non valida");
  return false;
}
bool confirmed(const JsonDocument &d, int step, const String &question, const char *action, bool serious, int last) {
  static struct { String question; uint32_t at; } asked[4];
  static int next;
  const int got = d["confirm"] | 0;
  if (got > step && got <= last) return true;  // passo già superato: decide il successivo, che pretende la sua domanda
  if (got == step)
    for (auto &a : asked)
      if (a.question.length() && a.question == question && millis() - a.at < 120000) { a.question = ""; return true; }
  asked[next++ % 4] = {question, millis()};
  JsonDocument o; o["confirm"] = step; o["question"] = question; o["action"] = tr(action); o["serious"] = serious;
  sendJson(409, o);
  return false;
}

// ---------- MQTT ----------
static esp_mqtt_client_handle_t mqtt = nullptr;
static volatile bool mqttUp = false;
static volatile uint32_t mqttUpAt = 0;
static Store *stores[4];
static int nStores = 0;

void storeAdd(Store &s) { if (nStores < 4) stores[nStores++] = &s; else logf("troppe copie MQTT: %s ignorata", s.topic); }
bool storeReady(Store &s) {
  if (s.state != COPY_DONE) return false;  // coprirebbe la copia non ancora letta
  if (!mqttUp) s.retry = true;
  return mqttUp;
}
// Il client MQTT può tenere il suo mutex per secondi mentre spedisce: ci parla solo questo task.
struct Out { Store *s; uint8_t *data; int len; };  // data nullo = lascia il topic
static QueueHandle_t outQ;
static void outTask(void *) {
  Out o;
  for (;;) {
    xQueueReceive(outQ, &o, portMAX_DELAY);
    if (!o.data) { esp_mqtt_client_unsubscribe(mqtt, o.s->topic); continue; }
    if (esp_mqtt_client_enqueue(mqtt, o.s->topic, (const char *)o.data, o.len, 0, 1, true) < 0) o.s->retry = true;
    free(o.data);
    o.s->queued = false;
  }
}
void storeSend(Store &s, uint8_t *data, int len) {
  if (s.queued) { free(data); s.retry = true; return; }  // una copia per volta: ognuna può pesare 24 KB
  s.queued = true;
  const Out o = {&s, data, len};
  if (xQueueSend(outQ, &o, 0) != pdTRUE) { free(data); s.retry = true; s.queued = false; }
}

static const char *listenTopic = "";
static void (*listenFn)(const char *) = nullptr;
static QueueHandle_t listenQ;
void nodeListen(const char *topic, void (*fn)(const char *)) { listenTopic = topic; listenFn = fn; if (*topic) listenQ = xQueueCreate(3, sizeof(char *)); }
static void listenTake(esp_mqtt_event_handle_t e) {
  if (!listenQ || e->retain || e->current_data_offset || e->data_len != e->total_data_len || e->data_len <= 0 || e->data_len > 1500) return;
  if (e->topic_len != (int)strlen(listenTopic) || strncmp(e->topic, listenTopic, e->topic_len)) return;
  char *t = (char *)malloc(e->data_len + 1);
  if (!t) return;
  memcpy(t, e->data, e->data_len); t[e->data_len] = 0;
  if (xQueueSend(listenQ, &t, 0) != pdTRUE) free(t);
}
static void listenTick() {
  char *t;
  while (listenQ && xQueueReceive(listenQ, &t, 0) == pdTRUE) { listenFn(t); free(t); }
}

static void mqttEvent(void *, esp_event_base_t, int32_t id, void *data) {
  if (id == MQTT_EVENT_CONNECTED) {
    mqttUpAt = millis(); mqttUp = true;
    for (int i = 0; i < nStores; i++) if (stores[i]->state == COPY_WAIT) esp_mqtt_client_subscribe(mqtt, stores[i]->topic, 0);
    if (listenQ) esp_mqtt_client_subscribe(mqtt, listenTopic, 0);
  } else if (id == MQTT_EVENT_DISCONNECTED) mqttUp = false;
  else if (id == MQTT_EVENT_DATA) {  // arriva a pezzi: il nome del topic è solo nel primo
    esp_mqtt_event_handle_t e = (esp_mqtt_event_handle_t)data;
    listenTake(e);
    for (int i = 0; i < nStores; i++) {
      Store *c = stores[i];
      if (!e->current_data_offset) c->mine = e->topic_len == (int)strlen(c->topic) && !strncmp(e->topic, c->topic, e->topic_len);
      const int total = e->total_data_len;
      if (!c->mine || c->state != COPY_WAIT || total <= 0 || total > c->cap) continue;
      if (!c->in) c->in = (uint8_t *)malloc(c->cap);
      if (!c->in || e->current_data_offset + e->data_len > total) continue;
      memcpy(c->in + e->current_data_offset, e->data, e->data_len);
      if (e->current_data_offset + e->data_len == total) { c->n = total; c->state = COPY_ARRIVED; }
    }
  }
}
static void mqttStart() {
  if (mqtt || !*cfg.mqttUri || !nStores) return;
  esp_mqtt_client_config_t c = {};
  c.broker.address.uri = cfg.mqttUri;
  c.credentials.client_id = cfg.host;
  c.network.timeout_ms = 3000;
  c.outbox.limit = 4096;
  for (int i = 0; i < nStores; i++) c.outbox.limit += stores[i]->cap;
  if (!outQ && !((outQ = xQueueCreate(6, sizeof(Out))) && xTaskCreate(outTask, "copie", 4096, nullptr, 1, nullptr) == pdPASS)) return logf("copie MQTT non disponibili");
  mqtt = esp_mqtt_client_init(&c);
  if (!mqtt) { logf("indirizzo MQTT non valido"); return; }
  esp_mqtt_client_register_event(mqtt, MQTT_EVENT_ANY, mqttEvent, nullptr);
  esp_mqtt_client_start(mqtt);
}
static void copyTick() {
  for (int i = 0; i < nStores; i++) {
    Store *c = stores[i];
    if (c->state == COPY_DONE) {
      static uint32_t last;
      if (c->retry && mqttUp && millis() - last > 20000) { last = millis(); c->retry = false; c->publish(); }
      continue;
    }
    if (c->state == COPY_ARRIVED) {
      logf("storico ripreso da %s: %d righe", c->topic, c->merge(c->in, c->n));
      free(c->in); c->in = nullptr;
    } else if (!mqttUp || c->in || millis() - mqttUpAt < 60000) continue;  // dopo 60 s senza copia si parte da qui; mai mentre sta arrivando
    c->state = COPY_DONE;
    const Out leave = {c, nullptr, 0};
    xQueueSend(outQ, &leave, 0);
    c->publish();
  }
}

// ---------- altri nodi: ESP-NOW e UDP ----------
static const uint16_t UDP_PORT = 4770;
static WiFiUDP udp;
static QueueHandle_t linkQ;
static Track tracks[TRACKS_MAX];
static NodeSeen nodes[NODES_MAX];
static NodeInfo me;
static uint32_t linkSeq = 0;
struct Raw { uint8_t len, data[250]; };

static void linkStart() {
  me.h.magic = NODE_MAGIC;
  me.h.boot = esp_random();
  linkText(me.h.node, cfg.node); linkText(me.title, tr(cfg.title)); linkText(me.fw, cfg.fw);
  linkQ = xQueueCreate(8, sizeof(Raw));
  esp_now_peer_info_t peer = {};  // canale 0 = quello in uso
  memcpy(peer.peer_addr, ALL, 6);
  const bool ok = linkQ && esp_now_init() == ESP_OK && esp_now_add_peer(&peer) == ESP_OK &&
                  esp_now_register_recv_cb([](const esp_now_recv_info_t *, const uint8_t *data, int len) {
                    if (len < (int)sizeof(Head) || len > 250) return;
                    Raw r; r.len = len; memcpy(r.data, data, len);
                    xQueueSend(linkQ, &r, 0);
                  }) == ESP_OK;
  if (!ok) logf("ESP-NOW non disponibile");
}
static void sendAll(const void *data, int len) {
  esp_now_send(ALL, (const uint8_t *)data, len);
  if (WiFi.status() != WL_CONNECTED) return;
  if (udp.beginPacket(IPAddress(255, 255, 255, 255), UDP_PORT)) { udp.write((const uint8_t *)data, len); udp.endPacket(); }
}
void linkSend(Packet &p) {
  p.h = me.h;
  p.h.magic = LINK_MAGIC;
  p.h.seq = ++linkSeq;
  sendAll(&p, packetSize(p.count));
}
static void linkTake(const uint8_t *data, int len, Via via) {
  Packet p; NodeInfo n;
  const uint32_t now = millis();
  if (packetRead(data, len, p)) { if (strcmp(p.h.node, me.h.node) && linkFresh(tracks, p.h, via, now)) linkStore(readings, p, now); }
  else if (nodeRead(data, len, n)) { if (strcmp(n.h.node, me.h.node) && linkFresh(tracks, n.h, via, now)) nodeStore(nodes, n, now); }
}
void nodeStatus(int level, const char *fmt, ...) {
  char b[96];
  va_list a; va_start(a, fmt); vsnprintf(b, sizeof b, tr(fmt), a); va_end(a);
  linkText(me.text, b);
  me.level = level;
}
// Un dispositivo spento non può avvisare: lo fanno gli altri. Solo chi parla da sé (magic), non chi è mostrato per altra via.
// Chi c'era prima di un riavvio e non è più tornato: dopo un blackout nessuno altrimenti ne saprebbe nulla. Si avvisa una volta e si dimentica.
static void peersTick() {
  struct Peer { char node[14], title[20]; };
  static Peer saved[NODES_MAX];
  static uint32_t last;
  const uint32_t now = millis();
  if (now < 900000 || (last && now - last < 600000)) return;
  if (!last && prefs.getBytesLength("peers") == sizeof saved) {
    prefs.getBytes("peers", saved, sizeof saved);
    for (Peer &p : saved) {
      p.node[sizeof p.node - 1] = p.title[sizeof p.title - 1] = 0;
      bool here = !p.node[0];
      for (const NodeSeen &s : nodes) here = here || (s.used && !strcmp(s.n.h.node, p.node));
      if (!here) notify("%s: non si sente da 15 minuti, spento o guasto", p.title);
    }
  }
  last = now;
  Peer list[NODES_MAX] = {};
  int n = 0;
  for (const NodeSeen &s : nodes)
    if (s.used && s.n.h.magic == NODE_MAGIC && now - s.at < 900000) { memcpy(list[n].node, s.n.h.node, sizeof list[n].node); memcpy(list[n++].title, s.n.title, sizeof list[0].title); }
  if (memcmp(list, saved, sizeof saved) && prefs.putBytes("peers", list, sizeof list)) memcpy(saved, list, sizeof saved);
}
static void silentTick() {
  static Alert quiet[NODES_MAX];
  for (int i = 0; i < NODES_MAX; i++) {
    const NodeSeen &s = nodes[i];
    if (!s.used || s.n.h.magic != NODE_MAGIC) continue;
    const bool off = millis() - s.at > 900000, was = quiet[i].on;
    alertWhile(quiet[i], off, 0, "%s: non si sente da 15 minuti, spento o guasto", s.n.title);
    if (was && !off) notify("%s: di nuovo presente", s.n.title);
  }
}
static void linkTick() {
  static uint32_t last;
  Raw r;
  while (linkQ && xQueueReceive(linkQ, &r, 0) == pdTRUE) linkTake(r.data, r.len, VIA_RADIO);
  for (int i = 0, n; i < 8 && (n = udp.parsePacket()) > 0; i++) {
    n = n <= 250 ? udp.read(r.data, sizeof r.data) : 0;
    udp.clear();
    if (n > 0) linkTake(r.data, n, VIA_WIFI);
  }
  if (last && millis() - last < 10000) return;
  last = millis() | 1;
  const IPAddress ip = WiFi.localIP();
  for (int i = 0; i < 4; i++) me.ip[i] = ip[i];
  me.uptime = esp_timer_get_time() / 1000000;
  me.h.seq = ++linkSeq;
  sendAll(&me, sizeof me);
  silentTick();
  peersTick();
}
void nodeAdd(const NodeInfo &n) { nodeStore(nodes, n, millis()); }
void nodesJson(JsonArray a) {
  for (const NodeSeen &s : nodes) {
    if (!s.used) continue;
    JsonObject o = a.add<JsonObject>();
    const int via = linkVia(tracks, s.n.h.node, millis());
    o["node"] = s.n.h.node; o["title"] = s.n.title; o["ip"] = IPAddress(s.n.ip[0], s.n.ip[1], s.n.ip[2], s.n.ip[3]).toString();
    o["fw"] = s.n.fw; o["level"] = s.n.level; o["text"] = s.n.text; o["age_s"] = (millis() - s.at) / 1000; o["uptime_s"] = (uint32_t)s.n.uptime;
    o["via"] = via == 3 ? "entrambe" : via == VIA_WIFI ? "wifi" : via == VIA_RADIO ? "radio" : "";
  }
}

// ---------- WiFi ----------
static void wifiBegin(int hint = 0) {
  WiFi.begin(wSsid.c_str(), wPass.c_str(), hint);  // la ricerca parte dal canale indicato
  if (cfg.txPower >= 0) WiFi.setTxPower((wifi_power_t)cfg.txPower);
}
static void startPortal() {
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(cfg.ap, cfg.password, channel);  // stesso canale di prima: le altre ESP restano a portata
  WiFi.setAutoReconnect(false);  // cambierebbe canale e farebbe cadere chi è sul portale: riprova il loop
  dns.start(53, "*", WiFi.softAPIP());
  portal = true;
  logf("rete assente, portale \"%s\" su 192.168.4.1", cfg.ap);
}
static String esc(String s) { s.replace("&", "&amp;"); s.replace("<", "&lt;"); s.replace("\"", "&quot;"); return s; }
static bool uiOk(const String &u) {
  if (!(u.startsWith("http://") || u.startsWith("https://")) || !u.endsWith("/") || u.length() > 150) return false;
  for (char c : u) if (c <= ' ' || strchr("'\"<>\\", c)) return false;
  return true;
}
static void wifiPage() {
  static uint32_t scanAt;
  const int n = WiFi.scanComplete();
  String o;
  for (int i = 0; i < n; i++) o += "<option value=\"" + esc(WiFi.SSID(i)) + "\">";
  if (n == WIFI_SCAN_FAILED || (n >= 0 && millis() - scanAt > 60000)) { WiFi.scanDelete(); WiFi.scanNetworks(true); scanAt = millis(); }
  server.send(200, "text/html; charset=utf-8", "<!doctype html><html lang=" + String(!strcmp(nodeLang, "it") ? "it" : "en") + "><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>" + tr("Rete WiFi") + "</title>"
    "<style>body{font:1rem/1.5 sans-serif;background:#0a1230;color:#f3ecdd;max-width:24rem;margin:auto;padding:1rem}h1{font:400 2rem Georgia,serif}a{color:#f2a541}"
    "input,button{width:100%;padding:.7rem;margin:.3rem 0 1rem;font:inherit;box-sizing:border-box;border-radius:.8rem;border:1px solid #2f3d7c;background:#141f4d;color:inherit}button{background:#f2a541;color:#0a1230}</style>"
    "<h1>" + String(tr(cfg.title)) + "</h1><form><label>" + tr("Rete WiFi") + "<input name=s list=n required maxlength=32 value=\"" + esc(wSsid) + "\"></label><datalist id=n>" + o +
    "</datalist><label>" + tr("Password (vuota: resta quella salvata)") + "<input name=p type=password maxlength=64></label><label>" + tr("Indirizzo dell'interfaccia (vuoto: pagina interna)") + "<input name=ui placeholder='https://.../' value=\"" + esc(uiUrl) + "\"></label><button>" + tr("Salva e riavvia") + "</button></form><p id=m role=status>" + tr("Le reti trovate compaiono ricaricando la pagina.") + "</p><p><a href=/mini>" + tr("Pagina interna") + "</a></p>"
    "<script>document.forms[0].onsubmit=e=>{e.preventDefault();fetch('/wifi',{method:'POST',headers:{'X-Coralchemy':'1'},body:new URLSearchParams(new FormData(e.target))}).then(async r=>{const t=await r.text();try{m.textContent=JSON.parse(t).error}catch(_){m.textContent=t}}).catch(()=>m.textContent='Non riuscito')}</script></html>");
}
static void wifiSave() {
  if (!allowed()) return;
  const String s = server.arg("s"), p = server.arg("p"), u = server.arg("ui");
  if (!s.length()) return bad("manca la rete");
  if (p.length() && p.length() < 8) return bad("password WiFi: almeno 8 caratteri");
  if (u.length() && !uiOk(u)) return bad("indirizzo dell'interfaccia: https://.../");
  // Prima la password: con la memoria guasta meglio la rete vecchia che una rete nuova senza password.
  bool ok = !p.length() || prefs.putString("pass", p);
  ok = ok && prefs.putString("ssid", s);
  prefs.putString("uiurl", u);
  if (!ok) return bad("memoria guasta: non salvato");
  server.send(200, "text/plain; charset=utf-8", tr("Salvato, riavvio."));
  nodeRestart();
}
void nodeRestart() {
  if (cfg.beforeRestart) cfg.beforeRestart();
  delay(300);
  ESP.restart();
}
static bool busy() { return cfg.busy && cfg.busy(); }

// Senza router i nodi restano sull'ultimo canale noto grazie al portale, così ESP-NOW continua.
// Ogni tentativo di riconnessione cerca su tutti i canali e per 1-2 s l'ESP non sente gli altri: pochi e brevi.
static void wifiTick() {
  static bool wasUp, mdns, trying;
  static uint32_t downAt, upAt, lastTry, lastCh;
  const uint32_t now = millis();
  const bool up = WiFi.status() == WL_CONNECTED;
  if (up != wasUp) {
    wasUp = up; (up ? upAt : downAt) = now;
    if (up) {
      logf("WiFi connesso, %s", WiFi.localIP().toString().c_str());
      if (!mdns) mdns = MDNS.begin(cfg.host);
      mqttStart();
      udp.begin(UDP_PORT);
      if (portal) { dns.stop(); WiFi.softAPdisconnect(true); WiFi.mode(WIFI_STA); WiFi.setAutoReconnect(true); portal = false; }
      trying = false; lastCh = 0;
    } else { udp.stop(); logf("WiFi caduto"); }
  }
  if (up && (!lastCh || now - lastCh > 30000)) {  // il router può cambiare canale senza far cadere la rete
    lastCh = now | 1;
    const int c = WiFi.channel();
    if (c > 0 && c != channel) { channel = c; prefs.putUChar("ch", c); }
  }
  if (!up && !portal && now - downAt > 30000) { WiFi.disconnect(); startPortal(); lastTry = now; }
  guestOn = portal && WiFi.softAPgetStationNum();
  if (portal && !up && wSsid.length()) {
    if (!trying && now - lastTry > (guestOn ? 300000u : 120000u)) { lastTry = now; trying = true; wifiBegin(channel); }
    else if (trying && now - lastTry > 8000) { trying = false; WiFi.disconnect(); }
  }
  if (portal) dns.processNextRequest();
  if (cfg.offlineRestartMin && !up && !guestOn && wSsid.length() && !busy() && now - downAt > cfg.offlineRestartMin * 60000u) nodeRestart();
  if (pendingVerify && !busy()) {
    if (up && now - upAt > 60000) { esp_ota_mark_app_valid_cancel_rollback(); pendingVerify = false; logf("firmware nuovo confermato"); }
    else if (now > 300000) { if (cfg.beforeRestart) cfg.beforeRestart(); esp_ota_mark_app_invalid_rollback_and_reboot(); }
  }
}

// ---------- tempo massimo per richiesta ----------
// WebServer legge corpo e file senza un limite complessivo e prima della password: allo scadere si chiude la connessione.
static const uint64_t REQUEST_US = 8000000;
static esp_timer_handle_t requestTimer;
static void requestLimit() { esp_timer_stop(requestTimer); esp_timer_start_once(requestTimer, REQUEST_US); }

// ---------- orologio ----------
static bool jumped = false;
static void clockTick();
bool clockJump() { clockTick(); const bool j = jumped; jumped = false; return j; }
static void clockTick() {
  static int64_t base;
  const int64_t t = time(nullptr), b = t - esp_timer_get_time() / 1000000;
  if (!timeOk) {
    if (t <= EPOCH_MIN) return;
    timeOk = true;
    logf("ora acquisita");
  } else if (llabs(b - base) > 180) { jumped = true; logf("orologio spostato di %lld s", (long long)(b - base)); }
  base = b;
}

// ---------- aggiornamento ----------
// Il firmware nuovo resta solo se il WiFi regge 60 s entro 5 minuti; altrimenti torna il precedente.
extern "C" bool verifyRollbackLater() { return true; }
static bool upOk = false, updated = false;
// Senza intestazione passa solo chi non è un browser: un'altra pagina non deve poter mandare un firmware con la password già in memoria.
static bool updateFree() { return cfg.updateNoHeader && !server.hasHeader("Origin"); }
static void updateDone() {
  if (!allowed(!updateFree())) return;
  const bool ok = updated;
  updated = false;
  logf(ok ? "aggiornamento riuscito" : "aggiornamento fallito");
  server.send(ok ? 200 : 500, "text/plain", ok ? "OK\n" : String(Update.errorString()) + "\n");
  if (ok) nodeRestart();
}
static void updateChunk() {
  HTTPUpload &u = server.upload();
  if (u.status == UPLOAD_FILE_START) {
    updated = false;
    upOk = (updateFree() || server.hasHeader("X-Coralchemy")) && passwordOk();
    if (!upOk) return;
    requestLimit();
    if (cfg.beforeRestart) cfg.beforeRestart();
    logf("aggiornamento in corso");
    upOk = Update.begin(UPDATE_SIZE_UNKNOWN);
  } else if (!upOk) return;
  requestLimit(); esp_task_wdt_reset();  // solo a chi ha la password: finché i dati arrivano si va avanti
  if (u.status == UPLOAD_FILE_WRITE) { if (Update.write(u.buf, u.currentSize) != u.currentSize) { Update.abort(); upOk = false; } }
  else if (u.status == UPLOAD_FILE_END) { updated = Update.end(true); upOk = false; }
  else if (u.status == UPLOAD_FILE_ABORTED) { Update.abort(); upOk = false; logf("aggiornamento interrotto: resta il firmware attuale"); }
}

static void go(const char *to) { server.sendHeader("Location", to); server.send(302); }
static void routes() {
  static const char *H[] = {"X-Coralchemy", "Origin"};
  server.collectHeaders(H, 2);
  server.on("/", HTTP_GET, [] {
    if (onPortal()) return go("/wifi");
    if (!uiUrl.length()) return go("/mini");
    // Come Heliarch: qui solo il caricatore, l'interfaccia vera sta fuori; se non arriva si passa a /mini.
    server.send(200, "text/html; charset=utf-8", "<!doctype html><html lang=it><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1,viewport-fit=cover'><title>" + String(tr(cfg.title)) + "</title>"
      "<body style='background:#0a1230;color:#f3ecdd;font-family:sans-serif'>" + String(tr("Caricamento...")) + "<script>var s=document.createElement('script');s.src='" + uiUrl + cfg.uiFile +
      "';s.onerror=function(){location.href='/mini'};setTimeout(function(){if(!window." + cfg.uiReady + ")location.href='/mini'},8000);document.head.appendChild(s)</script></html>");
  });
  server.on("/mini", HTTP_GET, [] { server.send_P(200, "text/html; charset=utf-8", cfg.mini); });
  server.on("/log", HTTP_GET, [] {
    // Al massimo 5 KB, le righe più recenti prima di "before": la risposta sta nel buffer TCP. X-First serve a chiedere le precedenti.
    const uint32_t first = logSeq > LOGN ? logSeq - LOGN : 0, end = server.hasArg("before") ? constrain((uint32_t)strtoul(server.arg("before").c_str(), nullptr, 10), first, logSeq) : logSeq;
    uint32_t i = end;
    for (int size = 0; i > first; i--) if ((size += logBuf[(i - 1) % LOGN].length() + 1) > 5000) break;
    String s;
    for (uint32_t k = i; k < end; k++) s += logBuf[k % LOGN] + "\n";
    server.sendHeader("X-First", String(i > first ? i : 0));
    server.send(200, "text/plain; charset=utf-8", s);
  });
  server.on("/api/lang", HTTP_POST, [] {
    JsonDocument d; if (!body(d)) return;
    if (!setLang(d["lang"] | "")) return bad("lingua non disponibile");
    if (!prefs.putString("lang", nodeLang)) return bad("memoria guasta: non salvato");
    linkText(me.title, tr(cfg.title));
    JsonDocument o; o["lang"] = nodeLang; sendJson(200, o);
  });
  server.on("/api/nodes", HTTP_GET, [] { JsonDocument d; nodesJson(d["nodes"].to<JsonArray>()); sendJson(200, d); });
  server.on("/wifi", HTTP_GET, wifiPage);
  server.on("/wifi", HTTP_POST, wifiSave);
  server.on("/update", HTTP_POST, updateDone, updateChunk);
  server.onNotFound([] { if (onPortal()) go("http://192.168.4.1/wifi"); else server.send(404, "text/plain", "?"); });
}

void nodeBegin(const NodeConfig &c) {
  cfg = c;
  setLang(c.lang);
  Serial.setTxTimeoutMs(0);  // senza PC collegato la seriale USB non deve rallentare il loop
  esp_ota_img_states_t st;
  pendingVerify = esp_ota_get_state_partition(esp_ota_get_running_partition(), &st) == ESP_OK && st == ESP_OTA_IMG_PENDING_VERIFY;
  logf("avvio %s%s, causa %d", cfg.fw, pendingVerify ? tr(" (in prova)") : "", (int)esp_reset_reason());
  if (!prefs.begin(cfg.nvs, false)) logf("memoria non disponibile");
  configTzTime(*cfg.tz ? cfg.tz : "CET-1CEST,M3.5.0,M10.5.0/3", "pool.ntp.org", "time.google.com");
  setLang(prefs.getString("lang", nodeLang).c_str());
  wSsid = prefs.getString("ssid", ""); wPass = prefs.getString("pass", "");
  if (!wSsid.length()) { wSsid = cfg.ssid; wPass = cfg.pass; }
  channel = constrain((int)prefs.getUChar("ch", 1), 1, 13);
  uiUrl = prefs.getString("uiurl", cfg.uiUrl);
  if (!uiOk(uiUrl)) uiUrl = "";
  if (*cfg.notifyUrl && (noteQ = xQueueCreate(24, sizeof(Note)))) xTaskCreate(noteTask, "note", 8192, nullptr, 1, nullptr);
  WiFi.setHostname(cfg.host);
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);  // col risparmio energetico la radio dorme e perde i pacchetti ESP-NOW
  linkStart();
  if (wSsid.length()) wifiBegin(channel); else startPortal();
  routes();
  esp_timer_create_args_t t = {};
  t.callback = [](void *) { const int fd = server.client().fd(); if (fd >= 0) shutdown(fd, SHUT_RDWR); };
  t.name = "richiesta";
  ESP_ERROR_CHECK(esp_timer_create(&t, &requestTimer));
  server.begin();
  esp_task_wdt_config_t wdt{30000, 0, true};
  esp_task_wdt_reconfigure(&wdt);
  enableLoopWDT();
}

void nodeLoop() {
  requestLimit();
  server.handleClient();
  esp_timer_stop(requestTimer);
  if (noteRefused) { logf("avviso non consegnato: il server risponde %d", (int)noteRefused); noteRefused = 0; }
  wifiTick();
  copyTick();
  listenTick();
  linkTick();
  clockTick();
}
