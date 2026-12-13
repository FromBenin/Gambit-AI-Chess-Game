// Package the source as one offline file. No bundler or network required.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
const read=name=>readFileSync(new URL('./src/'+name,import.meta.url),'utf8');
let seed=958;
const random=()=> (seed=seed*16807%2147483647)/2147483647;
function trees(start,end,base,drop,scale) {
  let out='';
  for(let x=start;x<end;x+=2+random()*4) {
    const y=base-drop*(x-start)/(end-start), size=scale*(.15+random()*.85);
    out+='<use href="#pine" transform="translate('+x.toFixed(1)+' '+(y-31*size).toFixed(1)+') scale('+size.toFixed(2)+')"/>';
  }
  return out;
}
const stars=Array.from({length:65},()=>{
  const x=135+random()*270,y=random()*80;
  return '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+(.25+random()*.9).toFixed(1)+'" opacity="'+(.4+random()*.5).toFixed(1)+'"/>';
}).join('');
const art=read('landscape.svg').replace('<!-- STARS -->',stars)
  .replace('<!-- FAR -->',trees(110,228,117,-27,1.5)+trees(230,285,139,25,.7)+trees(360,403,112,12,1.3))
  .replace('<!-- NEAR -->',trees(130,268,133,-22,.74)+trees(295,370,147,27,.65)+trees(366,410,126,27,1.9));
const html=read('index.pen.html')
  .replace(/\{\{(\w+)\}\}/g,'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#$1"/></svg>')
  .replace('/* STYLE */',()=>read('style.css'))
  .replace('<!-- PIECES -->',()=>read('pieces.svg'))
  .replace('<!-- LANDSCAPE -->',()=>art)
  .replace('/* ENGINE */',()=>read('engine.js'))
  .replace('/* APP */',()=>read('app.js'));
mkdirSync(new URL('./dist/',import.meta.url),{recursive:true});
writeFileSync(new URL('./dist/index.html',import.meta.url),html);
