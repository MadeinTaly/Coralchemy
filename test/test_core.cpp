#include "../doser/core.h"
#include <cassert>
#include <cstdio>
#include <initializer_list>

static const uint32_t D = 740000, N = D * 1440, U = 30000000;  // giorno, minuti locali e minuti UTC di partenza (mezzanotte)
static Cfg pump() { Cfg c; c.capUl = c.dailyUl = 6000; c.flow = 4000; c.doses = 6; c.on = 1; return c; }
static void give(Ledger &l, uint32_t m, uint32_t ul) { ledgerAdd(l, m, ul); l.outUl += ul; }

static void days() {
  uint32_t prev = 0;
  for (time_t t = 1700000000 / 86400 * 86400; t < 1900000000; t += 86400) {
    struct tm g; gmtime_r(&t, &g);
    const uint32_t d = dayNumber(g);
    assert(!prev || d == prev + 1);
    prev = d;
  }
}
static void cap() {
  const Cfg c = pump();
  Ledger l; l.day = D; give(l, U, 5000);
  assert(!doseError(c, l, U, 1000) && doseError(c, l, U, 1001) && doseError(c, l, U, 0xFFFFFFFF));
  Cfg low = c; low.capUl = 3000;
  assert(!remaining(low, l, U) && doseError(low, l, U, 100));
  // stesso giorno e orologio indietro: non si azzera
  assert(!rollDay(l, c, N + 1439, U + 1439) && counted(l, U) == 5000);
  assert(rollDay(l, c, N - 1, U - 1) && counted(l, U) == 5000 && l.day == D - 1);
  // contatore perso = esaurito, e non parte nessuna dose arretrata
  Ledger lost; uint32_t miss;
  assert(rollDay(lost, c, N + 700, U + 700) && doseError(c, lost, U + 700, 100) && !takeSlot(c, lost, N + 700, miss) && !lost.outUl);
  // mezzanotte: il massimo dato alle 22:59 blocca per 23 ore esatte
  for (uint32_t at : {1379u, 1380u, 1439u}) {
    Ledger w; w.day = D; give(w, U + at, 6000);
    rollDay(w, c, N + 1441, U + 1441);
    assert(!w.usedUl && !w.outUl);
    assert(doseError(c, w, U + at + 1379, 100) && !doseError(c, w, U + at + 1380, 6000));
  }
  // ore scritte nel futuro scadono lo stesso
  Ledger f; f.day = D; give(f, U + 9000000, 6000);
  rollDay(f, c, N + 1441, U + 1441); assert(doseError(c, f, U + 1441, 100));
  rollDay(f, c, N + 2900, U + 2900); assert(!doseError(c, f, U + 2900, 6000));
  // salto dell'orologio di un giorno: il chiamante esaurisce, niente seconda dose
  Ledger j; j.day = D; give(j, U + 600, 6000);
  rollDay(j, c, N + 2100, U + 2100); exhaust(j, c, U + 2100);
  assert(doseError(c, j, U + 2100, 100) && !j.outUl);
  // salto in avanti di 10 ore: la dose di 12 ore fa non deve scadere dopo un'ora
  Ledger k; k.day = D; give(k, U, 5000);
  const uint32_t j10 = U + 720 + 600;
  rollDay(k, c, N + 1320, j10); exhaust(k, c, j10);
  rollDay(k, c, N + 1320 + 1379, j10 + 1379); assert(doseError(c, k, j10 + 1379, 100));
  rollDay(k, c, N + 1320 + 1380, j10 + 1380); assert(!doseError(c, k, j10 + 1380, 6000));
  // corrente tolta e, alla riaccensione, un'ora avanti di due giorni: la dose conta ancora, per 23 ore da acceso
  Ledger o; o.day = D; give(o, U, 5000); give(o, U + 90, 900);
  const uint32_t back = U + 100 + 2880;
  Ledger near = o; assert(!offShift(near, U + 100, U + 130) && !memcmp(&near, &o, sizeof o) && !offShift(near, 0, back));
  assert(offShift(o, U + 100, back)); rollDay(o, c, N + 100 + 2880, back);
  assert(counted(o, back) == 5900 && doseError(c, o, back, 200) && !doseError(c, o, back, 100));
  assert(windowUsed(o, back + 1279) == 5900 && windowUsed(o, back + 1280) == 900 && !windowUsed(o, back + 1370));
  Ledger gone; gone.day = D; give(gone, U, 6000); assert(!offShift(gone, U + 1380, U + 9000) && !windowUsed(gone, U + 9000));  // già scaduta da acceso
  // azzeramento: riapre il massimo ma non cancella quanto è uscito
  Ledger r; r.day = D; give(r, U, 4000); r.usedUl = 0; for (uint32_t &x : r.ul) x = 0;
  assert(remaining(c, r, U) == 6000 && r.outUl == 4000);
}
static void slots() {
  const Cfg c = pump();  // 10, 14, 18, 22, 2, 6
  uint32_t miss;
  assert(lastDue(c, N + 600) == N + 600 && lastDue(c, N + 599) == N + 360 && lastDue(c, N + 5) == N - 120);
  assert(nextDue(c, N + 600) == N + 840 && nextDue(c, N + 1321) == N + 1440 + 120);
  Ledger s; s.day = D; s.lastSlot = N + 600;
  assert(!takeSlot(c, s, N + 700, miss) && !miss);
  assert(takeSlot(c, s, N + 841, miss) == N + 840 && !miss);
  assert(takeSlot(c, s, N + 900, miss) == N + 840);                    // 60 minuti: ancora buona
  s.lastSlot = N + 600;
  assert(!takeSlot(c, s, N + 901, miss) && miss == 1 && s.lastSlot == N + 840);
  s.lastSlot = N + 600;
  assert(!takeSlot(c, s, N + 1440 + 200, miss) && miss == 4);          // blackout: 14, 18, 22 e 2
  s.lastSlot = N + 600;
  assert(takeSlot(c, s, N + 1090, miss) == N + 1080 && miss == 1);     // salta le 14, fa le 18
  s.lastSlot = N + 500000;
  assert(!takeSlot(c, s, N + 1080, miss) && takeSlot(c, s, N + 1321, miss) == N + 1320);
  s.lastSlot = N + 180;
  assert(!takeSlot(c, s, N + 121, miss) && s.lastSlot == N + 180);     // ora solare: niente doppia dose
  // fascia 10-18 e fascia che attraversa mezzanotte
  Cfg b = c; b.doses = 4; b.endMin = 1080;
  assert(slotMin(b, 0) == 600 && slotMin(b, 3) == 960 && lastDue(b, N + 1200) == N + 960 && nextDue(b, N + 1000) == N + 1440 + 600);
  b.startMin = 1320; b.endMin = 120; b.doses = 2;
  assert(slotMin(b, 1) == 0 && lastDue(b, N + 30) == N);
}
// Un anno al minuto, con riavvii continui e ora legale: mai oltre il massimo in 23 ore, nessun giorno normale incompleto.
static void year() {
  const Cfg c = pump();
  Ledger y; y.day = D; y.lastSlot = N;
  uint32_t given = 0, day = D, offset = 0, miss, at[2200], n = 0;
  for (uint32_t m = 1; m < 365 * 1440; m++) {
    offset = m / 1440 >= 90 && m / 1440 < 300 ? 60 : 0;
    const uint32_t now = N + m + offset, u = U + m;
    Ledger copy; memcpy(&copy, &y, sizeof y); y = copy;
    rollDay(y, c, now, u);
    if (now / 1440 != day) {
      const uint32_t i = day - D;
      if (i > 0 && (i < 89 || (i > 91 && i < 299) || i > 301)) assert(given == 6000);
      day = now / 1440; given = 0;
    }
    if (const uint32_t k = takeSlot(c, y, now, miss)) {
      y.lastSlot = k;
      if (!doseError(c, y, u, 1000)) { give(y, u, 1000); given += 1000; at[n++] = u; }
    }
    assert(given <= c.capUl);
  }
  for (uint32_t i = 6; i < n; i++) assert(at[i] - at[i - 6] >= WINDOW_MIN);
}
static void config() {
  const Cfg c = pump();
  Cfg b;
  assert(!cfgError(Cfg{}) && !cfgError(c));
  b = c; b.dailyUl = 6001; assert(cfgError(b));
  b = c; b.flow = 0; assert(cfgError(b)); b.flow = 499; assert(cfgError(b)); b.flow = 20001; assert(cfgError(b));
  b = c; b.flow = 20000; b.doses = 24; b.dailyUl = 2400; assert(cfgError(b)); b.doses = 6; assert(!cfgError(b));  // 0,1 ml in 300 ms: troppo breve
  Ledger dl; assert(doseError(b, dl, U, 200) && !doseError(b, dl, U, 240));
  assert(!flowOdd(4000, 0) && !flowOdd(4000, 4000) && !flowOdd(2000, 4000) && flowOdd(1999, 4000) && !flowOdd(6000, 4000) && flowOdd(6001, 4000) && flowOdd(4000, 12000));
  b = c; b.doses = 0; assert(cfgError(b));
  b = c; b.fault = F_STALL; assert(cfgError(b));
  b = c; b.kind = K_COUNT; assert(cfgError(b));
  b = c; b.endMin = 610; assert(cfgError(b));
  b = c; b.doses = 12; b.endMin = 660; b.capUl = b.dailyUl = 200000; b.flow = 1000; assert(cfgError(b));
  b = c; b.capUl++; assert(needsConfirm(c, b));
  b = c; b.doses--; assert(needsConfirm(c, b));
  b = c; b.dailyUl--; assert(needsConfirm(c, b));
  b = c; b.startMin++; assert(needsConfirm(c, b));
  b = c; b.on = 0; b.startMin++; assert(!needsConfirm(c, b) && needsConfirm(b, c));

  const uint32_t t = 1800000000;
  Cfg a = c; a.kind = K_CARBON; a.dailyUl = 2000;
  b = a; b.dailyUl = 2500; assert(!tooFast(a, b, t, 0) && b.refUl == 2000);
  Cfg d = b; d.dailyUl = 3000; assert(tooFast(b, d, t + 86400, 0) && d.refUl == 2000);     // a piccoli passi vale lo stesso
  d = b; d.dailyUl = 3000; assert(!tooFast(b, d, t + 8 * 86400, 0) && d.refUl == 2500);
  // salire al settimo giorno dopo un aumento al sesto, o partire da zero e raddoppiare
  Cfg e = b; e.refAt = t; e.dailyUl = 2500; Cfg g = e; g.dailyUl = 3125; assert(tooFast(e, g, t + 86400, 0));
  Cfg z = c; z.kind = K_CARBON; z.dailyUl = 0; Cfg y = z; y.dailyUl = 1000; assert(!tooFast(z, y, t, 0));
  Cfg x = y; x.dailyUl = 1900; assert(tooFast(y, x, t + 86400, 0));
  d = b; d.dailyUl = 500; assert(!tooFast(b, d, t + 86400, 0));
  a.kind = K_NP; b = a; b.dailyUl = 6000; assert(!tooFast(a, b, t, 0));

  // All-For-Reef, 300 litri: il passo settimanale è 7,5 ml
  Cfg r1 = c; r1.kind = K_AFR; r1.capUl = 75000; r1.dailyUl = 15000; Cfg r2 = r1; r2.dailyUl = 22500; assert(!tooFast(r1, r2, t, 300));
  assert(!afrError(r1, 300) && afrError(r1, 0) && afrError(r1, 299) && !afrError(c, 0)); Cfg r0 = r1; r0.capUl = 50000; assert(!afrError(r0, 200)); r0.capUl = 50010; assert(afrError(r0, 200));
  Cfg r3 = r2; r3.dailyUl = 23000; assert(tooFast(r2, r3, t + 86400, 300));

  for (int i = 0; i < K_COUNT; i++) for (int j = 0; j < K_COUNT; j++) assert(pairGap(i, j) == pairGap(j, i));
  assert(pairGap(K_KH, K_CA) == 60 && pairGap(K_NP, K_CARBON) == 0 && pairGap(K_NP, K_CA) == 60 && pairGap(K_CARBON, K_CARBON_NP) == 1440 && !pairGap(K_CA, K_CA));
  a = c; a.doses = 1; b = a; b.startMin = b.endMin = 1430; a.startMin = a.endMin = 10;
  assert(slotGap(a, b) == 20 && slotGap(b, a) == 20);
}
static void cal() {
  uint32_t first = 0, flow = 0;
  assert(calibrate(0, first, 4000, flow) == CAL_AGAIN && first == 4000 && !flow);
  assert(calibrate(0, first, 5000, flow) == CAL_DIFFERENT && first == 5000 && !flow);
  assert(calibrate(0, first, 4800, flow) == CAL_OK && flow == 4900);
  first = 0; assert(calibrate(4000, first, 4300, flow) == CAL_OK && flow == 4300);
  first = 0; assert(calibrate(4000, first, 4500, flow) == CAL_AGAIN);
  first = 0; assert(calibrate(4000, first, 1200, flow) == CAL_AGAIN);
  first = 0; assert(calibrate(5000, first, 6250, flow) == CAL_AGAIN);
}
static void runs() {
  assert(doseMs(4000, 4000) == 60000 && doseMs(200000, 1000) == 12000000);
  assert(runOut(15000, 4000, 4000) == 1000 && runOut(999999, 4000, 4000) == 4000 && runOut(1, 4000, 4000) == 1);
  Ledger r; r.day = D; give(r, U, 4000);
  refund(r, D, U, 3000); assert(r.usedUl == 1000 && r.outUl == 1000 && windowUsed(r, U) == 1000);
  refund(r, D - 1, U - 1440, 1000); assert(r.usedUl == 1000 && windowUsed(r, U) == 1000);
  refund(r, D, U, 9999); assert(!r.usedUl && !windowUsed(r, U));
  assert(currentFault(0, 100, 0) == F_NONE && currentFault(0, 600, 0) == F_OPEN && currentFault(400, 600, 0) == F_NONE && currentFault(1200, 600, 0) == F_STALL);
  assert(currentFault(525, 600, 0) == F_NONE && currentFault(525, 600, 150) == F_STALL && currentFault(290, 600, 150) == F_NONE);
  assert(stallLimit(60) == 160 && stallLimit(400) == 800 && stallLimit(700) == 900 && stallLimit(NAN) == 900);
}
static void next() {
  const Cfg c = pump();  // 6 dosi da 1 ml, blocco 6 ml
  Ledger l; l.day = D; give(l, U + 600, 5000);
  assert(nextFits(c, l, N + 700, U + 700));
  give(l, U + 650, 1000); assert(!nextFits(c, l, N + 700, U + 700));   // blocco pieno: alle 14 non esce
  Cfg one = c; one.doses = 1; one.dailyUl = one.capUl;                  // tutto in una volta: domani alla stessa ora passa
  Ledger d; d.day = D; give(d, U + 602, 6000); d.lastSlot = N + 600;
  assert(!remaining(one, d, U + 700) && nextFits(one, d, N + 700, U + 700));
  Ledger x; x.day = D; exhaust(x, c, U + 700); assert(!nextFits(c, x, N + 700, U + 700));  // dopo un salto dell'orologio
}
static void danger() {
  Cfg a = pump(), b = a; a.dailyUl = b.dailyUl = 1000;
  assert(!risks(a, b, 1800000000, 200).any());
  b.dailyUl = 2000; assert(risks(a, b, 1800000000, 200).twice && !risks(a, b, 1800000000, 200).fast);
  b.labelUl = 2000; b.capUl = 4000; assert(!risks(a, b, 0, 200).over); b.capUl = 4001; assert(risks(a, b, 0, 200).over && !risks(a, b, 0, 0).over);
  a = b = Cfg{}; b.kind = K_AFR; b.dailyUl = 10000; assert(!risks(a, b, 0, 200).high); b.dailyUl = 10001; assert(risks(a, b, 0, 200).high);
  a = b = pump(); a.kind = b.kind = K_CARBON; b.dailyUl = 9000; assert(risks(a, b, 1800000000, 200).fast && !risks(a, b, 0, 200).fast);
}
static void history() {
  const uint32_t T = 1800000000;
  HistRow ring[8] = {{T + 500, 10, 0, 0}, {T + 600, 20, 1, 0}}, old[5];
  uint32_t seq = 2;
  for (uint32_t i = 0; i < 5; i++) old[i] = {T + i * 100, (uint16_t)i, 0, 0};
  old[1].pump = 99; old[3].at = T;  // una riga corrotta e una fuori ordine: si perdono solo quelle
  assert(histMerge(ring, 8, seq, old, 5) == 3 && seq == 5 && ring[0].cl == 0 && ring[1].cl == 2 && ring[2].cl == 4 && ring[4].cl == 20);
  const time_t t = T; struct tm g; localtime_r(&t, &g);
  const uint32_t today = dayNumber(g);
  HistRow h[4] = {{T - 40 * 86400, 7, 0, 0}, {T - 86400, 100, 0, 0}, {T, 50, 0, 1}, {T, 9, 1, 0}};
  uint32_t d[HIST_DAYS][2];
  histDays(h, 4, 4, 0, today, d);
  assert(!d[0][0] && d[0][1] == 50 && d[1][0] == 100 && !d[29][0]);
  histDays(h, 4, 4, 0, today - 1, d);
  assert(d[0][0] == 100 && !d[0][1]);
}

int main() {
  days(); cap(); slots(); year(); config(); cal(); runs(); next(); danger(); history();
  puts("core: ok");
}
