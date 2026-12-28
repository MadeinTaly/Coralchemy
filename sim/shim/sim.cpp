// Lo strato imitato: tempo, memoria, radio, rete, periferiche e mondo fisico. Un processo = un nodo.
#include "Arduino.h"
#include <chrono>
#include <condition_variable>
#include <deque>
#include <errno.h>
#include <fcntl.h>
#include <list>
#include <mutex>
#include <random>
#include <signal.h>
#include <sys/mman.h>
#include <sys/wait.h>
#include <thread>
#undef select
#undef time

World *W; const char *DIR; static bool dying = false;
SimSerial Serial; SimEsp ESP; SimWire Wire; SimWiFi WiFi; SimMdns MDNS; SimUpdate Update; SimNetwork Network;
static std::mt19937 rng;
static std::recursive_mutex rngLock;
static double uni() { std::lock_guard g(rngLock); return std::uniform_real_distribution<>(0, 1)(rng); }
static std::string file(const std::string &n) { return std::string(DIR) + "/" + n; }
const char *nodeIp(int n) { static const char *IP[] = {"10.77.0.11", "10.77.0.12", "10.77.0.13"}; return IP[n]; }
static bool lockstep() { return W->mode[0] == 1; }

// ---------- tempo ----------
static double mono() { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e6 + t.tv_nsec / 1e3; }
double simNow() {
  if (lockstep()) return W->v[0];
  for (;;) {  // una lettura a metà del cambio di velocità farebbe tornare indietro millis()
    const double rev = W->clock_rev[0], t = W->vbase[0] + (mono() - W->rbase[0]) * W->speed[0];
    if (rev == W->clock_rev[0] && !((long long)rev & 1)) return t;
  }
}
struct SimTimer { void (*cb)(void *); void *arg; double due = -1, period = 0; };
static std::list<SimTimer> timers;
static std::recursive_mutex timerLock;
static std::condition_variable_any timerCv;
static double nextTimer() { double d = -1; for (auto &t : timers) if (t.due >= 0 && (d < 0 || t.due < d)) d = t.due; return d; }
static void fireTimers() {
  for (;;) {
    void (*cb)(void *) = nullptr; void *arg = nullptr;
    { std::lock_guard g(timerLock); for (auto &t : timers) if (t.due >= 0 && t.due <= simNow()) { cb = t.cb; arg = t.arg; t.due = t.period ? t.due + t.period : -1; break; } }
    if (!cb) return;
    cb(arg);
  }
}
void simScript() __attribute__((weak));
static void advance(double us) {  // solo a passi: il tempo va avanti da un avvenimento al successivo
  const double end = W->v[0] + us;
  for (;;) {
    double n; { std::lock_guard g(timerLock); n = nextTimer(); }
    if (n < 0 || n > end) break;
    W->v[0] = std::max((double)W->v[0], n);
    fireTimers();
  }
  W->v[0] = end;
  static bool in = false;
  if (simScript && !in) { in = true; simScript(); in = false; }
}
static std::thread::id mainThread;
void simSleep(double us) {
  if (lockstep()) {
    if (std::this_thread::get_id() == mainThread) return advance(us);
    for (const double t = simNow() + us; simNow() < t;) usleep(300);
    return;
  }
  usleep(us / W->speed[0]);
}
static bool pumping() { for (int p = 0; p < 8; p++) if (W->pin[p]) return true; return false; }
unsigned long millis() {
  if (lockstep() && std::this_thread::get_id() == mainThread) W->v[0] = W->v[0] + 1;  // i cicli che aspettano guardando l'ora devono finire
  return (uint32_t)(uint64_t)((simNow() - W->bootv[NODE]) / 1000);
}
unsigned long micros() { return (uint32_t)(uint64_t)(simNow() - W->bootv[NODE]); }
int64_t esp_timer_get_time() { return simNow() - W->bootv[NODE]; }
void delay(uint32_t ms) { simSleep(lockstep() && ms <= 1 ? pumping() ? 20000 : 500000 : ms * 1000.0); }  // delay(1) è il riposo del WebServer senza clienti
void yield() { if (lockstep()) simSleep(1000); }
int sim_select(int n, fd_set *r, fd_set *w, fd_set *e, struct timeval *t) {
  if (!t || lockstep()) return select(n, r, w, e, t);
  const double us = (t->tv_sec * 1e6 + t->tv_usec) / W->speed[0];
  struct timeval k = {(time_t)(us / 1e6), (suseconds_t)fmod(us, 1e6)};
  return select(n, r, w, e, &k);
}
// Orologio del nodo: dopo un avvio a freddo riparte dal 1970, si corregge via internet alla connessione e poi ogni ora.
static bool sntpOn = false, sntpWas = false; static double sntpAt = -1;
time_t sim_time(time_t *out) {
  static std::mutex m; std::lock_guard g(m);
  const double now = simNow(); const bool up = simOnline() && W->inet_up[0];
  if (sntpOn && up && (!sntpWas || now - sntpAt > 3600e6)) { sntpAt = now; W->clkoff[NODE] = W->ntp_off[0]; }
  sntpWas = up;
  const time_t t = (time_t)floor(W->epoch0[0] + now / 1e6 + W->clkoff[NODE]);
  if (out) *out = t;
  return t;
}
void configTzTime(const char *tz, const char *, const char *, const char *) { setenv("TZ", tz, 1); tzset(); sntpOn = true; }
esp_err_t esp_timer_create(const esp_timer_create_args_t *a, esp_timer_handle_t *h) { std::lock_guard g(timerLock); timers.push_back({a->callback, a->arg}); *h = &timers.back(); return ESP_OK; }
static esp_err_t startTimer(SimTimer *t, uint64_t us, bool rep) { std::lock_guard g(timerLock); if (t->due >= 0) return 0x103; t->due = simNow() + us; t->period = rep ? us : 0; timerCv.notify_all(); return ESP_OK; }
esp_err_t esp_timer_start_once(esp_timer_handle_t t, uint64_t us) { return startTimer(t, us, false); }
esp_err_t esp_timer_start_periodic(esp_timer_handle_t t, uint64_t us) { return startTimer(t, us, true); }
esp_err_t esp_timer_stop(esp_timer_handle_t t) { std::lock_guard g(timerLock); if (t->due < 0) return 0x103; t->due = -1; return ESP_OK; }
static void timerThread() {
  std::unique_lock g(timerLock);
  for (;;) {
    const double n = nextTimer(), wait = n < 0 ? 1e6 : (n - simNow()) / W->speed[0];
    if (n >= 0 && wait <= 0) { g.unlock(); fireTimers(); g.lock(); continue; }
    timerCv.wait_for(g, std::chrono::microseconds((int64_t)std::min(wait, 1e6) + 1));
  }
}

