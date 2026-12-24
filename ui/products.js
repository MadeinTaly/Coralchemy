import { t } from './i18n.js';
// Prodotti noti: nome, sottotitolo dell'etichetta (| = a capo), tipo (Kind di core.h), massimo del produttore in ml ogni 100 litri al giorno (0 = nessuno), effetto di 1 ml in 100 litri.
// Massimi ed effetti solo dal produttore, letti il 24/12/2026: tropic-marin.com, manuale Red Sea Algae Management, modernreef.eu.
// Esclusi apposta i prodotti venduti con lo stesso nome a concentrazioni diverse: uno scambio sarebbe un sovradosaggio.
const TM = 'Tropic Marin', CB = 'Altre fonti di carbonio', VK = 'Vodka';
const vodka = (name, bottle, ink) => ({ group: VK, name, kind: 4, max: 0, bottle, ink, liquid: '#e4edff', tip: 'Cena offerta ai batteri, non a te. Nessun massimo ufficiale: gli appassionati partono da circa 0,1 ml al giorno ogni 100 litri e salgono piano, con lo schiumatoio acceso.' });
export const PRODUCTS = [
  { group: TM, name: 'All-For-Reef', sub: 'Calcio, magnesio, KH|e oligoelementi', kind: 12, max: 25, bottle: 'jar', art: 'staghorn', ink: '#3a62bf', liquid: '#2fbf86', tip: 'Il tuttofare della vasca. Si parte da 5 ml ogni 100 litri e si sale di 2,5 a settimana.' },
  { group: TM, name: 'Elimi-NP', sub: 'Fonte di carbonio per ridurre|nitrati e fosfati', kind: 4, max: .5, bottle: 'round', art: 'anemone', ink: '#8a4fb0', liquid: '#cdb3e6', tip: 'Mette a dieta nitrati e fosfati. Concentratissimo: si parte da 0,1 ml ogni 100 litri, primo aumento dopo 2 settimane.' },
  { group: TM, name: 'NP-Bacto-Balance', sub: 'Equilibrio di nutrienti|e batteri', kind: 5, max: 1, bottle: 'round', art: 'branch', ink: '#c2436f', liquid: '#f0a3bd', tip: 'Tiene in equilibrio batteri e coralli. Il massimo dipende dall\'età della vasca: 0,25 ml ogni 100 litri nel primo anno, 0,5 nel secondo, 1 dopo.' },
  { group: TM, name: 'Plus-NP', sub: 'Nutrienti per coralli|in acqua povera', kind: 3, max: 1, bottle: 'round', art: 'bubbles', ink: '#6a3fa8', liquid: '#b9a0e4', tip: 'La merenda per i coralli a digiuno: solo se mancano nitrati e fosfati.' },
  { group: TM, name: 'Amino-Organic', sub: 'Aminoacidi|per coralli', kind: 6, max: 2.5, bottle: 'round', art: 'polyps', ink: '#e07a5f', liquid: '#f2c3a7', tip: 'Proteine per polipi in palestra.' },
  { group: TM, name: 'K+ Elements', sub: 'Oligoelementi|cationici', kind: 11, max: 2, bottle: 'round', art: 'lobes', ink: '#8fae1f', liquid: '#cfe07a', tip: 'Oligoelementi, prima metà della coppia: l\'altra è A- Elements. Dose normale 1 ml ogni 100 litri.' },
  { group: TM, name: 'A- Elements', sub: 'Oligoelementi|anionici', kind: 11, max: 2, bottle: 'round', art: 'lobes', ink: '#5f7fae', liquid: '#b9cbe6', tip: 'Oligoelementi, seconda metà della coppia: l\'altra è K+ Elements. Dose normale 1 ml ogni 100 litri.' },
  { group: TM, name: 'Bio-Magnesium Liquid', sub: 'Magnesio|per vasche di barriera', kind: 9, max: 39, effect: .53, bottle: 'round', art: 'clam', ink: '#7b4a9e', liquid: '#cdb9e0', tip: 'Il magnesio che tiene buoni calcio e KH.' },
  { group: TM, name: 'Potassium', sub: 'Potassio|in soluzione', kind: 0, max: 20, bottle: 'round', art: 'mushroom', ink: '#1f9a94', liquid: '#9fdcd6', tip: 'Va dosato solo dopo aver misurato il potassio.' },
  { group: TM, name: 'Nitrogen', sub: 'Azoto|in soluzione', kind: 1, max: 2, bottle: 'round', art: 'anemone', ink: '#3f9a4d', liquid: '#b5e0b0', tip: 'Alza i nitrati, apposta. 1 ml ogni 100 litri = 1 mg/l.' },
  { group: TM, name: 'Phosphate', sub: 'Fosfato|in soluzione', kind: 2, max: 4, bottle: 'round', art: 'lobes', ink: '#d08a2e', liquid: '#f1d29a', tip: 'Alza i fosfati, apposta. 2 ml ogni 100 litri = 0,02 mg/l.' },
  { group: TM, name: 'Balance Calcium', sub: 'Calcio|in soluzione', kind: 7, max: 150, effect: .2, bottle: 'round', art: 'staghorn', ink: '#b8393f', liquid: '#f0b3b0', tip: 'Mattoni per scheletri.' },
  { group: TM, name: 'Balance Carbonate', sub: 'Carbonati|per il KH', kind: 8, max: 150, effect: .028, bottle: 'round', art: 'branch', ink: '#2f8fae', liquid: '#a9d8e8', tip: 'Alza il KH. Mai insieme al calcio: precipita tutto.' },
  { group: TM, name: 'Balance Magnesium', sub: 'Magnesio|in soluzione', kind: 9, max: 100, effect: 1, bottle: 'round', art: 'clam', ink: '#5a55b5', liquid: '#bcb9ee', tip: 'Il paciere fra calcio e KH.' },
  { group: CB, name: 'NO3:PO4-X', kind: 4, max: 3, bottle: 'bottle', ink: '#c8372b', liquid: '#f3e3c4', tip: 'Red Sea. La dose segue i nitrati: 3 ml ogni 100 litri sopra 10 mg/l, 2 sopra 2,5, 1 sopra 1. Sotto 1 mg/l si dimezza.' },
  { group: CB, name: 'Modern Reef C+', kind: 4, max: 3, bottle: 'bottle', ink: '#2f7fd0', liquid: '#d9e7c0', tip: 'Si parte da 1 ml ogni 100 litri, al massimo 1 ml in più ogni 4 giorni.' },
  { group: CB, name: 'Aceto', kind: 4, max: 0, bottle: 'tall', ink: '#6f8a22', liquid: '#f1e6b4', tip: 'Condisce i batteri, non l\'insalata. Contiene molto meno carbonio della vodka: non scambiare le dosi. Abbassa un po\' il pH.' },
  vodka('Absolut Vodka', 'vodka', '#1b3fa0'), vodka('Stolichnaya Vodka', 'vodka', '#b3202a'), vodka('Smirnoff Vodka', 'vodka', '#c01f2e'), vodka('Moskovskaya Vodka', 'vodka', '#1f6b3c'),
  vodka('Grey Goose Vodka', 'tall', '#3b6ea8'), vodka('Belvedere Vodka', 'tall', '#54749c'), vodka('Finlandia Vodka', 'tall', '#3f8196'), vodka('Keglevich Vodka', 'tall', '#a3242f'), vodka('Vodka', 'vodka', '#1b3fa0'),
];
const low = s => String(s || '').toLowerCase();
export const product = name => PRODUCTS.find(x => low(x.name) == low(name) || low(t(x.name)) == low(name)) || PRODUCTS.find(x => low(name).includes(low(x.name)));
