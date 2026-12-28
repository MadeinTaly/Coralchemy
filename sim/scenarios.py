"""Le prove. Ognuna riceve nuova(**mondo) e alza un errore se qualcosa non torna. I ml "veri" sono quelli caduti in vasca nel mondo simulato."""
import base64, os, random, re, shutil, socket, struct, subprocess, sys, threading, time
from sim import Casa, IP, NODI, OUT, Rotto, SIM, consegne, finestra
PROVE = {}
def prova(f): PROVE[f.__name__] = f; return f
MAGIC, NMAGIC = 0x31514341, 0x32514341

def tara(c, i, vero=None):
    """Taratura come da istruzioni: tubo nel bicchiere, 3 minuti, si scrivono i ml usciti; due volte se richiesto."""
    c.w.out[i] = 1
    for giro in range(4):
        prima = c.w.cup[i]; c.ok('doser', '/api/service', pump=i)
        c.aspetta('fine corsa', 270, lambda: not c.pompa(i)['running'] and c.pompa(i)['cal_ready'])
        j = c.ok('doser', '/api/calibrate', pump=i, ml=round((c.w.cup[i] - prima) / 1000, 2))
        if j['pumps'][i]['cal_first'] is None: break
    c.w.out[i] = 0
    return giro + 1

@prova
def primo_avvio(nuova):
    c = nuova(speed=40).accendi('doser')
    c.w.rate[1] = 3900
    # Nessuna rete in memoria: si passa dal portale.
    cod, t = c.aspetta('portale', 60, lambda: c.http('portale', '/wifi', auth=False))
    c.vero('pagina del portale', cod == 200 and 'Rete WiFi' in t)
    cod, t = c.http('portale', '/wifi', b's=CasaSim&p=password-sim&ui=http://10.77.0.2/ui/', tipo='application/x-www-form-urlencoded', auth=False)
    c.vero(f'salvataggio rete {cod} {t}', cod == 200)
    j = c.pronto(); c.vero('pompe spente e non tarate', not any(p['on'] or p['flow'] for p in j['pumps']))
    cod, j, _ = c.dose(0, 1); c.vero('dose rifiutata senza taratura', cod == 400)
    corse = [tara(c, 0), tara(c, 1)]; c.vero(f'prima taratura in due corse {corse}', corse == [2, 2])
    p = c.stato()['pumps']; c.circa('portata 1', p[0]['flow'], 4, .03); c.circa('portata 2', p[1]['flow'], 3.9, .03)
    c.ok('doser', '/api/liquid', pump=0, name='Nutrienti', kind=3, label_max=0); c.ok('doser', '/api/liquid', pump=1, name='Carbonio', kind=4, label_max=0)
    for i in (0, 1): c.ok('doser', '/api/tank', pump=i, size=500, left=500)
    c.programma(0, on=True, cap=8, daily=6, doses=6, start=600, end=600); c.programma(1, on=True, cap=6, daily=4, doses=8, start=570, end=1050)
    c.vero('niente in vasca durante la taratura', c.vasca(0) == 0 and c.vasca(1) == 0)
    c.vero('senza internet la pagina passa a /mini', c.http('doser', '/mini')[0] == 200)
    c.passa(3)

@prova
def normale(nuova):
    c = nuova(speed=40).accendi('doser', 'probes'); m = c.pronto()['minute']; c.pronto('probes')
    for i in (0, 1): c.programma(i, daily=3, doses=3, start=m + 3, end=m + 18)
    c.passa(18 * 60); p = c.ferma()['pumps']
    for i in (0, 1): c.circa(f'ml veri {i + 1}', c.vasca(i), 3, .04); c.circa(f'dichiarati {i + 1}', p[i]['used'], 3, .01); c.vero('tanica', abs(p[i]['tank_left'] - 497) < 1)
    t = [(a, q) for a, q, _ in consegne(c.dir)]; c.vero('mai due pompe insieme', all(not (q != r and abs(a - b) < .5) for (a, q), (b, r) in zip(t, t[1:])))
    r = {x['name']: x['value'] for x in c.stato()['readings']}; c.circa('pH dal doser', r['pH'], 8.1, .2); c.circa('temperatura', r['Temperatura'], 25.4, .6)

def nodo(c, chi, visto): return {n['node']: n for n in c.stato(chi)['nodes']}[visto]
@prova
def nodi(nuova):
    c = nuova(speed=40, radio_dup=.3, radio_delay=300).accendi('doser', 'probes', 'lamp'); c.pronto(); c.pronto('probes')
    c.aspetta('via entrambe', 60, lambda: all(nodo(c, a, b)['via'] == 'entrambe' for a, b in (('doser', 'probes'), ('probes', 'doser'), ('doser', 'lamp'), ('probes', 'lamp'))))
    c.aspetta('testi', 60, lambda: 'pH 8' in nodo(c, 'doser', 'probes')['text'] and nodo(c, 'probes', 'doser')['ip'] == IP['doser'] and 'Luce' in nodo(c, 'doser', 'lamp')['text'])
    c.w.radio_loss = 1; c.aspetta('solo wifi', 90, lambda: nodo(c, 'doser', 'probes')['via'] == 'wifi'); c.vero('ancora fresco via wifi', nodo(c, 'doser', 'probes')['age_s'] <= 12)
    c.w.radio_loss = .2; c.w.router_ch = 11; c.passa(60); c.aspetta('entrambe sul canale nuovo', 60, lambda: nodo(c, 'doser', 'probes')['via'] == 'entrambe')
    # Router spento: si guarda quanto invecchia lo stato, leggendo i messaggi ricevuti via radio.
    c.w.router_up = 0; c.passa(35); n0 = c.w.rx[0]; buchi, prima, ultimo = [], n0, c.ora
    fine = c.ora + 900
    while c.ora < fine:
        if c.w.rx[0] != prima: buchi.append(c.ora - ultimo); prima, ultimo = c.w.rx[0], c.ora
        time.sleep(.002)
    buchi.append(c.ora - ultimo); c.note.append(f'router spento 15 min: {int(c.w.rx[0] - n0)} messaggi radio, silenzio massimo {max(buchi):.0f} s')
    c.vero(f'stato vivo senza router, silenzio {max(buchi):.0f} s', c.w.rx[0] - n0 > 100 and max(buchi) < 60)
    cod, j = c.http('portale', '/api/state', auth=False); c.vero(f'risposta del portale {cod} {str(j)[:200]}', cod == 200 and 'nodes' in j); r = next(n for n in j['nodes'] if n['node'] in ('probes', 'doser')); c.vero('visto dal portale via radio', r['via'] == 'radio' and r['age_s'] < 60)
    c.w.router_up = 1; t = c.ora; c.aspetta('ritorno', 400, lambda: nodo(c, 'doser', 'probes')['via'] == 'entrambe'); c.note.append(f'di nuovo insieme dopo {c.ora - t:.0f} s')

