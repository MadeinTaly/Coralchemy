// Le regole vere del dosatore (doser/core.h) in WebAssembly per il playground: qui solo l'involucro, che segue startRun, endRun e doseTick di doser.ino.
// Si ricompila con playground/build.sh.
#include <time.h>
static int tz, english;
static struct tm *zone(const time_t *t, struct tm *g) { const time_t x = *t + tz * 60; return gmtime_r(&x, g); }
#define localtime_r zone  // nel browser il fuso lo dice la pagina
#include "../doser/core.h"
#include "../doser/tests.h"
#include "../doser/en.h"
#define X(name) __attribute__((export_name(#name))) name

static Cfg cfg[MAXP], next;
static Ledger led[MAXP];
static Tests tests;
static HistRow hist[3000];
static uint32_t histSeq, missed, first[MAXP];
static struct Run { uint32_t ul, day, min; } run[MAXP];

const char *tr(const char *s) { if (s && english) for (const Word &w : EN) if (!strcmp(w.it, s)) return w.en; return s; }
static uint32_t local(uint32_t t) { const time_t x = t; struct tm g; localtime_r(&x, &g); return minuteNumber(g); }

extern "C" {
void X(setup)(int tzMin, int en) { tz = tzMin; english = en; }
const char *X(text)(int fault) { static const char *F[] = {"", "pompa scollegata, non assorbe corrente", "pompa bloccata, controlla tubo e rulli", "PERICOLO: la pompa può girare da sola. Stacca subito i 12 V e togli il tubo dalla vasca"}; return tr(F[fault]); }

// Configurazione: prima si propone, poi si salva. flags: 1 chiede conferma, 2 aumento troppo rapido, 4 oltre l'etichetta, 8 prima dose di All-For-Reef oltre la partenza indicata, 16 almeno il doppio.
const char *X(propose)(int p, uint32_t cap, uint32_t daily, int doses, int start, int end, uint32_t label, int kind, int on, float litres) {
  next = cfg[p]; next.capUl = cap; next.dailyUl = daily; next.doses = doses; next.startMin = start; next.endMin = end; next.labelUl = label; next.kind = kind; next.on = on;
  if (const char *e = cfgError(next)) return tr(e);
  return tr(afrError(next, litres));
}
int X(flags)(int p, uint32_t now, float litres) {
  const Risk r = risks(cfg[p], next, now, litres);
  return (needsConfirm(cfg[p], next) ? 1 : 0) | (r.fast ? 2 : 0) | (r.over ? 4 : 0) | (r.high ? 8 : 0) | (r.twice ? 16 : 0);
}
void X(skipUntil)(int p, uint32_t at) { if (led[p].lastSlot < local(at)) led[p].lastSlot = local(at); }
void X(commit)(int p, uint32_t now) { const Cfg &o = cfg[p]; if (next.on && (!o.on || next.doses != o.doses || next.startMin != o.startMin || next.endMin != o.endMin)) skipUntil(p, now); next.rev++; cfg[p] = next; }
void X(liquid)(int p, int kind, uint32_t label) { const uint32_t flow = cfg[p].flow; const uint16_t rev = cfg[p].rev; cfg[p] = Cfg{}; cfg[p].flow = flow; cfg[p].rev = rev + 1; cfg[p].kind = kind; cfg[p].labelUl = label; }
void X(fault)(int p, int f) { cfg[p].fault = f; if (f) cfg[p].on = 0; }
void X(flow)(int p, uint32_t ul) { cfg[p].flow = ul; if (!ul) cfg[p].on = 0; }
const char *X(flowError)(int p, uint32_t ul) { Cfg c = cfg[p]; c.flow = ul; return tr(cfgError(c)); }
int X(calibrating)(int p, uint32_t measured) { uint32_t f = 0; const Cal r = calibrate(cfg[p].flow, first[p], measured, f); missed = f; return r; }
uint32_t X(calFirst)(int p) { return first[p]; }
void X(calDone)(int p) { first[p] = 0; }
uint32_t X(result)() { return missed; }
int X(odd)(uint32_t f, uint32_t expected) { return flowOdd(f, expected); }

// Tempo: slot da eseguire adesso (0 = nessuno); le dosi saltate restano in result().
uint32_t X(due)(int p, uint32_t now) { const uint32_t n = local(now); rollDay(led[p], cfg[p], n, now / 60); missed = 0; return cfg[p].on ? takeSlot(cfg[p], led[p], n, missed) : 0; }
void X(skip)(int p, uint32_t slot) { led[p].lastSlot = slot; }
uint32_t X(nextIn)(int p, uint32_t now) { return nextDue(cfg[p], local(now)) - local(now); }
int X(fits)(int p, uint32_t now) { return nextFits(cfg[p], led[p], local(now), now / 60); }
uint32_t X(minute)(uint32_t now) { return local(now) % 1440; }
uint32_t X(perDoseUl)(int p) { return perDose(cfg[p]); }
uint32_t X(ms)(int p, uint32_t ul) { return doseMs(ul, cfg[p].flow); }
const char *X(begin)(int p, uint32_t ul, uint32_t now, uint32_t slot) {
  rollDay(led[p], cfg[p], local(now), now / 60);
  if (const char *e = doseError(cfg[p], led[p], now / 60, ul)) return tr(e);
  const uint32_t end = now / 60 + (doseMs(ul, cfg[p].flow) + 59999) / 60000;
  ledgerAdd(led[p], end, ul); led[p].outUl += ul; led[p].openUl = ul; led[p].openAt = led[p].lastAt = now; if (slot) led[p].lastSlot = slot;
  run[p] = {ul, led[p].day, end};
  return nullptr;
}
// ran in ms; back: restituisce quanto non è uscito (un guasto no). Rende i ul contati.
uint32_t X(finish)(int p, uint32_t ran, int whole, int back, uint32_t now, int kind) {
  const uint32_t out = whole ? run[p].ul : runOut(ran, cfg[p].flow, run[p].ul);
  led[p].openUl = 0; if (back && !whole) refund(led[p], run[p].day, run[p].min, run[p].ul - out);
  hist[histSeq++ % 3000] = {now, (uint16_t)((out + 5) / 10), (uint8_t)p, (uint8_t)kind};
  return out;
}
// Riaccensione e salti dell'orologio, come offCheck e clockExhaust.
int X(powerOn)(uint32_t seen, uint32_t now) { int c = 0; for (int p = 0; p < MAXP; p++) c |= offShift(led[p], seen / 60, now / 60); return c; }
void X(jump)(uint32_t now) { for (int p = 0; p < MAXP; p++) { rollDay(led[p], cfg[p], local(now), now / 60); exhaust(led[p], cfg[p], now / 60); led[p].lastSlot = local(now); } }
void X(resetCount)(int p) { led[p].usedUl = 0; for (uint32_t &x : led[p].ul) x = 0; }
void X(born)(int p, uint32_t now) { led[p].day = local(now) / 1440; led[p].lastSlot = local(now); }
double X(get)(int p, int k, uint32_t now) {
  const Cfg &c = cfg[p]; const Ledger &l = led[p]; const uint32_t m = now / 60;
  switch (k) { case 0: return c.capUl; case 1: return c.dailyUl; case 2: return c.doses; case 3: return c.startMin; case 4: return c.endMin; case 5: return c.labelUl; case 6: return c.kind; case 7: return c.on; case 8: return c.fault; case 9: return c.flow; case 10: return c.rev;
    case 11: return l.outUl; case 12: return counted(l, m); case 13: return remaining(c, l, m); case 14: return l.lastAt; }
  return 0;
}
int X(gap)(int a, int b) { return pairGap(cfg[a].kind, cfg[b].kind); }

// Test dell'acqua e consumo.
void X(testPut)(int w, float v, uint32_t at) { testAdd(tests, w, v, at); }
int X(testDrop)(int w, uint32_t at) { return testRemove(tests, w, at); }
void X(testEvery)(int w, int days) { tests.every[w] = days; }
double X(testGet)(int w, int i, int k) { int n = 0; for (uint32_t j = 0; j < tests.n; j++) if (tests.row[j].what == w && n++ == i) return k ? tests.row[j].v : tests.row[j].at; return -1; }
int X(testDays)(int w) { return tests.every[w]; }
int X(raising)(int p, int w) { return raises(cfg[p].kind, w); }
float X(effectAfr)(int w) { return afrEffect(w); }
// 0 consumo al giorno, 1 dose indicata; -1 dosi ignote, NAN intervallo non valido.
float X(usage)(int w, int p, float litres, float eff, int k) {
  TestRow x, y; if (testLast(tests, w, x, y) < 2) return NAN; const float given = mlBetween(hist, 3000, histSeq, p, x.at, y.at); if (given < 0) return -1;
  const float u = usePerDay(x, y, given, litres, eff); return k ? dailyFor(u, cfg[p].dailyUl / 1000.0f, litres, eff, cfg[p].kind == K_AFR) : u;
}
double X(histGet)(uint32_t i, int k) { const HistRow &h = hist[i % 3000]; return k == 0 ? h.at : k == 1 ? h.pump : k == 2 ? h.cl / 100.0 : h.kind; }
uint32_t X(histLen)() { return histSeq; }
void X(histAdd)(uint32_t at, int p, uint32_t cl, int kind) { hist[histSeq++ % 3000] = {at, (uint16_t)cl, (uint8_t)p, (uint8_t)kind}; }
double X(histDay)(int p, int ago, int manual, uint32_t now) { static uint32_t t[HIST_DAYS][2]; histDays(hist, 3000, histSeq, p, local(now) / 1440, t); return t[ago][manual] / 100.0; }
}
