import assert from 'node:assert';
import { dump, look, parse, product, PRODUCTS, PUMPS } from '../ui/look.js';
const P = [{ name: 'All-For-Reef' }, { name: 'Vodka 40%', look: { cover: 'red', rotor: 'javascript:1', liquid: '#ABCDEF', x: 1 } }];
assert.deepEqual(look(P[1], 1), { bottle: 'vodka', art: 'none', ink: '#1b3fa0', cover: 'red', outlet: 'dashed', rotor: '#f0d62e', liquid: '#ABCDEF' });
assert.equal(look({ name: 'Vodka' }, 1).liquid, '#e4edff');
assert.deepEqual(parse(dump(P)), P.map(look));
assert.deepEqual(parse('# casa\npumps:\n  - cover: smoke   # scura\n    liquid: \'#112233\' # blu\n  -\n    bottle: vodka\r\n'), [{ cover: 'smoke', liquid: '#112233' }, { bottle: 'vodka' }]);
for (const [t, e] of [['', /nessuna/], ['a: 1', /riga 1.*pumps/], ['pumps:\n  - cover: blu', /riga 2: cover/], ['pumps:\n  - liquid: #112233', /virgolette/], ['pumps:\n  - daily: 20', /non esiste/], ['pumps:\n  cover: red', /inizia con/], ['pumps:\n  - cover: red\n    cover: red', /ripetuto/], ['pumps:\n  - constructor: x', /non esiste/], ['pumps:\n  - cover: toString', /serve/], ['pumps:\n  ciao', /non capisco/]]) assert.throws(() => parse(t), e, t);
// Catalogo: valori che il firmware accetta, nomi unici, aspetti validi.
assert.equal(new Set(PRODUCTS.map(x => x.name.toLowerCase())).size, PRODUCTS.length);
for (const x of PRODUCTS) {
  assert(x.kind >= 0 && x.kind <= 12 && x.max >= 0 && x.max <= 200 && x.name.length <= 24 && x.tip && product(x.name) === x, x.name);
  assert(!x.effect || [7, 8, 9].includes(x.kind), x.name);
  const { rotor, cover, outlet, ...l } = look(x, 0); assert.deepEqual(l, { bottle: x.bottle, art: x.art || 'none', ink: x.ink, liquid: x.liquid }); assert.equal(parse(dump([x])).length, 1);
}
assert.equal(look({ name: 'x', look: { image: 'javascript:alert(1)' } }, 0).image, undefined); assert.equal(parse(dump([{ name: 'x', look: { image: 'https://casa.example/a.jpg' } }]))[0].image, 'https://casa.example/a.jpg');
assert.equal(product('La mia vodka').name, 'Vodka'); assert.equal(product('Pompa 1'), undefined);
assert.equal(new Set(PUMPS.map(x => x.id)).size, PUMPS.length); for (const x of PUMPS) assert(/^[\w :.-]{1,24}$/.test(x.id) && ['kfs', 'kxf', 'nkp'].includes(x.shape) && !!x.fast == x.flow > 20 && (x.fast || x.min && x.note), x.id);
console.log('look: ok');