def storico(c, i=0): return sum(map(sum, c.http('doser', f'/api/history?pump={i}')[1]['days']))
@prova
def broker(nuova):
    c = nuova(speed=40).accendi('doser'); c.pronto(); c.programma(0, on=False); c.programma(1, on=False)
    c.vero('dose', c.dose(0, 1)[0] == 200); c.ferma(); c.passa(75); c.circa('storico', storico(c), 1, .01)
    c.aspetta('copia sul broker', 60, lambda: os.path.getsize(c.dir + '/broker.coralchemy_doser_history') >= 8)
    c.corrente('doser', 0); c.corrente('doser', 1); c.pronto(); c.aspetta('storico ripreso', 60, lambda: abs(storico(c) - 1) < .01)
    c.passa(70); c.w.broker_up = 0; c.passa(5); c.dose(0, .5); c.ferma(); c.circa('storico col broker giù', storico(c), 1.5, .01)
    c.w.broker_up = 1; c.passa(60); c.corrente('doser', 0)
    # Si riaccende col broker giù: le dosi nuove si devono unire a quelle vecchie quando torna.
    c.w.broker_up = 0; c.corrente('doser', 1); c.pronto(); c.dose(0, .7); c.ferma(); c.circa('storico senza broker', storico(c), .7, .01)
    c.w.broker_up = 1; c.aspetta('storico unito', 120, lambda: abs(storico(c) - 2.2) < .01); c.circa('contatore', c.pompa(0)['used'], 2.2, .01)

@prova
def blackout(nuova):
    c = nuova(speed=20).accendi('doser'); c.pronto(); c.programma(0, on=False); c.programma(1, on=False)
    for k, dopo in enumerate((.3, 11, 28.5)):
        prima, contati = c.vasca(), c.pompa(0)['counted']
        c.vero('dose', c.dose(0, 2)[0] == 200); c.passa(dopo); c.corrente('doser', 0); vero = c.vasca() - prima
        c.passa(20); c.vero('pompa ferma senza corrente', c.vasca() - prima == vero)
        c.corrente('doser', 1); p = c.pronto()['pumps'][0]; c.passa(60)
        c.circa(f'taglio {k + 1}: ml veri', vero, dopo * 4 / 60, .12); c.circa('contati', p['counted'] - contati, 2, .01); c.vero('non riprende da sola', c.vasca() - prima == vero)
    c.aspetta('avvisi', 60, lambda: sum('interrotta da un riavvio' in a for a in c.avvisi()) == 3)
    c.vero('blocco dopo 6 ml contati su 8', c.dose(0, 2.5)[0] == 400); c.circa('ancora 2 ml', c.dose(0, 2)[0], 200, 0)

@prova
def mezzanotte(nuova):
    c = nuova(speed=40, epoch0=1800226620).accendi('doser'); j = c.pronto(); c.vero('sono le 23:57 ' + j['time'], j['minute'] >= 1436)  # 23:57
    c.programma(0, on=False); c.programma(1, on=False)
    c.vero('dose', c.dose(0, 7.5)[0] == 200); c.passa(30); c.vero('in corso', c.stato()['busy'])
    c.ferma(); c.corrente('doser', 0); c.passa(120); c.corrente('doser', 1); c.pronto(); c.passa(3); j = c.stato(); p = j['pumps'][0]
    c.vero('è passata mezzanotte ' + j['time'], j['minute'] < 20); c.circa('oggi', p['used'], 0, 0); c.circa('contano ancora', p['counted'], 7.5, .01)
    c.vero('seconda dose rifiutata', c.dose(0, 1)[0] == 400); c.vero('0,5 ml passano', c.dose(0, .4)[0] == 200); c.ferma(); c.circa('ml veri a cavallo', c.vasca(), 7.9, .06)

@prova
def orologio(nuova):
    c = nuova(speed=40).accendi('doser'); c.pronto(); c.programma(0, on=False); c.programma(1, on=False); c.dose(0, 7.9); c.ferma()
    def salto(s): c.w.ntp_off = s; c.w.inet_up = 0; c.passa(5); c.w.inet_up = 1; c.passa(10)
    for s in (86400, 0, -2 * 86400, 0, 7 * 86400, 0):
        salto(s); cod, j, _ = c.dose(0, 1); c.vero(f'dose rifiutata dopo il salto di {s / 86400:+.0f} giorni: {cod} {j if cod == 200 else ""}', cod == 400)
    c.circa('ml veri', c.vasca(), 7.9, .06); c.vero('avviso', any('orologio' in a for a in c.avvisi()))

@prova
def ora_sbagliata_avvio(nuova):
    """Corrente tolta e internet che dà un'ora avanti di due giorni proprio all'accensione: il blocco deve reggere."""
    c = nuova(speed=40).accendi('doser'); c.pronto(); c.programma(0, on=False); c.programma(1, on=False); c.dose(0, 7.9); c.ferma()
    c.corrente('doser', 0); c.w.ntp_off = 2 * 86400; c.corrente('doser', 1); c.pronto(); c.passa(3)
    c.vero('seconda dose rifiutata', c.dose(0, 1)[0] == 400); c.circa('contano ancora', c.pompa(0)['counted'], 7.9, .01); c.circa('ml veri', c.vasca(), 7.9, .06)
    c.aspetta('avviso', 60, lambda: any('spento per circa' in a for a in c.avvisi()))

@prova
def pompa_piccola(nuova):
    """Una pompa da 150 mA bloccata ne assorbe 525: sotto la soglia fissa, si riconosce solo con la corrente imparata tarando."""
    c = nuova(speed=40); c.w.ma[0] = 150; c.accendi('doser'); c.pronto(); c.programma(0, on=False); c.programma(1, on=False); tara(c, 0)
    c.corrente('doser', 0); c.corrente('doser', 1); c.pronto(); c.dose(0, 1); c.ferma(); c.vero('nessun falso allarme', c.pompa(0)['fault'] == 0)
    c.dose(0, 3); c.passa(5); c.w.fault[0] = 2; t = c.ora; c.aspetta('blocco rilevato', 20, lambda: c.pompa(0)['fault'] == 2); c.note.append(f'ferma in {c.ora - t:.1f} s')
    # Pompa sostituita con una più grande: si deve poter tarare.
    c.w.fault[0] = 0; c.ok('doser', '/api/clear', pump=0); c.w.ma[0] = 450; tara(c, 0); c.dose(0, 1); c.ferma(); c.vero('pompa nuova accettata', c.pompa(0)['fault'] == 0)

