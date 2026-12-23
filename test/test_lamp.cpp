#include <cstdio>
#include <ring.h>
#include "../doser/lamp.h"
#include <cassert>

typedef Series<2, 432> Sens;
static Sens s;
static void fill(float (*light)(uint32_t), uint32_t n = 300) {
  s.seq = 0;
  for (uint32_t i = 0; i < n; i++) { auto &r = s.row[s.seq++]; r.at = 1800000000 + i * 600; r.v[0] = NAN; r.v[1] = light(i); }
}
static bool missing() { return lightMissing(s.row, s.CAP, s.seq, 1, s.row[s.seq - 1].at + 30); }

int main() {
  Packet p; NodeInfo n;
  assert(lampRead("{\"mode\":\"AUTO\",\"light\":62.4,\"temp\":41,\"trip\":false,\"lock\":false,\"uptime\":99}", p, n));
  assert(p.v[0].value > 62 && !strcmp(p.v[0].name, "Luce") && p.count == 1 && !n.level && n.uptime == 99 && !strcmp(n.text, "Luce 62%, automatica"));
  assert(lampRead("{\"mode\":\"MANUAL\",\"light\":0,\"lock\":true}", p, n) && n.level == 2);
  for (const char *bad : (const char *[]){"", "{", "{}", "[1]", "{\"light\":\"90\"}", "{\"light\":-1}", "{\"light\":101}", "{\"light\":null}", "{\"light\":1e99}"}) assert(!lampRead(bad, p, n));

  fill([](uint32_t) { return 60.f; }); assert(!missing());
  fill([](uint32_t i) { return i < 293 ? 60.f : 0.f; }); assert(missing());
  fill([](uint32_t i) { return i < 297 ? 60.f : 0.f; }); assert(!missing());                 // spenta da poco
  fill([](uint32_t i) { return i < 293 ? 60.f : NAN; }); assert(!missing());                  // muta: non si sa
  fill([](uint32_t i) { return i % 144 < 72 ? 60.f : 0.f; }, 144 + 100); assert(!missing());  // notte
  fill([](uint32_t i) { return i < 293 ? 60.f : 0.f; }, 100); assert(!missing());             // senza ieri
  fill([](uint32_t) { return 0.f; }); assert(!missing());                                     // buio voluto da giorni
  puts("lamp: ok");
}
