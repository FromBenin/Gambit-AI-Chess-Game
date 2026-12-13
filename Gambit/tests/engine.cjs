const assert=require('node:assert/strict');
const C=require('../src/engine.js')();
function perft(p,depth){
  const list=C.moves(p);
  if (depth===1) return list.length;
  return list.reduce((total,m)=>total+perft(C.play(p,m),depth-1),0);
}
const start=C.position();
for (const [fen,counts] of [
  [undefined,[20,400,8902,197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',[48,2039,97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',[14,191,2812,43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',[6,264,9467]]
]) {
  const p=C.position(fen);
  counts.forEach((count,i)=>assert.equal(perft(p,i+1),count));
  assert.deepEqual(p,C.position(fen));
}
function line(sequence,p=start) {
  const history=[C.key(p)], notes=[];
  for (const move of sequence.split(' ')) {
    const m=C.moves(p).find(t=>C.uci(t)===move);
    assert(m,move);
    const next=C.play(p,m);
    notes.push(C.notation(p,m,next));
    p=next;
    history.push(C.key(p));
  }
  return {p,history,notes,result:C.outcome(p,history)};
}
const mate=line('f2f3 e7e5 g2g4');
for(let level=0;level<=2;level++){
  const reply=C.search(mate.p,level);
  assert.equal(C.uci(reply.move),'d8h4');
}
assert.equal(line('f2f3 e7e5 g2g4 d8h4').result.winner,-1);
assert.equal(line('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8').result.reason,'Threefold repetition');
assert.equal(line('e2e4 a7a6 e4e5 d7d5 e5d6').notes.at(-1),'exd6');
assert.equal(line('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1').notes.at(-1),'O-O');
assert.equal(line('a7a8n',C.position('7k/P7/8/8/8/8/8/7K w - - 0 1')).result.reason,'Insufficient material');
assert.equal(C.outcome(C.position('7k/5Q2/7K/8/8/8/8/8 b - - 0 1')).reason,'Stalemate');
assert.equal(C.outcome(C.position('7k/8/7K/8/8/8/8/R7 w - - 100 1')).reason,'Fifty-move rule');
const trap=C.position('3r2k1/8/8/3p4/8/8/8/3Q2K1 w - - 0 1');
assert.notEqual(C.uci(C.search(trap,1).move),'d1d5');
for(let level=0;level<=2;level++) {
  const {move,depth,nodes}=C.search(start,level);
  assert(C.moves(start).some(t=>C.uci(t)===C.uci(move)));
  console.log({level,depth,nodes,move:C.uci(move)});
}
console.log('All engine checks passed.');
