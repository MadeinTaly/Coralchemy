"""Ogni testo del firmware ha l'inglese, con gli stessi segnaposto: uno diverso farebbe leggere memoria a caso."""
import os, re, sys
P = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); L = r'"((?:[^"\\]|\\.)*)"'
read = lambda f: open(os.path.join(P, f), encoding='utf-8').read()
table = lambda f: re.findall(r'\{' + L + ', ' + L + r'\}', read(f))
spec = lambda s: re.findall(r'%[-+0-9.]*(?:ll|l|h)?[a-zA-Z%]', s)
CALL = re.compile(r'\b(?:notify|logf|bad|logLine|tr|done)\(\s*' + L + r'|\b(?:alertWhile|nodeStatus)\([^"\n]*?,\s*' + L); RET = re.compile(r'\breturn (?:[^";]*\? )?' + L)
bad = []; common = table('node/src/en.h')
def check(name, words, files):
    code = '\n'.join(re.sub(r'(^|\s)//.*', '', read(f)) for f in files); lit = set(re.findall(L, code)); keys = [a for a, _ in words]; known = set(keys) | {a for a, _ in common}
    for a, b in words:
        if spec(a) != spec(b): bad.append(f'{name}: segnaposto diversi: {a!r}')
        if a not in lit: bad.append(f'{name}: chiave non usata: {a!r}')
        if a[:1].isspace() != b[:1].isspace() or a[-1:].isspace() != b[-1:].isspace(): bad.append(f'{name}: spazi ai bordi: {a!r}')
    bad.extend(f'{name}: chiave doppia: {k!r}' for k in {k for k in keys if keys.count(k) > 1})
    used = {x or y for x, y in CALL.findall(code)} | {x for x in RET.findall(code) if re.search(r'[a-zàèéìòù]{4,}', x)}
    bad.extend(f'{name}: senza inglese: {u!r}' for u in used if u not in known and re.search(r'[a-zàèéìòù]{4,}', re.sub(r'%\S+', '', u)))
check('doser', table('doser/en.h'), ['doser/doser.ino', 'doser/core.h', 'doser/tests.h', 'doser/lamp.h']); check('probes', table('probes/en.h'), ['probes/probes.ino', 'probes/core.h']); check('node', common, ['node/src/coralchemy.cpp', 'node/src/coralchemy.h'])
if bad: sys.exit('\n'.join(bad))
print('words: ok')
