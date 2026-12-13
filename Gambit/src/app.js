'use strict';
const chess=createChess(), $=id=>document.getElementById(id);
const icon=id=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#'+id+'"/></svg>';
const names=['','pawn','knight','bishop','rook','queen','king'];
function piece(code,cls='man') {
  return '<svg aria-hidden="true" class="'+cls+(code<0?' black':'')+'" viewBox="0 0 64 64"><use href="#piece'+Math.abs(code)+'"/></svg>';
}
const prefs={theme:'violet',legal:true,coords:true,effects:true};
try { Object.assign(prefs,JSON.parse(localStorage.getItem('gambit-prefs'))); } catch {}
let mode='ai', human=1, level=1, pace=850, flipped=false, paused=false;
let historyList, cursor, selected, hint, dragging, thinking, timerStart, sound, toastTimer;
const latest=()=>historyList.length-1;
const current=()=>historyList[cursor];
const robot=s=>mode==='watch'||(mode==='ai'&&human!==s);
const live=()=>cursor===latest() && !current().result && !paused;
const interactive=()=>live() && !robot(current().p.side);
const sideName=s=>mode==='local'?chess.color(s):mode==='watch'?(s===1?'Nova':'Orion'):robot(s)?'Nova':'You';
function announce(message) {
  clearTimeout(toastTimer);
  $('toast').textContent=message;
  $('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,2200);
}
function updatePrefs() {
  document.body.dataset.theme=prefs.theme;
  $('theme').value=prefs.theme;
  for (const id of ['legal','coords','effects']) $(id).checked=prefs[id];
  $('audio').innerHTML=icon(prefs.effects?'sound':'muted');
  $('audio').title=prefs.effects?'Mute sound':'Enable sound';
  $('audio').setAttribute('aria-label',$('audio').title);
  try {localStorage.setItem('gambit-prefs',JSON.stringify(prefs));} catch {}
}
document.addEventListener('pointerdown',()=>{
  if (prefs.effects && window.AudioContext) {
    sound??=new AudioContext();
    if (sound.state==='suspended') sound.resume();
  }
});
function tick(capture) {
  if (!prefs.effects||!sound) return;
  const osc=sound.createOscillator(), gain=sound.createGain(), now=sound.currentTime;
  osc.type='triangle';
  osc.frequency.setValueAtTime(capture?410:640,now);
  osc.frequency.exponentialRampToValueAtTime(115,now+.065);
  gain.gain.setValueAtTime(.13,now);
  gain.gain.exponentialRampToValueAtTime(.0001,now+.1);
  osc.connect(gain).connect(sound.destination);
  osc.start(now); osc.stop(now+.1);
}
function newGame() {
  const p=chess.position();
  historyList=[{p,id:chess.key(p),legal:chess.moves(p),times:[0,0]}];
  cursor=0; flipped=mode==='ai'&&human<0;
  paused=false;
  timerStart=0;
  $('toast').hidden=true;
  refresh();
}

function elapsed(){
  const times=current().times.slice();
  if (timerStart) times[current().p.side===1?0:1]+=performance.now()-timerStart;
  return times;
}
function clocks(){
  const times=elapsed();
  for (const [i,ms] of times.entries()) {
    const seconds=Math.floor(ms/1000);
    $('time'+i).textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  }
}
function player(side){
  const ai=robot(side), color=chess.color(side), active=live()&&side===current().p.side;
  const taken=[], balance=[0,0];
  for(let i=1;i<=cursor;i++){
    const {m,p}=historyList[i], who=p.side<0?0:1;
    if (m.capture && p.side===-side) taken.push(m.capture);
    const points=[0,1,3,3,5,9];
    balance[who]+=points[m.capture]+(m.promote?points[m.promote]-1:0);
  }
  const diff=(balance[0]-balance[1])*side;
  return '<div class="identity"><div class="avatar '+(ai?'ai':'')+'">'+icon(ai?'bot':'person')+'</div>'+
    '<div><div class="who">'+sideName(side)+(ai?'<span class="badge">AI</span>':'')+'</div>'+
    '<div class="sub"><span class="dot '+color.toLowerCase()+'"></span>'+color+
    '<div class="captures">'+taken.sort().map(n=>piece(n,'mini')).join('')+(diff>0?'<span>+'+diff+'</span>':'')+'</div></div></div></div>'+
    '<div title="Elapsed time" class="clock '+(active?'active':'')+'">'+icon('clock')+'<span id="time'+(side===1?0:1)+'"></span></div>';
}

const tiles=chess.squares.map((_,i)=>{
  const el=document.createElement('button');
  el.className='square'; el.tabIndex=i===52?0:-1;
  $('board').append(el);
  return el;
});
function board(){
  const {p,m,legal}=current(), danger=chess.check(p)?chess.king(p):-1;
  const focused=tiles.findIndex(el=>el.tabIndex===0);
  tiles.forEach((el,i)=>{
    const sq=chess.squares[flipped?63-i:i], code=p.b[sq], label=chess.name(sq);
    const target=legal.find(t=>t.from===selected&&t.to===sq);
    el.dataset.sq=sq;
    el.className=['square',(i+(i>>3))%2?'dark':'',sq===selected?'selected':'',
      interactive()&&p.side*code>0?'own':'',danger===sq?'checked':'',
      m&&(sq===m.from||sq===m.to)?'recent':'',hint&&(sq===hint.from||sq===hint.to)?'suggested':'',
      target?'target':'',target?.capture?'capture':'',prefs.legal?'show':''].join(' ');
    el.setAttribute('aria-label',label+(code?', '+chess.color(Math.sign(code))+' '+names[Math.abs(code)]:', empty')+(target?', legal move':''));
    el.setAttribute('aria-pressed',sq===selected);
    let markup=code?piece(code):'';
    if (prefs.coords && i%8===0) markup+='<span class="coord rank">'+label[1]+'</span>';
    if (prefs.coords && i>=56) markup+='<span class="coord file">'+label[0]+'</span>';
    if(el.markup!==markup){el.innerHTML=markup;el.markup=markup;}
    el.tabIndex=i===focused?0:-1;
  });
}
function renderStatus(){
  const {p,result}=current(), turn=chess.color(p.side), danger=chess.check(p);
  let title, detail;
  if (cursor!==latest()) {
    title='Reviewing'; detail=cursor?'Move '+Math.ceil(cursor/2)+' of '+Math.ceil(latest()/2):'Starting position';
  } else if (result){
    title=result.winner?chess.color(result.winner)+' wins':'Draw';
    detail=result.reason;
  } else if (paused){
    title='Paused'; detail=turn+' to move';
  } else if (hint){
    title='Try '+chess.name(hint.to);detail='Move '+chess.name(hint.from)+' to '+chess.name(hint.to);
  } else if (thinking?.type==='hint') {
    title='Finding a hint…'; detail=turn+' to move';
  } else {
    title=robot(p.side)?'Thinking…':mode==='ai'?'Your turn':turn+' to move';
    detail=danger?turn+' is in check':mode==='ai'?(robot(p.side)?'Nova to move':'Playing as '+chess.color(human)):'Move '+(Math.floor(cursor/2)+1);
  }
  $('status').textContent=title;
  $('detail').textContent=detail;
}
function logMoves(){
  const log=$('moves');
  if (!latest()) {
    log.innerHTML='<div class="empty"><svg viewBox="0 0 86 68" aria-hidden="true"><use href="#piece1" transform="translate(36 16) scale(.8)"/><use href="#piece2" transform="translate(-3 0) scale(1.1)"/></svg><strong>No moves yet</strong><span>Make a move to begin</span></div>';
  } else {
    let html='';
    for(let i=1;i<=latest();i+=2){
      html+='<div class="row"><span>'+((i+1)/2)+'.</span>';
      for(let j=i;j<=Math.min(i+1,latest());j++) {
        html+='<button data-ply="'+j+'" aria-current="'+(j===cursor)+'">'+historyList[j].note+'</button>';
      }
      html+='</div>';
    }
    log.innerHTML=html;
    const target=log.querySelector('[aria-current=true]');
    if (target) log.scrollTop=target.parentElement.offsetTop-log.firstElementChild.offsetTop-log.clientHeight/2+20;
  }
  $('copyMoves').disabled=!latest();
  $('goFirst').disabled=$('goPrev').disabled=cursor===0;
  $('goLast').disabled=$('goNext').disabled=cursor===latest();
}
function render(){
  $('above').innerHTML=player(flipped?1:-1);
  $('below').innerHTML=player(flipped?-1:1);
  clocks();board();renderStatus();logMoves();
  document.querySelector('.difficulty').hidden=mode==='local';
  for(const el of $('difficulty').children) el.setAttribute('aria-pressed',Number(el.dataset.level)===level);
  $('takeback').disabled=cursor!==latest()||undoIndex()<0;
  $('suggest').innerHTML=mode==='watch'?(paused?icon('play')+'Play':icon('pause')+'Pause'):icon('hint')+'Hint';
  $('suggest').disabled=mode==='watch'?cursor!==latest()||!!current().result:!interactive()||!!thinking;
}

// Creating a worker from the rules function keeps the downloaded HTML usable offline.
const workerSource=createChess.toString()+'; const engine=createChess(); onmessage=e=>postMessage(engine.search(...e.data));';
function cancel(){
  if (!thinking) return;
  thinking.worker?.terminate();clearTimeout(thinking.timeout);
  thinking=null;
}
// Vary sound opening choices. After leaving a known line, every reply is searched.
const openings=[
  'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6',
  'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5',
  'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4',
  'e2e4 e7e6 d2d4 d7d5',
  'd2d4 d7d5 c2c4 e7e6',
  'd2d4 g8f6 c2c4 g7g6',
  'c2c4 e7e5 b1c3 g8f6',
  'g1f3 d7d5 d2d4 g8f6'
].map(line=>line.split(' '));
function openingMove() {
  if (cursor>=6) return;
  const played=historyList.slice(1).map(e=>chess.uci(e.m));
  const lines=openings.filter(line=>cursor<line.length&&played.every((m,i)=>line[i]===m));
  if (!lines.length) return;
  const move=lines[Math.floor(Math.random()*lines.length)][cursor];
  return current().legal.find(m=>chess.uci(m)===move);
}
function compute(type) {
  cancel();
  const job=thinking={type}, isHint=type==='hint', started=performance.now();
  const params=[current().p,isHint?2:level,historyList.map(v=>v.id),isHint?900:undefined];
  function finish(result){
    if (thinking!==job) return;
    job.worker?.terminate();
    const delay=isHint?0:mode==='watch'?pace:550;
    job.timeout=setTimeout(()=>{
      if (thinking!==job) return;
      thinking=null;
      const m=current().legal.find(t=>chess.uci(t)===chess.uci(result.move));
      if (isHint) {hint=m; render();}
      else makeMove(m);
    },Math.max(0,delay-(performance.now()-started)));
  }
  function fallback(){
    job.worker?.terminate();
    if (thinking===job) job.timeout=setTimeout(()=>finish(chess.search(...params.slice(0,3),250)),10);
  }
  const book=!isHint && level>0 && openingMove();
  if (book) {finish({move:book});return;}
  try {
    const url=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}));
    try {job.worker=new Worker(url);} finally {URL.revokeObjectURL(url);}
    job.worker.onmessage=e=>finish(e.data);
    job.worker.onerror=e=>{e.preventDefault();fallback();};
    job.worker.postMessage(params);
  } catch {fallback();}
  $('suggest').disabled=mode!=='watch';
  renderStatus();
}
function refresh(){
  cancel();endDrag();selected=null;hint=null;
  if (live() && (cursor || robot(current().p.side))) timerStart=performance.now();
  else timerStart=0;
  render();
  if(live()&&robot(current().p.side)) compute('play');
}
function makeMove(m){
  if(!live()||!m) return;
  const {p,legal}=current(), next=chess.play(p,m);
  const entry={p:next,id:chess.key(next),times:elapsed(),legal:chess.moves(next),m,note:chess.notation(p,m,next,legal)};
  historyList.push(entry);cursor++;
  entry.result=chess.outcome(next,historyList.map(v=>v.id),entry.legal);
  tick(m.capture);
  refresh();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const dest=tiles.find(el=>+el.dataset.sq===m.to).querySelector('.man');
    const step=$('board').clientWidth/8*(flipped?-1:1);
    const dx=(m.from%8-m.to%8)*step, dy=((m.from>>4)-(m.to>>4))*step;
    dest.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:155,easing:'ease-out'});
  }
}
function navigate(index){
  if(index===cursor||index<0||index>latest()) return;
  if(timerStart) current().times=elapsed();
  cursor=index;refresh();
}
function undoIndex(){
  let i=latest()-1;
  if(mode==='ai'&&i>=0&&robot(historyList[i].p.side)) i--;
  return i;
}
$('takeback').onclick=()=>{
  const i=undoIndex();
  if(i<0) return;
  historyList.length=i+1;cursor=i;
  if(mode==='watch') paused=true;
  refresh();
};
$('suggest').onclick=()=>{
  if(mode==='watch'){
    if(timerStart) current().times=elapsed();
    paused=!paused;refresh();
  } else if(interactive()){
    selected=null;hint=null;board();compute('hint');
  }
};
$('rotate').onclick=()=>{flipped=!flipped;endDrag();render();};
$('moves').onclick=e=>{if(e.target.dataset.ply)navigate(+e.target.dataset.ply);};
$('goFirst').onclick=()=>navigate(0);
$('goLast').onclick=()=>navigate(latest());
$('goPrev').onclick=()=>navigate(cursor-1);
$('goNext').onclick=()=>navigate(cursor+1);