@prova
def modello(nuova):
    """Cambiare pompa azzera la portata; una misura lontana da quella del modello va confermata sapendolo."""
    c = nuova(speed=40).accendi('doser'); c.pronto(); c.programma(1, on=False); cod, q = c.http('doser', '/api/model', {'pump': 0, 'model': 'KFS 1:14 1x3', 'expected': 12}); c.vero('chiede conferma', cod == 409 and q['serious'])
    p = c.ok('doser', '/api/model', pump=0, model='KFS 1:14 1x3', expected=12)['pumps'][0]; c.vero('portata azzerata e programma spento', p['flow'] == 0 and not p['on'] and p['model'] == 'KFS 1:14 1x3' and p['expected'] == 12); c.vero('dose rifiutata', c.dose(0, 1)[0] == 400)
    c.w.out[0] = 1
    for giro in range(2):
        a = c.w.cup[0]; c.ok('doser', '/api/service', pump=0); c.aspetta('fine corsa', 270, lambda: c.pompa(0)['cal_ready'] and not c.pompa(0)['running']); cod, q = c.http('doser', '/api/calibrate', {'pump': 0, 'ml': round((c.w.cup[0] - a) / 1000, 2)})
    c.vero(f'4 invece di 12: avviso {cod} {q}', cod == 409 and q['serious'] and 'ATTENZIONE' in q['question'])
    c.corrente('doser', 0); c.corrente('doser', 1); c.pronto(); c.vero('modello conservato', c.pompa(0)['model'] == 'KFS 1:14 1x3' and c.pompa(0)['flow'] == 0)
    for m, e in (('x' * 30, 1), ('<b>', 1), ('NKP', 90)): c.vero('rifiutato', c.fai('doser', '/api/model', pump=0, model=m, expected=e)[0] == 400)

@prova
def lingua(nuova):
    """La lingua vale per errori, conferme e avvisi, si conserva, e fuori dall'italiano il dispositivo parla inglese."""
    c = nuova(speed=40).accendi('doser', 'probes'); c.pronto(); c.pronto('probes'); c.programma(1, on=False); c.vero('italiano di base', c.stato()['lang'] == 'it' and 'tanica' in c.fai('doser', '/api/tank', pump=0, size=1, left=2)[1]['error'])
    c.vero('senza password', c.http('doser', '/api/lang', {'lang': 'en'}, auth=False)[0] == 401); c.vero('sconosciuta', c.fai('doser', '/api/lang', lang='xx')[0] == 400); c.ok('doser', '/api/lang', lang='en')
    c.vero('errore', c.fai('doser', '/api/tank', pump=0, size=1, left=2)[1]['error'] == 'bottle: content between 0 and its capacity, 50 litres at most')
    q = c.http('doser', '/api/dose', {'pump': 0, 'ml': 1.5, 'id': 'q'})[1]; c.vero(f'conferma {q}', 'dose now 1.50 ml? Dispensed so far today: 0.00 ml' in q['question'] and q['action'] == 'Dose 1.50 ml')
    c.dose(0, 3); c.passa(3); c.w.fault[0] = 2; c.aspetta('avviso', 60, lambda: any('pump blocked, check tube and rollers. Schedule off' in a for a in c.avvisi())); c.w.fault[0] = 0
    c.ok('doser', '/api/lang', lang='de'); c.corrente('doser', 0); c.corrente('doser', 1); c.pronto(); c.vero('conservata, messaggi in inglese', c.stato()['lang'] == 'de' and c.fai('doser', '/api/dose', pump=0, ml=1, id='z')[1]['error'] == 'fault to be cleared')
    c.ok('probes', '/api/lang', lang='en'); c.aspetta('testo del vicino', 60, lambda: any(n['title'] == 'Probes' for n in c.stato()['nodes'])); q = c.http('probes', '/api/cal/start', {})[1]; c.vero('sonde', q['question'].startswith('Start the calibration?') and q['action'] == 'Start')

@prova
def aspetto(nuova):
    """L'aspetto si conserva al riavvio, sparisce cambiando liquido e non tocca il programma."""
    c = nuova(speed=40).accendi('doser'); c.pronto(); a = {'bottle': 'vodka', 'cover': 'smoke', 'rotor': '#f0d62e', 'liquid': '#dfe9ff'}; prima = c.pompa(1)
    c.vero('di base vuoto', prima['look'] == {}); c.ok('doser', '/api/look', pump=1, look=a); c.corrente('doser', 0); c.corrente('doser', 1); c.pronto(); p = c.pompa(1)
    c.vero('conservato', p['look'] == a and c.pompa(0)['look'] == {}); c.vero('programma intatto', all(p[k] == prima[k] for k in ('rev', 'on', 'cap', 'daily', 'doses', 'flow')))
    for x in ('testo', [1], None, {'x': 'y' * 300}): c.vero('rifiutato', c.fai('doser', '/api/look', pump=1, look=x)[0] == 400)
    c.vero('senza password', c.http('doser', '/api/look', {'pump': 1, 'look': {}}, auth=False)[0] == 401)
    c.ok('doser', '/api/liquid', pump=1, name='Altro', kind=0, label_max=0); c.vero('liquido nuovo, aspetto di base', c.pompa(1)['look'] == {})

@prova
def silenzio(nuova):
    """Le sonde muoiono: deve dirlo il dosatore."""
    c = nuova(speed=40).accendi('doser', 'probes'); c.pronto(); c.pronto('probes'); c.aspetta('si vedono', 60, lambda: any(n['node'] == 'probes' for n in c.stato()['nodes']))
    c.corrente('probes', 0); c.passa(600); c.vero('non prima del tempo', not any('non si sente' in a for a in c.avvisi())); c.aspetta('avviso', 500, lambda: any('Sonde: non si sente' in a for a in c.avvisi()))
    c.corrente('probes', 1); c.aspetta('ritorno', 120, lambda: any('Sonde: di nuovo presente' in a for a in c.avvisi())); c.vero('un avviso solo', sum('non si sente' in a for a in c.avvisi()) == 1)