// ---------- pompe ----------
// La portata vera la decide il mondo, non il firmware. Prima si riempie l'aria nel tubo, poi il liquido esce.
struct Lock { Lock() { while (__sync_lock_test_and_set((int *)&W->lock[0], 1)) usleep(5); } ~Lock() { __sync_lock_release((int *)&W->lock[0]); } };
static void flushSeg(int p, double now) {
  if (W->segul[p] <= 0) return;
  char b[80]; const int n = snprintf(b, sizeof b, "%.0f %d %.3f\n", now, p, (double)W->segul[p]);
  static int fd = -1; if (fd < 0) fd = open(file("deliveries").c_str(), O_CREAT | O_APPEND | O_WRONLY | O_CLOEXEC, 0644);
  if (write(fd, b, n) < 0) perror("deliveries");
  W->segul[p] = 0;
}
static void settleLocked(int p) {
  const double now = simNow(), dt = now - W->last[p];
  if (dt < 0) return;
  W->last[p] = now;
  const bool on = W->pin[p] || W->fault[p] == 3;
  if (on && W->fault[p] != 1 && W->fault[p] != 2) {
    double ul = std::min(dt * W->rate[p] / 60e6, (double)W->bottle[p]);
    W->bottle[p] = W->bottle[p] - ul;
    const double air = std::min(ul, (double)W->air[p]);
    W->air[p] = W->air[p] - air; ul -= air;
    if (W->out[p]) W->cup[p] = W->cup[p] + ul;
    else { W->tank[p] = W->tank[p] + ul; if (W->segul[p] == 0) W->segv[p] = now; W->segul[p] = W->segul[p] + ul; }
  }
  if (!on || now - W->segv[p] > 1e6) flushSeg(p, now);
}
void simSettle(int p) { Lock l; settleLocked(p); }
void simPin(int p, int v) { Lock l; settleLocked(p); W->pin[p] = v; settleLocked(p); }
void pinMode(uint8_t, uint8_t) {}
void digitalWrite(uint8_t pin, uint8_t v) { if (SIM_PINS && !dying) for (int p = 0; p < 8; p++) if (SIM_PINS[p] == pin && W->pin[p] != v) simPin(p, v); }
int digitalRead(uint8_t p) { return !(p == 9 && W->button[NODE]); }  // tasto BOOT: basso se premuto

