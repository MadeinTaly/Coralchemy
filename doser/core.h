// Regole di dosaggio senza hardware: si provano sul computer con test/run.sh.
#pragma once
#include <math.h>
#include <stdint.h>
#include <string.h>
#include <time.h>
#include <ring.h>

const int MAXP = 8;                        // pompe che la scheda può reggere
const uint32_t RUN_MAX_MS = 30 * 60000UL;  // nessuna corsa più lunga
const uint32_t SLOT_LATE_MIN = 60;         // una dose più in ritardo si salta: mai recuperi accumulati
const uint32_t WINDOW_MIN = 23 * 60;       // non 24 ore: la dose di oggi alla stessa ora di ieri deve passare, anche con l'ora legale
const uint32_t UL_MIN = 100, UL_MAX = 200000, DOSE_MIN_MS = 700;  // sotto, il controllo della corrente non fa in tempo a vedere la pompa
const uint32_t FLOW_MIN = 500, FLOW_MAX = 20000;                   // ul al minuto

enum Kind : uint8_t { K_OTHER, K_NO3, K_PO4, K_NP, K_CARBON, K_CARBON_NP, K_AMINO, K_CA, K_KH, K_MG, K_KALK, K_TRACE, K_AFR, K_COUNT };  // AFR = All-For-Reef: calcio, KH, magnesio e tracce in un flacone
const float AFR_MAX = 25, AFR_STEP = 2.5f, AFR_START = 5;  // ml ogni 100 litri al giorno, dal produttore: massimo, aumento a settimana, partenza
enum Fault : uint8_t { F_NONE, F_OPEN, F_STALL, F_LEAK, F_COUNT };
inline bool isCarbon(uint8_t k) { return k == K_CARBON || k == K_CARBON_NP; }

// Volumi in microlitri. flow = ul al minuto, 0 = pompa non tarata. label = massimo in etichetta ogni 100 litri.
// ref: dose giornaliera in uso 7 giorni fa, per carbonio e All-For-Reef; refAt: quando dailyUl ha preso il valore attuale. Servono agli aumenti rapidi.
struct Cfg {
  uint32_t capUl = 0, dailyUl = 0, flow = 0, labelUl = 0, refUl = 0, refAt = 0;
  uint16_t startMin = 600, endMin = 600, doses = 1, rev = 1;
  uint8_t on = 0, fault = 0, kind = 0;
};

// Contatori. day 0 = mai scritto o perso. used = conteggio del blocco per oggi (azzerabile), out = usciti davvero oggi.
// at/ul: quantità per ora, con il minuto dell'ultima dose. open: dose scritta prima di partire e non ancora chiusa.
struct Ledger {
  uint32_t day = 0, usedUl = 0, outUl = 0, lastSlot = 0, lastAt = 0, openUl = 0, openAt = 0;
  uint32_t at[24] = {}, ul[24] = {};
};

// Tanica stimata e data dell'ultima taratura.
struct Care { uint32_t sizeUl = 0, leftUl = 0, calAt = 0; };

// ---------- tempo ----------
inline uint32_t dayNumber(const struct tm &t) {  // data locale, non UTC
  const uint32_t y = t.tm_year + 1899;
  return y * 365 + y / 4 - y / 100 + y / 400 + t.tm_yday + 1;
}
inline uint32_t minuteNumber(const struct tm &t) { return dayNumber(t) * 1440 + t.tm_hour * 60 + t.tm_min; }
inline uint32_t doseMs(uint32_t ul, uint32_t flow) { return flow ? (uint32_t)((uint64_t)ul * 60000 / flow) : 0; }

