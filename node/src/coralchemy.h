// Base comune delle ESP dell'acquario: WiFi con portale, pagine, aggiornamento, log, avvisi, copie MQTT, ESP-NOW.
//
//   NodeConfig c;
//   c.host = "coralchemy-doser"; c.title = "Dosatore"; c.ap = "Coralchemy Doser"; c.fw = "0.2.0"; c.password = AP_PASS; c.mini = PAGE;
//   setup():  prima le uscite in sicurezza, poi server.on(...) e storeAdd(...), per ultimo nodeBegin(c);
//   loop():   nodeLoop(); poi il lavoro del nodo.
//
// Rotte comuni: / (interfaccia da fuori, ripiego /mini), /mini, /wifi, /log (?before=riga), /update, /api/nodes.
// Comandi del nodo: if (!body(d)) return; ... if (!confirmed(d, 1, "Domanda?", "Salva")) return; ... bad("motivo") o sendJson(200, s).
// Fra nodi solo stato: nodeStatus(...) e linkSend(...) escono su ESP-NOW e in UDP sulla LAN; nodesJson(...) li mostra.
// Tutto si chiama dal loop. Il nodo resta padrone delle sue uscite: beforeRestart le spegne, busy rimanda i riavvii.
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <WebServer.h>
#include <WiFi.h>
#include <mqtt_client.h>
#include "link.h"
#include "ring.h"
#include "words.h"

struct NodeConfig {
  const char *host = "coralchemy-node", *title = "Nodo", *fw = "0";  // title: nome mostrato, massimo 19 byte
  const char *ap = "Coralchemy";      // rete del portale
  const char *node = "node";         // nome nei messaggi fra nodi, massimo 13 byte, unico
  const char *password = "";         // portale e comandi (utente admin), almeno 8 caratteri
  const char *altUser = nullptr;     // secondo nome utente accettato
  bool updateNoHeader = false;       // /update anche senza X-Coralchemy, per chi aggiorna già con curl
  const char *mini = "";             // pagina minima (PROGMEM)
  const char *uiFile = "doser.js", *uiReady = "DOSER_READY";  // file dell'interfaccia e variabile che segnala il primo disegno
  const char *uiUrl = "", *mqttUri = "", *notifyUrl = "";   // vuoto = spento; l'indirizzo dell'interfaccia salvato da /wifi vince
  const char *tz = "";                // fuso orario, regola POSIX; vuoto = Italia
  const char *ssid = "", *pass = ""; // rete usata se in memoria non ce n'è una
  const char *nvs = "node";          // chiavi usate: ssid, pass, uiurl, ch, lang, peers
  int txPower = -1;                  // wifi_power_t; -1 = predefinita
  int offlineRestartMin = 0;         // riavvio dopo tanti minuti senza rete e senza nessuno sul portale; 0 = mai
  const char *lang = "it";          // it, en, de, fr, es; quella scelta dalla pagina vince
  const Word *words = nullptr; int nWords = 0;  // testi inglesi del nodo
  void (*beforeRestart)() = nullptr;
  bool (*busy)() = nullptr;          // true = non riavviare adesso
};

extern WebServer server;
extern bool timeOk;  // ora acquisita da internet (o rimasta da prima del riavvio)

void nodeBegin(const NodeConfig &c);
void nodeLoop();
void nodeRestart();
void nodeStatus(int level, const char *fmt, ...) __attribute__((format(printf, 2, 3)));  // 0 ok, 1 attenzione, 2 guasto; parte ogni 10 s
bool clockJump();                       // vero una volta sola dopo un salto dell'orologio di oltre 3 minuti (l'ora legale non conta)

