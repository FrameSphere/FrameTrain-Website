// Oberflaeche der Chat-Karten (MCP Apps). Eine Seite fuer beide Ansichten; welche
// gezeigt wird, steht in structuredContent.view. Laedt nichts nach (strengste CSP)
// und setzt Daten nur ueber textContent/Attribute, nie als HTML.
// Im Skript keine Backticks und kein Dollar+Klammer verwenden (String.raw).
export const CARD_HTML = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FrameTrain</title>
<style>
:root{color-scheme:light dark;
--bg:var(--color-background-primary,light-dark(#ffffff,#1f1f1e));--bg2:var(--color-background-secondary,light-dark(#f5f4ef,#2a2a28));
--tx:var(--color-text-primary,light-dark(#1a1a19,#f5f4ef));--tx2:var(--color-text-secondary,light-dark(#5f5e5a,#b4b2a9));
--ln:var(--color-border-tertiary,light-dark(#e3e1d9,#3b3a37));--red:var(--color-text-danger,light-dark(#a32d2d,#f09595));
--grn:var(--color-text-success,light-dark(#3b6d11,#97c459));--train:light-dark(#d85a30,#f0997b);--val:light-dark(#378add,#85b7eb)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--tx);font:14px/1.45 var(--font-sans,system-ui,sans-serif)}
#card{padding:16px}
.head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
h1{font-size:15px;font-weight:500;margin:0;overflow-wrap:anywhere}
.sub{font-size:12px;color:var(--tx2);margin:2px 0 0;overflow-wrap:anywhere}
.state{font-size:12px;white-space:nowrap;padding:2px 9px;border-radius:6px;background:var(--bg2);color:var(--tx2)}
.state.run,.state.ok{color:var(--grn)}.state.bad{color:var(--red)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px;margin:14px 0 12px}
.stat{background:var(--bg2);border-radius:8px;padding:7px 10px;min-width:0}
.stat b{display:block;font-size:17px;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap}
.stat span{font-size:12px;color:var(--tx2)}
.bar{height:4px;border-radius:2px;background:var(--bg2);overflow:hidden;margin-bottom:12px}
.bar i{display:block;height:100%;width:0;background:var(--train);transition:width .4s}
#plot{position:relative}svg{display:block;width:100%;height:auto}
svg text{fill:var(--tx2);font-size:11px;font-variant-numeric:tabular-nums}
.key{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12px;color:var(--tx2);margin-top:6px}
.key i{display:inline-block;width:14px;height:0;border-top:2px solid var(--train);vertical-align:middle;margin-right:6px}
.key .v i{border-top:2px dashed var(--val)}
#tip{position:absolute;pointer-events:none;background:var(--tx);color:var(--bg);font-size:12px;padding:5px 8px;border-radius:6px;white-space:pre;display:none;top:0}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px}
button{font:inherit;font-size:13px;min-height:32px;padding:5px 12px;border-radius:8px;border:1px solid var(--ln);background:transparent;color:var(--tx);cursor:pointer}
button:hover{background:var(--bg2)}button:focus-visible{outline:2px solid var(--val);outline-offset:2px}
button.bad{color:var(--red)}button:disabled{opacity:.6;cursor:default}
.note{font-size:12px;color:var(--tx2);margin:10px 0 0}.note:empty{display:none}
[hidden]{display:none!important}
@media (prefers-reduced-motion:reduce){.bar i{transition:none}}
</style>
</head>
<body>
<main id="card">
  <div class="head"><div><h1 id="title">FrameTrain</h1><p class="sub" id="sub"></p></div><span class="state" id="state" role="status"></span></div>
  <div class="stats" id="stats"></div>
  <div class="bar" id="bar" hidden><i id="fill"></i></div>
  <div id="plot" hidden><svg id="svg" role="img"></svg><div id="tip"></div></div>
  <div class="key" id="key" hidden><span><i></i><span id="kt"></span></span><span class="v"><i></i><span id="kv"></span></span></div>
  <div class="row" id="row" hidden><button id="stop" class="bad"></button><button id="no" hidden></button><button id="yes" class="bad" hidden></button></div>
  <p class="note" id="note" role="status"></p>
</main>
<script>
(function(){
'use strict';
var T={en:{wait:'Waiting for FrameTrain\u2026',none:'No training is running.',noneSub:'Start one in FrameTrain or ask Claude to start it.',run:'Running',done:'Done',fail:'Failed',stopped:'Stopped',pend:'Starting',epoch:'Epoch',step:'Step',tl:'Train loss',vl:'Validation loss',left:'Time left',best:'Best val. loss',epochs:'Epochs',dur:'Duration',stop:'Stop training',sure:'Stop now',keep:'Keep training',ask:'Confirm the stop in the FrameTrain app.',denied:'The training was not stopped: ',sent:'Stop requested.',chart:'Loss curve',nochart:'No loss history is stored for this version.',collect:'The curve starts with the next logged steps.',lost:'FrameTrain is not answering. Trying again.',gone:'FrameTrain is not answering. The training may still be running; open the app to check.',over:'Validation loss ended more than 10% above its best value, a sign of overfitting.',fine:'Validation loss stayed close to its best value.',off:'This client cannot update the card. Ask for the training status to see progress.'},
de:{wait:'Warte auf FrameTrain\u2026',none:'Es läuft kein Training.',noneSub:'Starte eins in FrameTrain oder bitte Claude darum.',run:'Läuft',done:'Fertig',fail:'Fehlgeschlagen',stopped:'Gestoppt',pend:'Startet',epoch:'Epoche',step:'Schritt',tl:'Train-Loss',vl:'Validierungs-Loss',left:'Restzeit',best:'Bester Val.-Loss',epochs:'Epochen',dur:'Dauer',stop:'Training stoppen',sure:'Jetzt stoppen',keep:'Weiter trainieren',ask:'Bestätige das Stoppen in der FrameTrain-App.',denied:'Das Training wurde nicht gestoppt: ',sent:'Stopp angefordert.',chart:'Loss-Kurve',nochart:'Für diese Version ist kein Loss-Verlauf gespeichert.',collect:'Die Kurve beginnt mit den nächsten gemeldeten Schritten.',lost:'FrameTrain antwortet nicht. Neuer Versuch läuft.',gone:'FrameTrain antwortet nicht. Das Training läuft eventuell weiter; sieh in der App nach.',over:'Der Validierungs-Loss endete mehr als 10 % über seinem Bestwert, ein Zeichen für Overfitting.',fine:'Der Validierungs-Loss blieb nah an seinem Bestwert.',off:'Dieses Programm kann die Karte nicht aktualisieren. Frag nach dem Trainingsstand.'}};
var t=T.en,$=function(i){return document.getElementById(i)},NS='http://www.w3.org/2000/svg';
var nextId=1,waiting={},canCall=false,data=null,points=[],jobId=null,timer=0,fails=0,busy=false,startedPolling=0,told=false;

function post(m){window.parent.postMessage(m,'*')}
function request(method,params,ms){return new Promise(function(ok,no){var id=nextId++,to=setTimeout(function(){delete waiting[id];no(new Error('timeout'))},ms||65000);
  waiting[id]=function(m){clearTimeout(to);delete waiting[id];m.error?no(new Error(m.error.message||'error')):ok(m.result||{})};
  post({jsonrpc:'2.0',id:id,method:method,params:params||{}})})}
function notify(method,params){post({jsonrpc:'2.0',method:method,params:params||{}})}
window.addEventListener('message',function(e){
  if(e.source!==window.parent)return;var m=e.data;if(!m||m.jsonrpc!=='2.0')return;
  if(m.method===undefined){if(waiting[m.id])waiting[m.id](m);return}
  if(m.method==='ui/notifications/tool-result')receive(m.params||{});
  else if(m.method==='ui/notifications/host-context-changed')context(m.params||{});
  else if(m.method==='ui/resource-teardown'){clearTimeout(timer);timer=0;post({jsonrpc:'2.0',id:m.id,result:{}})}
  else if(m.method==='ping')post({jsonrpc:'2.0',id:m.id,result:{}});
  else if(m.id!==undefined)post({jsonrpc:'2.0',id:m.id,error:{code:-32601,message:'Method not found'}});
});
function context(c){var r=document.documentElement,v=c.styles&&c.styles.variables;
  if(c.theme==='dark'||c.theme==='light')r.style.colorScheme=c.theme;
  if(v)Object.keys(v).forEach(function(k){if(k.indexOf('--')===0&&v[k]!=null)r.style.setProperty(k,String(v[k]))});
  if(typeof c.locale==='string'){t=/^de/i.test(c.locale)?T.de:T.en;r.lang=t===T.de?'de':'en'}
  render()}

function fmt(v){return v==null?'\u2013':v===0?'0':Math.abs(v)>=100?v.toFixed(0):Math.abs(v)>=1?v.toFixed(2):Math.abs(v)>=.001?v.toFixed(4):v.toExponential(1)}
function time(s){if(s==null)return '\u2013';s=Math.round(s);var h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?h+' h '+m+' min':m?m+' min':s+' s'}
function set(el,x){if(el.textContent!==x)el.textContent=x}
function stats(list){var b=$('stats');b.hidden=!list.length;while(b.children.length>list.length)b.removeChild(b.lastChild);
  list.forEach(function(p,i){var d=b.children[i];if(!d){d=document.createElement('div');d.className='stat';d.appendChild(document.createElement('span'));d.appendChild(document.createElement('b'));b.appendChild(d)}set(d.children[0],p[0]);set(d.children[1],p[1])})}
function state(x,c){set($('state'),x);$('state').className='state '+(c||'');$('state').hidden=!x}
function active(){var s=data&&data.job&&data.job.status;return s==='running'||s==='pending'}

function render(){
  set($('stop'),t.stop);set($('yes'),t.sure);set($('no'),t.keep);set($('kt'),t.tl);set($('kv'),t.vl);
  if(!data){set($('title'),'FrameTrain');set($('sub'),t.wait);state('');stats([]);return}
  if(data.view==='chart'){var s=data.summary||{};
    set($('title'),data.title||t.chart);set($('sub'),data.title?t.chart:'FrameTrain');state('');$('bar').hidden=true;$('row').hidden=true;
    var l=[[t.tl,fmt(s.final_train_loss)],[t.vl,fmt(s.final_val_loss)],[t.best,fmt(s.best_val_loss)]];
    if(s.epochs!=null)l.push([t.epochs,String(s.epochs)]);if(s.duration_seconds!=null)l.push([t.dur,time(s.duration_seconds)]);stats(l);
    set($('note'),!points.length?t.nochart:s.final_val_loss==null?'':s.overfitting_hint?t.over:t.fine);draw(s.best_step);return}
  var j=data.job,p=data.progress||{};
  if(!j){set($('title'),t.none);set($('sub'),t.noneSub);state('');stats([]);$('bar').hidden=true;$('row').hidden=true;$('plot').hidden=true;$('key').hidden=true;return}
  set($('title'),j.model||'FrameTrain');set($('sub'),j.dataset||'');
  var st=j.status,m={running:[t.run,'run'],pending:[t.pend,'run'],completed:[t.done,'ok'],failed:[t.fail,'bad'],error:[t.fail,'bad'],stopped:[t.stopped,'']}[st]||[st,''];state(m[0],m[1]);
  stats([[t.epoch,(p.epoch==null?'\u2013':p.epoch)+(p.total_epochs?' / '+p.total_epochs:'')],[t.tl,fmt(p.train_loss)],[t.vl,fmt(p.val_loss)],active()?[t.left,time(data.eta_seconds)]:[t.step,p.step==null?'\u2013':String(p.step)]]);
  $('bar').hidden=false;$('fill').style.width=Math.max(0,Math.min(100,st==='completed'?100:p.percent||0))+'%';
  $('row').hidden=!active()||!canCall;
  if(st==='failed'||st==='error')set($('note'),j.error||'');else if(active()&&!canCall)set($('note'),t.off);
  else if(active()&&points.length<2&&!$('note').dataset.hold)set($('note'),t.collect);else if(!$('note').dataset.hold)set($('note'),'');
  draw(null)}

function el(n,a,x){var e=document.createElementNS(NS,n);for(var k in a)e.setAttribute(k,a[k]);if(x!=null)e.textContent=x;return e}
var geo=null;
function draw(best){var svg=$('svg'),ok=points.length>1;$('plot').hidden=!ok;$('key').hidden=!ok;if(!ok)return;
  var W=Math.max(280,$('plot').clientWidth||600),H=Math.round(Math.min(230,Math.max(150,W*.36))),L=46,R=10,T0=10,B=24;
  var ys=[];points.forEach(function(p){if(p.train!=null)ys.push(p.train);if(p.val!=null)ys.push(p.val)});
  var lo=Math.min.apply(null,ys),hi=Math.max.apply(null,ys);if(hi===lo){hi+=Math.abs(hi)*.1||1;lo-=Math.abs(lo)*.1||1}
  var raw=(hi-lo)/4,mag=Math.pow(10,Math.floor(Math.log10(raw))),q=raw/mag,tick=(q<=1?1:q<=2?2:q<=5?5:10)*mag;lo=Math.floor(lo/tick)*tick;hi=Math.ceil(hi/tick)*tick;
  var x0=points[0].step,x1=points[points.length-1].step;if(x1===x0)x1=x0+1;
  var X=function(s){return L+(s-x0)/(x1-x0)*(W-L-R)},Y=function(v){return T0+(hi-v)/(hi-lo)*(H-T0-B)};
  svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('aria-label',t.chart);while(svg.firstChild)svg.removeChild(svg.firstChild);
  var dec=Math.max(0,-Math.floor(Math.log10(tick)+1e-9));
  for(var v=lo;v<=hi+tick/2;v+=tick){svg.appendChild(el('line',{x1:L,x2:W-R,y1:Y(v),y2:Y(v),stroke:'var(--ln)','stroke-width':1}));svg.appendChild(el('text',{x:L-7,y:Y(v)+4,'text-anchor':'end'},v.toFixed(Math.min(dec,6))))}
  svg.appendChild(el('text',{x:L,y:H-6},t.step+' '+x0));svg.appendChild(el('text',{x:W-R,y:H-6,'text-anchor':'end'},String(points[points.length-1].step)));
  [['train','var(--train)',''],['val','var(--val)','5 4']].forEach(function(s){var P=points.filter(function(p){return p[s[0]]!=null}).map(function(p){return X(p.step).toFixed(1)+','+Y(p[s[0]]).toFixed(1)});
    if(P.length>1){var a={points:P.join(' '),fill:'none',stroke:s[1],'stroke-width':2,'stroke-linejoin':'round','stroke-linecap':'round'};if(s[2])a['stroke-dasharray']=s[2];svg.appendChild(el('polyline',a))}
    if(P.length===1||s[0]==='train'||P.length<12)P.slice(s[0]==='train'?-1:0).forEach(function(c){c=c.split(',');svg.appendChild(el('circle',{cx:c[0],cy:c[1],r:3,fill:s[1]}))})});
  if(best!=null){var b=points.filter(function(p){return p.step===best&&p.val!=null})[0];if(b)svg.appendChild(el('circle',{cx:X(b.step),cy:Y(b.val),r:6,fill:'none',stroke:'var(--val)','stroke-width':2}))}
  var g=el('line',{y1:T0,y2:H-B,stroke:'var(--tx2)','stroke-width':1,visibility:'hidden'});svg.appendChild(g);geo={X:X,W:W,guide:g}}
$('plot').addEventListener('pointermove',function(e){if(!geo||points.length<2)return;var r=$('svg').getBoundingClientRect(),x=(e.clientX-r.left)/r.width*geo.W,b=points[0];
  points.forEach(function(p){if(Math.abs(geo.X(p.step)-x)<Math.abs(geo.X(b.step)-x))b=p});var px=geo.X(b.step);geo.guide.setAttribute('x1',px);geo.guide.setAttribute('x2',px);geo.guide.setAttribute('visibility','visible');
  var tip=$('tip');tip.textContent=t.step+' '+b.step+(b.epoch!=null?' \u00b7 '+t.epoch+' '+b.epoch:'')+(b.train!=null?'\n'+t.tl+' '+fmt(b.train):'')+(b.val!=null?'\n'+t.vl+' '+fmt(b.val):'');tip.style.display='block';
  var w=tip.offsetWidth,l=px/geo.W*r.width;tip.style.left=Math.max(0,Math.min(r.width-w,l>r.width/2?l-w-10:l+10))+'px'});
$('plot').addEventListener('pointerleave',function(){$('tip').style.display='none';if(geo)geo.guide.setAttribute('visibility','hidden')});

function addPoint(p){if(!p||p.step==null||(p.train_loss==null&&p.val_loss==null)||(p.step===0&&!p.train_loss))return;
  var last=points[points.length-1];if(last&&p.step<last.step)return;
  var n={step:p.step,epoch:p.epoch,train:p.train_loss,val:p.val_loss};
  if(last&&last.step===p.step)points[points.length-1]=n;else points.push(n);
  if(points.length>400)points=points.filter(function(_,i){return i%2===0||i>points.length-60})}
function mergePoints(list){if(!list||!list.length)return;var by={};points.concat(list).forEach(function(p){by[p.step]=p});
  points=Object.keys(by).map(function(k){return by[k]}).sort(function(a,b){return a.step-b.step})}
function receive(r){var d=r.structuredContent;
  if(r.isError||!d||!d.view){if(!data){set($('sub'),'');state('');set($('note'),(r.content||[]).map(function(c){return c.text||''}).join(' ').slice(0,400))}return}
  data=d;if(d.view==='chart'){points=d.points||[];render();return}
  jobId=d.job&&d.job.id||null;points=[];mergePoints(d.points);addPoint(d.progress);render();schedule(300)}
function schedule(ms){clearTimeout(timer);timer=0;if(!canCall||!active()||!jobId)return;if(!startedPolling)startedPolling=Date.now();
  timer=setTimeout(poll,ms||(Date.now()-startedPolling<6e4?3000:Date.now()-startedPolling<6e5?8000:20000))}
function hold(x){var n=$('note');n.dataset.hold=x?'1':'';if(!x)delete n.dataset.hold;set(n,x||'')}
function poll(){timer=0;if(document.hidden)return;if(busy){schedule();return}busy=true;
  request('tools/call',{name:'training_live_view',arguments:{job_id:jobId}}).then(function(r){busy=false;var d=r.structuredContent;
    if(r.isError||!d||!d.job)throw new Error('no data');
    if(fails)hold('');fails=0;data=d;mergePoints(d.points);addPoint(d.progress);if(!active()){hold('');$('yes').hidden=$('no').hidden=true;$('stop').hidden=false;tell()}render();schedule()
  }).catch(function(){busy=false;fails++;hold(fails>5?t.gone:t.lost);schedule(Math.min(120000,8000*Math.pow(2,fails-1)))})}
document.addEventListener('visibilitychange',function(){if(!document.hidden&&!timer&&active())schedule(300)});
function tell(){if(told||!data.job)return;told=true;var p=data.progress||{};request('ui/update-model-context',{content:[{type:'text',text:'FrameTrain training '+data.job.id+' ended with status '+data.job.status+'. Epoch '+p.epoch+' of '+p.total_epochs+', train loss '+p.train_loss+', validation loss '+p.val_loss+'.'}]},8000).catch(function(){})}
function confirmStop(on){$('stop').hidden=on;$('yes').hidden=$('no').hidden=!on;if(on)$('no').focus()}
$('stop').onclick=function(){confirmStop(true)};$('no').onclick=function(){confirmStop(false);$('stop').focus()};
$('yes').onclick=function(){$('yes').disabled=$('no').disabled=true;hold(t.ask);
  request('tools/call',{name:'training_stop',arguments:{}}).then(function(r){if(r.isError)throw new Error((r.content||[]).map(function(c){return c.text||''}).join(' ').slice(0,200));hold(active()?t.sent:'');schedule(1500)})
  .catch(function(e){hold(active()?t.denied+e.message:'')}).then(function(){$('yes').disabled=$('no').disabled=false;confirmStop(false)})};

var lastH=0,lastW=0;function size(){var h=Math.ceil($('card').getBoundingClientRect().height),w=document.documentElement.clientWidth;if(h!==lastH||w!==lastW){var wide=w!==lastW;lastH=h;lastW=w;notify('ui/notifications/size-changed',{width:w,height:h});if(wide&&data)render()}}
if(window.ResizeObserver)new ResizeObserver(size).observe($('card'));
render();
request('ui/initialize',{protocolVersion:'2026-01-26',appInfo:{name:'FrameTrain',version:'1.0.0'},clientInfo:{name:'FrameTrain',version:'1.0.0'},appCapabilities:{availableDisplayModes:['inline']},capabilities:{}},15000).then(function(r){
  canCall=!!(r.hostCapabilities&&r.hostCapabilities.serverTools);context(r.hostContext||{});notify('ui/notifications/initialized');size();schedule(300)}).catch(function(){set($('note'),t.off)});
})();
</script>
</body>
</html>`