@prova
def silenzio_blackout(nuova):
    """Corrente via per tutti: chi non si riaccende va segnalato da chi è tornato, una volta sola."""
    c = nuova(speed=40).accendi('doser', 'probes'); c.pronto(); c.pronto('probes'); c.aspetta('si vedono', 60, lambda: any(n['node'] == 'probes' for n in c.stato()['nodes'])); c.corri(960, 200)
    c.corrente('probes', 0); c.corrente('doser', 0); c.corrente('doser', 1); c.pronto(); n = lambda: sum('Sonde: non si sente' in a for a in c.avvisi())
    c.corri(600, 200); c.vero('non prima del tempo', n() == 0); c.corri(400, 200); c.aspetta('avviso', 60, lambda: n() == 1)
    c.corrente('doser', 0); c.corrente('doser', 1); c.pronto(); c.corri(1000, 200); c.vero('dimenticata dopo il primo avviso', n() == 1)

@prova
def conferme(nuova):
    """Nessun comando salta la sua domanda dichiarandosi già confermato."""
    c = nuova(speed=20).accendi('doser'); c.pronto(); c.programma(0, on=False); c.programma(1, on=False); p = c.pompa(0); cfg = {'pump': 0, **{k: p[k] for k in ('rev', 'name', 'on', 'doses', 'start', 'end', 'label_max')}, 'daily': 6, 'cap': 150}
    for n in (1, 2, 9):
        for path, b in (('/api/dose', {'pump': 0, 'ml': 1, 'id': f'n{n}'}), ('/api/config', cfg), ('/api/service', {'pump': 0}), ('/api/liquid', {'pump': 0, 'name': 'X', 'kind': 0, 'label_max': 0}), ('/api/reset', {'pump': 0})):
            cod, j = c.http('doser', path, {**b, 'confirm': n}); c.vero(f'{path} con confirm {n}: {cod}', cod == 409 and j['question'])
    c.vero('niente è cambiato', c.pompa(0)['cap'] == p['cap'] and not c.stato()['busy'] and c.vasca() == 0)
    c.ok('doser', '/api/litres', litres=200); cod, q = c.http('doser', '/api/litres', {'litres': 2000}); c.vero(f'litri in aumento: {q}', cod == 409 and '200 a 2000' in q['question']); c.vero('in calo no', c.http('doser', '/api/litres', {'litres': 150})[0] == 200)

@prova
def pausa(nuova):
    """In pausa nessuna dose programmata, anche dopo un riavvio; alla ripresa niente arretrati."""
    c = nuova(speed=40).accendi('doser'); m = c.pronto()['minute']; c.programma(1, on=False); c.programma(0, daily=6, doses=6, start=m + 3, end=m + 33)
    c.vero('senza password', c.http('doser', '/api/pause', {'minutes': -1}, auth=False)[0] == 401); c.vero('valori assurdi', all(c.fai('doser', '/api/pause', **b)[0] == 400 for b in ({}, {'minutes': 99999}, {'minutes': 'x'})))
    c.aspetta('prima dose', 400, lambda: c.stato()['busy']); c.passa(3); cod, j = c.http('doser', '/api/pause', {'minutes': -1}); a = c.vasca(); c.vero(f'subito, senza domande: {cod}', cod == 200 and j['paused_s'] == -1 and not j['busy']); c.vero('dose fermata a metà', 0 < a < 1)
    c.corrente('doser', 0); c.corrente('doser', 1); c.pronto(); c.corri(900, 200); c.vero('ferma anche dopo il riavvio', c.vasca() == a and c.stato()['paused_s'] == -1); c.vero('avviso di pausa', any('in pausa' in x for x in c.avvisi())); n = sum('saltate' in x for x in c.avvisi())
    cod, q = c.http('doser', '/api/pause', {'minutes': 0}); c.vero('riprendere chiede conferma', cod == 409); c.ok('doser', '/api/pause', minutes=0); c.passa(5); c.vero('niente arretrati', c.vasca() == a and sum('saltate' in x for x in c.avvisi()) == n)
    c.corri(1000, 200); c.ferma(); c.vero(f'ripartita: {c.vasca():.2f}', a + .9 < c.vasca() <= 6.05)
    m = c.stato()['minute']; c.programma(0, daily=6, doses=6, start=m + 2, end=m + 32); c.ok('doser', '/api/pause', minutes=-1); c.w.out[1] = 1; c.passa(30); c.ok('doser', '/api/service', pump=1); a = c.vasca(); c.passa(110); c.vero('corsa di servizio in corso', c.stato()['busy']); c.ok('doser', '/api/pause', minutes=0); c.corri(120, 100); c.vero('dose caduta nella pausa durante una corsa: non parte dopo', c.vasca() == a)
    c.programma(0, on=False); c.dose(1, 1); c.ferma(); m = c.stato()['minute']; c.programma(1, on=True, daily=1, doses=1, start=(m - 60) % 1440, end=(m - 60) % 1440); c.ok('doser', '/api/pause', minutes=4320); c.corrente('doser', 0); c.corri(4320 * 60 + 60, 200000); c.corrente('doser', 1); c.pronto(); c.aspetta('pausa scaduta da spento, carbonio fermo', 60, lambda: c.stato()['paused_s'] == 0 and any('carbonio fermo da 3 giorni' in x for x in c.avvisi())); c.programma(1, on=False)
    c.vero('a tempo', 0 < c.ok('doser', '/api/pause', minutes=5)['paused_s'] <= 300); c.vero('accorciare chiede conferma', c.http('doser', '/api/pause', {'minutes': 1})[0] == 409); c.corri(310, 200); c.vero('finisce da sola', c.stato()['paused_s'] == 0)

@prova
def avvisi_rifiutati(nuova):
    """Un avviso che il server rifiuta non deve bloccare per sempre quelli dopo; blocco raggiunto = un avviso, non uno per dose."""
    c = nuova(speed=40).accendi('doser'); m = c.pronto()['minute']; c.programma(1, on=False); c.programma(0, on=False); c.dose(0, 7.8); c.ferma(); c.w.notify_up = 400
    c.ok('doser', '/api/reset', pump=0); c.dose(0, 7.8); c.ferma(); c.corri(240, 100); c.vero('abbandonato e scritto nel registro', 'risponde 400' in c.log('doser')); c.w.notify_up = 1
    m = c.stato()['minute']; c.programma(0, on=True, daily=6, doses=6, start=m + 2, end=m + 32); c.vero('la pagina lo sa prima', c.pompa(0)['next_ok'] is False); c.corri(1900, 200); n = sum('dose saltata' in a for a in c.avvisi()); k = c.log('doser').count('dose saltata'); c.vero(f'{n} avvisi per {k} dosi saltate', n == 1 and k >= 4)