function activate(sq){
  if(!interactive()) return;
  const options=current().legal.filter(m=>m.from===selected&&m.to===sq);
  if(options.length>1){
    $('promoteChoices').replaceChildren(...options.map(m=>{
      const el=document.createElement('button');
      el.innerHTML=piece(m.promote*current().p.side);
      el.setAttribute('aria-label',names[m.promote]);
      el.onclick=()=>{$('promotion').close();makeMove(m);};
      return el;
    }));
    $('promotion').showModal();
  } else if(options.length) makeMove(options[0]);
  else {
    selected=selected!==sq && current().p.b[sq]*current().p.side>0?sq:null;
    board();
  }
}
function focusTile(el){
  tiles.forEach(t=>t.tabIndex=t===el?0:-1);
  el.focus({preventScroll:true});
}
$('board').onkeydown=e=>{
  const step={ArrowRight:1,ArrowLeft:-1,ArrowUp:-8,ArrowDown:8}[e.key];
  if(step){
    e.preventDefault();
    const i=tiles.indexOf(e.target)+step;
    if(tiles[i]) focusTile(tiles[i]);
  }
  if(e.key==='Escape'){selected=hint=null;board();renderStatus();}
};
$('board').onclick=e=>{
  const tile=e.target.closest('.square');
  if(tile && e.detail===0) activate(+tile.dataset.sq);
};
function endDrag(){
  if(!dragging)return;
  dragging.ghost?.remove();
  dragging.el.querySelector('.man')?.style.removeProperty('opacity');
  dragging.over?.classList.remove('over');
  dragging=null;
}
$('board').onpointerdown=e=>{
  if(e.button!==0 || !e.isPrimary) return;
  const el=e.target.closest('.square');
  if(!el)return;
  focusTile(el);
  if(cursor!==latest()){announce('Use the last arrow to return to the live board.');return;}
  if(!interactive())return;
  endDrag();
  dragging={el,x:e.clientX,y:e.clientY,id:e.pointerId};
  $('board').setPointerCapture(e.pointerId);
};
function tileAt(e){return document.elementFromPoint(e.clientX,e.clientY)?.closest('.square');}
$('board').onpointermove=e=>{
  const d=dragging;
  if(!d||d.id!==e.pointerId||!d.el.classList.contains('own'))return;
  if(!d.ghost&&Math.hypot(d.x-e.clientX,d.y-e.clientY)>5){
    selected=+d.el.dataset.sq;board();
    const man=d.el.querySelector('.man');
    d.ghost=man.cloneNode(true);d.ghost.classList.add('ghost');
    d.size=d.el.offsetWidth;
    d.ghost.style.width=d.ghost.style.height=d.size+'px';
    man.style.opacity='.25';
    document.body.append(d.ghost);
  }
  if(!d.ghost)return;
  d.ghost.style.left=e.clientX-d.size/2+'px';
  d.ghost.style.top=e.clientY-d.size/2+'px';
  d.over?.classList.remove('over');
  d.over=tileAt(e);
  d.over?.classList.add('over');
};
$('board').onpointerup=e=>{
  if(dragging?.id!==e.pointerId)return;
  const {el,ghost}=dragging, dest=tileAt(e);
  endDrag();
  if(dest && (ghost?dest!==el:dest===el))activate(+dest.dataset.sq);
};
$('board').onlostpointercapture=endDrag;
$('board').onpointercancel=endDrag;

