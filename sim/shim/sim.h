// Imitazione di Arduino-ESP32 per far girare i firmware veri su questo computer. Lo include tutto: vedi build.py.
#pragma once
#include <algorithm>
#include <arpa/inet.h>
#include <assert.h>
#include <cmath>
#include <fcntl.h>
#include <functional>
#include <math.h>
#include <memory>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <string>
#include <sys/ioctl.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <time.h>
#include <unistd.h>
#include <vector>

// ---------- mondo ----------
struct World {
#define W_FIELD(name, n) volatile double name[n];
#include "world.inc"
#undef W_FIELD
};
extern World *W;
extern int NODE;             // 0 doser, 1 probes, 2 lamp
double simNow();             // microsecondi virtuali
void simSleep(double us);    // attesa in tempo virtuale
void simSettle(int p);       // porta il liquido spostato fino ad adesso
void simPin(int p, int v);
[[noreturn]] void simDie(int code);  // 42 riavvio, 43 corrente tolta
bool simOnline();            // WiFi collegato
extern const int *SIM_PINS;
extern const char *DIR;
const char *nodeIp(int n);
const char *const SIM_SSID = "CasaSim", *const SIM_PASS = "password-sim";

// ---------- C e IDF ----------
time_t sim_time(time_t *t);
int sim_select(int n, fd_set *r, fd_set *w, fd_set *e, struct timeval *t);
int lwip_accept(int fd, struct sockaddr *a, socklen_t *l);
extern "C" int sim_bind(int fd, const struct sockaddr *a, socklen_t l);
#define time(x) sim_time(x)
#define select(a, b, c, d, e) sim_select(a, b, c, d, e)
#define lwip_close ::close
#define ESP_IDF_VERSION_MAJOR 5
#define CONFIG_LWIP_IPV6 0
#define CONFIG_LWIP_MAX_SOCKETS 16
#define ARDUINO_USB_CDC_ON_BOOT 1
#define PROGMEM
#define PGM_P const char *
#define PSTR(s) (s)
#define FPSTR(p) (reinterpret_cast<const __FlashStringHelper *>(p))
#define pgm_read_byte(p) (*(const unsigned char *)(p))
#define strlen_P strlen
#define strcmp_P strcmp
#define strncmp_P strncmp
#define memcpy_P memcpy
#define strncpy_P strncpy
#define strcpy_P strcpy
#define IRAM_ATTR
#define log_e(...) do {} while (0)
#define log_w(...) do {} while (0)
#define log_i(...) do {} while (0)
#define log_d(...) do {} while (0)
#define log_v(...) do {} while (0)
typedef int esp_err_t;
#define ESP_OK 0
#define ESP_FAIL -1
#define ESP_ERROR_CHECK(x) do { if ((x) != ESP_OK) abort(); } while (0)
typedef uint8_t byte;
typedef bool boolean;
typedef struct { uint32_t addr; } ip4_addr_t;
typedef struct { uint32_t addr; } ip_addr_t;
typedef struct { uint32_t addr; } esp_ip4_addr_t;
struct netif { struct netif *next; int num; char name[2]; };
inline struct netif *netif_list = nullptr;
#define IP6_NO_ZONE 0
#define lwip_connect ::connect
#define lwip_ioctl ::ioctl
#define memccpy_P memccpy
#define PGM_VOID_P const void *

uint32_t esp_random();
int esp_reset_reason();
inline void *heap_caps_malloc(size_t n, int) { return malloc(n); }

typedef int BaseType_t;
typedef unsigned UBaseType_t;
typedef uint32_t TickType_t;
typedef void *TaskHandle_t;
#define pdTRUE 1
#define pdPASS 1
#define pdFALSE 0
#define portMAX_DELAY 0xffffffffu
#define pdMS_TO_TICKS(x) (x)
#define portTICK_PERIOD_MS 1
struct SimQueue;
typedef SimQueue *QueueHandle_t;
QueueHandle_t xQueueCreate(int n, int size);
int xQueueSend(QueueHandle_t q, const void *item, TickType_t wait);
int xQueueReceive(QueueHandle_t q, void *item, TickType_t wait);
void vTaskDelay(TickType_t t);
int xTaskCreate(void (*f)(void *), const char *name, int stack, void *arg, int prio, TaskHandle_t *h);