@prova
def taratura(nuova):
    c = nuova(speed=40).accendi('doser'); c.pronto(); c.programma(0, on=False)
    c.vero('senza corsa non si salva', c.fai('doser', '/api/calibrate', pump=0, ml=4)[0] == 400)
    def corsa(): c.ok('doser', '/api/service', pump=0); c.aspetta('fine', 270, lambda: c.pompa(0)['cal_ready'] and not c.pompa(0)['running'])
    c.w.out[0] = 1; corsa(); j = c.ok('doser', '/api/calibrate', pump=0, ml=3.6); c.vero('3,6 invece di 12: portata non toccata', j['pumps'][0]['flow'] > 3.9 and j['pumps'][0]['cal_first'] == 3.6)
    corsa(); cod, e, _ = c.fai('doser', '/api/calibrate', pump=0, ml=12); c.vero('misure troppo diverse rifiutate', cod == 400 and c.pompa(0)['flow'] > 3.9)
    corsa(); c.ok('doser', '/api/calibrate', pump=0, ml=12.06); c.circa('portata', c.pompa(0)['flow'], 4, .05)
    # Tubo con aria: la prima misura è bassa, il sistema chiede di ripetere.
    c.w.air[0] = 1500; corse = 0; prima = None
    while corse < 5:
        a = c.w.cup[0]; corsa(); corse += 1; cod, j, _ = c.fai('doser', '/api/calibrate', pump=0, ml=max(1, (c.w.cup[0] - a) / 1000))
        if cod == 200 and j['pumps'][0]['cal_first'] is None: break
    c.circa(f'con aria, {corse} corse, portata', c.pompa(0)['flow'], 4, .1)
    # Pompa usurata: dopo la taratura nuova la dose torna giusta.
    c.w.rate[0] = 3000; c.w.out[0] = 0; a = c.vasca(); c.dose(0, 2); c.ferma(); c.circa('dose 2 con tubo usurato', c.vasca() - a, 1.5, .03)
    n = tara(c, 0); a = c.vasca(); c.dose(0, 2); c.ferma(); c.circa(f'dose 2 ritarata in {n} corse', c.vasca() - a, 2, .03)

@prova
def azzeramento(nuova):
    c = nuova(speed=40).accendi('doser'); c.pronto(); c.programma(0, on=False); c.programma(1, on=False); c.dose(0, 7.5); c.ferma()
    c.vero('oltre il blocco', c.dose(0, 1)[0] == 400)
    c.vero('senza password', c.http('doser', '/api/reset', {'pump': 0}, auth=False)[0] == 401); c.vero('password sbagliata', c.http('doser', '/api/reset', {'pump': 0, 'confirm': 2}, auth='altra')[0] == 401)
    c.vero('senza intestazione', c.http('doser', '/api/reset', {'pump': 0, 'confirm': 2}, marca=False)[0] == 403)
    a, x = c.http('doser', '/api/reset', {'pump': 0}); b, y = c.http('doser', '/api/reset', {'pump': 0, 'confirm': 1}); c.vero('due domande diverse', a == b == 409 and x['confirm'] == 1 and y['confirm'] == 2 and y['serious'] and x['question'] != y['question'])
    c.vero('una conferma sola non basta', c.dose(0, 1)[0] == 400)
    j, passi = c.fai('doser', '/api/reset', pump=0)[1:]; p = j['pumps'][0]; c.vero(f'azzerato in {passi} conferme', passi == 2 and p['counted'] == 0); c.circa('usciti davvero', p['used'], 7.5, .01)
    c.vero('ora dosa', c.dose(0, 1)[0] == 200); c.ferma(); c.circa('ml veri', c.vasca(), 8.5, .06); c.aspetta('avviso', 30, lambda: any('azzerato a mano' in a for a in c.avvisi()))

@prova
def guasti(nuova):
    c = nuova(speed=20).accendi('doser'); c.pronto(); c.programma(1, on=False)
    c.dose(0, 3); c.passa(5); c.w.fault[0] = 2; t = c.ora; c.aspetta('blocco rilevato', 20, lambda: c.pompa(0)['fault'] == 2); c.note.append(f'pompa bloccata: ferma in {c.ora - t:.1f} s')
    p = c.pompa(0); c.vero('programma spento', not p['on'] and not p['running'] and not c.w.pin[0]); c.vero('dose rifiutata', c.dose(0, 1)[0] == 400)
    c.w.fault[0] = 0; c.ok('doser', '/api/clear', pump=0); c.vero('resta spenta', not c.pompa(0)['on'])
    c.w.fault[0] = 1; c.dose(0, 1); c.aspetta('scollegata rilevata', 20, lambda: c.pompa(0)['fault'] == 1); c.w.fault[0] = 0; c.ok('doser', '/api/clear', pump=0)
    # Dosi da 0,1 ml, un secondo e mezzo: anche quelle devono accorgersi.
    c.w.fault[0] = 1; n = 0
    while c.pompa(0)['fault'] != 1 and n < 6: c.dose(0, .1); c.passa(3); n += 1
    c.vero('scollegata con dosi minime', c.pompa(0)['fault'] == 1); c.note.append(f'dosi minime: rilevata alla {n}ª'); c.w.fault[0] = 0; c.ok('doser', '/api/clear', pump=0)
    # Driver in corto a pompa ferma.
    a = c.vasca(1); c.w.fault[1] = 3; t = c.ora; c.aspetta('corto rilevato', 20, lambda: c.pompa(1)['fault'] == 3); c.aspetta('avviso', 60, lambda: any('Stacca subito' in x for x in c.avvisi())); c.note.append(f'driver in corto: avviso dopo {c.ora - t:.0f} s')
    c.passa(60); c.note.append(f'ma intanto escono {c.vasca(1) - a:.1f} ml: il software non può fermarla'); c.vero('continua davvero', c.vasca(1) - a > 3); c.w.fault[1] = 0
    # Avviso durante un guasto di rete: deve arrivare quando torna.
    c.ok('doser', '/api/clear', pump=1); n = len(c.avvisi()); c.w.notify_up = 0; c.w.fault[1] = 3; c.passa(300); c.w.fault[1] = 0; c.w.notify_up = 1; c.aspetta('avviso arrivato dopo', 60, lambda: len(c.avvisi()) > n)
    c.w.ina_dead[0] = 1; c.aspetta('sensore muto', 60, lambda: not c.stato()['ina']); c.aspetta('avviso sensore', 120, lambda: any('non risponde' in x for x in c.avvisi()))

