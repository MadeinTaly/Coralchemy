// Testi della base comune in inglese. La chiave è il testo italiano del codice, identico: lo controlla test/test_words.py.
#pragma once
#include "words.h"
static const Word NODE_EN[] = {
  {"avviso: %s", "alert: %s"}, {"rifiutato: %s", "refused: %s"}, {"troppi avvisi in coda: questo resta solo nel registro", "too many alerts queued: this one stays in the log only"}, {"avviso non consegnato: il server risponde %d", "alert not delivered: the server answers %d"}, {"richiesta non valida", "invalid request"}, {"Conferma", "Confirm"},
  {"troppe copie MQTT: %s ignorata", "too many MQTT copies: %s ignored"}, {"copie MQTT non disponibili", "MQTT copies not available"}, {"indirizzo MQTT non valido", "invalid MQTT address"}, {"storico ripreso da %s: %d righe", "history recovered from %s: %d rows"},
  {"ESP-NOW non disponibile", "ESP-NOW not available"}, {"%s: non si sente da 15 minuti, spento o guasto", "%s: silent for 15 minutes, off or faulty"}, {"%s: di nuovo presente", "%s: present again"},
  {"rete assente, portale \"%s\" su 192.168.4.1", "no network, portal \"%s\" at 192.168.4.1"}, {"WiFi connesso, %s", "WiFi connected, %s"}, {"WiFi caduto", "WiFi lost"},
  {"Rete WiFi", "WiFi network"}, {"Password (vuota: resta quella salvata)", "Password (empty: keeps the saved one)"}, {"Indirizzo dell'interfaccia (vuoto: pagina interna)", "Interface address (empty: built-in page)"}, {"Salva e riavvia", "Save and restart"}, {"Le reti trovate compaiono ricaricando la pagina.", "Reload the page to see the networks found."}, {"Pagina interna", "Built-in page"},
  {"manca la rete", "network missing"}, {"password WiFi: almeno 8 caratteri", "WiFi password: at least 8 characters"}, {"indirizzo dell'interfaccia: https://.../", "interface address: https://.../"}, {"memoria guasta: non salvato", "memory fault: not saved"}, {"Salvato, riavvio.", "Saved, restarting."},
  {"firmware nuovo confermato", "new firmware confirmed"}, {"ora acquisita", "time acquired"}, {"orologio spostato di %lld s", "clock moved by %lld s"}, {"aggiornamento riuscito", "update successful"}, {"aggiornamento fallito", "update failed"}, {"aggiornamento in corso", "updating"}, {"aggiornamento interrotto: resta il firmware attuale", "update interrupted: the current firmware stays"},
  {"avvio %s%s, causa %d", "start %s%s, reason %d"}, {" (in prova)", " (on trial)"}, {"memoria non disponibile", "memory not available"}, {"Caricamento...", "Loading..."}, {"lingua non disponibile", "language not available"},
};