// ---------- massimo ----------
// m = minuti dall'epoch, UTC: non risente dell'ora legale. Di ogni ora si ricorda solo l'ultima dose: può bloccare fino a
// un'ora in più, mai in meno.
inline void ledgerAdd(Ledger &l, uint32_t m, uint32_t ul) {
  const int i = m / 60 % 24;
  if (l.at[i] + WINDOW_MIN <= m) l.ul[i] = 0;
  l.at[i] = m;
  l.ul[i] += ul;
  l.usedUl += ul;
}
inline uint32_t windowUsed(const Ledger &l, uint32_t m) {
  uint32_t s = 0;
  for (int i = 0; i < 24; i++) if (l.at[i] + WINDOW_MIN > m) s += l.ul[i];
  return s;
}
// Il massimo vale sia per il giorno sia per le ultime 23 ore: niente doppia dose a cavallo di mezzanotte.
inline uint32_t counted(const Ledger &l, uint32_t m) { const uint32_t w = windowUsed(l, m); return w > l.usedUl ? w : l.usedUl; }
inline uint32_t remaining(const Cfg &c, const Ledger &l, uint32_t m) { const uint32_t u = counted(l, m); return u >= c.capUl ? 0 : c.capUl - u; }
// Contatore perso o orologio non credibile: il massimo vale come raggiunto adesso, per 23 ore intere.
// Le ore già scritte si buttano: con l'orologio spostato in avanti scadrebbero prima del dovuto.
inline void exhaust(Ledger &l, const Cfg &c, uint32_t m) {
  const uint32_t u = counted(l, m), full = u > c.capUl ? u : c.capUl;
  for (int i = 0; i < 24; i++) l.at[i] = l.ul[i] = 0;
  l.usedUl = 0;
  ledgerAdd(l, m, full);
}

// Riaccensione: il tempo passato a dispositivo spento lo dice solo internet, che può sbagliare. Oltre la tolleranza non fa scadere nulla:
// le ore già scritte si spostano in avanti di tutto il buco. seen = ultimo minuto salvato da acceso. Vero se resta qualcosa che conta.
const uint32_t OFF_TRUST_MIN = 30;
inline bool offShift(Ledger &l, uint32_t seen, uint32_t m) {
  if (!seen || m <= seen + OFF_TRUST_MIN) return false;
  const Ledger old = l;
  for (int i = 0; i < 24; i++) l.at[i] = l.ul[i] = 0;
  for (int i = 0; i < 24; i++) {
    if (!old.ul[i] || old.at[i] + WINDOW_MIN <= seen) continue;
    uint32_t t = old.at[i] + (m - seen);
    if (t > m) t = m;
    const int k = t / 60 % 24;
    if (t > l.at[k]) l.at[k] = t;
    l.ul[k] += old.ul[i];
  }
  return windowUsed(l, m) > 0;
}

// Passa al giorno corrente. Restituisce true se il contatore è cambiato e va salvato.
inline bool rollDay(Ledger &l, const Cfg &c, uint32_t nowMin, uint32_t m) {
  for (uint32_t &x : l.at) if (x > m + 60) x = m;  // scritte con l'orologio avanti: scadono da adesso
  const uint32_t today = nowMin / 1440;
  if (l.day == today) return false;
  if (l.day == 0) { exhaust(l, c, m); l.lastSlot = nowMin; }
  else if (today > l.day) l.usedUl = l.outUl = 0;
  // Orologio tornato indietro: il giorno si corregge, il dosato resta.
  l.day = today;
  return true;
}
inline void refund(Ledger &l, uint32_t day, uint32_t m, uint32_t back) {
  if (l.day == day) { l.usedUl -= back < l.usedUl ? back : l.usedUl; l.outUl -= back < l.outUl ? back : l.outUl; }
  const int i = m / 60 % 24;
  if (l.at[i] / 60 == m / 60) l.ul[i] -= back < l.ul[i] ? back : l.ul[i];
}
// Quanto è uscito al massimo in una corsa interrotta, arrotondato in su.
inline uint32_t runOut(uint32_t ranMs, uint32_t flow, uint32_t ul) {
  const uint64_t o = ((uint64_t)ranMs * flow + 59999) / 60000;
  return o < ul ? (uint32_t)o : ul;
}

// ---------- programma ----------
// Dosi uniformi da start fino a end; end == start = tutte le 24 ore.
inline uint32_t spanMin(const Cfg &c) { return c.startMin == c.endMin ? 1440 : (c.endMin + 1440u - c.startMin) % 1440; }
inline uint32_t slotMin(const Cfg &c, uint32_t k) { return (c.startMin + k * spanMin(c) / c.doses) % 1440; }
inline uint32_t perDose(const Cfg &c) { return c.dailyUl / c.doses; }

