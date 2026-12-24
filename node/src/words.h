// Lingua del dispositivo. I testi nel codice sono in italiano; per le altre lingue si usa l'inglese, cercato qui e nella tabella del nodo.
#pragma once
struct Word { const char *it, *en; };
const char *tr(const char *it);  // il testo nella lingua scelta; quello italiano se manca
extern char nodeLang[3];         // it, en, de, fr, es
