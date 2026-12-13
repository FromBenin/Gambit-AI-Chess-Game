// Exercise the built scripts without a browser. DOM shims cover only the methods
// used here. These are interaction/state tests, separate from visual layout checks.
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const html=fs.readFileSync(require.resolve('../dist/index.html'),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length);
for(const [,id] of html.matchAll(/href="#([a-zA-Z0-9]+)"/g))assert(ids.includes(id),id);
class Element {
  dataset={}; children=[]; style={}; className=''; attributes={};
  classList={contains:s=>this.className.split(' ').includes(s)};
  append(el){this.children.push(el);}
  setAttribute(k,v){this.attributes[k]=v;}
  insertAdjacentHTML(){}
  querySelector(s){return s==='.man'?{animate(){},style:{removeProperty(){}}}:null;}
  closest(){return this;}
  showModal(){this.open=true;}
  close(){this.open=false;}
  focus(){}
  setPointerCapture(){}
  replaceChildren(...els){this.children=els;}
  set innerHTML(str){this.markup=str;for(const [,id] of str.matchAll(/id="(time\d)"/g))els[id]=new Element();}
  get innerHTML(){return this.markup;}
}
const els=Object.fromEntries(ids.map(id=>[id,new Element()]));
els.difficulty.children=[0,1,2].map(n=>Object.assign(new Element(),{dataset:{level:String(n)}}));
const document={body:new Element(),getElementById:id=>els[id],createElement:()=>new Element(),
  addEventListener(){},querySelectorAll:()=>[],querySelector:()=>els.difficulty};
let queue=[], jobs=0;
class Worker {
  postMessage(data){
    jobs++;
    const context={performance,postMessage:result=>this.onmessage({data:result})};
    vm.runInNewContext(run('workerSource'),context);
    context.onmessage({data:structuredClone(data)});
  }
  terminate(){}
}
const ctx=vm.createContext({document,Worker,performance,console,Blob,URL,matchMedia:()=>({matches:false}),
  setInterval(){},setTimeout(fn){queue.push(fn);return fn;},clearTimeout(fn){queue=queue.filter(f=>f!==fn)}});
const run=code=>vm.runInContext(code,ctx);
for(const [,src] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))run(src);
function tap(sq){
  const tile=els.board.children.find(el=>el.attributes['aria-label'].startsWith(sq+','));
  assert(tile,sq);
  document.elementFromPoint=()=>tile;
  const event={isPrimary:true,button:0,target:tile,pointerId:1};
  els.board.onpointerdown(event);
  els.board.onpointerup(event);
}
function move(s){tap(s.slice(0,2));tap(s.slice(2));}
function start(mode,side='1',level='1'){
  els.new.onclick();
  els.mode.value=mode;els.side.value=side;els.level.value=level;
  els.newForm.onsubmit({preventDefault(){}});
}
assert.equal(els.board.children.length,64);
assert.equal(els.status.textContent,'Your turn');
tap('e2');
assert.equal(els.board.children.filter(t=>t.classList.contains('target')).length,2);
tap('e4');
assert.equal(run('current().note'),'e4');
assert.equal(run('interactive()'),false);
queue.shift()();
assert.equal(run('cursor'),2);
assert.equal(run('interactive()'),true);
els.goPrev.onclick();assert.equal(els.status.textContent,'Reviewing');
els.goLast.onclick();els.rotate.onclick();
assert.equal(els.board.children[0].dataset.sq,119);
els.takeback.onclick();assert.equal(run('cursor'),0);
move('h2h3');assert(jobs>0);
queue.shift()();assert.equal(run('cursor'),2);
els.suggest.onclick();queue.shift()();assert.equal(run('!!hint'),true);
assert.equal(els.board.children.filter(t=>t.classList.contains('suggested')).length,2);
start('ai','-1');queue.shift()();assert.equal(run('interactive()'),true);
assert.equal(els.takeback.disabled,true);
start('watch');els.suggest.onclick();assert.equal(queue.length,0);
els.suggest.onclick();queue.shift()();assert.equal(run('cursor'),1);
start('local');assert.equal(queue.length,0);
for(const m of ['f2f3','e7e5','g2g4','d8h4']) move(m);
assert.equal(els.status.textContent,'Black wins');
assert.equal(els.detail.textContent,'Checkmate');
assert.equal(run('current().note'),'Qh4#');
els.takeback.onclick();assert.equal(run('interactive()'),true);
start('local');
for(const m of ['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2','b7a8']) move(m);
assert(els.promotion.open);assert.equal(els.promoteChoices.children.length,4);
els.promoteChoices.children[3].onclick();assert.equal(run('current().p.b[0]'),2);
console.log('Bundled UI state, worker, history, game modes, hint, mate and promotion passed.');
