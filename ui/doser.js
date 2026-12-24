// Interfaccia completa del dosatore. La carica il loader di "/" sull'ESP; se non arriva, l'ESP passa a /mini.
(async () => {
'use strict';
const BASE = (document.currentScript?.src || '').replace(/[^/]*$/, '');
const { t: tr, T, loc, tag, dom, follow, keep, picker, boot } = await import((BASE || './') + 'i18n.js'); await boot();
const CSS = `
@font-face{font-family:Forum;src:url(${BASE}fonts/forum-400.woff2) format("woff2");font-display:swap}
@font-face{font-family:Gelasio;font-weight:700;font-style:italic;src:url(${BASE}fonts/gelasio-700i.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Alegreya Sans";font-weight:400;src:url(${BASE}fonts/alegreya-sans-400.woff2) format("woff2");font-display:swap;size-adjust:108%}
@font-face{font-family:"Alegreya Sans";font-weight:700;src:url(${BASE}fonts/alegreya-sans-700.woff2) format("woff2");font-display:swap;size-adjust:108%}
:root{color-scheme:dark;--bg:#050b1e;--sf:#0c1530;--soft:#18244a;--ink:#f3ecdd;--mut:#9fabd0;--acc:#f2a541;--on:#0a1230;--bd:#22305c;--bad:#ff8a7d;--warn:#f7c26b}
*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:1.02rem/1.45 "Alegreya Sans","Segoe UI",sans-serif;font-feature-settings:"lnum";overflow-x:clip}
h1,h2,.n{font-family:Forum,Georgia,serif;font-weight:400;line-height:1.08;margin:0}h2{font-size:1.9rem;overflow-wrap:anywhere}h3{font-size:1.15rem;margin:1.7rem 0 .4rem}h4{font-size:1rem;margin:.9rem 0 .2rem}p{margin:.35rem 0;text-wrap:pretty}a{color:var(--acc)}
button,input,select{font:inherit;color:inherit}button{cursor:pointer;-webkit-tap-highlight-color:transparent}button:disabled{opacity:.45;cursor:default}:focus-visible{outline:3px solid var(--acc);outline-offset:3px}
.sea{position:relative;padding:calc(1.1rem + env(safe-area-inset-top)) 0 1.5rem;background:radial-gradient(90% 32rem at 50% 0,#0e2150,#050b1e00)}.sea.ko{background:radial-gradient(90% 32rem at 50% 0,#5a1420,#050b1e00)}.in{max-width:70rem;margin:auto;padding:0 1.25rem}
.top{display:flex;justify-content:space-between;align-items:center;gap:1rem;min-height:2.75rem}.top .n{font-size:1.35rem;letter-spacing:.01em}#st{text-align:right;color:var(--mut);font-size:.95rem;font-variant-numeric:tabular-nums}
h1{font-size:clamp(2.1rem,6vw,3.6rem);margin:1.1rem 0 .3rem;max-width:22ch;text-wrap:balance}#sub{color:#c3cef0;margin:0 0 1.3rem;min-height:1.45em;font-size:1.1rem}
#rd{display:flex;flex-wrap:wrap;gap:1rem 2.6rem}.rd{flex:1 1 9rem;max-width:20rem;text-align:left;padding:.6rem 0 .3rem;background:none;border:0;border-top:1px solid #ffffff2e;border-radius:0}@media(hover:hover){.rd:hover{border-top-color:var(--acc)}}
.rd b{display:block;font:400 clamp(2.5rem,9vw,3.6rem)/1.05 Forum,Georgia,serif;font-variant-numeric:tabular-nums;white-space:nowrap}.rd b i{font:400 1.1rem "Alegreya Sans",sans-serif;margin-left:.3rem;color:var(--mut)}.rd span{color:var(--mut)}.rd small{color:#ffb9ae;font-size:.92rem;display:block}.rd svg{display:block;width:100%;height:2.2rem;margin-top:.3rem}.rd path{fill:none;stroke:#7fb4ff;stroke-width:1.8;vector-effect:non-scaling-stroke;stroke-linejoin:round}.rd.old b{opacity:.45}
main{max-width:72rem;margin:auto;padding:0 1.25rem calc(5.5rem + env(safe-area-inset-bottom))}
#p{max-width:78rem;margin:1.2rem auto 0;display:grid;justify-items:center}.rw{position:relative;display:grid;grid-template-columns:repeat(var(--c),minmax(0,1fr));width:calc(100% * var(--c) / var(--n));max-width:calc(var(--c) * 25rem)}.rw canvas{position:absolute;inset:0 0 auto;width:100%;display:block;pointer-events:none}
@media(min-width:1000px){.sea.duo{display:grid;grid-template-columns:minmax(20rem,27rem) minmax(0,1fr);gap:0 3rem;align-items:center;max-width:84rem;margin:auto;padding-inline:2rem;min-height:calc(100vh - 6rem)}.duo .in{margin:0;padding:0;align-self:start}.duo #p{width:min(100%,(100vh - 15rem)*1.19*var(--k));margin:.5rem auto 0}.duo #rd{flex-direction:column;margin-top:2.2rem;gap:1.6rem}.duo .rd{flex:none;width:100%}.duo .rd svg{height:3.2rem}.duo h1{font-size:3.4rem;margin-top:3rem}.duo .top{flex-wrap:wrap}}
.u,.sheet{--l:#2fbf86}[data-c="1"]{--l:#ff9a3d}[data-c="2"]{--l:#4a9bff}[data-c="3"]{--l:#b57bf0}[data-c="4"]{--l:#d9c02e}[data-c="5"]{--l:#ff6b9d}[data-c="6"]{--l:#27c4d3}[data-c="7"]{--l:#d18f5f}
.u{position:relative;display:flex;flex-direction:column;align-items:center;padding:0 0 1.4rem;text-align:center;background:none;border:0;border-radius:24px}.u::before{content:"";width:100%;padding-top:var(--h)}.u::after{content:"";position:absolute;inset:auto 22% .5rem;height:2px;border-radius:2px;background:var(--l);opacity:0;transition:opacity .2s}@media(hover:hover){.u:hover::after{opacity:1}}.u:focus-visible{outline-offset:-6px}
.u>span{padding-inline:.4rem}.u .n{font-size:clamp(1.35rem,4.6vw,1.85rem);margin:.7rem 0 .2rem;overflow-wrap:anywhere}.u .v b,.u .v span{display:block}.u .v b{font-size:1.25rem;line-height:1.25}.u .v span,.u .w,.u .t{color:var(--mut);font-size:.96rem;line-height:1.4}.u .v{font-variant-numeric:tabular-nums}.u .t.lo{color:var(--warn);font-weight:700}.u.bad .w{color:var(--bad);font-weight:700}.u.off .v b{color:var(--mut)}.u.go .w{color:var(--ink);font-weight:700}.u.go .w::before{content:"";display:inline-block;width:.65rem;height:.65rem;margin-right:.45rem;border-radius:50%;background:var(--l);animation:go 1s ease-in-out infinite alternate}@keyframes go{to{opacity:.35;transform:scale(.7)}}
.u meter{display:none}.flat .u::before{padding-top:1rem}.flat .rw canvas{display:none}.flat .u meter{display:block;width:80%;height:.7rem}
.lng{justify-content:center!important;color:var(--mut);margin-top:1.4rem}.b{font-weight:700;min-height:3rem;padding:.45rem 1.15rem;border:1px solid var(--bd);border-radius:.9rem;background:var(--soft);color:var(--ink)}.pr{background:var(--acc);color:var(--on);border-color:transparent}.red{background:#c8372b;color:#fff;border-color:transparent}.ghost{background:none;border-style:dashed;width:100%;max-width:30rem;display:block;margin:1.4rem auto 1.8rem}.wide{width:100%;margin-top:.7rem}
@media(min-width:1100px){#dlg::backdrop{background:none}body:has(#dlg[open]) .sea{padding-right:29.5rem;max-width:none}body:has(#dlg[open]) .duo #rd,body:has(#dlg[open]) main,body:has(#dlg[open])>.halt{visibility:hidden}body:has(#dlg[open]) .sea.duo{grid-template-columns:minmax(14rem,18rem) minmax(0,1fr);gap:0 1.5rem}body:has(#dlg[open]) .duo h1{font-size:2.4rem}#dlg{box-shadow:-20px 0 60px #02061899}}
.pc{display:flex;gap:1rem;align-items:center;width:100%;text-align:left;padding:.8rem 1rem .8rem .6rem;border:1px solid var(--bd);border-radius:1.2rem;background:linear-gradient(120deg,var(--soft),#0e1a3c)}.pc canvas{flex:none;width:6rem;height:7.8rem}.pc b{display:block;font:400 1.5rem/1.1 Forum,Georgia,serif}.pc small{display:block;color:var(--mut);font-size:.95rem;margin:.3rem 0 .45rem}.pc em{font-style:normal;font-weight:700;color:var(--acc)}
.fl{display:flex;flex-wrap:wrap;gap:.5rem;margin:.9rem 0 .4rem}.fl button{min-height:2.75rem;padding:.3rem 1rem;border-radius:2rem;border:1px solid var(--bd);background:none;color:var(--mut)}.fl [aria-pressed=true]{background:var(--ink);color:var(--on);border-color:transparent;font-weight:700}
.pg{display:grid;gap:.8rem;grid-template-columns:repeat(auto-fill,minmax(8.6rem,1fr))}.pg button:active,.cp button:active,.pc:active,.b:active{transform:scale(.97)}.pg button{display:flex;flex-direction:column;align-items:center;text-align:center;padding:.9rem .5rem .8rem;border:1px solid var(--bd);border-radius:1.2rem;background:radial-gradient(circle at 50% 34%,#24346a,var(--soft) 62%);transition:transform .18s,border-color .18s}.pg canvas{width:6.4rem;height:8.4rem}.pg b{margin-top:.5rem;line-height:1.15}.pg small{color:var(--mut);font-size:.86rem;line-height:1.25;margin-top:.2rem}.pg [aria-current=true]{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc)}@media(hover:hover){.pg button:hover{border-color:var(--acc);transform:translateY(-3px)}}@media(prefers-reduced-motion:reduce){.pg button{transition:none}}
.cp{display:flex;gap:.55rem;overflow-x:auto;padding:.25rem .2rem .6rem;scrollbar-width:thin}.cp button{flex:none;display:grid;justify-items:center;gap:.25rem;padding:.4rem;min-width:4.6rem;border:2px solid var(--bd);border-radius:1rem;background:var(--soft);font-size:.82rem;line-height:1.15;color:var(--mut)}.cp [aria-checked=true]{border-color:var(--acc);color:var(--ink)}.cp canvas{width:4.2rem;height:5.4rem}.cp .ar canvas{height:2.8rem;border-radius:.6rem}.cp i{width:2.4rem;height:2.4rem;border-radius:50%;border:1px solid #ffffff40;box-shadow:inset -4px -5px 9px #0005,inset 4px 5px 8px #fff7}
.cr{display:grid;grid-template-columns:repeat(3,1fr);gap:.6rem;margin:.6rem 0}.cr label{display:grid;grid-template-columns:1fr;justify-content:stretch;justify-items:center;gap:.35rem;text-align:center;border:0;font-size:.92rem;color:var(--mut);align-content:end}.cr label input[type=color]{width:100%;max-width:none;flex:none;justify-self:stretch;min-width:0;height:3rem;padding:.25rem;border-radius:.9rem}
.halt{position:fixed;z-index:5;left:0;right:0;bottom:0;padding:.7rem 1rem calc(.7rem + env(safe-area-inset-bottom));background:linear-gradient(transparent,var(--bg) 45%);text-align:center;pointer-events:none}.halt .b{pointer-events:auto;width:100%;max-width:22rem;box-shadow:0 8px 26px #02061866}.sheet .halt{position:sticky;background:var(--sf);border-top:1px solid var(--bd)}
.offline #p,.offline #rd,.offline #nd,.offline .bd{filter:grayscale(1)}.offline #rd,.offline .bd,.offline .u>*{opacity:.6}.sea.ko h1{max-width:28ch}
#tw h2{font-size:1.5rem;margin:1.8rem auto .6rem;max-width:42rem}#tg{display:grid;gap:0 2rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));max-width:42rem;margin:auto}.tk1{display:flex;justify-content:space-between;align-items:baseline;gap:1rem;width:100%;padding:.75rem 0;text-align:left;background:none;border:0;border-top:1px solid var(--bd)}.tk1 b{font:400 1.6rem/1.1 Forum,Georgia,serif;font-variant-numeric:tabular-nums;white-space:nowrap}.tk1 small{display:block;color:var(--mut);font-size:.92rem}.tk1.due small{color:var(--warn)}
#ti p{margin:.5rem 0}#ti .big{font:400 1.7rem/1.2 Forum,Georgia,serif}#tc{display:block;width:100%;margin-top:1rem;font-size:13px}#tc text{fill:var(--mut)}#tl{list-style:none;padding:0;margin:0}#tl li{display:flex;justify-content:space-between;align-items:center;gap:1rem;border-bottom:1px solid var(--bd);min-height:3rem}
#nd{display:grid;gap:.7rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));max-width:42rem;margin:0 auto 1.5rem}#nd a{display:block;padding:.8rem 1.1rem;background:var(--sf);border:1px solid var(--bd);border-left:6px solid #4fc894;border-radius:18px;color:inherit;text-decoration:none}#nd a[data-v="1"]{border-left-color:var(--warn)}#nd a[data-v="2"]{border-left-color:var(--bad)}#nd a.old{opacity:.55;border-left-color:var(--mut)}#nd b,#nd span{display:block}#nd span{color:var(--mut)}#lf{display:flex;flex-wrap:wrap;gap:.6rem 1rem;align-items:center;max-width:42rem;margin:0 auto 1.2rem}#lf label{flex:1 1 16rem;margin:0}#nt{max-width:42rem;margin:1.6rem auto .5rem;font-size:1.5rem}
.st{list-style:none;padding:0;margin:.6rem 0;display:grid;gap:.15rem}.st li{display:flex;gap:.7rem;align-items:center;color:var(--mut);padding:.2rem 0}.st i{flex:none;display:grid;place-items:center;width:1.8rem;height:1.8rem;border-radius:50%;border:2px solid var(--bd);font-style:normal;font-size:.95rem}.st .ok i{background:var(--l);border-color:var(--l);color:#fff}.st .cu{color:var(--ink);font-weight:700}.st .cu i{border-color:var(--l)}
.msg:empty{display:none}.msg{color:var(--bad);font-weight:700}.msg.ok{color:#7fdcae}.warn{color:var(--warn);font-weight:700}#msg{max-width:42rem;margin:0 auto .8rem;padding:.7rem 1rem;background:var(--sf);border-radius:1rem}
dialog{color:var(--ink);background:var(--sf);border:0;padding:0}dialog::backdrop{background:#020618a6}
.sheet{position:fixed;inset:auto 0 0;width:100%;max-width:none;max-height:92dvh;margin:0;overflow:auto;overscroll-behavior:contain;border-radius:28px 28px 0 0}.sheet[open]{animation:up .24s ease-out}@keyframes up{from{transform:translateY(3rem);opacity:0}}
@media(min-width:800px){.sheet{inset:0 0 0 auto;width:28rem;height:100dvh;max-height:none;border-radius:28px 0 0 28px}#cd,#pk{width:min(52rem,92vw)}.sheet[open]{animation-name:side}@keyframes side{from{transform:translateX(3rem);opacity:0}}}
.hd{position:sticky;top:0;z-index:2;padding:1.1rem 1.25rem .8rem;background:var(--sf);border-bottom:3px solid var(--l)}.hd>div{display:flex;justify-content:space-between;align-items:center;gap:1rem}.bd{padding:.5rem 1.25rem calc(1.6rem + env(safe-area-inset-bottom))}.m{color:var(--mut)}
.row{display:flex;gap:.6rem;align-items:center;margin:.6rem 0}.row>input{flex:1}label{display:flex;justify-content:space-between;align-items:center;gap:1rem;min-height:3rem;margin:.35rem 0}label input{width:10rem;flex:none}
select{max-width:100%}input,select{background:var(--bg);border:1px solid var(--bd);border-radius:.8rem;padding:.5rem .75rem;min-height:3rem;font-size:16px}input[type=checkbox]{appearance:none;position:relative;width:3.2rem;min-height:1.8rem;height:1.8rem;padding:0;border-radius:1rem;background:var(--bd);cursor:pointer;transition:background .2s}input[type=checkbox]::after{content:"";position:absolute;top:.2rem;left:.25rem;width:1.3rem;height:1.3rem;border-radius:50%;background:#fff;transition:transform .2s}input[type=checkbox]:checked{background:var(--acc)}input[type=checkbox]:checked::after{transform:translateX(1.3rem)}
.ch{position:relative;height:8.5rem;margin:.9rem 0 .2rem;display:flex;align-items:flex-end;gap:2px;border-bottom:1px solid var(--mut);touch-action:pan-y}.ch>i{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;gap:2px;cursor:pointer}.ch>i.s{background:var(--soft)}.ch b{display:block;background:var(--l);border-radius:4px 4px 0 0}.ch b+b{border-radius:0}.ch b.h{background:var(--ink)}
.mx{position:absolute;left:0;right:0;border-top:2px dashed var(--mut);pointer-events:none}.mx span{position:absolute;right:0;bottom:.2rem;font-size:.85rem;color:var(--mut)}.ax{display:flex;justify-content:space-between;color:var(--mut);font-size:.9rem}.lg{display:flex;gap:1.1rem;font-size:.95rem}.lg span::before{content:"";display:inline-block;width:.7rem;height:.7rem;border-radius:3px;margin-right:.4rem;background:var(--l)}.lg span+span::before{background:var(--ink)}#hr,#cr{min-height:1.45em;font-variant-numeric:tabular-nums}
summary{cursor:pointer;padding:.7rem 0;font-weight:700}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:.35rem 0;border-bottom:1px solid var(--bd);font-weight:400}td:first-child,th:first-child{text-align:left}pre{white-space:pre-wrap;overflow-wrap:anywhere;color:var(--mut);font-size:.85rem}
.dz{margin-top:2rem;padding-top:.6rem;border-top:1px solid var(--bd);display:grid;gap:.6rem}
#cs{display:block;width:100%;touch-action:pan-y;font-size:13px;overflow:visible}#cs text{fill:var(--mut)}#cs .g{stroke:var(--bd)}#cs .ln{fill:none;stroke:var(--acc);stroke-width:2.2;stroke-linejoin:round}#cs .cu{stroke:var(--ink)}#cs .nm{fill:var(--ink);font-size:14px}#cs .tk{fill:var(--l,#2f9e6e)}
#ask{width:min(27rem,calc(100% - 2rem));margin:auto;padding:1.5rem;border-radius:26px 26px 12px 26px;border:1px solid var(--bd)}#ask p{font-size:1.15rem;margin:.6rem 0 1.4rem}#ask .bs{display:flex;gap:.7rem;justify-content:flex-end}
#ask.hard{background:#5b1018;color:#fff;border:3px solid #ff8a7d}#ask.hard .bs{flex-direction:column-reverse}#ask.hard .b{width:100%}#ask.hard #no{background:#fff;color:#3a0a10}#ask.hard #yes{background:none;color:#fff;border:2px solid #ff8a7d}#ask.hard :focus-visible{outline-color:#fff}
.err{max-width:28rem;margin:22vh auto;padding:1rem;text-align:center}@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}.run .dr{opacity:1}}
@media(max-width:420px){label input{width:8.5rem}}`;

const KINDS = [tr('Altro'), tr('Nitrato'), tr('Fosfato'), tr('Nitrato e fosfato'), tr('Carbonio (etanolo, aceto, NOPOX e simili)'), tr('Carbonio con nutrienti'), tr('Aminoacidi'), tr('Calcio'), tr('Alcalinità (KH)'), tr('Magnesio'), tr('Kalkwasser'), tr('Oligoelementi'), tr('All-For-Reef (tutto in uno)')];
const HTML = `
<header class="sea" id="sea"><div class="in"><div class="top"><span class="n">Dosatore</span><p id="st" role="status"></p></div><h1 id="hl"></h1><p id="sub"></p><div id="rd"></div></div><div id="p"></div></header>
<main><p class="msg" id="msg" role="alert"></p><button class="b ghost" id="add">Aggiungi una pompa</button><form id="lf" novalidate><label>Litri netti della vasca<input id="lt" type="text" inputmode="decimal"></label><button class="b" data-cmd>Salva</button></form><section id="tw" hidden><h2>Test dell'acqua</h2><div id="tg"></div></section><h2 id="nt" hidden>Altri dispositivi</h2><nav id="nd" aria-labelledby="nt"></nav>
<details id="lgd"><summary>Registro</summary><pre id="log"></pre></details><p><a href="/wifi">WiFi e interfaccia</a> · <a href="/mini">Pagina minima</a> · <span class="m" id="fw"></span></p><p class="m">Coralchemy di MadeinTaly, AGPL-3.0. <a href="https://github.com/MadeinTaly/Coralchemy">Codice sorgente</a></p></main>
<div class="halt"><button class="b red" data-halt>Ferma le pompe</button></div>
<dialog class="sheet" id="dlg" aria-labelledby="dn"><div class="hd"><div><h2 id="dn"></h2><button class="b" data-close>Chiudi</button></div><p class="msg" id="om" hidden></p><p class="msg" id="dmsg" role="alert"></p></div><div class="bd"><p id="dw" class="m"></p><button class="b wide" id="clear">Guasto risolto</button><button class="b pr wide" id="reon">Riaccendi il programma</button>
<div id="gd"><ol class="st" id="gs"></ol><p id="gt"></p></div>
<section data-g=""><h3>Dose manuale</h3><div class="row"><input id="man" type="text" inputmode="decimal" placeholder="ml" aria-label="Millilitri da dosare"><button class="b pr" id="dose">Dosa ora</button></div><p class="m" id="free"></p></section>
<section data-g="3"><h3>Tanica</h3><p id="tk" class="m"></p><form id="tf" novalidate><label>Capienza (ml)<input name="size" type="text" inputmode="decimal"></label><label>Restano (ml)<input name="left" type="text" inputmode="decimal"></label><div class="row"><button class="b" style="flex:1" data-cmd>Salva</button><button class="b pr" style="flex:1" type="button" id="full">Segna come piena</button></div></form></section>
<section data-g="2"><h3>Liquido</h3><button class="pc" id="pp" hidden aria-haspopup="dialog"><canvas id="pv" aria-hidden="true"></canvas><span><b id="pn"></b><small id="pt"></small><em>Scegli dalla vetrina</em></span></button><label>Cosa dosa<select id="kd" style="width:12.5rem">${KINDS.map((k, i) => `<option value="${i}">${k}</option>`).join('')}</select></label><label>Nome<input id="lq" maxlength="24" autocomplete="off" style="width:12.5rem"></label><label>Massimo in etichetta (ml ogni 100 litri al giorno)<input id="lm" type="text" inputmode="decimal"></label><p class="m">Copialo dal flacone. 0 se non c'è.</p><form id="ef" novalidate hidden><label id="el"><span></span><input id="ev" type="text" inputmode="decimal"></label><button class="b wide" data-cmd>Salva effetto</button></form><div class="row"><button class="b" style="flex:1" id="liq">Ho cambiato liquido</button><button class="b" style="flex:1" id="ren">Correggi nome o etichetta</button></div></section>
<section data-g="2"><h3>Programma</h3><form id="f" novalidate><label id="onl">Attivo<input type="checkbox" name="on"></label><label>Totale in un giorno (ml)<input name="daily" type="text" inputmode="decimal"></label><label>Diviso in quante volte<input name="doses" type="text" inputmode="numeric"></label><label>Prima dose<input name="start" type="time"></label><label>Fino alle<input name="end" type="time"></label><p class="m" id="carb" hidden>Per il carbonio conviene dividere in 4-8 dosi nelle ore di luce. <button class="b" type="button" id="six">Dividi in 6</button></p><label>Blocco di sicurezza (ml in un giorno)<input name="cap" type="text" inputmode="decimal"></label><p id="hint" hidden></p><p id="each" role="status"></p><p class="warn" id="dirty" hidden>Modifiche non salvate</p><button class="b pr wide" data-cmd>Salva programma</button></form></section>
<section data-g=""><h3>Ultimi 30 giorni</h3><div class="lg"><span>Programmate</span><span>Manuali</span></div><p id="hr" role="status"></p><div class="ch" id="ch" tabindex="0" role="group" aria-label="Millilitri al giorno. Frecce per cambiare giorno."></div><div class="ax"><span id="h0"></span><span>Oggi</span></div><details><summary>Tabella</summary><table><thead><tr><th>Giorno<th>Programmate, ml<th>Manuali, ml<tbody id="ht"></table></details></section>
<section data-g="01"><h3>Pompa e taratura</h3><button class="pc" id="mp" hidden aria-haspopup="dialog"><canvas id="mv" aria-hidden="true"></canvas><span><b id="mn"></b><small id="mt"></small><em>Scegli il modello</em></span></button><p id="cal" class="m"></p><p class="m" id="how">Metti l'uscita del tubo in un bicchiere graduato, o su una bilancia: con acqua 1 grammo è 1 ml. Fai girare e scrivi quanti ml sono usciti.</p><button class="b wide" id="svc"></button><div class="row" id="mr"><input id="meas" type="text" inputmode="decimal" placeholder="ml misurati" aria-label="Millilitri misurati"><button class="b" id="cals">Salva misura</button></div></section>
<section data-g="" id="as" hidden><h3>Aspetto</h3><form id="af" novalidate><input type="hidden" id="lb"><input type="hidden" id="la"><input type="hidden" id="lc"><p class="m">Provalo: le pompe cambiano subito, si salva col pulsante.</p><h4 id="hb">Flacone</h4><div class="cp" id="cb" role="radiogroup" aria-labelledby="hb"></div><div id="aw"><h4 id="ha">Illustrazione</h4><div class="cp" id="ca" role="radiogroup" aria-labelledby="ha"></div></div><h4 id="hc">Coperchio della pompa</h4><div class="cp" id="cc" role="radiogroup" aria-labelledby="hc"></div><label>Uscita del tubo<select id="lo" name="outlet" style="width:12.5rem"></select></label><div class="cr"><label>Etichetta<input id="li" type="color"></label><label>Liquido<input id="ll" type="color"></label><label>Rotore<input id="lr" type="color"></label></div><label id="gw">Foto dell'etichetta (indirizzo)<input id="lg" type="url" placeholder="https://" autocomplete="off"></label><div class="row"><button class="b pr" style="flex:1" data-cmd>Salva aspetto</button><button class="b" style="flex:1" type="button" id="l0">Aspetto di base</button></div></form>
<details id="lyd"><summary>YAML di tutte le pompe</summary><p class="m">Cambia solo il disegno, mai le dosi.</p><textarea id="ly" rows="10" spellcheck="false" aria-label="Aspetto in YAML" style="width:100%;box-sizing:border-box;font:.9rem/1.45 monospace;padding:.7rem;border:1px solid var(--bd);border-radius:.8rem;background:var(--soft);color:var(--ink)"></textarea><div class="row"><button class="b" style="flex:1" id="lya">Applica</button><button class="b" style="flex:1" id="lyo">Apri file</button><button class="b" style="flex:1" id="lys">Scarica</button></div><input id="lyf" type="file" accept=".yaml,.yml" hidden></details></section>
<button class="b wide" id="skip"></button><button class="b wide" id="all">Vedi tutte le impostazioni</button>
<section data-g="" class="dz"><button class="b" id="reset">Azzera il conteggio del blocco</button><button class="b" id="del">Togli questa pompa</button></section></div><div class="halt"><button class="b red" data-halt>Ferma le pompe</button></div></dialog>
<dialog class="sheet" id="cd" aria-labelledby="cn"><div class="hd"><div><h2 id="cn"></h2><button class="b" data-close>Chiudi</button></div></div><div class="bd"><p id="cr" role="status"></p><svg id="cs" tabindex="0" role="img" aria-label="Andamento degli ultimi 3 giorni con le dosi. Frecce per scorrere."></svg></div></dialog>
<dialog class="sheet" id="td" aria-labelledby="tn"><div class="hd"><div><h2 id="tn"></h2><button class="b" data-close>Chiudi</button></div><p class="msg" id="tmsg" role="alert"></p></div><div class="bd"><form id="ta" novalidate><div class="row"><input id="tv" type="text" inputmode="decimal" aria-label="Valore misurato"><button class="b pr" data-cmd>Salva test</button></div></form>
<div id="ti"></div><svg id="tc" role="img" aria-label="Andamento dei test"></svg><h3>Promemoria</h3><form id="te" novalidate><label>Rifai il test ogni (giorni, 0 = mai)<input id="tq" type="text" inputmode="numeric"></label><button class="b wide" data-cmd>Salva promemoria</button></form><h3>Registro</h3><ul id="tl"></ul></div></dialog>
<dialog class="sheet" id="pk" aria-labelledby="kn"><div class="hd"><div><h2 id="kn">Che cosa dosi?</h2><button class="b" data-close>Chiudi</button></div></div><div class="bd"><div class="fl" id="kf"></div><div class="pg" id="kg"></div><p class="m" id="kl"></p></div></dialog>
<dialog id="ask" aria-labelledby="aq"><h2 id="at"></h2><p id="aq"></p><div class="bs"><button class="b" id="no" autofocus>Annulla</button><button class="b pr" id="yes"></button></div></dialog>`;

const $ = s => document.querySelector(s), FAULT = ['', tr('Pompa scollegata: non assorbe corrente'), tr('Pompa bloccata: assorbe troppa corrente'), tr('PERICOLO: la pompa può girare da sola. Stacca subito i 12 V e togli il tubo dalla vasca')];
const num = (v, d = 2, m = 0) => v.toLocaleString(tag(), { maximumFractionDigits: d, minimumFractionDigits: m, useGrouping: false });
// Virgola e punto sono entrambi decimali; vuoto o altro = null.
const dec = el => { const t = el.value.trim().replace(',', '.'); return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? +t : null; };
const need = (el, what) => { const v = dec(el); if (v == null) { say(T`Scrivi un numero: ${what}`); el.focus(); } return v; };
const cmd = (el, off) => { el.disabled = off || fails > 1; };
const two = n => String(n).padStart(2, '0'), hm = m => two(m / 60 | 0) + ':' + two(m % 60), cut = s => s[0].toUpperCase() + s.slice(1);
const ago = s => s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + tr(' min') : Math.round(s / 3600) + tr(' ore');
const dd = i => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - i); return d.toLocaleDateString(tag(), { day: '2-digit', month: '2-digit' }); };
const when = t => new Date(t * 1000).toLocaleString(tag(), { weekday: 'short', hour: '2-digit', minute: '2-digit' });
let S, dlg, cdlg, sel = -1, D = null, day = 0, seen = '', ser = { cols: [], rows: [], doses: [] }, ck = '', cx = null, busyWas = false, fails = 0, okAt = Date.now(), dirty = new Set(), rev, guide = false, skipped = new Set(), reon = -1;