// ---------- sistema ----------
char *utoa(unsigned v, char *s, int r) { return ultoa(v, s, r); }
char *itoa(int v, char *s, int r) { return ltoa(v, s, r); }
uint32_t esp_random() { std::lock_guard g(rngLock); return rng(); }
int esp_reset_reason() { return W->reason[NODE]; }
void simDie(int code) { dying = true; fflush(stdout); if (NODE == 0) for (int p = 0; p < 8; p++) simPin(p, 0); _exit(code); }
void esp_task_wdt_reset() { W->loopat[NODE] = simNow(); }
struct SimQueue { std::mutex m; std::condition_variable cv; std::deque<std::string> q; size_t n, size; };
QueueHandle_t xQueueCreate(int n, int size) { auto *q = new SimQueue; q->n = n; q->size = size; return q; }
int xQueueSend(QueueHandle_t q, const void *item, TickType_t) { std::lock_guard g(q->m); if (q->q.size() >= q->n) return pdFALSE; q->q.emplace_back((const char *)item, q->size); q->cv.notify_one(); return pdTRUE; }
int xQueueReceive(QueueHandle_t q, void *item, TickType_t wait) {
  std::unique_lock g(q->m);
  if (q->q.empty()) { if (wait != portMAX_DELAY) return pdFALSE; q->cv.wait(g, [&] { return !q->q.empty(); }); }
  memcpy(item, q->q.front().data(), q->size); q->q.pop_front(); return pdTRUE;
}
void vTaskDelay(TickType_t t) { simSleep(t * 1000.0); }
int xTaskCreate(void (*f)(void *), const char *, int, void *arg, int, TaskHandle_t *) { std::thread(f, arg).detach(); return pdPASS; }

// ---------- memoria: un file per chiave, scritto intero o per niente ----------
static std::string slurp(const std::string &p) { FILE *f = fopen(p.c_str(), "rb"); if (!f) return ""; std::string s; char b[4096]; size_t n; while ((n = fread(b, 1, sizeof b, f))) s.append(b, n); fclose(f); return s; }
static void spit(const std::string &p, const std::string &s) { FILE *f = fopen((p + "~").c_str(), "wb"); if (!f) return; fwrite(s.data(), 1, s.size(), f); fclose(f); rename((p + "~").c_str(), p.c_str()); }
std::string Preferences::path(const char *k) const { return file("nvs" + std::to_string(NODE) + "." + ns + "." + k); }
bool Preferences::get(const char *k, std::string &v) const { if (access(path(k).c_str(), R_OK)) return false; v = slurp(path(k)); return true; }
size_t Preferences::put(const char *k, const void *v, size_t n) {
  if (strlen(k) > 15 || W->nvs_fail[NODE]) return 0;
  bool die = false;
  if (W->crash_nvs[NODE] > 0) { W->crash_nvs[NODE] = W->crash_nvs[NODE] - 1; die = W->crash_nvs[NODE] == 0; }
  if (die && uni() < .5) simDie(43);
  spit(path(k), std::string((const char *)v, n));
  if (die) simDie(43);
  return n;
}