// Ultima dose programmata già scaduta e prossima, in minuti assoluti.
inline uint32_t lastDue(const Cfg &c, uint32_t now) {
  uint32_t best = 1440;
  for (uint32_t k = 0; k < c.doses; k++) { const uint32_t ago = (now % 1440 + 1440 - slotMin(c, k)) % 1440; if (ago < best) best = ago; }
  return now - best;
}
inline uint32_t nextDue(const Cfg &c, uint32_t now) {
  uint32_t best = 1440;
  for (uint32_t k = 0; k < c.doses; k++) { const uint32_t in = (slotMin(c, k) + 1439 - now % 1440) % 1440 + 1; if (in < best) best = in; }
  return now + best;
}
// Slot da eseguire ora, 0 = nessuno. missed = dosi saltate dall'ultima volta, segnate come passate.
inline uint32_t takeSlot(const Cfg &c, Ledger &l, uint32_t now, uint32_t &missed) {
  missed = 0;
  if (l.lastSlot > now + 120) l.lastSlot = now;  // oltre l'ora legale: orologio che era sbagliato in avanti
  const uint32_t s = lastDue(c, now);
  if (s <= l.lastSlot) return 0;
  const bool late = now - s > SLOT_LATE_MIN;
  for (uint32_t t = nextDue(c, l.lastSlot); t < s + late && missed < 999; t = nextDue(c, t)) missed++;
  l.lastSlot = late ? s : s - 1;
  return late ? 0 : s;
}

// Vero se la prossima dose programmata starà nel blocco. Si guarda a quell'ora: nel frattempo le dosi vecchie scadono e può cambiare giorno.
inline bool nextFits(const Cfg &c, const Ledger &l, uint32_t nowMin, uint32_t m) {
  const uint32_t in = nextDue(c, nowMin) - nowMin;
  Ledger f = l;
  rollDay(f, c, nowMin + in, m + in);
  return perDose(c) <= remaining(c, f, m + in);
}

// ---------- controlli ----------
inline const char *cfgError(const Cfg &c) {
  if (c.capUl > UL_MAX || c.labelUl > UL_MAX) return "volume troppo alto";
  if (c.flow && (c.flow < FLOW_MIN || c.flow > FLOW_MAX)) return "portata fuori da 0,5-20 ml/min";
  if (c.doses < 1 || c.doses > 24) return "dosi al giorno: da 1 a 24";
  if (c.startMin >= 1440 || c.endMin >= 1440) return "orario non valido";
  if (c.fault >= F_COUNT || c.kind >= K_COUNT) return "valore sconosciuto";
  if (c.dailyUl > c.capUl) return "il totale di un giorno supera il blocco di sicurezza";
  if (!c.on) return nullptr;
  if (!c.flow) return "pompa non tarata";
  if (c.fault) return "guasto da confermare";
  if (perDose(c) < UL_MIN) return "ogni dose deve essere almeno 0,1 ml";
  if (doseMs(perDose(c), c.flow) < DOSE_MIN_MS) return "dose troppo breve per questa pompa: usa meno dosi al giorno";
  if (doseMs(perDose(c), c.flow) > RUN_MAX_MS) return "dose singola oltre 30 minuti: aumenta le dosi al giorno";
  if (spanMin(c) < c.doses * 5u || doseMs(perDose(c), c.flow) / 60000 >= spanMin(c) / c.doses) return "fascia oraria troppo corta per tante dosi";
  return nullptr;
}
inline const char *doseError(const Cfg &c, const Ledger &l, uint32_t m, uint32_t ul) {
  if (!c.flow) return "pompa non tarata";
  if (c.fault) return "guasto da confermare";
  if (ul < UL_MIN) return "dose minima 0,1 ml";
  if (ul > remaining(c, l, m)) return "blocco di sicurezza: contano oggi e le ultime 23 ore";
  if (doseMs(ul, c.flow) < DOSE_MIN_MS) return "dose troppo breve per questa pompa";
  if (doseMs(ul, c.flow) > RUN_MAX_MS) return "dose oltre 30 minuti";
  return nullptr;
}
// Modifiche che cambiano quanto o quando finisce in vasca: chiedono conferma.
inline bool needsConfirm(const Cfg &a, const Cfg &b) {
  return b.capUl != a.capUl || b.dailyUl != a.dailyUl || b.doses != a.doses || (b.on && (!a.on || b.startMin != a.startMin || b.endMin != a.endMin));
}
// Aumento troppo rapido rispetto a 7 giorni prima: oltre il 25% per il carbonio, oltre il passo settimanale del produttore per
// All-For-Reef (senza litri vale il 25%). Aggiorna il riferimento di b.
inline bool tooFast(const Cfg &a, Cfg &b, uint32_t now, float litres) {
  if ((!isCarbon(b.kind) && b.kind != K_AFR) || b.dailyUl == a.dailyUl) return false;
  // Il riferimento avanza solo se la dose attuale dura da 7 giorni; la prima dose non nulla fa da partenza.
  if (!b.refUl || (a.dailyUl && now - b.refAt >= 7 * 86400u)) b.refUl = a.dailyUl ? a.dailyUl : b.dailyUl;
  b.refAt = now;
  const uint32_t step = b.kind == K_AFR && litres > 0 ? (uint32_t)(AFR_STEP * litres * 10) : b.refUl / 4;
  return b.dailyUl > b.refUl + step && b.dailyUl > b.refUl + UL_MIN;
}