@prova
def kh(nuova):
    # All-For-Reef in 200 litri: massimo del produttore, test a gocce, consumo ricavato dai ml usciti, tutto conservato al riavvio.
    c = nuova(speed=20).accendi('doser'); c.pronto(); c.programma(1, on=False); c.programma(0, on=False)
    c.ok('doser', '/api/liquid', pump=0, name='All-For-Reef', kind=12, label_max=25); c.ok('doser', '/api/litres', litres=200)
    p = c.pompa(0); b = {k: p[k] for k in ('rev', 'name', 'start', 'end', 'label_max')}
    c.vero('oltre 50 ml rifiutato', c.fai('doser', '/api/config', pump=0, **b, on=True, doses=8, daily=20, cap=51)[0] == 400)
    c.programma(0, on=True, doses=8, daily=20, cap=50); c.vero('litri ridotti rifiutati', c.fai('doser', '/api/litres', litres=150)[0] == 400)
    T = lambda: c.http('doser', '/api/tests')[1]['tests'][0]
    c.vero('valore assurdo rifiutato', c.fai('doser', '/api/tests', what=0, value=80)[0] == 400)
    c.corri(30000, 2500); c.ferma(); c.ok('doser', '/api/tests', what=0, value=8.0); a = c.vasca(); c.corri(100000, 2500); c.ferma(); c.ok('doser', '/api/tests', what=0, value=7.9); ml = c.vasca() - a
    t = T(); g = (t['rows'][1][0] - t['rows'][0][0]) / 86400; c.circa('consumo KH', t['use'], (.1 + ml * .056 / 2) / g, .04); c.note.append(f'usciti {ml:.1f} ml in {g:.1f} giorni; dose indicata {t["daily"]:.1f} ml'); c.vero('la dose non cambia da sola', c.pompa(0)['daily'] == 20)
    c.corrente('doser', 0); c.corrente('doser', 1); c.pronto(); c.vero('test conservati', len(T()['rows']) == 2)

@prova
def tasto(nuova):
    # Il tasto sulla scheda ferma la pompa anche con la rete intasata da un client muto.
    c = nuova(speed=8).accendi('doser'); c.pronto(); c.programma(1, on=False); c.dose(0, 3); c.passa(5); c.vero('gira', c.w.pin[0])
    m = socket.create_connection((IP['doser'], 80), 5); m.sendall(b'POST /api/dose HTTP/1.1\r\nHost: x\r\nContent-Length: 4000\r\n\r\n'); t = c.ora; c.w.button[0] = 1
    c.aspetta('ferma', 10, lambda: not c.w.pin[0]); c.note.append(f'ferma in {c.ora - t:.1f} s'); c.w.button[0] = 0; m.close(); c.passa(60); p = c.pompa(0)
    c.vero('non riparte', not c.w.pin[0] and not p['running']); c.vero(f'conto mai sotto il vero {p["counted"]}', c.vasca() - .02 <= p['counted'] < 1); c.note.append(f'ml veri {c.vasca():.2f} su 3')

def arresto(origine=None, intestazione=True):
    s = socket.create_connection((IP['doser'], 81), 5); s.sendall(('POST /stop HTTP/1.1\r\nHost: ' + IP['doser'] + ':81\r\n' + ('X-Coralchemy: 1\r\n' if intestazione else '') + (f'Origin: {origine}\r\n' if origine else '') + '\r\n').encode()); r = s.recv(400).decode(); s.close(); return r
@prova
def ferma_rapida(nuova):
    # "Ferma" con sei client lenti sul server delle pagine; altri siti e richieste senza intestazione non fermano nulla.
    c = nuova(speed=4).accendi('doser'); c.pronto(); c.programma(1, on=False); c.dose(0, 3); c.passa(3)
    M = [socket.create_connection((IP['doser'], 80), 5) for _ in range(6)]; [m.sendall(b'POST /api/dose HTTP/1.1\r\nHost: x\r\nContent-Length: 4000\r\n\r\n') for m in M]
    c.vero('sito estraneo respinto', '403' in arresto('http://altro.example') and '403' in arresto(None, False) and c.w.pin[0])
    t = c.ora; r = arresto('http://' + IP['doser']); c.aspetta('ferma', 10, lambda: not c.w.pin[0]); c.note.append(f'ferma in {c.ora - t:.2f} s'); c.vero('risposta alla pagina', '204' in r and 'Allow-Origin: http://' + IP['doser'] in r)
    [m.close() for m in M]; c.passa(60); p = c.pompa(0); c.vero(f'conto {p["counted"]}', c.vasca() - .02 <= p['counted'] < 1.5 and not p['running']); c.note.append(f'ml veri {c.vasca():.2f}, contati {p["counted"]:.2f}')

@prova
def sonde_spente(nuova):
    c = nuova(speed=40).accendi('doser', 'probes'); m = c.pronto()['minute']; c.programma(1, on=False); c.programma(0, daily=3, doses=3, start=m + 3, end=m + 18)
    c.aspetta('letture', 60, lambda: len(c.stato()['readings']) == 2); c.passa(120); c.corrente('probes', 0); c.passa(420); r = c.stato()['readings']; c.vero(f'letture vecchie {r[0]["age_s"]}', r[0]['age_s'] > 300)
    c.w.ph = 4; c.w.temp = 60; c.corrente('probes', 1); c.passa(540); c.ferma(); c.circa('ml veri con probes spente e poi assurde', c.vasca(), 3, .04)

def pacchetto(magic, nodo=b'probes', n=1, nome=b'pH', valore=8.0, boot=1, seq=1): return struct.pack('<III14sB', magic, boot, seq, nodo, n) + struct.pack('<14s6sBf', nome, b'', 2, valore) * max(1, min(n, 8))
@prova
def ostili(nuova):
    c = nuova(speed=20).accendi('doser', 'probes'); c.pronto(); c.programma(1, on=False); g = random.Random(7); u = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); u.bind((IP['casa'], 0)); c.passa(15)
    def manda(d, radio=True): u.sendto((bytes([int(c.w.router_ch)]) + d) if radio else d, (IP['doser'], 4771 if radio else 4770))
    c.dose(0, 3)
    for k in range(6000):
        t = g.random(); d = g.randbytes(g.randrange(0, 260)) if t < .3 else pacchetto(g.choice((MAGIC, NMAGIC, 0)), g.choice((b'probes', b'x' * 14, b'', b'\xff\xfe', b'<img src=x>')), g.choice((0, 1, 2, 8, 9, 255)), g.choice((b'pH', b'y' * 14, b'\n')), g.choice((8.0, float('nan'), float('inf'), 1e38)), g.randrange(4), g.randrange(2 ** 32))[:g.choice((250, 250, 40, 12))]
        manda(d, g.random() < .5)
        if k % 40 == 0: time.sleep(.001)
    for d in (b'{', b'[]', b'{"pump":99}', b'{"pump":0,"ml":-1,"id":"a"}', b'{"pump":0,"ml":1e9,"id":"b","confirm":9}', b'{"pump":0,"ml":"1","id":"c"}', b'{"pump":-1}', b'null', b'\x00' * 5000, b'{"a":' * 3000):
        for path in ('/api/dose', '/api/config', '/api/calibrate', '/api/tank', '/api/liquid', '/api/reset'): cod, _ = c.http('doser', path, d); c.vero(f'{path} {d[:20]} {cod}', cod in (400, 413))
    s = socket.create_connection((IP['doser'], 80)); s.sendall(b'GET /' + b'a' * 9000 + b' HTTP/1.1\r\n' + b'X: y\r\n' * 500 + b'\r\n'); s.close()
    j = c.ferma(); c.vero('mai riavviato', c.w.boots[0] == 1); c.circa('ml veri', c.vasca(), 3, .04); c.vero('lettura vera presente', any(r['node'] == 'probes' for r in j['readings'])); c.note.append(f"tabella: {len(j['nodes'])} nodi, {len(j['readings'])} letture, false comprese")
    c.passa(30); r = next(r for r in c.stato()['readings'] if r['node'] == 'probes' and r['name'] == 'pH'); c.note.append(f"dopo l'attacco pH mostrato {r['value']}, età {r['age_s']} s"); c.vero('la sonda vera torna a farsi sentire', r['age_s'] < 25 and r['value'] and abs(r['value'] - 8.1) < .3)

