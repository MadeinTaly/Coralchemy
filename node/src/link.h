// Messaggi fra le ESP: letture (Packet) e presenza (NodeInfo). Gli stessi byte viaggiano su ESP-NOW e in UDP sulla LAN.
// In chiaro e senza firma: solo stato e valori da mostrare, mai comandi né decisioni di dosaggio.
#pragma once
#include <math.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

const uint32_t LINK_MAGIC = 0x31514341, NODE_MAGIC = 0x32514341;  // "ACQ1" letture, "ACQ2" presenza
const int LINK_VALUES = 8, READINGS_MAX = 16, NODES_MAX = 8;
enum Via : uint8_t { VIA_RADIO = 1, VIA_WIFI = 2 };

// boot = numero casuale scelto a ogni avvio, seq = contatore: servono a scartare doppioni e ritardatari.
struct __attribute__((packed)) Head { uint32_t magic, boot, seq; char node[14]; };
struct __attribute__((packed)) Value { char name[14], unit[6]; uint8_t decimals; float value; };  // NAN = sensore guasto
struct __attribute__((packed)) Packet { Head h; uint8_t count; Value v[LINK_VALUES]; };
struct __attribute__((packed)) NodeInfo { Head h; char title[20]; uint8_t ip[4]; char fw[8]; uint8_t level; char text[48]; uint32_t uptime; };  // level: 0 ok, 1 attenzione, 2 guasto
static_assert(sizeof(Packet) <= 250 && sizeof(NodeInfo) <= 250, "oltre il limite di ESP-NOW");
inline int packetSize(int count) { return offsetof(Packet, v) + count * sizeof(Value); }

// Copia un testo UTF-8 senza spezzare l'ultimo carattere.
template <size_t N> void linkText(char (&to)[N], const char *from) {
  size_t n = strlen(from);
  if (n > N - 1) { n = N - 1; while (n && (from[n] & 0xC0) == 0x80) n--; }
  memset(to, 0, N);
  memcpy(to, from, n);
}

// ---------- controllo: i dati arrivano dall'aria ----------
template <size_t N> bool linkOk(const char (&s)[N], bool needed) {
  if (s[N - 1] || (needed && !s[0])) return false;
  for (const char *c = s; *c; c++) if ((unsigned char)*c < 32) return false;
  return true;
}
inline bool packetRead(const uint8_t *data, int len, Packet &p) {
  if (len < packetSize(1) || len > (int)sizeof p) return false;
  memset(&p, 0, sizeof p);
  memcpy(&p, data, len);
  if (p.h.magic != LINK_MAGIC || p.count < 1 || p.count > LINK_VALUES || len != packetSize(p.count) || !linkOk(p.h.node, true)) return false;
  for (int i = 0; i < p.count; i++)
    if (!linkOk(p.v[i].name, true) || !linkOk(p.v[i].unit, false) || p.v[i].decimals > 3 || isinf(p.v[i].value)) return false;
  return true;
}
inline bool nodeRead(const uint8_t *data, int len, NodeInfo &n) {
  if (len != (int)sizeof n) return false;
  memcpy(&n, data, len);
  return n.h.magic == NODE_MAGIC && linkOk(n.h.node, true) && linkOk(n.title, true) && linkOk(n.fw, false) && linkOk(n.text, false) && n.level <= 2;
}

// ---------- tabelle ----------
struct Reading { char node[14]; Value v; uint32_t at; bool used; };
struct NodeSeen { NodeInfo n; uint32_t at; bool used; };
struct Track { char node[14]; uint32_t magic, boot, before, beforeAt, seq, at, heardAt[2]; bool heard[2], used; };
const int TRACKS_MAX = NODES_MAX * 2;

// Posto della riga che soddisfa eq, altrimenti uno libero, altrimenti la più vecchia.
template <typename T, typename F> int linkSlot(T *t, int n, uint32_t now, F eq, bool &found) {
  int k = -1;
  found = false;
  for (int i = 0; i < n; i++) if (t[i].used && eq(t[i])) { found = true; return i; }
  for (int i = 0; i < n; i++) if (!t[i].used) return i;
  for (int i = 0; i < n; i++) if (k < 0 || now - t[i].at > now - t[k].at) k = i;
  return k;
}

// Vero se il messaggio è nuovo. Segna comunque da quale via è arrivato, anche se è il doppione dell'altra.
inline bool linkFresh(Track *t, const Head &h, Via via, uint32_t now) {
  bool found;
  Track &k = t[linkSlot(t, TRACKS_MAX, now, [&](const Track &x) { return x.magic == h.magic && !strcmp(x.node, h.node); }, found)];
  const int w = via == VIA_WIFI;
  if (!found) {
    memset(&k, 0, sizeof k);
    memcpy(k.node, h.node, sizeof k.node);
    k.magic = h.magic; k.boot = h.boot; k.before = h.boot; k.used = true;
  } else if (h.boot == k.boot) {
    if ((int32_t)(h.seq - k.seq) <= 0) {
      if (h.seq == k.seq) { k.heard[w] = true; k.heardAt[w] = now; }
      return false;
    }
  } else if (h.boot == k.before && now - k.beforeAt < 30000) return false;  // ritardatario dell'avvio precedente; dopo 30 s torna
  // valido, altrimenti un solo messaggio falso zittirebbe per sempre il nodo vero
  else { k.before = k.boot; k.beforeAt = now; k.boot = h.boot; }
  k.seq = h.seq; k.at = now;
  k.heard[w] = true; k.heardAt[w] = now;
  return true;
}
// Vie da cui un nodo si è fatto sentire negli ultimi 60 s: somma di Via.
inline int linkVia(const Track *t, const char *node, uint32_t now) {
  int v = 0;
  for (int i = 0; i < TRACKS_MAX; i++)
    if (t[i].used && !strcmp(t[i].node, node))
      for (int w = 0; w < 2; w++) if (t[i].heard[w] && now - t[i].heardAt[w] <= 60000) v |= w ? VIA_WIFI : VIA_RADIO;
  return v;
}
inline void linkStore(Reading *t, const Packet &p, uint32_t now) {
  for (int i = 0; i < p.count; i++) {
    bool found;
    Reading &r = t[linkSlot(t, READINGS_MAX, now, [&](const Reading &x) { return !strcmp(x.node, p.h.node) && !strcmp(x.v.name, p.v[i].name); }, found)];
    memcpy(r.node, p.h.node, sizeof r.node);
    r.v = p.v[i]; r.at = now; r.used = true;
  }
}
inline void nodeStore(NodeSeen *t, const NodeInfo &n, uint32_t now) {
  bool found;
  NodeSeen &s = t[linkSlot(t, NODES_MAX, now, [&](const NodeSeen &x) { return !strcmp(x.n.h.node, n.h.node); }, found)];
  s.n = n; s.at = now; s.used = true;
}