// All-For-Reef oltre il massimo del produttore per questa vasca, o acceso senza conoscerne i litri: non si salva.
inline const char *afrError(const Cfg &c, float litres) {
  if (c.kind != K_AFR) return nullptr;
  if (!(litres > 0)) return c.on ? "All-For-Reef: prima inserisci i litri netti della vasca" : nullptr;
  return c.capUl > AFR_MAX * litres * 10 + 1 ? "All-For-Reef: il blocco supera il massimo del produttore, 25 ml al giorno ogni 100 litri" : nullptr;
}

inline float labelCap(const Cfg &c, float litres) { return litres / 100 * c.labelUl; }  // massimo in etichetta per questa vasca, 0 = ignoto
// Perché una modifica va confermata con attenzione. now = 0: ora ignota. Come tooFast, aggiorna il riferimento di b.
struct Risk {
  bool high, fast, over, twice;  // oltre la partenza di All-For-Reef, aumento rapido, oltre l'etichetta, almeno il doppio
  bool any() const { return high || fast || over || twice; }
};
inline Risk risks(const Cfg &a, Cfg &b, uint32_t now, float litres) {
  Risk r;
  r.high = b.kind == K_AFR && !a.dailyUl && b.dailyUl > AFR_START * litres * 10;
  r.fast = now && tooFast(a, b, now, litres);
  r.over = labelCap(b, litres) > 0 && b.capUl > labelCap(b, litres);
  r.twice = a.dailyUl && b.dailyUl >= a.dailyUl * 2;
  return r;
}

// Minuti consigliati fra due prodotti, 0 = nessun vincolo. Indicazioni prudenti, non limiti: servono solo per avvisare.
inline uint32_t pairGap(uint8_t a, uint8_t b) {
  if (a > b) { const uint8_t t = a; a = b; b = t; }
  const bool ca = a == K_CARBON || a == K_CARBON_NP, cb = b == K_CARBON || b == K_CARBON_NP, phos = a == K_PO4 || a == K_NP || a == K_CARBON_NP;
  if (ca && cb) return 1440;
  if (ca && b == K_AFR) return 30;  // anche il formiato di All-For-Reef lo ossidano i batteri: meglio non sommare i picchi
  if ((a == K_CA || a == K_KH || a == K_KALK) && b == K_AFR) return 60;
  if (ca && b == K_AMINO) return 120;
  if (ca && b == K_KH) return 60;
  if (phos && (b == K_CA || b == K_KALK)) return 60;
  if (b == K_KALK && (a == K_CA || a == K_KH || a == K_MG)) return 60;
  if (a == K_CA && b == K_KH) return 60;
  if (a == K_KH && b == K_MG) return 30;
  return 0;
}
// Distanza minima fra le dosi di due programmi, in minuti.
inline uint32_t slotGap(const Cfg &a, const Cfg &b) {
  uint32_t best = 1440;
  for (uint32_t i = 0; i < a.doses; i++)
    for (uint32_t j = 0; j < b.doses; j++) {
      const uint32_t d = (slotMin(a, i) + 1440 - slotMin(b, j)) % 1440, g = d < 1440 - d ? d : 1440 - d;
      if (g < best) best = g;
    }
  return best;
}