// ---------- aggiornamento: "ota" vale new, pending, valid ----------
static std::string otaFile() { return file("ota" + std::to_string(NODE)); }
bool SimUpdate::begin(size_t) { if (f) return false; n = 0; f = fopen((otaFile() + ".img").c_str(), "wb"); return f; }
size_t SimUpdate::write(uint8_t *b, size_t k) { n += k; return f ? fwrite(b, 1, k, f) : 0; }
bool SimUpdate::end(bool) { if (!f) return false; fclose(f); f = nullptr; if (!n) return false; spit(otaFile(), "new"); return true; }
void SimUpdate::abort() { if (f) fclose(f); f = nullptr; }
const esp_partition_t *esp_ota_get_running_partition() { static esp_partition_t p; return &p; }
esp_err_t esp_ota_get_state_partition(const esp_partition_t *, esp_ota_img_states_t *s) { *s = slurp(otaFile()) == "pending" ? ESP_OTA_IMG_PENDING_VERIFY : ESP_OTA_IMG_VALID; return ESP_OK; }
esp_err_t esp_ota_mark_app_valid_cancel_rollback() { spit(otaFile(), "valid"); return ESP_OK; }
esp_err_t esp_ota_mark_app_invalid_rollback_and_reboot() { spit(otaFile(), "valid"); W->image[NODE] = 0; simDie(42); }

// ---------- WiFi ----------
static struct Sta { enum { OFF, TRY, UP } st = OFF; double since = 0; bool again = true, ap = false; int apCh = 1, last = 1; std::string s, p; std::recursive_mutex m; } sta;
static void wifiEval() {
  const double now = simNow();
  if (sta.st == Sta::UP && !W->router_up[0]) { sta.st = sta.again ? Sta::TRY : Sta::OFF; sta.since = now; }
  if (sta.st == Sta::TRY && W->router_up[0] && now - sta.since > 1.5e6 && sta.s == SIM_SSID && sta.p == SIM_PASS) sta.st = Sta::UP;
  if (sta.st == Sta::UP) sta.last = W->router_ch[0];
  W->conn[NODE] = sta.st == Sta::UP;
}
bool simOnline() { std::lock_guard g(sta.m); wifiEval(); return sta.st == Sta::UP; }
int SimWiFi::channel() {  // durante la ricerca la radio passa da un canale all'altro ogni 120 ms, portale compreso
  std::lock_guard g(sta.m); wifiEval();
  const int c = sta.st == Sta::UP ? (int)W->router_ch[0] : sta.st == Sta::TRY ? 1 + (int)fmod(simNow() / 120e3, 13) : sta.ap ? sta.apCh : sta.last;
  W->chan[NODE] = c; return c;
}
void SimWiFi::setAutoReconnect(bool on) { std::lock_guard g(sta.m); sta.again = on; }
void SimWiFi::begin(const char *s, const char *p, int) { std::lock_guard g(sta.m); sta.s = s; sta.p = p; sta.st = Sta::TRY; sta.since = simNow(); }
void SimWiFi::disconnect(bool) { std::lock_guard g(sta.m); sta.st = Sta::OFF; }
IPAddress SimWiFi::localIP() { IPAddress a; if (simOnline()) a.fromString(nodeIp(NODE)); return a; }
static int apFd = -1;
static int listener(const char *ip, int port) {
  struct sockaddr_in a = {}; a.sin_family = AF_INET; a.sin_port = htons(port); a.sin_addr.s_addr = inet_addr(ip);
  const int fd = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0), one = 1; setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
  if (::bind(fd, (sockaddr *)&a, sizeof a) || listen(fd, 5)) { close(fd); return -1; }
  fcntl(fd, F_SETFL, O_NONBLOCK); return fd;
}
bool SimWiFi::softAP(const char *, const char *, int ch) { std::lock_guard g(sta.m); sta.ap = true; sta.apCh = ch; if (apFd < 0) apFd = listener("192.168.4.1", 80); return true; }
void SimWiFi::softAPdisconnect(bool) { std::lock_guard g(sta.m); sta.ap = false; if (apFd >= 0) close(apFd); apFd = -1; }
// Il server vero ascolta sull'indirizzo del nodo; senza WiFi le connessioni restano in attesa, come verso un apparecchio sparito.
int sim_bind(int fd, const struct sockaddr *a, socklen_t l) { struct sockaddr_in b = *(const sockaddr_in *)a; b.sin_addr.s_addr = inet_addr(nodeIp(NODE)); return ::bind(fd, (sockaddr *)&b, l); }
int lwip_accept(int fd, struct sockaddr *a, socklen_t *l) {
  int c = simOnline() ? accept(fd, a, l) : -1;
  // Il portale ascolta sulla 80: solo quel server prende le sue connessioni.
  sockaddr_in own{}; socklen_t ol = sizeof own;
  if (c < 0 && apFd >= 0 && !getsockname(fd, (sockaddr *)&own, &ol) && ntohs(own.sin_port) == 80) c = accept(apFd, a, l);
  if (c >= 0) { const int small = 5744; setsockopt(c, SOL_SOCKET, SO_SNDBUF, &small, sizeof small); }
  return c;
}
static int udpSocket(const char *ip, int port) {
  struct sockaddr_in a = {}; a.sin_family = AF_INET; a.sin_port = htons(port); a.sin_addr.s_addr = inet_addr(ip);
  const int fd = socket(AF_INET, SOCK_DGRAM | SOCK_CLOEXEC, 0); if (::bind(fd, (sockaddr *)&a, sizeof a)) perror("udp"); return fd;
}
static void udpSend(int fd, int node, int port, const std::string &d) { struct sockaddr_in a = {}; a.sin_family = AF_INET; a.sin_port = htons(port); a.sin_addr.s_addr = inet_addr(nodeIp(node)); sendto(fd, d.data(), d.size(), 0, (sockaddr *)&a, sizeof a); }
uint8_t WiFiUDP::begin(int p) { stop(); port = p; fd = udpSocket(nodeIp(NODE), p); fcntl(fd, F_SETFL, O_NONBLOCK); return fd >= 0; }
void WiFiUDP::stop() { if (fd >= 0) close(fd); fd = -1; }
int WiFiUDP::endPacket() { if (fd < 0 || !simOnline()) return 0; for (int n = 0; n < 3; n++) if (n != NODE) udpSend(fd, n, port, out); return 1; }
int WiFiUDP::parsePacket() { if (fd < 0) return 0; uint8_t b[2000]; const int n = recv(fd, b, sizeof b, 0); if (n <= 0 || !simOnline()) return 0; in.assign(b, b + n); return n; }