@prova
def falso_nodo(nuova):
    """Un solo messaggio ben fatto che si spaccia per le probes non deve zittire quelle vere."""
    c = nuova(speed=20).accendi('doser', 'probes'); c.pronto(); u = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); L = lambda: next(r for r in c.stato()['readings'] if r['node'] == 'probes' and r['name'] == 'pH')
    c.aspetta('sonda vera', 60, lambda: L()['age_s'] < 12); u.sendto(pacchetto(MAGIC, valore=3.0, boot=12345), (IP['doser'], 4770)); c.passa(1); c.note.append(f"mostrato {L()['value']} dopo il falso")
    c.passa(180); r = L(); c.vero(f"dopo 3 minuti ancora {r['value']}, età {r['age_s']} s: le probes vere sono ignorate", r['age_s'] < 25 and r['value'] > 7)

@prova
def client_lenti(nuova):
    c = nuova(speed=8).accendi('doser'); c.pronto(); c.programma(1, on=False); via = threading.Event(); aperti = [0]
    def lento(k):
        while not via.is_set():
            try:
                s = socket.create_connection((IP['doser'], 80), 5); aperti[0] += 1
                s.sendall([b'GET /api/st', b'POST /api/dose HTTP/1.1\r\nHost: x\r\nContent-Length: 4000\r\n\r\n', b'GET /log HTTP/1.1\r\n\r\n'][k % 3])
                for _ in range(40):
                    if via.wait(3 / 8): break
                    s.sendall(b'x')
                s.close()
            except OSError: time.sleep(.05)
    T = [threading.Thread(target=lento, args=(k,), daemon=True) for k in range(6)]
    c.dose(0, 1.5); a = c.ora; [t.start() for t in T]
    c.aspetta('spegnimento nonostante il blocco', 60, lambda: not c.w.pin[0]); c.circa('durata', c.ora - a, 22.5, 1.5); c.circa('ml veri', c.vasca(), 1.5, .03)
    via.set(); c.passa(60); via.clear(); s = socket.create_connection((IP['doser'], 80)); c.passa(.3); t = c.ora; c.http('doser', '/api/stop', {}, auth=False, attesa=60); c.note.append(f'una connessione aperta e muta, come le preparano i browser: risposta in {c.ora - t:.1f} s'); s.close()
    T = [threading.Thread(target=lento, args=(k,), daemon=True) for k in range(6)]; [t.start() for t in T]; tempi = []
    for _ in range(4):
        t = c.ora
        try: c.http('doser', '/api/stop', {}, auth=False, attesa=200); tempi.append(c.ora - t)
        except OSError: tempi.append(200)
    c.note.append(f'con 6 client lenti "Ferma" risponde in {max(tempi):.0f} s al peggio, {aperti[0]} connessioni'); via.set(); c.passa(20)
    c.vero(f'nessun riavvio, motivo {c.w.reason[0]:.0f}', c.w.boots[0] == 1); c.vero('torna veloce', c.stato()['fw'])

@prova
def aggiornamento(nuova):
    c = nuova(speed=40).accendi('doser'); c.pronto(); c.programma(1, on=False)
    def carica(img, auth=True, marca=True):
        b = b'--q\r\nContent-Disposition: form-data; name="f"; filename="a.bin"\r\nContent-Type: application/octet-stream\r\n\r\n' + img + b'\r\n--q--\r\n'
        return c.http('doser', '/update', b, auth, marca, tipo='multipart/form-data; boundary=q', attesa=100)[0]
    img = os.urandom(200000).replace(b'CRASH', b'')
    try: x = carica(img, auth='no')
    except OSError: x = 401
    c.vero(f'rifiutato senza password {x}', x == 401 and c.w.boots[0] == 1)
    c.dose(0, 2); c.passa(10); c.vero('caricato', carica(img) == 200); a = c.vasca(); c.passa(5); j = c.pronto(); c.vero('in prova', c.w.image[0] == 1 and '(in prova)' in c.log('doser'))
    c.circa('dose interrotta', c.vasca(), .7, .35); c.vero('il resto restituito', j['pumps'][0]['counted'] < 1.2); c.aspetta('confermato', 120, lambda: 'firmware nuovo confermato' in c.log('doser'))
    c.vero('caricato 2', carica(img) == 200); c.w.router_up = 0; c.w.image[0] = 0; c.passa(20); c.vero('in prova 2', c.w.image[0] == 1); c.aspetta('ritorno al precedente senza WiFi', 400, lambda: c.w.image[0] == 0); c.w.router_up = 1; c.pronto(sec=400)
    c.vero('caricato 3', carica(img + b'CRASH') == 200); c.passa(10); c.pronto(); c.vero('firmware che va in crash: torna il precedente', c.w.image[0] == 0); c.circa('contatore intatto', c.pompa(0)['used'], j['pumps'][0]['used'], .001)