// Taratura, in ul al minuto: la prima, o una diversa oltre il 10%, va ripetuta e le due misure devono stare entro il 10%.
enum Cal { CAL_OK, CAL_AGAIN, CAL_DIFFERENT };
inline Cal calibrate(uint32_t oldFlow, uint32_t &first, uint32_t ul, uint32_t &flow) {
  const auto far = [](uint32_t a, uint32_t b, uint32_t pct) { return (a > b ? a - b : b - a) * 100ull > (uint64_t)a * pct; };
  if (first) {
    if (far(first, ul, 10)) { first = ul; return CAL_DIFFERENT; }
    flow = (first + ul) / 2;
    return CAL_OK;
  }
  if (!oldFlow || far(oldFlow, ul, 10)) { first = ul; return CAL_AGAIN; }
  flow = ul;
  return CAL_OK;
}

// Portata misurata molto lontana da quella del modello: quasi sempre misura letta male o aria nel tubo. 0 = modello ignoto.
inline bool flowOdd(uint32_t flow, uint32_t expected) { return expected && (flow * 2 < expected || flow * 2 > expected * 3); }

// Corrente in mA. Il primo mezzo secondo è lo spunto. normal = media misurata durante la taratura, 0 = ignota.
const float MA_OPEN = 30, MA_STALL = 900;
inline float stallLimit(float normal) {
  if (!(normal >= MA_OPEN)) return MA_STALL;
  const float x = normal * 2 > normal + 100 ? normal * 2 : normal + 100;
  return x < MA_STALL ? x : MA_STALL;
}
inline Fault currentFault(float mA, uint32_t ranMs, float normal) {
  if (ranMs < 500) return F_NONE;
  if (mA < MA_OPEN) return F_OPEN;
  return mA > stallLimit(normal) ? F_STALL : F_NONE;
}

// ---------- storico delle dosi ----------
enum HistKind : uint8_t { H_PLAN, H_MANUAL, H_CUT };  // CUT = interrotta da un riavvio, quantità incerta
struct HistRow { uint32_t at; uint16_t cl; uint8_t pump, kind; };  // cl = centesimi di ml usciti
const int HIST_DAYS = 30;
inline int histMerge(HistRow *ring, int cap, uint32_t &seq, HistRow *old, int n) {
  int k = 0;  // le righe senza senso o fuori ordine si scartano, le altre restano
  for (int i = 0; i < n; i++)
    if (old[i].pump < MAXP && old[i].cl <= UL_MAX / 10 && old[i].at >= 1700000000u && (!k || old[i].at >= old[k - 1].at)) old[k++] = old[i];
  return ringMerge(ring, cap, seq, old, k);
}
// Totali per giorno di una pompa, [0] = oggi, in centesimi di ml: programmate e manuali.
inline void histDays(const HistRow *ring, int cap, uint32_t seq, int pump, uint32_t today, uint32_t (*out)[2]) {
  memset(out, 0, sizeof(uint32_t) * 2 * HIST_DAYS);
  for (uint32_t i = seq > (uint32_t)cap ? seq - cap : 0; i < seq; i++) {
    const HistRow &r = ring[i % cap];
    if (r.pump != pump) continue;
    const time_t t = r.at; struct tm g; localtime_r(&t, &g);
    const uint32_t ago = today - dayNumber(g);  // un giorno futuro diventa enorme e si scarta
    if (ago < (uint32_t)HIST_DAYS) out[ago][r.kind == H_MANUAL] += r.cl;
  }
}
