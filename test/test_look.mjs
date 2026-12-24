import assert from 'node:assert';
import { dump, look, parse } from '../ui/look.js';
const P = [{ name: 'All-For-Reef' }, { name: 'Vodka 40%', look: { cover: 'red', rotor: 'javascript:1', liquid: '#ABCDEF', x: 1 } }];
assert.deepEqual(look(P[1], 1), { bottle: 'vodka', cover: 'red', rotor: '#f0d62e', liquid: '#ABCDEF' });
assert.equal(look({ name: 'Vodka' }, 1).liquid, '#e4edff');
assert.deepEqual(parse(dump(P)), P.map(look));
assert.deepEqual(parse('# casa\npumps:\n  - cover: smoke   # scura\n    liquid: \'#112233\' # blu\n  -\n    bottle: vodka\r\n'), [{ cover: 'smoke', liquid: '#112233' }, { bottle: 'vodka' }]);
for (const [t, e] of [['', /nessuna/], ['a: 1', /riga 1.*pumps/], ['pumps:\n  - cover: blu', /riga 2: cover/], ['pumps:\n  - liquid: #112233', /virgolette/], ['pumps:\n  - daily: 20', /non esiste/], ['pumps:\n  cover: red', /inizia con/], ['pumps:\n  - cover: red\n    cover: red', /ripetuto/], ['pumps:\n  - constructor: x', /non esiste/], ['pumps:\n  - cover: toString', /serve/], ['pumps:\n  ciao', /non capisco/]]) assert.throws(() => parse(t), e, t);
console.log('look: ok');