struct SimTimer;
typedef SimTimer *esp_timer_handle_t;
struct esp_timer_create_args_t { void (*callback)(void *); void *arg; int dispatch_method; const char *name; bool skip_unhandled_events; };
int64_t esp_timer_get_time();
esp_err_t esp_timer_create(const esp_timer_create_args_t *a, esp_timer_handle_t *h);
esp_err_t esp_timer_start_once(esp_timer_handle_t h, uint64_t us);
esp_err_t esp_timer_start_periodic(esp_timer_handle_t h, uint64_t us);
esp_err_t esp_timer_stop(esp_timer_handle_t h);

struct esp_task_wdt_config_t { uint32_t timeout_ms, idle_core_mask; bool trigger_panic; };
inline int esp_task_wdt_reconfigure(const esp_task_wdt_config_t *) { return ESP_OK; }
void esp_task_wdt_reset();
inline void enableLoopWDT() {}
inline void disableLoopWDT() {}

typedef int esp_ota_img_states_t;
enum { ESP_OTA_IMG_NEW, ESP_OTA_IMG_PENDING_VERIFY, ESP_OTA_IMG_VALID, ESP_OTA_IMG_INVALID, ESP_OTA_IMG_ABORTED };
struct esp_partition_t {};
const esp_partition_t *esp_ota_get_running_partition();
esp_err_t esp_ota_get_state_partition(const esp_partition_t *, esp_ota_img_states_t *);
esp_err_t esp_ota_mark_app_valid_cancel_rollback();
esp_err_t esp_ota_mark_app_invalid_rollback_and_reboot();

struct esp_now_recv_info_t { uint8_t *src_addr, *des_addr; void *rx_ctrl; };
struct esp_now_peer_info_t { uint8_t peer_addr[6]; uint8_t lmk[16]; uint8_t channel; int ifidx; bool encrypt; void *priv; };
esp_err_t esp_now_init();
esp_err_t esp_now_add_peer(const esp_now_peer_info_t *);
esp_err_t esp_now_register_recv_cb(void (*)(const esp_now_recv_info_t *, const uint8_t *, int));
esp_err_t esp_now_send(const uint8_t *, const uint8_t *, size_t);

typedef const char *esp_event_base_t;
struct SimMqtt;
typedef SimMqtt *esp_mqtt_client_handle_t;
struct esp_mqtt_client_config_t {
  struct { struct { const char *uri; } address; } broker;
  struct { const char *client_id; } credentials;
  struct { struct { const char *topic, *msg; int retain; } last_will; } session;
  struct { int timeout_ms; } network;
  struct { uint64_t limit; } outbox;
  struct { int size; } buffer;
};
enum { MQTT_EVENT_ANY = -1, MQTT_EVENT_ERROR, MQTT_EVENT_CONNECTED, MQTT_EVENT_DISCONNECTED, MQTT_EVENT_SUBSCRIBED, MQTT_EVENT_UNSUBSCRIBED, MQTT_EVENT_PUBLISHED, MQTT_EVENT_DATA };
struct esp_mqtt_event_t { char *topic; int topic_len; char *data; int data_len, total_data_len, current_data_offset; bool retain; };
typedef esp_mqtt_event_t *esp_mqtt_event_handle_t;
esp_mqtt_client_handle_t esp_mqtt_client_init(const esp_mqtt_client_config_t *);
esp_err_t esp_mqtt_client_register_event(esp_mqtt_client_handle_t, int, void (*)(void *, esp_event_base_t, int32_t, void *), void *);
esp_err_t esp_mqtt_client_start(esp_mqtt_client_handle_t);
int esp_mqtt_client_subscribe(esp_mqtt_client_handle_t, const char *topic, int qos);
int esp_mqtt_client_unsubscribe(esp_mqtt_client_handle_t, const char *topic);
int esp_mqtt_client_enqueue(esp_mqtt_client_handle_t, const char *topic, const char *data, int len, int qos, int retain, bool store);

extern "C" { char *itoa(int, char *, int); char *utoa(unsigned, char *, int); char *ltoa(long, char *, int); char *ultoa(unsigned long, char *, int); char *lltoa(long long, char *, int); char *ulltoa(unsigned long long, char *, int); char *dtostrf(double, signed int, unsigned int, char *); }

