// Buffer circolari per gli storici, senza hardware: si provano sul computer.
#pragma once
#include <math.h>
#include <stdint.h>
#include <string.h>

// Mette le righe vecchie (in ordine di tempo) prima di quelle raccolte da questo avvio; tiene le più recenti.
// Vale finché il buffer non ha fatto il giro. Row deve avere "uint32_t at". Restituisce quante ne aggiunge.
template <typename Row> int ringMerge(Row *ring, int cap, uint32_t &seq, const Row *old, int n) {
  if (seq >= (uint32_t)cap) return 0;
  for (int i = 0; i < n; i++) if (old[i].at < 1700000000u || (i && old[i].at < old[i - 1].at)) return 0;
  while (seq && n && old[n - 1].at >= ring[0].at) n--;
  const int k = n < cap - (int)seq ? n : cap - (int)seq;
  memmove(ring + k, ring, seq * sizeof(Row));
  memcpy(ring, old + n - k, k * sizeof(Row));
  seq += k;
  return k;
}

// Serie di letture: una riga per istante, una colonna per misura. NAN = niente.
typedef char SeriesCol[28];
template <int COLS, int ROWS> struct Series {
  struct Row { uint32_t at; float v[COLS]; };
  static const int HEAD = COLS * sizeof(SeriesCol), CAP = ROWS;
  SeriesCol cols[COLS] = {};
  Row row[ROWS];
  uint32_t seq = 0;

  int col(const char *key) {  // trova o assegna; -1 = finite
    for (int i = 0; i < COLS; i++) {
      if (!cols[i][0]) { strncpy(cols[i], key, sizeof(SeriesCol) - 1); return i; }
      if (!strcmp(cols[i], key)) return i;
    }
    return -1;
  }
  // Colonne finite: riusa quella di una misura che non compare più in nessuna riga, né in quella che si sta scrivendo.
  int reuse(const char *key, const Row &now) {
    for (int i = 0; i < COLS; i++) {
      bool any = !isnan(now.v[i]);
      for (uint32_t r = 0; r < seq && r < (uint32_t)CAP && !any; r++) any = !isnan(row[r].v[i]);
      if (any) continue;
      memset(cols[i], 0, sizeof(SeriesCol)); strncpy(cols[i], key, sizeof(SeriesCol) - 1);
      return i;
    }
    return -1;
  }
  // Copia "colonne + righe" letta dal broker. Le colonne possono avere un altro ordine. Modifica data.
  int merge(uint8_t *data, int len) {
    len -= HEAD;
    if (len <= 0 || len % (int)sizeof(Row)) return 0;
    SeriesCol *oc = (SeriesCol *)data;
    Row *old = (Row *)(data + HEAD);
    const int n = len / sizeof(Row);
    int to[COLS];
    for (int i = 0; i < COLS; i++) { oc[i][sizeof(SeriesCol) - 1] = 0; to[i] = oc[i][0] ? col(oc[i]) : -1; }
    for (int r = 0; r < n; r++) {
      const Row x = old[r];
      for (float &v : old[r].v) v = NAN;
      for (int i = 0; i < COLS; i++) if (to[i] >= 0) old[r].v[to[i]] = x.v[i];
    }
    return ringMerge(row, ROWS, seq, old, n);
  }
};