// ---------- ESP-NOW: UDP fra processi, con canale, perdite, doppioni e ritardi ----------
static int radioFd = -1; static void (*radioCb)(const esp_now_recv_info_t *, const uint8_t *, int);
static const int RADIO = 4771;
static void radioThread() {
  for (;;) {
    char b[300]; const int n = recv(radioFd, b, sizeof b, 0);
    if (n < 1 || WiFi.channel() != b[0]) continue;
    auto give = [m = std::string(b + 1, n - 1)] { if (radioCb) { W->rx[NODE] = W->rx[NODE] + 1; radioCb(nullptr, (const uint8_t *)m.data(), m.size()); } };
    const double late = uni() * W->radio_delay[0] * 1000;
    if (late > 0) std::thread([=] { simSleep(late); give(); }).detach(); else give();
  }
}
esp_err_t esp_now_init() { radioFd = udpSocket(nodeIp(NODE), RADIO); std::thread(radioThread).detach(); return radioFd < 0; }
esp_err_t esp_now_add_peer(const esp_now_peer_info_t *) { return ESP_OK; }
esp_err_t esp_now_register_recv_cb(void (*cb)(const esp_now_recv_info_t *, const uint8_t *, int)) { radioCb = cb; return ESP_OK; }
esp_err_t esp_now_send(const uint8_t *, const uint8_t *d, size_t n) {
  if (radioFd < 0 || n > 250) return ESP_FAIL;
  const std::string m = std::string(1, (char)WiFi.channel()) + std::string((const char *)d, n);
  W->tx[NODE] = W->tx[NODE] + 1;
  for (int k = 0; k < 3; k++) for (int i = 0; k != NODE && i < 1 + (uni() < W->radio_dup[0]); i++) if (uni() >= W->radio_loss[0]) udpSend(radioFd, k, RADIO, m);
  return ESP_OK;
}

