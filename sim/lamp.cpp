// Terzo nodo minimo: si annuncia e pubblica lo stato della luce usando solo i messaggi di node/src/link.h. Fa le veci di Heliarch.
#include "Arduino.h"
#include "link.h"
int NODE = 2;
const int *SIM_PINS = nullptr;
static NodeInfo me; static uint32_t seq = 0; static WiFiUDP udp;
void setup() {
  me.h.magic = NODE_MAGIC; me.h.boot = esp_random();
  linkText(me.h.node, "lamp"); linkText(me.title, "Lampada"); linkText(me.fw, "1.5.1");
  WiFi.begin(SIM_SSID, SIM_PASS); esp_now_init(); configTzTime("CET-1CEST,M3.5.0,M10.5.0/3", "x");
  udp.begin(4770);
}
void loop() {
  static uint32_t last;
  delay(20);
  if (last && millis() - last < 10000) return;
  last = millis() | 1;
  const time_t t = time(nullptr); struct tm g; localtime_r(&t, &g);
  const float h = g.tm_hour + g.tm_min / 60.0f, light = h > 10 && h < 20 ? 100 * sinf((h - 10) / 10 * M_PI) : 0;
  const IPAddress ip = WiFi.localIP(); for (int i = 0; i < 4; i++) me.ip[i] = ip[i];
  char b[48]; snprintf(b, sizeof b, light > 0 ? "Luce al %.0f%%" : "Luce spenta", light); linkText(me.text, b);
  me.uptime = millis() / 1000; me.h.seq = ++seq;
  Packet p = {}; p.h = me.h; p.h.magic = LINK_MAGIC; p.h.seq = ++seq; p.count = 1; linkText(p.v[0].name, "Luce"); linkText(p.v[0].unit, "%"); p.v[0].value = light;
  const auto all = [](const void *d, int n) { esp_now_send(nullptr, (const uint8_t *)d, n); if (WiFi.isConnected() && udp.beginPacket(IPAddress(255, 255, 255, 255), 4770)) { udp.write((const uint8_t *)d, n); udp.endPacket(); } };
  all(&me, sizeof me); all(&p, packetSize(1));
}
