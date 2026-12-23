// Test dell'acqua fatti a mano (gocce): registro, consumo fra gli ultimi due e dose che lo coprirebbe. Solo indicazioni.
#pragma once
#include <math.h>
#include <stdint.h>
#include "core.h"

enum What : uint8_t { W_KH, W_CA, W_MG, W_NO3, W_PO4, W_COUNT };
struct WhatInfo { const char *name, *unit; float max; uint8_t dec, kind; };  // kind = prodotto che lo alza, 0 = niente calcolo
const WhatInfo WHAT[W_COUNT] = {{"KH", "dKH", 25, 1, K_KH}, {"Calcio", "mg/l", 800, 0, K_CA}, {"Magnesio", "mg/l", 2500, 0, K_MG}, {"Nitrati", "mg/l", 200, 1, 0}, {"Fosfati", "mg/l", 10, 2, 0}};

// Aumento dato da 1 ml in 100 litri di All-For-Reef liquido: 40 mg di calcio per ml come formiato, quindi 0,4 mg/l e 0,056 dKH.
// Ricavato dalla composizione, non dichiarato dal produttore.
inline float afrEffect(int what) { return what == W_KH ? .056f : what == W_CA ? .4f : 0; }
inline bool raises(uint8_t kind, int what) { return (WHAT[what].kind && kind == WHAT[what].kind) || (kind == K_AFR && afrEffect(what) > 0); }

struct TestRow { uint32_t at = 0; float v = 0; uint8_t what = 0, pad[3] = {}; };
const int TESTN = 80;
struct Tests { uint32_t n = 0; TestRow row[TESTN]; uint8_t every[W_COUNT] = {}; uint8_t pad[3] = {}; };  // every = giorni fra un test e l'altro, 0 = nessun promemoria

inline bool testsOk(const Tests &t) {
  if (t.n > TESTN) return false;
  for (uint32_t i = 0; i < t.n; i++) if (t.row[i].what >= W_COUNT || !(t.row[i].v >= 0 && t.row[i].v <= WHAT[t.row[i].what].max)) return false;
  return true;
}
inline void testAdd(Tests &t, uint8_t what, float v, uint32_t at) {
  if (t.n == TESTN) { memmove(t.row, t.row + 1, sizeof(TestRow) * (TESTN - 1)); t.n--; }
  TestRow r; r.at = at; r.v = v; r.what = what;
  t.row[t.n++] = r;
}
inline bool testRemove(Tests &t, uint8_t what, uint32_t at) {
  for (uint32_t i = 0; i < t.n; i++)
    if (t.row[i].what == what && t.row[i].at == at) { memmove(t.row + i, t.row + i + 1, sizeof(TestRow) * (t.n - i - 1)); t.n--; return true; }
  return false;
}
// Ultimi due test di un tipo. Restituisce quanti ne ha trovati.
inline int testLast(const Tests &t, uint8_t what, TestRow &a, TestRow &b) {
  int k = 0;
  for (int i = (int)t.n - 1; i >= 0 && k < 2; i--) if (t.row[i].what == what) { if (!k++) b = t.row[i]; else a = t.row[i]; }
  return k;
}

// ml usciti da una pompa fra due istanti; -1 se lo storico non copre tutto il periodo.
inline float mlBetween(const HistRow *ring, int cap, uint32_t seq, int pump, uint32_t from, uint32_t to) {
  const uint32_t first = seq > (uint32_t)cap ? seq - cap : 0;
  if (!seq || ring[first % cap].at > from) return -1;
  uint32_t cl = 0;
  for (uint32_t i = first; i < seq; i++) { const HistRow &r = ring[i % cap]; if (r.pump == pump && r.at > from && r.at <= to) cl += r.cl; }
  return cl / 100.0f;
}
// Consumo al giorno: quanto è sceso più quanto ha aggiunto il dosatore. effect = aumento dato da 1 ml in 100 litri.
// NAN se i test distano meno di 1 giorno o più di 30.
inline float usePerDay(const TestRow &a, const TestRow &b, float ml, float litres, float effect) {
  const float days = (b.at - a.at) / 86400.0f;
  if (b.at <= a.at || days < 1 || days > 30 || ml < 0 || !(litres > 0) || !(effect > 0)) return NAN;
  return (a.v - b.v + ml * effect * 100 / litres) / days;
}
// Dose che pareggia il consumo, a piccoli passi: al massimo un quarto in più o in meno dell'attuale. Per All-For-Reef in più vale il
// passo del produttore, e mai oltre il suo massimo.
inline float dailyFor(float use, float nowMl, float litres, float effect, bool afr = false) {
  if (isnan(use)) return NAN;
  float ml = use > 0 ? use * litres / (100 * effect) : 0;
  if (nowMl > 0) ml = fmaxf(nowMl * .75f, fminf(afr ? nowMl + AFR_STEP * litres / 100 : nowMl * 1.25f, ml));
  if (afr) ml = fminf(ml, AFR_MAX * litres / 100);
  return ml;
}