// ---------- Arduino ----------
#define HIGH 1
#define LOW 0
#define INPUT 1
#define OUTPUT 3
#define INPUT_PULLUP 5
#define constrain(amt, low, high) ((amt) < (low) ? (low) : ((amt) > (high) ? (high) : (amt)))
// Sull'ESP uint32_t è "unsigned long": qui no, quindi min e max accettano anche tipi diversi.
template <typename A, typename B> constexpr auto min(A a, B b) { using C = std::common_type_t<A, B>; return (C)a < (C)b ? (C)a : (C)b; }
template <typename A, typename B> constexpr auto max(A a, B b) { using C = std::common_type_t<A, B>; return (C)a > (C)b ? (C)a : (C)b; }
using std::abs; using std::isinf; using std::isnan; using std::isfinite;
unsigned long millis();
unsigned long micros();
void delay(uint32_t ms);
inline void delayMicroseconds(uint32_t us) { simSleep(us); }
void yield();
void pinMode(uint8_t pin, uint8_t mode);
void digitalWrite(uint8_t pin, uint8_t v);
int digitalRead(uint8_t pin);
void setup();
void loop();
void configTzTime(const char *tz, const char *a, const char *b = nullptr, const char *c = nullptr);
#undef INADDR_NONE
#include "WString.h"
#include "Print.h"
#include "Stream.h"
#include "IPAddress.h"
#include "Client.h"

struct SimSerial : Print {
  size_t write(uint8_t c) override { return fputc(c, stdout) >= 0; }
  size_t write(const uint8_t *b, size_t n) override { return fwrite(b, 1, n, stdout); }
  void begin(int) {}
  void setTxTimeoutMs(int) {}
};
extern SimSerial Serial;
struct SimEsp { [[noreturn]] void restart() { simDie(42); } uint32_t getFreeHeap() { return 200000; } };
extern SimEsp ESP;

class Preferences {
  std::string ns;
  std::string path(const char *k) const;
  bool get(const char *k, std::string &v) const;
  size_t put(const char *k, const void *v, size_t n);
 public:
  bool begin(const char *name, bool = false) { ns = name; return true; }
  void end() {}
  bool isKey(const char *k) { std::string s; return get(k, s); }
  bool remove(const char *k) { return !unlink(path(k).c_str()); }
  size_t putBytes(const char *k, const void *v, size_t n) { return put(k, v, n); }
  size_t putString(const char *k, const String &v) { const size_t n = v.length(); return put(k, v.c_str(), n + 1) ? n : 0; }
#define SIM_PREF(N, T) \
  size_t put##N(const char *k, T v) { return put(k, &v, sizeof v); } \
  T get##N(const char *k, T d = 0) { std::string s; if (!get(k, s) || s.size() != sizeof(T)) return d; T v; memcpy(&v, s.data(), sizeof v); return v; }
  SIM_PREF(Float, float) SIM_PREF(Int, int32_t) SIM_PREF(UInt, uint32_t) SIM_PREF(UChar, uint8_t) SIM_PREF(Bool, bool)
  size_t getBytesLength(const char *k) { std::string s; return get(k, s) ? s.size() : 0; }
  size_t getBytes(const char *k, void *b, size_t n) { std::string s; if (!get(k, s) || s.size() > n) return 0; memcpy(b, s.data(), s.size()); return s.size(); }
  String getString(const char *k, const String &d = String()) { std::string s; return get(k, s) ? String(s.c_str()) : d; }
  size_t getString(const char *k, char *b, size_t n) { std::string s; if (!get(k, s) || s.size() > n) return 0; memcpy(b, s.data(), s.size()); return s.size(); }
};

struct SimWire {
  int addr = 0, reg = 0, n = 0; uint8_t buf[2]; int at = 0;
  bool begin(int = -1, int = -1, uint32_t = 0) { return true; }
  void setTimeOut(int) {}
  void beginTransmission(int a) { addr = a; n = 0; }
  size_t write(uint8_t b) { if (!n++) reg = b; return 1; }
  uint8_t endTransmission(bool = true);
  uint8_t requestFrom(int a, int count);
  int read() { return at < 2 ? buf[at++] : -1; }
};
extern SimWire Wire;
#define ADS1X15_REG_CONFIG_MUX_SINGLE_0 0x4000
#define ADS1X15_REG_CONFIG_MUX_SINGLE_1 0x5000
#define ADS1X15_REG_CONFIG_MUX_SINGLE_2 0x6000
#define ADS1X15_REG_CONFIG_MUX_SINGLE_3 0x7000
#define RATE_ADS1115_860SPS 0xE0
enum adsGain_t { GAIN_ONE = 0x200 };
struct Adafruit_ADS1115 {
  int ch = 0; double at = 0;
  bool begin(uint8_t = 0x48) { return !W->ads_dead[0]; }
  void setGain(adsGain_t) {}
  void setDataRate(int) {}
  void startADCReading(uint16_t mux, bool) { ch = (mux >> 12) - 4; at = simNow(); }
  bool conversionComplete() { if (W->ads_dead[0]) { simSleep(400); return false; } simSleep(std::max(0.0, 1160 - (simNow() - at))); return true; }  // attende qui: un ritardo del computer non deve sembrare un convertitore muto
  int16_t getLastConversionResults();
  float computeVolts(int16_t c) { return c * 0.000125f; }
};

