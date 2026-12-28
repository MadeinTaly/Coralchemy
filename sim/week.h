// Giorni accelerati con guasti a caso: gira dentro il doser a ogni passo del tempo, ma lo comanda solo da fuori, via HTTP e mondo fisico.
// SIM_WEEK: 1 = corrente, rete, broker, pompe e comandi; 2 = anche ora sbagliata da internet, senza togliere corrente; 3 = tutto insieme.
#pragma once
#include <random>
#include <sys/mman.h>
#include <errno.h>
struct Week { double next, router, inet, broker, clock, fault[2], reset; uint32_t n; int count[12]; };  // istanti di fine, 0 = niente in corso
static Week *K; static int weekMode = -1, weekFd = -1;
// La domanda del firmware si accetta come fa la pagina: si ripete il comando con la conferma.
static std::string weekPath, weekBody; static bool weekAsked;
static void weekPost(const std::string &path, const std::string &body) {
  if (weekFd >= 0 || !simOnline()) return;
  weekPath = path; weekBody = body; weekAsked = false;
  struct sockaddr_in a = {}; a.sin_family = AF_INET; a.sin_port = htons(80); a.sin_addr.s_addr = inet_addr(nodeIp(0));
  weekFd = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
  if (connect(weekFd, (sockaddr *)&a, sizeof a)) { close(weekFd); weekFd = -1; return; }
  const std::string r = std::string("POST ") + path + " HTTP/1.1\r\nHost: x\r\nX-Coralchemy: 1\r\nAuthorization: Basic YWRtaW46cHJvdmEtc2lt\r\nContent-Type: application/json\r\nContent-Length: " + std::to_string(body.size()) + "\r\n\r\n" + body;
  send(weekFd, r.data(), r.size(), 0);
}
void simScript() {
  if (weekMode < 0) weekMode = getenv("SIM_WEEK") ? atoi(getenv("SIM_WEEK")) : 0;
  if (!weekMode) return;
  if (!K) {
    const int fd = open((std::string(DIR) + "/week.bin").c_str(), O_RDWR | O_CREAT, 0644); if (ftruncate(fd, sizeof(Week))) return;
    K = (Week *)mmap(nullptr, sizeof(Week), PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
  }
  const double now = simNow(), MIN = 60e6;
  if (now >= atof(getenv("SIM_UNTIL"))) simDie(42);
  if (weekFd >= 0) { char b[2000]; const int n = recv(weekFd, b, sizeof b, MSG_DONTWAIT); if (n > 0 && !strncmp(b, "HTTP/1.1 409", 12)) weekAsked = true; if (n == 0 || (n < 0 && errno != EAGAIN)) { close(weekFd); weekFd = -1; if (weekAsked && weekBody.find("confirm") == std::string::npos) weekPost(weekPath, weekBody.substr(0, weekBody.size() - 1) + ",\"confirm\":1}"); } }
  const auto over = [&](double &t) { if (!t || now < t) return false; t = 0; return true; };
  if (over(K->router)) W->router_up[0] = 1;
  if (over(K->inet)) W->inet_up[0] = 1;
  if (over(K->broker)) W->broker_up[0] = 1;
  if (over(K->clock)) W->ntp_off[0] = 0;
  for (int p = 0; p < 2; p++) if (over(K->fault[p])) W->fault[p] = 0;
  if (now < K->next) return;
  std::mt19937 g((uint32_t)W->seed[0] * 7919 + K->n++);
  const auto U = [&](double a, double b) { return a + (b - a) * (g() / 4294967296.0); };
  K->next = now + U(3, 40) * MIN;
  const int p = g() % 2, what = g() % 12; char b[300];
  const auto config = [&](bool on, int start, int doses, uint32_t daily) {
    snprintf(b, sizeof b, "{\"pump\":%d,\"rev\":%u,\"name\":\"%s\",\"on\":%s,\"cap\":%.3f,\"daily\":%.3f,\"doses\":%d,\"start\":%d,\"end\":%d,\"label_max\":0}", p, cfg[p].rev, NAME[p], on ? "true" : "false", cfg[p].capUl / 1000.0, daily / 1000.0, doses, start, start);
    weekPost("/api/config", b);
  };
  K->count[what]++;
  switch (what) {
    case 0: if (weekMode != 2) simDie(43); break;                                            // corrente tolta adesso
    case 1: if (weekMode != 2) W->crash_nvs[0] = 1 + g() % 4; break;                         // corrente tolta durante una scrittura
    case 2: W->router_up[0] = 0; K->router = now + U(.2, 90) * MIN; break;
    case 3: W->inet_up[0] = 0; K->inet = now + U(1, 120) * MIN; break;
    case 4: W->broker_up[0] = 0; K->broker = now + U(1, 300) * MIN; break;
    case 5: case 6: snprintf(b, sizeof b, "{\"pump\":%d,\"ml\":%.2f,\"id\":\"w%u\"}", p, U(.1, 4), K->n); weekPost("/api/dose", b); K->next = now + U(.05, 2) * MIN; break;
    case 7: weekPost("/api/stop", "{}"); break;
    case 8: if (g() % 3 == 0) { W->fault[p] = 1 + g() % 2; K->fault[p] = now + U(1, 60) * MIN; } break;
    case 9: snprintf(b, sizeof b, "{\"pump\":%d}", p); weekPost("/api/clear", b); K->next = now + .2 * MIN; break;
    case 10: config(true, g() % 1440, 1 + g() % 24, cfg[p].capUl * U(.5, 1)); break;          // programma nuovo, orari diversi
    case 11: if (weekMode > 1 && g() % 6 == 0) { W->ntp_off[0] = (g() % 2 ? 1 : -1) * U(200, 3 * 86400); K->clock = now + U(30, 900) * MIN; } break;
  }
}