// ---------- MQTT: il broker è una cartella di file, uno per topic conservato ----------
struct SimMqtt { void (*cb)(void *, esp_event_base_t, int32_t, void *) = nullptr; bool up = false; std::deque<std::pair<std::string, std::string>> out; std::vector<std::string> sub; std::mutex m; };
static std::string topicFile(std::string t) { for (char &c : t) if (c == '/') c = '_'; return file("broker." + t); }
static void mqttThread(SimMqtt *q) {
  for (;; simSleep(200e3)) {
    const bool ok = simOnline() && W->broker_up[0];
    if (ok != q->up) { { std::lock_guard g(q->m); q->up = ok; if (!ok) q->sub.clear(); } q->cb(nullptr, "MQTT", ok ? MQTT_EVENT_CONNECTED : MQTT_EVENT_DISCONNECTED, nullptr); }
    if (!ok) continue;
    std::vector<std::string> sub; { std::lock_guard g(q->m); sub.swap(q->sub); while (!q->out.empty()) { spit(topicFile(q->out.front().first), q->out.front().second); q->out.pop_front(); } }
    for (std::string &t : sub) {
      std::string d = slurp(topicFile(t));
      for (size_t at = 0; at < d.size(); at += 1000) {  // a pezzi, il topic solo nel primo
        esp_mqtt_event_t e = {at ? nullptr : t.data(), at ? 0 : (int)t.size(), d.data() + at, (int)std::min<size_t>(1000, d.size() - at), (int)d.size(), (int)at, true};
        q->cb(nullptr, "MQTT", MQTT_EVENT_DATA, &e);
      }
    }
  }
}
esp_mqtt_client_handle_t esp_mqtt_client_init(const esp_mqtt_client_config_t *c) { return strncmp(c->broker.address.uri, "mqtt://", 7) ? nullptr : new SimMqtt; }
esp_err_t esp_mqtt_client_register_event(esp_mqtt_client_handle_t q, int, void (*cb)(void *, esp_event_base_t, int32_t, void *), void *) { q->cb = cb; return ESP_OK; }
esp_err_t esp_mqtt_client_start(esp_mqtt_client_handle_t q) { std::thread(mqttThread, q).detach(); return ESP_OK; }
int esp_mqtt_client_subscribe(esp_mqtt_client_handle_t q, const char *t, int) { std::lock_guard g(q->m); if (!q->up) return -1; q->sub.push_back(t); return 1; }
int esp_mqtt_client_unsubscribe(esp_mqtt_client_handle_t, const char *) { return 1; }
int esp_mqtt_client_enqueue(esp_mqtt_client_handle_t q, const char *t, const char *d, int n, int, int, bool) { std::lock_guard g(q->m); q->out.emplace_back(t, std::string(d, n)); return 1; }

int HTTPClient::POST(const String &s) {
  if (!simOnline() || !W->notify_up[0]) { simSleep(4e6); return -1; }
  if (W->notify_up[0] > 1) return W->notify_up[0];
  char v[40]; snprintf(v, sizeof v, "%d %.0f ", NODE, simNow());
  const std::string l = v + std::string(s.c_str()) + "\n";
  const int fd = open(file("notes").c_str(), O_CREAT | O_APPEND | O_WRONLY, 0644); if (write(fd, l.data(), l.size()) < 0) perror("notes"); close(fd);
  simSleep(50e3); return 200;
}

// ---------- I2C ----------
uint8_t SimWire::endTransmission(bool) {
  if (NODE == 0) return addr >= 0x40 && addr <= 0x42 && !W->ina_dead[addr - 0x40] ? 0 : 2;
  return addr == 0x48 && !W->ads_dead[0] ? 0 : 2;
}
uint8_t SimWire::requestFrom(int a, int) {
  if (NODE || a < 0x40 || a > 0x42 || W->ina_dead[a - 0x40]) return 0;
  int raw = 0;
  if (reg == 0xFE) raw = 0x5449;
  else {
    const int p = (a - 0x40) * 3 + (reg - 1) / 2; double mA = 0;
    if (p < 8 && (W->pin[p] || W->fault[p] == 3)) mA = W->fault[p] == 1 ? 0 : W->fault[p] == 2 ? W->ma[p] * 3.5 : W->ma[p] * (W->air[p] > 0 || W->bottle[p] <= 0 ? .82 : 1) + uni() * 30;
    raw = (int)((mA + uni() * 4) / 0.05) & ~7;
  }
  buf[0] = raw >> 8; buf[1] = raw; at = 0; return 2;
}
// Tensioni inverse alle formule del firmware: elettrodo Gravity V2 e NTC 10k B3435 con partitore a 3,3 V.
int16_t Adafruit_ADS1115::getLastConversionResults() {
  const double now = simNow(), day = fmod(W->epoch0[0] + now / 1e6, 86400) / 86400 * 2 * M_PI;
  double v = 0;
  if (ch == 0) { const double k = 273.15 + W->temp[0] + W->temp_day[0] * sin(day - 2.2), r = exp(3435 * (1 / k - 1 / 298.15)); v = W->ntc_open[0] ? 3.3 : 3.3 * r / (1 + r); }
  if (ch == 1) { const double ph = W->bag[0] ? (double)W->bag[0] : W->ph[0] + W->ph_day[0] * sin(day - 1.9); v = W->v7[0] + (ph - 7) * (W->v7[0] - W->v4[0]) / 3; }
  if (ch == 3) v = 1.65;
  return lround((v + (uni() - .5) * .002) / .000125);
}

