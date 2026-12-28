#include "../probes/core.h"
#include "../node/src/link.h"
#include "../node/src/ring.h"
#include <cassert>
#include <cstdio>
#include <cstdlib>

static bool near(float a, float b, float e = 0.01f) { return fabsf(a - b) < e; }
static bool ok(const Packet &p, int len) { Packet q; return packetRead((const uint8_t *)&p, len, q); }
static bool ok(const NodeInfo &p, int len) { NodeInfo q; return nodeRead((const uint8_t *)&p, len, q); }
static Head head(uint32_t magic, const char *n, uint32_t boot, uint32_t seq) { Head h{magic, boot, seq, {}}; linkText(h.node, n); return h; }

int main() {
  // conversioni
  const Cal c{1.51f, 2.025f, 0};
  assert(near(phValue(c.v7, c), 7) && near(phValue(c.v4, c), 4) && near(phValue(0.995f, c), 10));
  assert(near(ntcTemp(1.65f, 3.3f, 0), 25) && near(ntcTemp(1.65f, 3.3f, 0.5f), 25.5f) && ntcTemp(1.8f, 3.3f, 0) < 25);
  assert(isnan(ntcTemp(NAN, 3.3f, 0)) && isnan(ntcTemp(3.3f, 3.3f, 0)) && isnan(ntcTemp(0, 3.3f, 0)) && isnan(ntcTemp(1, NAN, 0)));
  const float v[4] = {1.65f, 1.3f, 0, 1.65f}, dead[4] = {NAN, NAN, NAN, NAN}, high[4] = {3.29f, 3.3f, 0, 1.65f};
  assert(near(probeValue(0, v, c), phValue(1.3f, c)) && near(probeValue(1, v, c), 25));
  for (int i = 0; i < NPROBES; i++) assert(isnan(probeValue(i, dead, c)) && isnan(probeValue(i, high, c)) && strlen(PROBES[i].onKey) < 16);

  // taratura: 7 e 10, ordine libero, valori veri delle buste
  Point a{7, 1.51f, true}, b{10, 0.995f, true};
  Cal n; n.tOff = 0.3f;
  assert(!calFromPoints(a, b, n) && near(n.v7, 1.51f, 1e-4f) && near(n.v4, 2.025f, 1e-4f) && n.tOff == 0.3f);
  assert(!calFromPoints(b, a, n) && near(n.v4, 2.025f, 1e-4f));
  Point a2{6.98f, 1.51f + 0.02f * 0.171667f, true};
  assert(!calFromPoints(a2, b, n) && near(n.v7, 1.51f, 1e-3f));
  assert(near(slopePct(n), 96.7f, 0.2f) && near(slopePct(Cal{}), 100, 0.1f) && probeHealth(c) == 0);
  const Cal keep = n;
  assert(calFromPoints({7, 0.98f, true}, {10, 1.5f, true}, n) && n.v7 == keep.v7);  // scambiate: niente cambia
  assert(calFromPoints({7, 1.5f, true}, {10, 1.4f, true}, n) && calFromPoints(a, {}, n));
  assert(!pointError({}, 7, 1.5f, 0.004f, 30) && pointError({}, 7, 1.5f, 0.02f, 30) && pointError({}, 7, 1.5f, 0.004f, 29) && pointError({}, 7, NAN, 0.004f, 30));
  assert(pointError({}, 7, 1.5f, NAN, 30) && pointError(a, 8, 1.3f, 0.004f, 30) && pointError({}, 0, 1.5f, 0, 30) && pointError({}, NAN, 1.5f, 0, 30));
  Cal old; old.v4 = old.v7 + 0.88f * 3 * SLOPE_NOMINAL; assert(probeHealth(old) == 1);
  old.v4 = old.v7 + 0.8f * 3 * SLOPE_NOMINAL; assert(probeHealth(old) == 2);
  old = Cal{}; old.tOff = 6; assert(calError(old)); old.tOff = NAN; assert(calError(old));

  // soglie: durata, isteresi, sonda muta, giro di millis
  Limit l; l.lo = 7.8f; l.hi = 8.5f; l.hyst = 0.05f; l.minutes = 10;
  assert(!limitError(l, PROBES[0]) && !limitError(Limit{}, PROBES[0]));
  Limit w = l; w.hi = 7.85f; assert(limitError(w, PROBES[0])); w = l; w.hi = 15; assert(limitError(w, PROBES[0])); w = l; w.minutes = 0; assert(limitError(w, PROBES[0]));
  Alarm m;
  const uint32_t T = 0xFFFFFFFF - 300000, MIN = 60000;
  assert(!alarmStep(m, l, 8.6f, T) && !alarmStep(m, l, 8.6f, T + 9 * MIN) && alarmStep(m, l, 8.6f, T + 10 * MIN) && m.state == 1);
  assert(!alarmStep(m, l, 8.48f, T + 11 * MIN) && m.state == 1 && !alarmStep(m, l, NAN, T + 12 * MIN) && m.state == 1);
  assert(alarmStep(m, l, 8.44f, T + 13 * MIN) && !m.state);
  assert(!alarmStep(m, l, 7.7f, T + 14 * MIN) && !alarmStep(m, l, 8, T + 20 * MIN) && !alarmStep(m, l, 7.7f, T + 25 * MIN) && !alarmStep(m, l, 7.7f, T + 34 * MIN));  // rientrata: si riparte
  assert(alarmStep(m, l, 7.7f, T + 35 * MIN) && m.state == -1);
  Alarm gap; assert(!alarmStep(gap, l, 8.6f, T) && !alarmStep(gap, l, NAN, T + 5 * MIN) && alarmStep(gap, l, 8.6f, T + 10 * MIN));  // una lettura mancante non azzera il conto
  assert(alarmStep(m, Limit{}, 7.7f, T + 36 * MIN) && !m.state);  // soglia tolta: allarme chiuso

  // messaggi
  Packet p{}; p.h = head(LINK_MAGIC, "probes", 5, 1); p.count = 2;
  linkText(p.v[0].name, "pH"); p.v[0].value = 8.1f; linkText(p.v[1].name, "Temperatura"); linkText(p.v[1].unit, "°C"); p.v[1].value = NAN;
  const int len = packetSize(2);
  assert(ok(p, len) && !ok(p, len - 1) && !ok(p, len + 1) && !ok(p, 0) && !ok(p, 1000));
  Packet q = p; q.h.magic = NODE_MAGIC; assert(!ok(q, len));
  q = p; q.count = 0; assert(!ok(q, len)); q = p; q.count = 200; assert(!ok(q, sizeof q));
  q = p; memset(q.h.node, 'x', sizeof q.h.node); assert(!ok(q, len)); q = p; q.v[1].name[2] = '\n'; assert(!ok(q, len)); q = p; q.v[0].value = INFINITY; assert(!ok(q, len));
  NodeInfo i{}; i.h = head(NODE_MAGIC, "probes", 5, 2); linkText(i.title, "Sonde"); linkText(i.text, "pH 8,12, 25,3 °C");
  assert(ok(i, sizeof i) && !ok(i, sizeof i - 1));
  NodeInfo j = i; j.level = 3; assert(!ok(j, sizeof j)); j = i; memset(j.text, 'x', sizeof j.text); assert(!ok(j, sizeof j)); j = i; j.title[0] = 0; assert(!ok(j, sizeof j));
  char cut[4]; linkText(cut, "ab°"); assert(!strcmp(cut, "ab"));

  // due vie: doppioni, ritardatari, riavvio del mittente
  Track t[TRACKS_MAX] = {};
  assert(linkFresh(t, head(LINK_MAGIC, "probes", 5, 10), VIA_RADIO, 1000) && linkVia(t, "probes", 1000) == VIA_RADIO);
  assert(!linkFresh(t, head(LINK_MAGIC, "probes", 5, 10), VIA_WIFI, 1010) && linkVia(t, "probes", 1010) == 3);
  assert(!linkFresh(t, head(LINK_MAGIC, "probes", 5, 9), VIA_WIFI, 1020) && linkFresh(t, head(LINK_MAGIC, "probes", 5, 11), VIA_WIFI, 1030));
  assert(linkFresh(t, head(NODE_MAGIC, "probes", 5, 3), VIA_WIFI, 1040));  // la presenza conta a parte
  assert(linkFresh(t, head(LINK_MAGIC, "probes", 77, 1), VIA_RADIO, 2000));   // riavviato
  assert(!linkFresh(t, head(LINK_MAGIC, "probes", 5, 12), VIA_WIFI, 2010));  // messaggio dell'avvio vecchio arrivato tardi
  assert(linkFresh(t, head(LINK_MAGIC, "probes", 77, 2), VIA_WIFI, 2020));
  assert(linkVia(t, "probes", 2000 + 60001) == VIA_WIFI && linkVia(t, "probes", 200000) == 0);
  Track g[TRACKS_MAX] = {};
  assert(linkFresh(g, head(LINK_MAGIC, "x", 1, 0xFFFFFFFF), VIA_RADIO, 1) && linkFresh(g, head(LINK_MAGIC, "x", 1, 0), VIA_RADIO, 2));  // contatore al giro
  NodeSeen s[NODES_MAX] = {}; char name[8];
  for (int k = 0; k < 12; k++) { snprintf(name, sizeof name, "n%d", k); i.h = head(NODE_MAGIC, name, 1, 1); nodeStore(s, i, 100 + k); nodeStore(s, i, 100 + k); }
  for (const NodeSeen &x : s) assert(x.used && atoi(x.n.h.node + 1) >= 4);  // piena: esce il più vecchio, niente doppi
  Reading r[READINGS_MAX] = {};
  linkStore(r, p, 100); p.v[0].value = 7.9f; linkStore(r, p, 200);
  assert(r[0].v.value == 7.9f && r[0].at == 200 && r[1].used && !r[2].used);

  // storico: colonne in altro ordine, dati senza senso
  typedef Series<4, 6> Ser;
  static Ser x, y;
  assert(x.col("temp") == 0 && y.col("ph") == 0 && y.col("temp") == 1);
  x.row[x.seq++] = {1800001200, {25, NAN, NAN, NAN}};
  static uint8_t buf[Ser::HEAD + 2 * sizeof(Ser::Row)];
  const Ser::Row two[2] = {{1800000000, {8, 24, NAN, NAN}}, {1800000600, {8.1f, NAN, NAN, NAN}}};
  memcpy(buf, y.cols, Ser::HEAD); memcpy(buf + Ser::HEAD, two, sizeof two);
  assert(!x.merge(buf, sizeof buf - 1) && x.merge(buf, sizeof buf) == 2 && x.seq == 3 && !strcmp(x.cols[1], "ph"));
  assert(x.row[0].v[0] == 24 && x.row[0].v[1] == 8 && isnan(x.row[1].v[0]) && x.row[2].v[0] == 25);
  // Colonne finite: si riusa solo quella senza più valori, mai una con dati o della riga in corso.
  static Series<2, 3> z; decltype(z)::Row now = {1800000000, {1, NAN}};
  z.col("a"); z.col("b"); assert(z.col("c") == -1 && z.reuse("c", now) == 1 && z.col("c") == 1 && z.col("a") == 0);
  now.v[1] = 2; assert(z.reuse("d", now) == -1);
  z.row[z.seq++] = {1800000000, {NAN, 5}}; now = {1800000600, {NAN, NAN}}; assert(z.reuse("d", now) == 0 && z.reuse("e", {1800000600, {3, NAN}}) == -1);
  puts("probes: ok");
}
