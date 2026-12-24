// Pompe più usate per dosare: portata nominale a 12 V (ml al minuto) e dose singola sotto cui goccia e rulli pesano troppo.
// La portata vera viene solo dalla taratura: questa serve a riconoscere una misura letta male. Dati Kamoer: manuali KFS (CPBZ-KFS-01) e KXF.
// flow 0 = dipende dalla versione. fast = oltre 20 ml al minuto: se resta accesa svuota la tanica in pochi minuti, il firmware la rifiuta.
export const PUMPS = [
  { id: 'KFS 1:196 1x3', name: 'Kamoer KFS doppia riduzione', tube: '1×3 mm', shape: 'kfs', flow: 1, min: .2, note: 'La più precisa: ideale per vodka e concentrati.' },
  { id: 'KFS 1:196 2x4', name: 'Kamoer KFS doppia riduzione', tube: '2×4 mm', shape: 'kfs', flow: 4, min: .5, note: 'Tuttofare: All-For-Reef, calcio, KH. È la HB2B06.' },
  { id: 'KFS 1:196 3x5', name: 'Kamoer KFS doppia riduzione', tube: '3×5 mm', shape: 'kfs', flow: 7, min: .8, note: 'Per vasche grandi.' },
  { id: 'KFS 1:14 1x3', name: 'Kamoer KFS una riduzione', tube: '1×3 mm', shape: 'kfs', flow: 12, min: .6, note: 'Veloce ma ancora controllabile.' },
  { id: 'KXF 0.6x3', name: 'Kamoer KXF', tube: '0,6×3 mm', shape: 'kxf', flow: 4.5, min: .5, note: 'Compatta. Tubo in silicone, circa 200 ore.' },
  { id: 'KXF 1x3', name: 'Kamoer KXF', tube: '1×3 mm', shape: 'kxf', flow: 10, min: .5, note: 'Compatta. Meglio il tubo in BPT, circa 1000 ore.' },
  { id: 'NKP', name: 'Kamoer NKP', tube: 'secondo versione', shape: 'nkp', flow: 0, min: .5, note: 'Molte versioni: va bene solo se la misura resta sotto 20 ml al minuto.' },
  { id: 'INTLLAB', name: 'INTLLAB e simili', tube: 'secondo versione', shape: 'nkp', flow: 0, min: .5, note: 'Dati dei venditori discordanti: va bene solo se la misura resta sotto 20 ml al minuto.' },
  { id: 'KFS 1:14 2x4', name: 'Kamoer KFS una riduzione', tube: '2×4 mm', shape: 'kfs', flow: 45, fast: true },
  { id: 'KXF 3x5', name: 'Kamoer KXF', tube: '3×5 mm', shape: 'kxf', flow: 70, fast: true },
  { id: 'KPHM100', name: 'Kamoer KPHM100', tube: '3×5 mm', shape: 'nkp', flow: 100, fast: true },
];
export const pump = id => PUMPS.find(x => x.id == id);