// ---------- comandi ----------
function ask(j) {
  const a = $('#ask'), y = $('#yes');
  a.className = j.serious ? 'hard' : '';
  $('#at').textContent = j.serious ? tr('Attenzione') : tr('Confermi?');
  $('#aq').textContent = j.question; y.textContent = j.action || tr('Procedi');
  y.disabled = !!j.serious;  // non si accetta con un doppio tocco
  const t = j.serious && setTimeout(() => y.disabled = false, 2000);
  a.returnValue = ''; a.showModal(); $('#no').focus();
  return new Promise(r => a.onclose = () => { clearTimeout(t); r(a.returnValue == 'yes'); });
}
function say(t, ok) { const m = $('#td').open ? $('#tmsg') : dlg.open ? $('#dmsg') : $('#msg'); m.className = 'msg' + (ok ? ' ok' : ''); m.textContent = t; }
// Arresto immediato sulla porta dedicata, poi quello normale per aggiornare la pagina.
const fast = () => { fetch(`http://${location.hostname}:81/stop`, { method: 'POST', headers: { 'X-Coralchemy': '1' } }).catch(() => {}); };
async function post(u, b = {}, okText = '', lost = tr('Dosatore non raggiungibile: comando non confermato')) {
  say('');
  try {
    for (;;) {
      const r = await fetch(u, { method: 'POST', headers: { 'X-Coralchemy': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
      const t = await r.text(); let j = {};
      try { j = JSON.parse(t); } catch (e) { /* risposta non JSON: si mostra il testo */ }
      if (r.status == 409 && j.confirm > (b.confirm || 0)) { if (!await ask(j)) return false; b.confirm = j.confirm; continue; }
      if (!r.ok) throw Error(j.error || (r.status == 401 ? tr('Password richiesta: utente admin') : t || tr('Errore ') + r.status));
      break;
    }
    await load(); say(okText, true); return true;
  } catch (e) { say(cut(e instanceof TypeError ? lost : e.message)); return false; }
}
const conf = (p, x) => ({ pump: sel, rev: p.rev, name: p.name, on: p.on, daily: p.daily, doses: p.doses, start: p.start, end: p.end, label_max: p.label_max, cap: p.cap, ...x });

// ---------- stato ----------
// Fascia oraria: inizio uguale a fine = tutto il giorno.
const span = (a, b) => (b - a + 1440) % 1440 || 1440, mins = t => { const [h, m] = t.split(':'); return h * 60 + +m; };
const wait = p => { let b = 1441; for (let k = 0; k < p.doses; k++) { const s = (p.start + Math.floor(k * span(p.start, p.end) / p.doses)) % 1440; b = Math.min(b, (s - S.minute + 1439) % 1440 + 1); } return b; };
const at = m => hm((S.minute + m) % 1440);
const status = p => p.fault ? FAULT[p.fault] : p.running ? T`In funzione, ancora ${p.left_s} s` : !p.flow ? tr('Da tarare') : !p.cap ? tr('Imposta il massimo') : !p.on ? tr('Programma spento') : S.time_ok ? T`Prossima dose alle ${at(wait(p))}` : tr('In attesa dell\'ora');
const low = p => p.tank && p.tank_left <= p.tank / 10;
function tank(p) {
  if (!p.tank) return '';
  if (p.tank_left < 1) return tr('Tanica stimata vuota: la pompa può spingere aria');
  const d = p.on && p.daily ? Math.floor(p.tank_left / p.daily) : null;
  return T`Restano ${num(p.tank_left, 0)} di ${num(p.tank, 0)} ml` + (d == null ? '' : d < 1 ? tr(', meno di un giorno') : `, ${d} ${d == 1 ? tr('giorno') : tr('giorni')}`);
}
const OFF = [tr('Nessun contatto dalle '), tr('Il programma può continuare da solo. Per fermare le pompe stacca i 12 V.')], since = () => { const d = new Date(okAt); return two(d.getHours()) + ':' + two(d.getMinutes()); };
function headline() {
  const off = fails > 1, P = S.pumps, bad = P.find(p => p.fault), run = P.find(p => p.running), lo = P.filter(low), cal = P.filter(p => p.cal_days > 30), on = P.filter(p => p.on);
  const nx = on.slice().sort((a, b) => wait(a) - wait(b))[0];
  $('#sea').classList.toggle('ko', !!bad && !off); $('#sea').classList.toggle('duo', P.length < 3); $('#p').style.setProperty('--k', P.length / 2);
  $('#hl').textContent = off ? OFF[0] + since() : bad ? T`${bad.name}: guasto` : run ? T`Sto dosando: ${run.name}` : !S.time_ok ? tr('Dosaggio fermo') : nx ? T`Prossima dose alle ${at(wait(nx))}` : tr('Nessun programma attivo');
  $('#sub').textContent = off ? OFF[1] : bad ? FAULT[bad.fault] : !S.time_ok ? tr('Non conosco l\'ora: riparto da solo appena arriva da internet.') : lo.length ? T`Tanica quasi vuota: ${lo.map(p => p.name).join(', ')}` : cal.length ? T`Taratura da rifare: ${cal.map(p => p.name).join(', ')}` : run ? T`Ancora ${run.left_s} s` : nx ? `${nx.name}, ${num(nx.daily / nx.doses)} ml` : tr('Tocca una pompa per impostarla.');
}
const key = r => r.node + '/' + r.name;
function reads() {
  const g = $('#rd'), R = S.readings || [];
  while (g.children.length > R.length) g.lastChild.remove();
  while (g.children.length < R.length) { g.insertAdjacentHTML('beforeend', '<button class="rd" aria-haspopup="dialog"><span></span><b></b><small></small><svg viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true"><path/></svg></button>'); const i = g.children.length - 1; g.lastChild.onclick = () => openChart(key(S.readings[i])); }
  R.forEach((r, i) => {
    const e = g.children[i], [n, v, a, s] = e.children, old = r.age_s > 60, ko = r.value == null, c = ser.cols.indexOf(key(r));
    e.classList.toggle('old', old || ko); n.textContent = tr(r.name); v.textContent = ko ? '—' : num(r.value, r.dec, r.dec);
    if (r.unit && !ko) { const u = document.createElement('i'); u.textContent = r.unit; v.append(u); }
    a.textContent = old ? T`Nessun dato da ${ago(r.age_s)}, le pompe continuano` : ko ? tr('Sensore guasto') : '';
    s.firstChild.setAttribute('d', c < 0 ? '' : line(c, 300, 3, 37).d);
  });
}
function nodes() {
  const g = $('#nd'), N = (S.nodes || []).filter(n => /^(\d{1,3}\.){3}\d{1,3}$/.test(n.ip)); $('#nt').hidden = !N.length;
  while (g.children.length > N.length) g.lastChild.remove(); while (g.children.length < N.length) g.insertAdjacentHTML('beforeend', '<a><b></b><span></span></a>');
  N.forEach((n, i) => { const e = g.children[i], old = n.age_s > 60; e.href = `http://${n.ip}/`; e.className = old ? 'old' : ''; e.dataset.v = n.level; e.firstChild.textContent = n.title || n.node; e.lastChild.textContent = old ? tr('Nessun contatto da ') + ago(n.age_s) : n.text || [tr('Tutto a posto'), tr('Da controllare'), tr('Problema')][n.level] || ''; });
}
// Percorso di una colonna; oltre 30 minuti senza campioni la linea si interrompe.
function line(c, w, y0, y1, x0 = 0) {
  const pts = ser.rows.filter(r => r[c + 1] != null); if (pts.length < 2) return { d: '', pts };
  const t1 = pts.at(-1)[0], t0 = Math.min(pts[0][0], t1 - 3600), vs = pts.map(p => p[c + 1]); let lo = Math.min(...vs), hi = Math.max(...vs); const pad = Math.max((hi - lo) * .12, .05); lo -= pad; hi += pad;
  const x = t => x0 + (t - t0) / (t1 - t0) * (w - x0), y = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
  return { pts, lo, hi, t0, t1, x, y, d: pts.map((p, i) => (i && p[0] - pts[i - 1][0] < 1800 ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[c + 1]).toFixed(1)).join('') };
}
// ---------- test dell'acqua ----------
let W = null, wi = 0;
const days = t => Math.floor((S.now - t) / 86400), dago = t => { const d = days(t); return d < 1 ? tr('oggi') : d == 1 ? tr('ieri') : T`${d} giorni fa`; }, tdlg = () => $('#td');
async function loadTests() { try { W = (await (await fetch('/api/tests')).json()).tests; tests(); } catch (e) { /* firmware senza registro: la sezione resta nascosta */ } }
function tests() {
  if (!W || !S) return; $('#tw').hidden = false; const g = $('#tg');
  if (!g.children.length) { g.innerHTML = W.map(() => '<button class="tk1" aria-haspopup="dialog"><span><span></span><small></small></span><b></b></button>').join(''); [...g.children].forEach((e, i) => e.onclick = () => { wi = i; $('#tv').value = ''; $('#tmsg').textContent = ''; $('#tq').value = W[i].every; tdlg().showModal(); testPanel(); }); }
  W.forEach((t, i) => { const e = g.children[i], l = t.rows.at(-1); e.querySelector('span span').textContent = t.name; e.classList.toggle('due', !!(l && t.every && days(l[0]) >= t.every)); e.querySelector('small').textContent = !l ? tr('Nessun test') : e.classList.contains('due') ? T`Da rifare, ultimo ${dago(l[0])}` : T`Ultimo ${dago(l[0])}`; e.querySelector('b').textContent = l ? `${num(+l[1], t.dec, t.dec)} ${t.unit}` : '+'; });
}
function testPanel() {
  const t = W[wi], R = t.rows, p = S.pumps[t.pump], box = $('#ti'), u = t.unit; $('#tn').textContent = t.name; $('#tv').placeholder = u; box.replaceChildren();
  const say2 = (s, c) => { const e = document.createElement('p'); e.textContent = s; if (c) e.className = c; box.append(e); };
  if (R.length > 1) { const [a, b] = R.slice(-2), v = b[1] - a[1], n = (b[0] - a[0]) / 86400; say2(Math.abs(v) < 10 ** -t.dec / 2 ? tr('Stabile') : `${v > 0 ? tr('Salito') : tr('Sceso')} di ${num(Math.abs(v), t.dec, t.dec)} ${u}`, 'big'); say2(T`in ${num(n, 0)} giorni, dal ${new Date(a[0] * 1000).toLocaleDateString(tag())}.`, 'm'); }
  if (p && t.use != null) {
    say2(T`La vasca consuma circa ${num(t.use, t.dec + 1)} ${u} al giorno.`); const now = p.daily, d = t.daily;
    say2(Math.abs(d - now) < now * .05 ? T`La dose attuale di ${p.name}, ${num(now)} ml al giorno, va bene.` : T`Per tenerlo fermo: ${p.name} da ${num(now)} a circa ${num(d, 1)} ml al giorno. È un'indicazione: decidi tu e cambiala dal programma, poi rifai il test.`, 'warn'); if (t.note) say2(t.note, 'm');
    const b = document.createElement('button'); b.className = 'b wide'; b.textContent = T`Apri ${p.name}`; b.onclick = () => { tdlg().close(); open(t.pump); }; box.append(b);
  } else if (p) say2(t.why || tr('Con due test distanti almeno un giorno calcolo il consumo e la dose che lo copre.'), 'm');
  say2(tr('Misura sempre alla stessa ora, poco prima di una dose: i confronti sono più affidabili.'), 'm');
  const L = $('#tl'); L.replaceChildren(...R.slice().reverse().map(r => { const li = document.createElement('li'), s = document.createElement('span'), x = document.createElement('button'); s.textContent = `${new Date(r[0] * 1000).toLocaleDateString(tag(), { day: 'numeric', month: 'short' })}: ${num(+r[1], t.dec, t.dec)} ${u}`; x.className = 'b'; x.textContent = tr('Elimina'); x.onclick = () => post('/api/tests', { what: wi, remove: r[0] }, tr('Test eliminato')).then(ok => ok && loadTests().then(testPanel)); li.append(s, x); return li; }));
  const g = $('#tc'), w = g.clientWidth || 340, H = 130; if (R.length < 2) { g.style.height = 0; g.innerHTML = ''; return; }
  const v = R.map(r => +r[1]), lo = Math.min(...v), hi = Math.max(...v), pad = Math.max((hi - lo) * .2, 10 ** -t.dec), t0 = R[0][0], t1 = R.at(-1)[0], X = a => 44 + (a - t0) / (t1 - t0 || 1) * (w - 56), Y = a => 12 + (hi + pad - a) / (hi - lo + 2 * pad) * (H - 24);
  g.style.height = H + 18 + 'px'; g.setAttribute('viewBox', `0 0 ${w} ${H + 18}`); g.innerHTML = `<text x="38" y="${Y(hi) + 4}" text-anchor="end">${num(hi, t.dec, t.dec)}</text>${hi > lo ? `<text x="38" y="${Y(lo) + 4}" text-anchor="end">${num(lo, t.dec, t.dec)}</text>` : ''}<path d="${R.map((r, i) => (i ? 'L' : 'M') + X(r[0]).toFixed(1) + ' ' + Y(+r[1]).toFixed(1)).join('')}" fill="none" stroke="#f2a541" stroke-width="2.2"/>${R.map(r => `<circle cx="${X(r[0]).toFixed(1)}" cy="${Y(+r[1]).toFixed(1)}" r="4.5" fill="#f2a541" stroke="#0c1530" stroke-width="2"/>`).join('')}<text x="44" y="${H + 14}">${new Date(t0 * 1000).toLocaleDateString(tag(), { day: 'numeric', month: 'short' })}</text><text x="${w - 12}" y="${H + 14}" text-anchor="end">${new Date(t1 * 1000).toLocaleDateString(tag(), { day: 'numeric', month: 'short' })}</text>`;
}

// ---------- pompe in 3D ----------
const calm = matchMedia('(prefers-reduced-motion:reduce)'), wideQ = matchMedia('(min-width:800px)');
let stage = null, LK = null, models = [], dirty3 = true, px = 0, py = 0, tx = 0, ty = 0;
import((BASE || './') + 'look.js').then(m => { LK = m; lookInit(); return import((BASE || './') + 'pump3d.js'); }).then(m => { stage = m.createStage(() => { dirty3 = true; }); $('#p').style.setProperty('--h', stage.ratio * 100 + '%'); feed(); requestAnimationFrame(frame); return Promise.all([document.fonts.load('700 40px "Alegreya Sans"'), document.fonts.load('italic 700 40px Gelasio')]).then(() => { models.forEach(m => m.text = ''); feed.j = ''; feed(); }); }).catch(e => { console.warn('3D non disponibile', e); $('#p').classList.add('flat'); });
const perRow = n => !wideQ.matches ? Math.min(n, 2) : n <= 4 ? n : n <= 6 ? 3 : 4;
let preview = null, shelf = 'Tutti';  // preview: aspetto provato e non ancora salvato, della sola pompa aperta
const CP = [['#cb', '#lb', 'BOTTLES'], ['#ca', '#la', 'ARTS'], ['#cc', '#lc', 'COVERS']], DYE = { clear: '#f4f5f2', smoke: '#5d564c', purple: '#8f86ea', red: '#e8637a', green: '#4fcfa2', yellow: '#eddb4a' };
const CAL = () => T`${(S.cal_s || 180) / 60} minuti`, DYES = c => DYE[c] || '#f4f5f2';
const lookNow = () => LK.look({ name: preview?.name ?? S.pumps[sel].name, look: { bottle: $('#lb').value, art: $('#la').value, ink: $('#li').value, image: $('#lg').value.trim(), cover: $('#lc').value, outlet: $('#lo').value, rotor: $('#lr').value, liquid: $('#ll').value } }, sel);
const lookClean = () => { preview = null; for (const x of $('#af').querySelectorAll('input,select')) dirty.delete(x); };
function lookTry() { preview = { i: sel, name: preview?.name, look: lookNow() }; lookFill(S.pumps[sel]); feed(); }
function lookInit() {
  for (const [box, input, set] of CP) {
    $(box).innerHTML = Object.entries(LK[set]).map(([k, n]) => `<button type="button" role="radio" data-v="${k}"${set == 'ARTS' ? ' class="ar"' : ''}>${set == 'COVERS' ? `<i style="background:${DYE[k]}"></i>` : '<canvas aria-hidden="true"></canvas>'}${tr(n)}</button>`).join('');
    $(box).onclick = e => { const b = e.target.closest('button'); if (b) { $(input).value = b.dataset.v; dirty.add($(input)); lookTry(); } };
    $(box).onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const B = [...$(box).children], b = B[(B.indexOf(document.activeElement) + d + B.length) % B.length]; b.focus(); b.click(); };
  }
  $('#af').addEventListener('input', () => { if (LK) lookTry(); });
  $('#kf').innerHTML = ['Tutti', ...new Set(LK.PRODUCTS.map(x => x.group))].map(g => `<button data-g="${g}">${tr(g)}</button>`).join('');
  $('#kf').onclick = e => { const b = e.target.closest('button'); if (b) { shelf = b.dataset.g; showcase(); } };
  $('#kg').onclick = e => { const b = e.target.closest('button'); if (b) shelf == null ? pickMotor(LK.PUMPS[b.dataset.k]) : pickProduct(LK.PRODUCTS[b.dataset.k]); };
  $('#pp').onclick = () => { shelf = 'Tutti'; $('#pk').showModal(); $('#pk').scrollTop = 0; showcase(); };
  $('#lo').innerHTML = Object.entries(LK.OUTLETS).map(([k, n]) => `<option value="${k}">${tr(n)}</option>`).join('');
  $('#as').hidden = $('#pp').hidden = $('#mp').hidden = false;
  $('#mp').onclick = () => { shelf = null; $('#pk').showModal(); $('#pk').scrollTop = 0; showcase(); };
}
function motors() {
  const now = S.pumps[sel].model, o = LK.look(S.pumps[sel], sel), L = LK.PUMPS;
  $('#kg').innerHTML = L.map((x, k) => `<button data-k="${k}" aria-current="${x.id == now}"${x.fast ? ' disabled' : ''}><canvas aria-hidden="true"></canvas><b>${tr(x.name)}</b><small>${T`Tubo ${tr(x.tube)}`}</small><small>${x.flow ? T`circa ${num(x.flow)} ml al minuto` : tr('portata secondo versione')}</small>${x.fast ? `<small class="warn">${tr('Troppo veloce per dosare')}</small>` : `<small>${tr(x.note)}</small>`}</button>`).join('') + '<button data-k="-1"><canvas aria-hidden="true"></canvas><b>' + tr('Altra') + '</b><small>' + tr('Basta tararla: fra 0,5 e 20 ml al minuto') + '</small></button>';
  [...$('#kg').children].forEach((b, i) => LK.head(b.firstChild, L[i]?.shape || 'nkp', L[i]?.shape == 'kxf' && o.cover == 'clear' ? '#2f6fe0' : DYES(o.cover), o.rotor));
}
async function pickMotor(x) {
  $('#pk').close(); const p = S.pumps[sel]; if ((x?.id || '') == p.model) return;
  if (await post('/api/model', { pump: sel, model: x?.id || '', expected: x?.flow || 0 }, x ? tr('Pompa scelta: ora va tarata') : tr('Modello tolto: ora va tarata'))) { guide = !S.pumps[sel].flow; draw(); }
}
function showcase() {
  const pumps = shelf == null; $('#kn').textContent = pumps ? tr('Che pompa hai?') : tr('Che cosa dosi?'); $('#kf').hidden = pumps; $('#kl').textContent = pumps ? tr('Le portate sono quelle dichiarate dai produttori: la tua la dice la taratura. Oltre 20 ml al minuto un guasto svuoterebbe la tanica in pochi minuti.') : tr('Nomi e marchi sono dei rispettivi proprietari. Illustrazioni originali. I massimi vengono dai produttori: controllali sempre sul flacone.');
  if (pumps) return motors();
  const now = $('#lq').value, L = LK.PRODUCTS.map((x, k) => ({ x, k })).filter(q => shelf == 'Tutti' || q.x.group == shelf);
  for (const b of $('#kf').children) b.setAttribute('aria-pressed', b.dataset.g == shelf);
  $('#kg').innerHTML = L.map(({ x, k }) => `<button data-k="${k}" aria-current="${[x.name, tr(x.name)].includes(now)}"><canvas aria-hidden="true"></canvas><b>${tr(x.name)}</b><small>${x.kind == 12 ? tr('Tutto in uno') : KINDS[x.kind].split(' (')[0]}</small><small>${x.max ? T`massimo ${num(x.max)} ml / 100 l` : tr('nessun massimo ufficiale')}</small></button>`).join('') + (shelf == 'Tutti' ? '<button data-k="-1"><canvas aria-hidden="true"></canvas><b>' + tr('Altro') + '</b><small>' + tr('Scrivo io nome e tipo') + '</small></button>' : '');
  [...$('#kg').children].forEach((b, i) => { const x = L[i]?.x || { name: '?' }; LK.flask(b.firstChild, { name: tr(x.name), sub: x.sub, size: 0, left: 0, level: .72, look: LK.look(x, 2) }); });
}
function pickProduct(x) {
  lookClean(); $('#lq').value = x ? tr(x.name) : ''; if (x) { $('#kd').value = x.kind; $('#lm').value = num(x.max); }
  for (const q of ['#lq', '#kd', '#lm']) dirty.add($(q)); if (x) preview = { i: sel, name: tr(x.name), look: LK.look(x, sel) };
  $('#pk').close(); draw(); (x ? $('#liq') : $('#lq')).focus();
}
let thumbs = '';
function lookFill(p) {
  if (!LK) return; const o = preview?.look || LK.look(p, sel), name = preview?.name ?? p.name, x = LK.product(name), same = x && [x.name, tr(x.name)].includes(name);
  set($('#lb'), o.bottle); set($('#lc'), o.cover); set($('#la'), o.art); set($('#lo'), o.outlet); set($('#li'), o.ink); set($('#lg'), o.image || ''); set($('#lr'), o.rotor); set($('#ll'), o.liquid);
  for (const [box, input] of CP) for (const b of $(box).children) { const y = b.dataset.v == $(input).value, q = b.parentNode; b.setAttribute('aria-checked', y); b.tabIndex = y ? 0 : -1; if (y && (b.offsetLeft < q.scrollLeft + q.offsetLeft || b.offsetLeft + b.offsetWidth > q.scrollLeft + q.offsetLeft + q.clientWidth)) q.scrollLeft = b.offsetLeft - q.offsetLeft - 60; }
  $('#aw').hidden = $('#gw').hidden = !['round', 'jar'].includes(o.bottle);
  const mo = LK.pump(p.model); $('#mn').textContent = mo ? tr(mo.name) : p.model || tr('Modello non scelto'); $('#mt').textContent = mo ? T`Tubo ${tr(mo.tube)}` + (mo.flow ? T`, circa ${num(mo.flow)} ml al minuto. ` : '. ') + tr(mo.note) : tr('Serve a riconoscere una misura sbagliata.');
  $('#pn').textContent = name; $('#pt').textContent = same ? tr(x.tip) + (x.max ? T` Massimo: ${num(x.max)} ml ogni 100 litri al giorno.` : '') : tr('Prodotti già pronti, con tipo e massimo compilati.');
  $('#liq').classList.toggle('pr', dirty.has($('#lq')) || dirty.has($('#kd')));
  const v = { name, sub: x?.sub, size: Math.round(p.tank), left: Math.round(p.tank_left), level: p.tank ? p.tank_left / p.tank : .72 }, k = JSON.stringify([v, o, p.model]) + document.fonts.status; if (k == thumbs) return; thumbs = k;
  LK.head($('#mv'), LK.pump(p.model)?.shape || 'kfs', LK.pump(p.model)?.shape == 'kxf' && o.cover == 'clear' ? '#2f6fe0' : DYES(o.cover), o.rotor); LK.flask($('#pv'), { ...v, look: o }); for (const b of $('#cb').children) LK.flask(b.firstChild, { ...v, size: 0, look: { ...o, bottle: b.dataset.v } }); for (const b of $('#ca').children) LK.swatch(b.firstChild, b.dataset.v, o.ink);
}
async function lookSave(look) {
  if (look.image === undefined && $('#lg').value.trim() && !$('#gw').hidden) return say(tr('Foto: serve un indirizzo che inizi con http:// o https://, al massimo 110 caratteri'));
  if (await post('/api/look', { pump: sel, look }, tr('Aspetto salvato'))) { lookClean(); draw(); }
}
async function lookYaml() {
  let L; try { L = LK.parse($('#ly').value); } catch (e) { return say(cut(e.message)); }
  if (L.length > S.pumps.length) return say(T`Il file descrive ${L.length} pompe, qui ce ne sono ${S.pumps.length}`);
  for (const [pump, look] of L.entries()) if (!await post('/api/look', { pump, look })) return;
  say(L.length == 1 ? tr('Aspetto applicato a una pompa') : T`Aspetto applicato a ${L.length} pompe`, true);
}
function feed() {  // passa lo stato ai modelli
  if (!stage || !S) return;
  const now = S.pumps.map((p, i) => ({ name: preview?.i == i && preview.name || p.name, sub: LK.product(preview?.i == i && preview.name || p.name)?.sub, color: LK.COLORS[i], look: preview?.i == i ? preview.look : LK.look(p, i), shape: LK.pump(p.model)?.shape, k: p.cap ? p.counted / p.cap : 0, level: p.tank ? p.tank_left / p.tank : 0, left: Math.round(p.tank_left), size: Math.round(p.tank),  run: p.running && fails < 2, alarm: !!p.fault })), j = JSON.stringify(now) + $('#p').dataset.c;
  if (j == feed.j) return;
  feed.j = j; now.forEach((x, i) => (models[i] ||= stage.pump()).set(x, calm.matches)); dirty3 = true;
}
let last3 = 0, idle3 = 0;  // idle3: se il telefono fatica a disegnare si anima meno
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(.25, (t - last3) / 1000);
  if (document.hidden || dlg.open && !wideQ.matches || dt < .03 || t < idle3) return;
  last3 = t;
  let move = false;
  for (const m of models.slice(0, S.pumps.length)) move = m.tick(dt, calm.matches) || move;
  if (!calm.matches) { px += (tx - px) * .08; py += (ty - py) * .08; if (Math.abs(tx - px) + Math.abs(ty - py) > .004) move = true; }
  if (!move && !dirty3) return;
  dirty3 = false;
  const t0 = performance.now();
  document.querySelectorAll('.rw').forEach(r => { const b = r.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight) return; const at = +r.dataset.at; stage.draw(r.firstChild, models.slice(at, at + r.children.length - 1), px, py); });
  const ms = performance.now() - t0; if (ms > 40) idle3 = performance.now() + Math.min(2000, ms * 4);
}
addEventListener('pointermove', e => { if (e.pointerType == 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = 1 - e.clientY / innerHeight * 2; } }, { passive: true });
addEventListener('resize', () => { dirty3 = true; if (S && $('#p').dataset.c != perRow(S.pumps.length)) draw(); }); addEventListener('scroll', () => { dirty3 = true; }, { passive: true });
function draw() {
  const g = $('#p'), n = S.pumps.length, c = perRow(n);
  if (g.dataset.n != n || g.dataset.c != c) {
    const cell = i => `<button class="u" data-c="${i}" aria-haspopup="dialog"><span class="n"></span><meter min="0" max="1"></meter><span class="v"><b></b><span></span></span><span class="w"></span><span class="t"></span></button>`;
    let h = ''; for (let i = 0; i < n; i += c) { const k = Math.min(c, n - i); h += `<div class="rw" data-at="${i}" style="--c:${k};--n:${c}"><canvas aria-hidden="true"></canvas>${Array.from({ length: k }, (_, j) => cell(i + j)).join('')}</div>`; }
    g.innerHTML = h; g.dataset.n = n; g.dataset.c = c; g.querySelectorAll('.u').forEach((u, i) => u.onclick = () => open(i));
  }
  const U = g.querySelectorAll('.u');
  S.pumps.forEach((p, i) => {
    const u = U[i], q = s => u.querySelector(s);
    u.className = 'u' + (p.fault ? ' bad' : p.running && fails < 2 ? ' go' : p.on ? '' : ' off');
    q('.n').textContent = `${i + 1} · ${p.name}`; q('.v b').textContent = T`Usciti ${num(p.used)} ml`; q('.v span').textContent = p.cap ? T`programma ${num(p.daily)} · blocco a ${num(p.cap)}` : ''; q('.w').textContent = status(p); q('.t').textContent = tank(p); q('.t').classList.toggle('lo', !!low(p)); q('meter').value = p.cap ? p.counted / p.cap : 0;
  });
  feed();
  $('#st').textContent = (S.time_ok ? S.time : tr('Ora sconosciuta')) + (S.ina ? '' : tr(' · sensore di corrente assente'));
  $('#fw').textContent = 'Firmware ' + S.fw; $('#add').hidden = n >= S.max; cmd($('#add')); cmd($('#lf button')); set($('#lt'), S.litres ? num(S.litres) : '');
  document.body.classList.toggle('offline', fails > 1); const o = $("#om"); o.hidden = fails < 2; o.textContent = OFF[0] + since() + '. ' + OFF[1];
  headline(); reads(); nodes(); if (dlg.open) panel();
}

