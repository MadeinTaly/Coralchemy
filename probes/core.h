// Regole delle sonde senza hardware: si provano sul computer con test/test_probes.cpp.
#pragma once
#include <math.h>
#include <stdint.h>
#include <string.h>

// Taratura: tensioni del Gravity V2 a pH 7 e a pH 4, correzione dell'NTC in gradi.
// Partenza: valori nominali del modulo. Ogni elettrodo va comunque tarato.
struct Cal { float v7 = 1.5f, v4 = 2.03244f, tOff = 0; };

// NTC 10k B3435 verso GND, Rfix 10k verso 3V3. Vcc reale = 2 x A3 (partitore 10k/10k).
const int TEMP_CH = 0, PH_CH = 1, REF_CH = 3;
inline float ntcTemp(float v, float vcc, float tOff) {
  if (!(v > 0 && v < vcc)) return NAN;  // aperta, in corto o ADC muto
  const float invT = 1 / 298.15f + logf(v / (vcc - v)) / 3435.0f;
  return 1 / invT - 273.15f + tOff;
}
// Senza compensazione di temperatura, di proposito. Quella corretta moltiplica la pendenza per T/Ttaratura attorno a pH 7:
// fra pH 7,8 e 8,4, con 5 gradi di differenza, sposta al massimo 0,03 pH, meno dell'accuratezza della sonda (0,1).
// Servirebbe la temperatura delle buste, che l'NTC in vasca non misura: sbagliandola si peggiora. La libreria DFRobot V2 non la usa.
inline float phValue(float v, const Cal &c) { return 7 + (v - c.v7) * 3 / (c.v7 - c.v4); }

// ---------- misure ----------
// Per aggiungerne una: una riga qui e la sua formula. v = tensioni A0..A3.
struct Probe {
  const char *key, *name, *unit, *onKey;  // onKey: interruttore in memoria, massimo 15 caratteri
  uint8_t ch, decimals;
  float lo, hi;                           // fuori da qui = sonda staccata o in corto
  float (*value)(const float *v, const Cal &c);
};
const Probe PROBES[] = {
  {"ph", "pH", "", "pon", PH_CH, 2, 0, 14, [](const float *v, const Cal &c) { return phValue(v[PH_CH], c); }},
  {"temp", "Temperatura", "°C", "ton", TEMP_CH, 1, -10, 80, [](const float *v, const Cal &c) { return ntcTemp(v[TEMP_CH], 2 * v[REF_CH], c.tOff); }},
  // {"livello", "Livello", "cm", "livon", 2, 1, 0, 100, [](const float *v, const Cal &) { return v[2] * 10; }},
};
const int NPROBES = sizeof PROBES / sizeof *PROBES;
static_assert(NPROBES <= 4, "al massimo 4 misure: storico e copia MQTT hanno 4 colonne");
inline float probeValue(int i, const float *v, const Cal &c) {
  const float x = PROBES[i].value(v, c);
  return x >= PROBES[i].lo && x <= PROBES[i].hi ? x : NAN;
}

// ---------- taratura del pH a due punti ----------
const float SLOPE_NOMINAL = 0.17748f;  // V per pH del Gravity V2 a 25 °C: (2,03244 - 1,5) / 3
const float STABLE_V = 0.01f;          // oscillazione massima in 30 s, circa 0,06 pH
struct Point { float ph = 0, v = 0; bool ok = false; };
inline float slopePct(const Cal &c) { return (c.v4 - c.v7) / 3 / SLOPE_NOMINAL * 100; }
inline float offsetMv(const Cal &c) { return (c.v7 - 1.5f) * 1000; }
inline const char *calError(const Cal &c) {
  if (!(c.v7 > 0.1f && c.v7 < 3.5f && c.v4 > 0.1f && c.v4 < 3.5f && fabsf(c.v4 - c.v7) > 0.2f)) return "tensioni fuori dai limiti";
  if (!(fabsf(c.tOff) <= 5)) return "correzione di temperatura oltre 5 gradi";
  return nullptr;
}
inline const char *pointError(const Point &other, float ph, float v, float span, int samples) {
  if (!(ph >= 1 && ph <= 13)) return "pH della busta fra 1 e 13";
  if (isnan(v)) return "sonda muta: controlla i collegamenti";
  if (samples < 30 || !(span <= STABLE_V)) return "lettura non ancora ferma: aspetta 30 secondi";
  if (other.ok && fabsf(other.ph - ph) < 2) return "le due buste devono distare almeno 2 pH";
  return nullptr;
}
// Retta per i due punti. Una pendenza assurda vuol dire buste scambiate o sonda rotta: si rifiuta.
inline const char *calFromPoints(const Point &a, const Point &b, Cal &c) {
  if (!a.ok || !b.ok) return "servono due buste";
  const float s = (a.v - b.v) / (b.ph - a.ph);  // V per pH, positiva
  if (!(s > SLOPE_NOMINAL * 0.6f && s < SLOPE_NOMINAL * 1.25f)) return "le due letture non tornano: buste scambiate, scadute o sonda da cambiare";
  Cal n = c;
  n.v7 = a.v - s * (7 - a.ph);
  n.v4 = n.v7 + s * 3;
  if (const char *e = calError(n)) return e;
  c = n;
  return nullptr;
}
// 0 buona, 1 da tenere d'occhio, 2 da cambiare.
inline int probeHealth(const Cal &c) {
  const float s = slopePct(c), o = fabsf(offsetMv(c));
  return s < 85 || s > 108 || o > 180 ? 2 : s < 92 || s > 105 || o > 90 ? 1 : 0;
}

// ---------- soglie ----------
struct Limit { float lo = NAN, hi = NAN, hyst = 0; uint16_t minutes = 10; };  // NAN = spenta
inline const char *limitError(const Limit &l, const Probe &p) {
  if ((!isnan(l.lo) && !(l.lo >= p.lo && l.lo <= p.hi)) || (!isnan(l.hi) && !(l.hi >= p.lo && l.hi <= p.hi))) return "soglia fuori dal campo della sonda";
  if (!(l.hyst >= 0) || l.minutes < 1 || l.minutes > 1440) return "margine o durata non validi";
  if (!isnan(l.lo) && !isnan(l.hi) && !(l.hi - l.lo > 2 * l.hyst)) return "minimo e massimo troppo vicini";
  return nullptr;
}
// Stato: -1 sotto, 1 sopra, 0 dentro. Si entra dopo "minutes" fuori soglia di seguito, si esce subito rientrando del margine.
struct Alarm { int8_t state = 0, want = 0; uint32_t since = 0; };
inline bool alarmStep(Alarm &a, const Limit &l, float x, uint32_t now) {  // vero se lo stato è cambiato
  if (isnan(x)) return false;  // lettura mancante: né dentro né fuori, il conto prosegue; il guasto ha il suo avviso
  const int8_t was = a.state;
  const int8_t out = !isnan(l.hi) && x > l.hi ? 1 : !isnan(l.lo) && x < l.lo ? -1 : 0;
  const bool back = (a.state > 0 && (isnan(l.hi) || x <= l.hi - l.hyst)) || (a.state < 0 && (isnan(l.lo) || x >= l.lo + l.hyst));
  if (back) a.state = 0;
  if (!out || out == a.state) a.want = 0;
  else if (a.want != out) { a.want = out; a.since = now; }
  else if (now - a.since >= l.minutes * 60000u) { a.state = out; a.want = 0; }
  return a.state != was;
}