// ---------- rete ----------
#include "NetworkClient.h"
#include "NetworkServer.h"
struct SimNetwork { int hostByName(const char *h, IPAddress &a) { return a.fromString(h); } };
extern SimNetwork Network;
enum wl_status_t { WL_IDLE_STATUS, WL_NO_SSID_AVAIL, WL_SCAN_COMPLETED, WL_CONNECTED, WL_CONNECT_FAILED, WL_CONNECTION_LOST, WL_DISCONNECTED };
enum wifi_mode_t { WIFI_OFF, WIFI_STA, WIFI_AP, WIFI_AP_STA };
enum wifi_power_t { WIFI_POWER_19_5dBm = 78 };
#define WIFI_SCAN_FAILED (-2)
#define WIFI_SCAN_RUNNING (-1)
struct SimWiFi {
  void mode(wifi_mode_t) {}
  void persistent(bool) {}
  void setHostname(const char *) {}
  void setSleep(bool) {}
  void setTxPower(wifi_power_t) {}
  void setAutoReconnect(bool on);
  void begin(const char *s, const char *p, int ch = 0);
  void disconnect(bool = false);
  wl_status_t status() { return simOnline() ? WL_CONNECTED : WL_DISCONNECTED; }
  bool isConnected() { return simOnline(); }
  int channel();
  int RSSI() { return simOnline() ? -61 : 0; }
  IPAddress localIP();
  bool softAP(const char *s, const char *p, int ch = 1);
  IPAddress softAPIP() { return IPAddress(192, 168, 4, 1); }
  void softAPdisconnect(bool = false);
  int softAPgetStationNum() { return W->guests[NODE]; }
  int scanComplete() { return scan; }
  void scanDelete() { scan = WIFI_SCAN_FAILED; }
  void scanNetworks(bool) { scan = 1; }
  String SSID(int) { return SIM_SSID; }
  int scan = WIFI_SCAN_FAILED;
};
extern SimWiFi WiFi;
class WiFiUDP {
  int fd = -1; std::string out; std::vector<uint8_t> in; int port = 0;
 public:
  uint8_t begin(int port);
  void stop();
  int beginPacket(IPAddress, int) { out.clear(); return fd >= 0; }
  size_t write(const uint8_t *b, size_t n) { out.append((const char *)b, n); return n; }
  int endPacket();
  int parsePacket();
  int read(uint8_t *b, size_t n) { n = std::min(n, in.size()); memcpy(b, in.data(), n); return n; }
  void clear() { in.clear(); }
};
struct DNSServer { void start(int, const char *, IPAddress) {} void stop() {} void processNextRequest() {} };
struct SimMdns { bool begin(const char *) { return true; } };
extern SimMdns MDNS;
#define UPDATE_SIZE_UNKNOWN 0xFFFFFFFF
struct SimUpdate {
  FILE *f = nullptr; size_t n = 0;
  bool begin(size_t); size_t write(uint8_t *b, size_t n); bool end(bool); void abort(); const char *errorString() { return "errore simulato"; }
};
extern SimUpdate Update;
struct HTTPClient {
  void setConnectTimeout(int) {} void setTimeout(int) {} bool begin(const char *) { return true; } bool begin(const String &) { return true; }
  void addHeader(const char *, const char *) {} int POST(const String &); void end() {}
};
// WebServer.h vuole un file system e gli hash dei file, che qui non servono.
struct MD5Builder { void begin() {} template <typename F> void addStream(F &&, size_t) {} void calculate() {} void getBytes(uint8_t *) {} String toString() { return String(); } };
namespace fs {
struct File { operator bool() const { return false; } size_t size() { return 0; } const char *name() { return ""; } void close() {} bool isDirectory() { return false; } bool available() { return false; } int read() { return -1; } size_t read(uint8_t *, size_t) { return 0; } time_t getLastWrite() { return 0; } };
struct FS { File open(const char *, const char * = "r", bool = false) { return {}; } File open(const String &, const char * = "r", bool = false) { return {}; } bool exists(const char *) { return false; } bool exists(const String &) { return false; } };
}
using fs::File; using fs::FS;