// ---------- pannello ----------
// I campi non toccati seguono lo stato; rev resta quella di quando si è iniziato a modificare.
const set = (el, v) => { if (!dirty.has(el) && document.activeElement != el) el.type == 'checkbox' ? el.checked = v : el.value = v; };
function fill() {
  const p = S.pumps[sel], e = $('#f').elements, t = $('#tf').elements;
  set(e.on, p.on); set(e.daily, num(p.daily)); set(e.doses, p.doses); set(e.start, hm(p.start)); set(e.end, hm(p.end)); set($('#kd'), p.kind); set($('#lm'), num(p.label_max)); const eu = { 7: tr('il calcio (mg/l)'), 8: tr('il KH (dKH)'), 9: tr('il magnesio (mg/l)') }[p.kind]; $('#ef').hidden = !eu; $('#el span').textContent = T`1 ml in 100 litri alza ${eu} di`; set($('#ev'), num(p.effect || 0, 3)); set(e.cap, num(p.cap)); set(t.size, num(p.tank)); set(t.left, num(p.tank_left, 0)); set($('#lq'), p.name);
  const mod = [...e].some(x => dirty.has(x)); if (!mod) rev = p.rev; $('#dirty').hidden = !mod; each();
}
const every = m => m < 90 ? T`${num(m, 0)} minuti` : T`${num(m / 60, 1)} ore`;
function each() {
  const e = $('#f').elements, d = dec(e.daily), n = dec(e.doses), c = dec(e.cap), ok = d != null && n >= 1 && Number.isInteger(n) && e.start.value && e.end.value;
  $('#each').textContent = !ok ? tr('Completa i campi con dei numeri.') : (n == 1 ? T`1 volta da ${num(d, 2, 2)} ml al giorno, alle ${e.start.value}` : T`${n} volte da ${num(d / n, 2, 2)} ml = ${num(d, 2, 2)} ml al giorno, dalle ${e.start.value} ogni ${every(span(mins(e.start.value), mins(e.end.value)) / n)}`) + (c == null ? '' : T`. Blocco a ${num(c, 2, 2)} ml.`);
  const p = S.pumps[sel], q = S.litres / 100 * p.label_max, h = $('#hint'); h.hidden = !q; h.className = c > q ? 'warn' : 'm';
  h.textContent = q ? `Massimo suggerito dall'etichetta: ${num(S.litres)} litri / 100 × ${num(p.label_max)} = ${num(q)} ml al giorno.` + (c > q ? tr(' Il blocco lo supera.') : '') : '';
  const mo = LK?.pump(p.model); if (ok && mo?.min && d > 0 && d / n < mo.min) $('#each').textContent += T` Con questa pompa sotto ${num(mo.min)} ml la singola dose è imprecisa: meglio meno dosi più grandi.`;
  $('#carb').hidden = ![4, 5].includes(p.kind) || n >= 4 && n <= 8 && span(p.start, p.end) < 1440;
}
function open(i) {
  preview = null; sel = i; D = null; day = 0; seen = ''; dirty.clear(); const p = S.pumps[i]; guide = !p.flow || !p.cap || !p.daily; skipped.clear();
  for (const s of ['#ch', '#ht', '#hr', '#dmsg']) $(s).textContent = ''; $('#man').value = $('#meas').value = ''; label();
  dlg.dataset.c = i; dlg.showModal(); dlg.scrollTop = 0; dirty3 = true; draw();
}
// Il pulsante ripete il valore capito: 1,5 e 1.5 si vedono uguali.
function label() { const m = dec($('#man')), c = dec($('#meas')); $('#dose').textContent = m ? T`Dosa ${num(m)} ml ora` : tr('Dosa ora'); $('#cals').textContent = c ? T`Salva ${num(c)} ml` : tr('Salva misura'); }
const STEPS = [[tr('Riempi il tubo'), tr('Uscita del tubo in un bicchiere: fai girare finché esce liquido senza aria.')], [tr('Tara la pompa'), tr('Scegli il modello, fai girare 3 minuti in un bicchiere graduato e scrivi i ml usciti. Poi ripeti: la seconda misura conferma la prima.')], [tr('Liquido e dose'), tr('Scrivi cosa dosa, quanto al giorno e il blocco di sicurezza.')], [tr('Tanica'), tr('Scrivi quanto contiene, così ti avviso prima che finisca.')], [tr('Accendi'), '']];
function guided(p) {
  const done = [p.flow > 0 || skipped.has(0), p.flow > 0, p.cap > 0 && p.daily > 0, p.tank > 0 || skipped.has(3), p.on], k = done.indexOf(false); if (k < 0) guide = false;
  $('#gd').hidden = $('#all').hidden = !guide; $('#skip').hidden = !guide || ![0, 3, 4].includes(k); $('#onl').hidden = guide;
  dlg.querySelectorAll('[data-g]').forEach(e => e.hidden = guide && !e.dataset.g.includes(k)); $('#mr').hidden = $('#how').hidden = guide && k == 0;
  if (!guide) return;
  $('#gs').innerHTML = STEPS.map((t, i) => `<li class="${i == k ? 'cu' : done[i] ? 'ok' : ''}"><i>${done[i] && i != k ? '✓' : i + 1}</i>${t[0]}</li>`).join(''); $('#gt').textContent = k == 4 ? T`${num(p.daily)} ml al giorno in ${p.doses} ${p.doses == 1 ? tr('volta') : tr('volte')}, blocco a ${num(p.cap)} ml. Rimetti il tubo in vasca e accendi.` : STEPS[k][1];
  $('#skip').textContent = k == 0 ? tr('Il tubo è pieno: avanti') : k == 3 ? tr('Salta la tanica') : tr('Accendi il programma'); $('#skip').classList.toggle('pr', k == 4); $('#skip').dataset.k = k; if (k == 4) cmd($('#skip')); else $('#skip').disabled = false;
}
function panel() {
  const p = S.pumps[sel]; if (!p) return dlg.close();
  $('#dn').textContent = `${sel + 1} · ${p.name}`; $('#dw').textContent = T`Usciti oggi ${num(p.used)} ml. ${status(p)}` + (p.running && p.ma != null ? `, ${Math.round(p.ma)} mA` : ''); $('#dw').className = p.fault ? 'msg' : 'm';
  $('#free').textContent = T`Prima del blocco restano ${num(p.free)} ml.` + (p.counted > p.used ? tr(' Contano anche le ultime 23 ore.') : '');
  $('#tk').textContent = p.tank ? T`${num(p.tank_left, 0)} ml su ${num(p.tank, 0)}, stimati dalle dosi. ${tank(p)}.` : tr('Scrivi quanto contiene: ti dico quanti giorni dura.'); $('#tk').className = low(p) ? 'warn' : 'm';
  const cal = $('#cal'), cd = p.cal_days; cal.className = cd > 30 || p.cal_first != null ? 'warn' : 'm';
  cal.textContent = p.cal_first != null ? T`Prima misura: ${num(p.cal_first)} ml. Fai girare di nuovo e misura: se le due misure sono vicine, la taratura è salvata.` : !p.flow ? tr('Mai tarata: senza taratura non dosa.') : T`${num(p.flow)} ml al minuto` + (cd == null ? '.' : cd == 0 ? tr(', tarata oggi.') : T`, tarata ${cd == 1 ? tr('ieri') : T`${cd} giorni fa`}.`) + (cd > 30 ? tr(' Rifalla: il tubo si consuma e la dose cambia.') : '');
  $('#svc').textContent = T`Fai girare ${CAL()}`; $('#meas').placeholder = T`ml usciti in ${CAL()}`;
  if (p.on) reon = -1; $('#clear').hidden = !p.fault; $('#reon').hidden = reon != sel || !!p.fault; $('#del').hidden = !sel || sel != S.pumps.length - 1;
  cmd($('#dose'), S.busy || !S.time_ok); cmd($('#svc'), S.busy); cmd($('#cals'), !p.cal_ready); cmd($('#reset'), p.running); for (const b of dlg.querySelectorAll('[data-cmd],#clear,#reon,#del,#liq,#ren,#full')) cmd(b);
  fill(); lookFill(p); guided(p); if (!LK) $('#as').hidden = true;
  const k = sel + ' ' + p.used + p.running; if (k != seen && fails < 2) { seen = k; hist(); }
}
async function hist() { const i = sel; try { const r = await fetch('/api/history?pump=' + i); if (!r.ok) throw 0; const d = (await r.json()).days; if (i == sel) { D = d; bars(); } } catch (e) { $('#hr').textContent = tr('Storico non disponibile'); } }
function bars() {
  const cap = S.pumps[sel].cap, top = Math.max(cap, ...D.map(d => d[0] + d[1])) * 1.14 || 1, h = v => v / top * 100 + '%';
  $('#ch').innerHTML = D.map((d, i) => `<i data-d="${i}">${d[1] ? `<b class="h" style="height:${h(d[1])}"></b>` : ''}${d[0] ? `<b style="height:${h(d[0])}"></b>` : ''}</i>`).reverse().join('') + (cap ? `<div class="mx" style="bottom:${h(cap)}"><span>blocco ${num(cap)} ml</span></div>` : '');
  $('#h0').textContent = dd(D.length - 1); $('#ht').innerHTML = D.map((d, i) => `<tr><td>${dd(i)}<td>${num(d[0])}<td>${num(d[1])}`).join(''); pick(day);
}
function pick(i) { if (!D) return; day = Math.max(0, Math.min(D.length - 1, i)); const d = D[day]; $('#hr').textContent = `${day ? dd(day) : tr('Oggi')}: ${num(d[0] + d[1])} ml` + (d[1] ? T`, di cui ${num(d[1])} a mano` : ''); document.querySelectorAll('#ch>i').forEach(e => e.classList.toggle('s', e.dataset.d == day)); }