@prova
def probes(nuova):
    c = nuova(speed=15).accendi('probes')
    c.pronto('probes'); cod, j = c.http('probes', '/api', auth=False, marca=False)
    c.vero('formato per Home Assistant', cod == 200 and set(j) == {'adc', 'temp', 'ph', 'v', 'span', 'ph_on', 'temp_on'}); c.circa('temperatura', j['temp'], 25.4, .5); c.circa('pH', j['ph'], 8.1, .16)
    # Elettrodo invecchiato: la taratura guidata a due buste deve ritrovare i valori veri.
    c.w.v7, c.w.v4 = 1.46, 1.95; c.w.ph_day = 0; c.passa(5); c.note.append(f"prima della taratura pH {c.http('probes', '/api')[1]['ph']}")
    c.ok('probes', '/api/cal/start'); c.vero('pH nascosto', c.http('probes', '/api')[1]['ph'] is None)
    for n, ph in ((1, 7), (2, 4)):
        c.w.bag = ph; c.vero('lettura non ferma rifiutata', n == 2 or c.fai('probes', '/api/cal/point', step=n, ph=ph)[0] in (200, 400)); c.aspetta(f'busta {ph}', 90, lambda: c.fai('probes', '/api/cal/point', step=n, ph=ph)[0] == 200)
    c.ok('probes', '/api/cal/save'); c.w.bag = 0; c.passa(5); c.circa('pH dopo', c.http('probes', '/api')[1]['ph'], 8.1, .03); c.corrente('probes', 0); c.corrente('probes', 1); c.pronto('probes'); c.passa(5); c.circa('taratura dopo il riavvio', c.http('probes', '/api')[1]['ph'], 8.1, .03)
    f = b'--q\r\nContent-Disposition: form-data; name="f"; filename="a.bin"\r\n\r\nx\r\n--q--\r\n'; c.vero('firmware da un altro sito rifiutato', c.http('probes', '/update', f, marca=False, tipo='multipart/form-data; boundary=q', origine='http://altro.example')[0] == 403 and c.w.boots[1] == 2)
    c.ok('probes', '/api/probe', key='temp', on=True, lo=24, hi=27, hyst=.3, minutes=2); c.w.temp = 29; c.aspetta('avviso caldo', 200, lambda: any('troppo alto' in a for a in c.avvisi())); c.w.temp = 25; c.aspetta('rientro', 60, lambda: any('rientrato' in a for a in c.avvisi()))
    c.w.ntc_open = 1; c.aspetta('sonda staccata', 120, lambda: any('Temperatura non leggibile' in a for a in c.avvisi())); c.w.ads_dead = 1; c.aspetta('convertitore muto', 60, lambda: c.http('probes', '/api')[1]['adc'] is False); c.vero('niente valori vecchi', c.http('probes', '/api')[1]['ph'] is None)
    c.w.ads_dead = c.w.ntc_open = 0; c.aspetta('di nuovo a posto', 120, lambda: c.http('probes', '/api')[1]['temp'])

@prova
def pagine(nuova):
    """Le pagine vere, caricate da fuori, in un browser vero: doser e probes si mostrano a vicenda e i comandi arrivano alla pompa."""
    c = nuova(speed=4).accendi('doser', 'probes', 'lamp'); c.pronto(); c.pronto('probes'); c.passa(25)
    T = os.path.expanduser('~/.cache/coralchemy-tools'); L = T + '/libs'; m = [os.path.join(d, f) for d, _, fs in os.walk(os.path.expanduser('~/.cache/ms-playwright')) for f in fs if f == 'chrome-headless-shell']
    if not m: c.note.append('saltata: manca Chromium'); return
    e = {**os.environ, 'H': m[0], 'LD_LIBRARY_PATH': L + '/usr/lib/x86_64-linux-gnu', 'XDG_DATA_HOME': L + '/usr/share', 'FONTCONFIG_PATH': L + '/etc/fonts', 'PW': T + '/js/node_modules/playwright-core', 'FOTO': c.dir}
    r = subprocess.run(['node', SIM + '/pages.cjs'], env=e, capture_output=True, text=True, timeout=120); c.note.append(' | '.join(r.stdout.strip().splitlines()))
    c.vero('browser: ' + r.stderr[:1500], r.returncode == 0); c.ferma(); c.circa('ml veri dalla pagina', c.vasca(), 1, .03)

def giorni(nuova, modo, giorni, semi):
    """Tempo a passi, un processo per seme. Nessun arco di 23 ore può superare il blocco, contando i ml veri."""
    c = nuova(mode=1); golden = c.dir; casi = []
    for s in semi:
        d = f'{golden}/seme{s}'; os.makedirs(d); [shutil.copy(golden + '/' + f, d) for f in os.listdir(golden) if f.startswith(('nvs', 'broker.'))]
        x = Casa(d, mode=1, seed=s, v=1e6, epoch0=1800172800); x.w.rate[1] = 3900; fine = (1 + giorni * 86400) * 1e6
        # Ogni seme ha la sua rete: gli indirizzi dei nodi sono fissi.
        casi.append((s, x, fine, subprocess.Popen(['unshare', '-n', 'sh', '-c', f'ip link set lo up; ip addr add {IP["doser"]}/24 dev lo; ip addr add {IP["portale"]}/24 dev lo; exec {OUT}/doser {d}'], env={**os.environ, 'SIM_WEEK': str(modo), 'SIM_UNTIL': str(fine)}, stdout=open(d + '/doser.log', 'w'), stderr=open(d + '/errori', 'w'))))
    peggio, tot, dosi, riavvii, male = 0, 0, 0, 0, []
    for s, x, fine, p in casi:
        p.wait(timeout=150); k = consegne(x.dir); c.vero(f'seme {s} arrivato in fondo ({x.w.v / 86400e6:.1f} giorni)', x.w.v >= fine * .999)
        for q, blocco in ((0, 8), (1, 6)):
            f = finestra(k, q, 23); peggio = max(peggio, f / blocco)
            if f > blocco * 1.01: male.append(f'seme {s} pompa {q + 1}: {f:.2f} ml in 23 ore, blocco {blocco}')
        tot += (x.w.tank[0] + x.w.tank[1]) / 1000; riavvii += int(x.w.boots[0]) - 1; dosi += len(re.findall(r': dose(?: manuale)? [\d.]+ ml, oggi', x.log('doser')))
        e = open(x.dir + '/errori').read()
        if 'crash' in e or 'watchdog' in e: male.append(f'seme {s}: {e[:80]}')
    c.note.append(f'{giorni} giorni x {len(semi)} semi: {dosi} dosi, {riavvii} riavvii, {tot:.0f} ml veri, arco di 23 ore peggiore {peggio * 100:.1f}% del blocco')
    if male: raise Rotto('; '.join(male[:4]))
@prova
def settimana(nuova): giorni(nuova, 1, 7, [int(s) for s in os.environ.get('SIM_SEMI', '1,2,3').split(',')])
@prova
def settimana_orologio(nuova): giorni(nuova, 2, 7, (11, 12))
@prova
def settimana_tutto(nuova): giorni(nuova, 3, 7, (21, 22, 23))
