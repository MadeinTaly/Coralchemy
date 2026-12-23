// Lampada Heliarch, in sola lettura: il suo stato MQTT diventa una lettura e un vicino da mostrare.
// Serve a grafico e avvisi. Non entra mai nelle decisioni di dosaggio: un dato falso o vecchio non deve togliere né aggiungere dosi.
#pragma once
#include <ArduinoJson.h>
#include <link.h>

// Falso = messaggio da scartare per intero.
inline bool lampRead(const char *json, Packet &p, NodeInfo &n) {
  JsonDocument d;
  if (deserializeJson(d, json) || !d["light"].is<float>()) return false;
  const float light = d["light"];
  if (!(light >= 0 && light <= 100)) return false;
  memset(&p, 0, sizeof p); memset(&n, 0, sizeof n);
  linkText(p.h.node, "lamp"); linkText(n.h.node, "lamp"); linkText(n.title, "Lampada");
  p.count = 1; linkText(p.v[0].name, "Luce"); linkText(p.v[0].unit, "%"); p.v[0].value = light;
  const bool hot = (d["trip"] | false) || (d["lock"] | false);
  n.level = hot ? 2 : (d["sensor_lost"] | false) ? 1 : 0;
  n.uptime = d["uptime"] | 0u;
  char t[64];
  if (hot) strcpy(t, "Protezione termica: luce spenta");
  else snprintf(t, sizeof t, "Luce %d%%, %s", (int)lroundf(light), strcmp(d["mode"] | "", "MANUAL") ? "automatica" : "manuale");
  linkText(n.text, t);
  return true;
}

// Luce comandata sotto un decimo di ieri alla stessa ora, per un'ora intera. Dati mancanti = non si sa, quindi no.
template <typename Row> bool lightMissing(const Row *ring, int cap, uint32_t seq, int col, uint32_t now) {
  int seen = 0;
  for (uint32_t i = seq > (uint32_t)cap ? seq - cap : 0; i < seq; i++) {
    const Row &r = ring[i % cap];
    if (r.at + 3600 < now || r.at > now || isnan(r.v[col])) continue;
    float sum = 0; int k = 0;
    for (uint32_t j = seq > (uint32_t)cap ? seq - cap : 0; j < i; j++) {
      const Row &y = ring[j % cap];
      const int32_t off = (int32_t)(y.at + 86400 - r.at);
      if (off >= -900 && off <= 900 && !isnan(y.v[col])) { sum += y.v[col]; k++; }
    }
    if (!k || sum / k < 10 || r.v[col] > sum / k / 10) return false;
    seen++;
  }
  return seen >= 5;
}