// ---------- grafico letture ----------
async function pages(u) { let out = [], j, since = 0; do { const r = await fetch(u + '?since=' + since); if (!r.ok) throw Error(u); j = await r.json(); out = out.concat(j.rows); if (j.next <= since) break; since = j.next; } while (since < j.seq); return { ...j, rows: out }; }
async function series() { try { const s = await pages('/api/sensors'), d = await pages('/api/doses'); ser = { cols: s.cols, rows: s.rows, doses: d.rows }; reads(); if (cdlg.open) chart(); } catch (e) { console.warn('storico letture non disponibile', e); } }
function openChart(k) { ck = k; cx = null; cdlg.showModal(); chart(); }
function chart() {
  const r = S.readings.find(r => key(r) == ck), c = ser.cols.indexOf(ck), svg = $('#cs'), w = svg.clientWidth, H = 230; $('#cn').textContent = r ? tr(r.name) : ck;
  const L = c < 0 ? { pts: [] } : line(c, w - 6, 12, H, 46);
  if (L.pts.length < 2) { svg.innerHTML = ''; svg.style.height = 0; $('#cr').textContent = tr('Ancora pochi dati: il grafico si riempie con un punto ogni 10 minuti.'); return; }
  const dec = r ? r.dec : 2, P = S.pumps.map((p, i) => ({ p, i, d: ser.doses.filter(d => d[1] == i && d[0] >= L.t0 && d[0] <= L.t1) })).filter(q => q.d.length), h = H + 34 + P.length * 38; let o = '';
  for (let i = 0; i < 4; i++) { const v = L.lo + (L.hi - L.lo) * (i + .5) / 4, y = L.y(v); o += `<line class="g" x1="46" x2="${w - 6}" y1="${y}" y2="${y}"/><text x="40" y="${y + 4}" text-anchor="end">${num(v, dec, dec)}</text>`; }
  const step = (L.t1 - L.t0) > 90000 ? (w < 480 ? 86400 : 43200) : 21600, off = new Date(L.t1 * 1000).getTimezoneOffset() * 60;
  for (let t = Math.ceil((L.t0 - off) / step) * step + off; t <= L.t1; t += step) { const x = L.x(t); o += `<line class="g" x1="${x}" x2="${x}" y1="12" y2="${h}"/>`; if (x < w - 40) o += `<text x="${x + 4}" y="${H + 17}">${(t - off) % 86400 ? new Date(t * 1000).toLocaleTimeString(tag(), { hour: '2-digit', minute: '2-digit' }) : new Date(t * 1000).toLocaleDateString(tag(), { weekday: 'short', day: 'numeric' })}</text>`; }
  // Luce della lampada sullo sfondo; dove manca il dato non si disegna nulla.
  const lc = ser.cols.indexOf('lamp/Luce'), R = ser.rows.filter(q => q[0] >= L.t0 && q[0] <= L.t1);
  if (lc >= 0 && lc != c) o = R.map((q, i) => { const e = R[i + 1]?.[0] ?? q[0] + 600; return q[lc + 1] > 0 && e - q[0] < 1800 ? `<rect shape-rendering="crispEdges" x="${Math.round(L.x(q[0]))}" y="12" width="${(Math.round(L.x(e)) - Math.round(L.x(q[0])))}" height="${H - 12}" fill="#ffd98a" opacity="${(q[lc + 1] / 100 * .3).toFixed(3)}"/>` : ''; }).join('') + `<text x="${w - 8}" y="26" text-anchor="end">Giallo: luce della lampada</text>` + o;
  o += `<path class="ln" d="${L.d}"/>`;
  P.forEach((q, k) => { const y = H + 44 + k * 38; o += `<g data-c="${q.i}"><text class="nm" x="0" y="${y + 2}"></text>${q.d.map(d => `<rect class="tk" x="${(L.x(d[0]) - 1.5).toFixed(1)}" y="${y + 8}" width="3" height="16" rx="1.5"/>`).join('')}</g>`; });
  o += '<line class="cu" y1="12" y2="' + h + '" visibility="hidden"/>'; svg.innerHTML = o; svg.style.height = h + 'px'; svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.querySelectorAll('.nm').forEach((e, k) => e.textContent = tr('Dosi: ') + P[k].p.name);
  const show = i => {
    cx = Math.max(0, Math.min(L.pts.length - 1, i)); const p = L.pts[cx], x = L.x(p[0]), l = svg.querySelector('.cu'); l.setAttribute('x1', x); l.setAttribute('x2', x); l.setAttribute('visibility', 'visible');
    const near = ser.doses.filter(d => Math.abs(d[0] - p[0]) <= 600 && S.pumps[d[1]]).map(d => `${S.pumps[d[1]].name} ${num(d[2])} ml`); $('#cr').textContent = `${when(p[0])}: ${num(p[c + 1], dec, dec)}${r && r.unit ? ' ' + r.unit : ''}` + (lc >= 0 && lc != c && p[lc + 1] != null ? T` · luce ${num(p[lc + 1], 0)}%` : '') + (near.length ? ` · ${near.join(', ')}` : '');
  };
  svg.onpointermove = svg.onpointerdown = e => { const X = e.clientX - svg.getBoundingClientRect().left; let b = 0; L.pts.forEach((p, i) => { if (Math.abs(L.x(p[0]) - X) < Math.abs(L.x(L.pts[b][0]) - X)) b = i; }); show(b); };
  svg.onkeydown = e => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (m) { e.preventDefault(); show(cx + m); } };
  show(cx == null ? L.pts.length - 1 : cx);
}