$('copyMoves').onclick=async()=>{
  const result=historyList.at(-1).result;
  let text=historyList.slice(1).map(({note},i)=>(i%2?'':(i/2+1)+'. ')+note).join(' ');
  text+=' '+(!result?'*':result.winner===1?'1-0':result.winner===-1?'0-1':'1/2-1/2');
  try {await navigator.clipboard.writeText(text);announce('Game notation copied');}
  catch {window.prompt('Copy game notation',text);}
};
for(const el of $('difficulty').children) {
  const n=+el.dataset.level;
  el.insertAdjacentHTML('afterbegin','<span aria-hidden="true" class="bars">'+[0,1,2].map(i=>'<i class="'+(i>n?'dim':'')+'"></i>').join('')+'</span>');
  el.onclick=()=>{
    if(level===n)return;
    level=n;
    render();
    if(thinking?.type==='play') compute('play');
  };
}
$('new').onclick=()=>{
  $('mode').value=mode;
  $('level').value=level;
  $('side').value=human;
  $('pace').value=pace;
  $('mode').onchange();
  $('resetWarn').hidden=!latest();
  $('setup').showModal();
};
$('mode').onchange=()=>{
  $('sideRow').hidden=$('mode').value!=='ai';
  $('levelRow').hidden=$('mode').value==='local';
  $('paceRow').hidden=$('mode').value!=='watch';
};
$('newForm').onsubmit=e=>{
  e.preventDefault();
  mode=$('mode').value;level=+$('level').value;
  human=+$('side').value||(Math.random()<.5?1:-1);
  pace=+$('pace').value;
  $('setup').close();newGame();
};
$('settings').onclick=()=>$('prefs').showModal();
$('audio').onclick=()=>{prefs.effects=!prefs.effects;updatePrefs();};
for(const id of Object.keys(prefs)) {
  $(id).onchange=()=>{
    prefs[id]=id==='theme'?$(id).value:$(id).checked;
    updatePrefs();board();
  };
}
for(const button of document.querySelectorAll('.dismiss'))button.onclick=()=>button.closest('dialog').close();
updatePrefs();newGame();setInterval(clocks,250);