void logf(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
bool notify(const char *fmt, ...) __attribute__((format(printf, 1, 2)));  // log + POST {"text","topic"}, ripetuto finché riesce; un messaggio rifiutato dal server si lascia dopo 5 tentativi
// Avviso all'inizio di un problema e poi ogni "hours" ore finché dura (0 = una volta). Vero se ha avvisato ora.
struct Alert { bool on = false; uint32_t at = 0; };
bool alertWhile(Alert &a, bool active, int hours, const char *fmt, ...) __attribute__((format(printf, 4, 5)));
struct tm localNow();

// ---------- risposte ----------
void sendJson(int code, const String &s);
void sendJson(int code, const JsonDocument &d);
void bad(const char *msg);
bool allowed(bool header = true);  // password (o rete del portale) e X-Coralchemy; se false ha già risposto
bool body(JsonDocument &d);        // allowed + JSON oggetto; se false ha già risposto
// Popup imposto dal firmware: risponde 409 {confirm, question, action, serious} e restituisce false finché non arriva "confirm" pari
// al passo, per la stessa identica domanda, entro 2 minuti da quando è stata posta. Saltare la domanda non si può.
// last: ultimo passo del comando, quando sono più di uno.
bool confirmed(const JsonDocument &d, int step, const String &question, const char *action = "Conferma", bool serious = false, int last = 0);
// Righe di un buffer circolare a pagine da 60 (?since=): una risposta sta nel buffer TCP e un client sparito non ferma il loop.
template <typename F> void pages(const String &head, uint32_t seq, int cap, F line) {
  const uint32_t first = seq > (uint32_t)cap ? seq - cap : 0;
  uint32_t i = constrain((uint32_t)strtoul(server.arg("since").c_str(), nullptr, 10), first, seq);
  const uint32_t end = min(i + 60, seq);
  String s = "{" + head + "\"seq\":" + seq + ",\"next\":" + end + ",\"rows\":[";
  for (bool sep = false; i < end; i++, sep = true) s += (sep ? ",[" : "[") + line(i % cap) + "]";
  sendJson(200, s + "]}");
}

// ---------- copie retained sul broker ----------
enum { COPY_WAIT, COPY_ARRIVED, COPY_DONE };
struct Store {
  const char *topic;
  int cap;                              // byte massimi
  int (*merge)(uint8_t *data, int len); // unisce la copia letta all'avvio, restituisce le righe aggiunte
  void (*publish)();                    // ripubblica tutto
  volatile int state = COPY_WAIT, n = 0;
  uint8_t *volatile in = nullptr;
  bool mine = false, retry = false;
  volatile bool queued = false;
};
void storeAdd(Store &s);  // prima di nodeBegin, massimo 4
bool storeReady(Store &s);
void storeSend(Store &s, uint8_t *data, int len);  // passa data (malloc) al task che pubblica: il loop non aspetta la rete
// Testata + buffer in ordine di tempo. Da chiamare a ogni riga nuova: prima che la copia vecchia sia letta non fa nulla.
template <typename Row> void storePublish(Store &c, const void *head, int headLen, const Row *ring, int cap, uint32_t seq) {
  if (!storeReady(c) || !seq) return;
  const int n = min(seq, (uint32_t)cap), len = headLen + n * sizeof(Row);
  uint8_t *b = (uint8_t *)malloc(len);
  if (!b) { c.retry = true; return; }
  memcpy(b, head, headLen);
  for (int i = 0; i < n; i++) memcpy(b + headLen + i * sizeof(Row), &ring[(seq - n + i) % cap], sizeof(Row));
  storeSend(c, b, len);
}

// Ascolto in sola lettura di un topic altrui, massimo uno e prima di nodeBegin. fn gira nel loop; i messaggi retained,
// senza data e quindi forse vecchi, e quelli oltre 1500 byte si scartano. topic vuoto = spento.
void nodeListen(const char *topic, void (*fn)(const char *text));

// ---------- altri nodi ----------
void nodeAdd(const NodeInfo &n);        // mostra un vicino conosciuto per altra via; non viene ritrasmesso
extern Reading readings[READINGS_MAX];  // ultime letture ricevute dagli altri nodi
void linkSend(Packet &p);               // a tutti, per le due vie; compila lei la testata
void nodesJson(JsonArray a);            // [{node,title,ip,fw,level,text,age_s,uptime_s,via}]