// ---------- avvio ----------
async function load() {
  try { const r = await fetch('/api/state', { signal: AbortSignal.timeout(6000) }); if (!r.ok) throw Error('stato ' + r.status); S = await r.json(); if (follow(S.lang)) return; fails = 0; okAt = Date.now(); } catch (e) { if (!S) throw e; if (++fails > 1) draw(); return; }
  draw(); if (busyWas && !S.busy) series(); busyWas = S.busy;
  if ($('#lgd').open) try { $('#log').textContent = await (await fetch('/log')).text(); } catch (e) { /* al prossimo giro */ }
}
async function start() {
  document.body.removeAttribute('style'); document.title = tr('Dosatore');
  document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`); document.body.innerHTML = HTML; dom(document.body); $('main').insertAdjacentHTML('beforeend', picker()); $('#lng').onchange = async e => { const l = e.target.value; if (S?.lang) { if (!await post('/api/lang', { lang: l })) e.target.value = loc(); } else { keep(l); location.reload(); } }; dlg = $('#dlg'); cdlg = $('#cd');
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  cdlg.onclick = e => { if (e.target == cdlg) cdlg.close(); };
  const keep = () => dirty.size && !say(tr('Modifiche non salvate: salva, oppure premi Chiudi per scartarle.'));
  dlg.onclick = e => { if (e.target == dlg && !keep()) dlg.close(); }; dlg.oncancel = e => { if (e.target == dlg && keep()) e.preventDefault(); };
  dlg.onclose = () => { preview = null; dirty.clear(); dirty3 = true; draw(); }; $('#pk').onclick = e => { if (e.target.id == 'pk') e.target.close(); }; $('#yes').onclick = () => $('#ask').close('yes'); $('#no').onclick = () => $('#ask').close('');
  dlg.oninput = e => { if (e.target.closest('form') || ['lq', 'kd', 'lm'].includes(e.target.id)) dirty.add(e.target); label(); fill(); };
  document.querySelectorAll('[data-halt]').forEach(b => b.onclick = () => fast() || post('/api/stop', {}, tr('Pompe ferme'), tr('Il comando non è arrivato: per fermare le pompe stacca i 12 V')));
  $('#add').onclick = () => post('/api/pumps', { count: S.pumps.length + 1 }); const P = () => S.pumps[sel], clean = q => $(q).querySelectorAll('input').forEach(x => dirty.delete(x));
  $('#dose').onclick = async () => { const ml = need($('#man'), tr('quanti ml dosare')); if (ml == null) return; const id = [...crypto.getRandomValues(new Uint32Array(2))].map(x => x.toString(36)).join(''); if (await post('/api/dose', { pump: sel, ml, id }, '', tr('La dose può essere partita, controlla gli ml usciti prima di ripetere'))) { $('#man').value = ''; label(); if (!wideQ.matches) { const i = sel; dlg.close(); $('#p').querySelectorAll('.u')[i].scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); } } };
  $('#clear').onclick = async () => { const i = sel; if (await post('/api/clear', { pump: i }, tr('Guasto chiuso. Il programma è ancora spento.'))) { reon = i; draw(); } };
  $('#reon').onclick = () => post('/api/config', conf(P(), { on: true }), tr('Programma acceso')); $('#svc').onclick = () => post('/api/service', { pump: sel });
  $('#cals').onclick = async () => { const ml = need($('#meas'), tr('i ml misurati')); if (ml != null && await post('/api/calibrate', { pump: sel, ml })) { $('#meas').value = ''; label(); say(P().cal_first != null ? tr('Prima misura salvata: ora ripeti la corsa') : tr('Taratura salvata'), true); } };
  $('#reset').onclick = () => post('/api/reset', { pump: sel }, tr('Conteggio del blocco azzerato')); $('#del').onclick = async () => { if (await post('/api/pumps', { count: S.pumps.length - 1 })) dlg.close(); };
  const name = async (u, b, t) => { b.name = $('#lq').value.trim(); if (!b.name) return say(tr('Scrivi il nome del liquido')); b.label_max = need($('#lm'), tr('massimo in etichetta, 0 se non c\'è')); if (b.label_max == null) return; if (await post(u, b, t)) { for (const q of ['#lq', '#kd', '#lm']) dirty.delete($(q)); lookClean(); draw(); return true; } };
  $('#liq').onclick = async () => {
    const x = LK?.product($('#lq').value.trim()), pump = sel, ok = await name('/api/liquid', { pump, kind: +$('#kd').value }, tr('Liquido cambiato: ricontrolla dose, blocco e tanica'));
    if (ok && x?.effect && x.kind == S.pumps[pump].kind && [x.name, tr(x.name)].includes(S.pumps[pump].name)) await post('/api/effect', { pump, effect: x.effect }, tr('Liquido cambiato: ricontrolla dose, blocco e tanica'));
  }; $('#ren').onclick = () => name('/api/config', conf(P(), {}), tr('Corretto'));
  $('#af').onsubmit = e => { e.preventDefault(); lookSave(lookNow()); }; $('#l0').onclick = () => { $('#lg').value = ''; lookSave({}); };
  $('#lyd').ontoggle = e => { if (e.target.open) $('#ly').value = LK.dump(S.pumps); }; $('#lya').onclick = lookYaml; $('#lyo').onclick = () => $('#lyf').click();
  $('#lyf').onchange = async e => { const f = e.target.files[0]; if (f) $('#ly').value = await f.text(); e.target.value = ''; };
  $('#lys').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('#ly').value], { type: 'text/yaml' })); a.download = 'pumps.yaml'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('#six').onclick = () => { const d = $('#f').elements.doses; d.value = 6; dirty.add(d); fill(); };
  $('#ev').oninput = e => dirty.add(e.target); $('#ef').onsubmit = async e => { e.preventDefault(); const v = need($('#ev'), tr('effetto di 1 ml, 0 se non lo sai')); if (v != null && await post('/api/effect', { pump: sel, effect: v }, tr('Effetto salvato'))) { dirty.delete($('#ev')); loadTests(); } };
  $('#ta').onsubmit = async e => { e.preventDefault(); const v = need($('#tv'), tr('valore misurato')); if (v != null && await post('/api/tests', { what: wi, value: v }, tr('Test salvato'))) { $('#tv').value = ''; await loadTests(); testPanel(); } };
  $('#te').onsubmit = async e => { e.preventDefault(); const v = need($('#tq'), tr('giorni')); if (v != null && await post('/api/tests', { what: wi, every: Math.round(v) }, tr('Promemoria salvato'))) { await loadTests(); testPanel(); } };
  $('#lt').oninput = e => dirty.add(e.target); $('#lf').onsubmit = async e => { e.preventDefault(); const litres = need($('#lt'), tr('litri netti della vasca')); if (litres != null && await post('/api/litres', { litres }, tr('Litri salvati'))) { dirty.delete($('#lt')); draw(); } };
  $('#f').onsubmit = async e => {
    e.preventDefault(); const x = e.target.elements, daily = need(x.daily, tr('totale in un giorno')); if (daily == null) return; const doses = need(x.doses, tr('in quante volte')); if (doses == null) return; const cap = need(x.cap, tr('blocco di sicurezza')); if (cap == null) return;
    if (!x.start.value || !x.end.value) return say(tr('Scrivi gli orari della prima dose e di fine'));
    if (await post('/api/config', { pump: sel, rev, name: P().name, on: x.on.checked, daily, doses, start: mins(x.start.value), end: mins(x.end.value), label_max: P().label_max, cap }, tr('Programma salvato'))) { clean('#f'); draw(); }
    else rev = P().rev;  // se era superata, i campi non toccati sono già aggiornati: il prossimo Salva è consapevole
  };
  const tk = async left => { const size = need($('#tf').elements.size, tr('capienza')); if (size == null || left === null) return; if (await post('/api/tank', { pump: sel, size, left: left ?? size }, tr('Tanica aggiornata'))) { clean('#tf'); draw(); } };
  $('#tf').onsubmit = e => { e.preventDefault(); tk(need(e.target.elements.left, tr('ml rimasti'))); }; $('#full').onclick = async () => {
    const size = need($('#tf').elements.size, tr('capienza')), v = num(size || 0, 0); if (size == null) return;
    if (await ask({ question: T`${P().name}: hai riempito la tanica fino a ${v} ml?`, action: tr('Continua') })
      && await ask({ question: T`Il conto riparte da ${v} ml. Se la tanica non è piena, l'avviso arriva tardi e la pompa può spingere aria.`, action: tr('Sì, è piena'), serious: true })) tk();
  };
  $('#skip').onclick = e => { const k = +e.target.dataset.k; if (k == 4) return post('/api/config', conf(P(), { on: true }), tr('Programma acceso')); skipped.add(k); draw(); }; $('#all').onclick = () => { guide = false; draw(); };
  $('#ch').onpointermove = $('#ch').onpointerdown = e => { const i = e.target.closest('i'); if (i) pick(+i.dataset.d); }; $('#ch').onkeydown = e => { const m = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (m) { e.preventDefault(); pick(day + m); } };
  $('#lgd').ontoggle = () => load(); addEventListener('resize', () => { if (cdlg.open) chart(); });
  try { await load(); window.DOSER_READY = true; } catch (e) {
    window.DOSER_READY = true;  // l'errore è già a schermo: il loader non deve portare via la pagina
    document.body.innerHTML = '<div class="err"><h1>Il dosatore non risponde</h1><p>Il dosaggio non dipende da questa pagina.</p><p><a href="/">Riprova</a> · <a href="/mini">Apri la pagina minima</a></p></div>'; console.error(e); return;
  }
  series(); loadTests(); setInterval(() => { if (!document.hidden) loadTests(); }, 60000); setInterval(() => { if (!document.hidden) load(); }, 2000); setInterval(() => { if (!document.hidden) series(); }, 300000);
}
start();
})();
