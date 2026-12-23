#include "../doser/tests.h"
#include <cassert>
#include <cstdio>
static bool near(float a, float b) { return fabsf(a - b) < .01f; }
int main() {
  const uint32_t T0 = 1800000000, G = 86400;
  static Tests t; TestRow a, b;
  assert(testsOk(t) && !testLast(t, W_KH, a, b));
  testAdd(t, W_KH, 8.0f, T0); testAdd(t, W_CA, 420, T0 + 60); assert(testLast(t, W_KH, a, b) == 1 && b.v == 8);
  testAdd(t, W_KH, 7.5f, T0 + 5 * G); assert(testLast(t, W_KH, a, b) == 2 && a.v == 8 && b.v == 7.5f);

  // 300 litri, 1 ml ogni 100 l alza 0,05 dKH, 20 ml al giorno: consumo = 0,5/5 + 20*0,05/3
  static HistRow h[200]; uint32_t n = 0;
  for (int i = 0; i <= 50; i++) h[n++] = {T0 - 3600 + i * G / 10, 200, 0, 0};
  const float ml = mlBetween(h, 200, n, 0, a.at, b.at); assert(near(ml, 100) || near(ml, 98));
  assert(mlBetween(h, 200, n, 1, a.at, b.at) == 0 && mlBetween(h, 200, n, 0, T0 - 2 * G, T0) == -1 && mlBetween(h, 200, 0, 0, T0, T0 + G) == -1);
  const float u = usePerDay(a, b, 100, 300, .05f); assert(near(u, .1f + 1.f / 3));
  assert(near(dailyFor(u, 0, 300, .05f), 26) && near(dailyFor(u, 20, 300, .05f), 25));   // servirebbero 26: un passo alla volta
  assert(near(dailyFor(-.2f, 20, 300, .05f), 15) && isnan(dailyFor(NAN, 20, 300, .05f)));
  assert(isnan(usePerDay(a, b, -1, 300, .05f)) && isnan(usePerDay(a, b, 100, 0, .05f)) && isnan(usePerDay(a, b, 100, 300, 0)) && isnan(usePerDay(b, a, 100, 300, .05f)));
  assert(raises(K_AFR, W_KH) && raises(K_AFR, W_CA) && !raises(K_AFR, W_NO3) && raises(K_KH, W_KH) && !raises(K_OTHER, W_NO3) && !raises(K_CARBON, W_KH));
  assert(near(dailyFor(2, 30, 300, .056f, true), 37.5f) && near(dailyFor(9, 74, 300, .056f, true), 75) && near(dailyFor(.6f, 30, 300, .056f, true), 32.14f));
  b.at = a.at + G / 2; assert(isnan(usePerDay(a, b, 10, 300, .05f)));

  assert(testRemove(t, W_KH, T0) && !testRemove(t, W_KH, T0) && t.n == 2 && t.row[0].what == W_CA);
  for (int i = 0; i < 200; i++) testAdd(t, W_KH, i % 20, T0 + i);
  assert(t.n == TESTN && t.row[TESTN - 1].at == T0 + 199 && testsOk(t));
  t.row[3].v = 99; assert(!testsOk(t)); t.row[3].v = NAN; assert(!testsOk(t));
  puts("tests: ok");
}