// ---------- nodo e custode ----------
// Il custode fa da alimentatore: accende, spegne, riavvia e controlla il watchdog del processo figlio.
static void child() {
  mainThread = std::this_thread::get_id();
  rng.seed((uint32_t)W->seed[0] * 1000 + NODE * 100 + (int)W->boots[NODE]);
  setvbuf(stdout, nullptr, _IOLBF, 0);
  signal(SIGPIPE, SIG_IGN);  // sull'ESP non esiste
  if (!lockstep()) std::thread(timerThread).detach();
  if (W->image[NODE] == 2) abort();  // firmware nuovo che va in crash all'avvio
  setup();
  for (;;) { W->loopat[NODE] = simNow(); loop(); }
}
int main(int argc, char **argv) {
  if (argc < 2) return 2;
  DIR = argv[1];
  const int fd = open(file("world.bin").c_str(), O_RDWR); if (fd < 0) { perror("world.bin"); return 2; }
  W = (World *)mmap(nullptr, sizeof(World), PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
  const int n = NODE;
  const pid_t father = getppid();
  std::mt19937 fate((uint32_t)W->seed[0]);
  const auto settle = [&] { if (!n) for (int p = 0; p < 8; p++) simSettle(p); };
  for (bool cold = true;;) {
    while (!W->power[n]) { usleep(500); settle(); if (getppid() != father) return 0; cold = true; }
    const std::string o = slurp(otaFile());
    if (o == "new") { spit(otaFile(), "pending"); W->image[n] = slurp(otaFile() + ".img").find("CRASH") != std::string::npos ? 2 : 1; }
    else if (o == "pending") { spit(otaFile(), "valid"); W->image[n] = 0; }  // riavviato senza conferma: il bootloader torna indietro
    W->bootv[n] = simNow(); W->boots[n] = W->boots[n] + 1; W->loopat[n] = simNow();
    if (cold) { W->reason[n] = 1; W->clkoff[n] = -(W->epoch0[0] + simNow() / 1e6); }
    const pid_t kid = fork();
    if (!kid) child();
    W->alive[n] = kid;
    int st = 0;
    for (bool killed = false;;) {
      if (waitpid(kid, &st, lockstep() ? 0 : WNOHANG) == kid) {
        if (killed) break;
        cold = WIFEXITED(st) && WEXITSTATUS(st) == 43;
        W->reason[n] = cold ? 1 : WIFEXITED(st) && WEXITSTATUS(st) == 42 ? 3 : 4;
        if (W->reason[n] == 4) fprintf(stderr, "nodo %d: crash, stato %x\n", n, st);
        break;
      }
      if (!killed && (!W->power[n] || getppid() != father)) { kill(kid, SIGKILL); killed = cold = true; continue; }
      if (!killed && simNow() - W->loopat[n] > 30e6) { kill(kid, SIGKILL); killed = true; cold = false; W->reason[n] = 6; fprintf(stderr, "nodo %d: watchdog\n", n); continue; }
      settle();
      usleep(1000);
    }
    W->alive[n] = 0; W->conn[n] = 0;
    if (!n) { *(volatile int *)&W->lock[0] = 0; for (int p = 0; p < 8; p++) simPin(p, 0); }
    if (getppid() != father || (lockstep() && getenv("SIM_UNTIL") && simNow() >= atof(getenv("SIM_UNTIL")))) return 0;
    if (lockstep()) { W->v[0] = W->v[0] + (cold ? 1e6 * (2 + (fate() % 8 ? fate() % 300 : fate() % 20000)) : 1.5e6); settle(); }  // quanto resta spento
    else simSleep(1.5e6);  // tempo di riavvio
  }
}
