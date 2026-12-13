// A self-contained rules engine. The search worker gets its own copy, with no DOM state.
function createChess() {
  const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
  const value = [0, 100, 320, 335, 500, 925, 0];
  const straight = [-16, 16, -1, 1], diagonal = [-17, -15, 15, 17];
  const rays = straight.concat(diagonal), jumps = [-33,-31,-18,-14,14,18,31,33];
  const letters = ' PNBRQK', initial = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  // In the 0x88 layout, a8 = 0, a7 = 16 and a1 = 112. Bitmask 0x88 tests board edges.
  const squares = Array.from({length:64}, (_, i) => (i>>3)*16 + i%8);
  const name = i => 'abcdefgh'[i%8] + (8-(i>>4));
  const index = s => (8-Number(s[1]))*16 + 'abcdefgh'.indexOf(s[0]);
  const color = side => side === 1 ? 'White' : 'Black';
  const uci = m => name(m.from)+name(m.to)+(m.promote ? letters[m.promote].toLowerCase() : '');
  const rights = {0:8, 4:12, 7:4, 112:2, 116:3, 119:1};
  function position(fen=initial) {
    const [rows, turn, castle, ep, half] = fen.split(' ');
    const b = new Int8Array(128);
    let i = 0;
    for (const c of rows) {
      if (c === '/') i += 8;
      else if (+c) i += +c;
      else b[i++] = letters.indexOf(c.toUpperCase())*(c===c.toUpperCase()?1:-1);
    }
    return {b, side:turn==='w'?1:-1, castle:[...'KQkq'].reduce((v,c,j)=>castle.includes(c)?v|(1<<j):v,0),
      ep:ep==='-'?-1:index(ep), half:+half||0, wk:b.indexOf(KING), bk:b.indexOf(-KING)};
  }
  const king = p => p.side===1?p.wk:p.bk;
  function attacked(b, target, by) {
    const src = target+by*16;
    if (b[src-1]===by || b[src+1]===by) return true;
    for (const d of jumps) if (b[target+d]===by*KNIGHT) return true;
    for (let i=0; i<8; i++) {
      const d=rays[i];
      let j=target+d;
      if (b[j]===by*KING) return true;
      while (!(j&0x88) && !b[j]) j+=d;
      if (b[j]===by*QUEEN || b[j]===by*(i<4?ROOK:BISHOP)) return true;
    }
    return false;
  }
  const check = p => attacked(p.b,king(p),-p.side);

  function play(p,m) {
    const {from,to,promote}=m, {side}=p, b=p.b.slice(), piece=b[from];
    b[from]=0;
    if (m.ep) b[to+side*16]=0;
    if (m.castle) {
      const rook=from+(to>from?3:-4);
      b[(from+to)/2]=b[rook];
      b[rook]=0;
    }
    b[to]=promote?side*promote:piece;
    return {b, side:-side, castle:p.castle & ~(rights[from]|rights[to]),
      ep:Math.abs(piece)===PAWN && Math.abs(from-to)===32 ? (from+to)/2 : -1,
      half:m.capture||Math.abs(piece)===PAWN?0:p.half+1,
      wk:piece===KING?to:p.wk, bk:piece===-KING?to:p.bk};
  }

  function moves(p, tactical=false) {
    const {b,side}=p, result=[];
    // Temporarily move only the affected pieces to catch pins and en passant discoveries.
    function add(from,to,ep=false,castle=false) {
      const piece=b[from], victim=b[to];
      if (tactical && !victim && !ep && !(piece===side*PAWN && (to<8||to>=112))) return;
      b[from]=0;
      b[to]=piece;
      if (ep) b[to+side*16]=0;
      const safe=!attacked(b,piece===side*KING?to:king(p),-side);
      b[from]=piece;
      b[to]=victim;
      if (ep) b[to+side*16]=-side;
      if (!safe) return;
      const capture=ep?PAWN:Math.abs(victim);
      if (piece===side*PAWN && (to<8||to>=112)) {
        for (const promote of [QUEEN,ROOK,BISHOP,KNIGHT]) result.push({from,to,capture,promote});
      } else result.push({from,to,capture,ep,castle});
    }
    for (const from of squares) {
      const type=b[from]*side;
      if (type<=0) continue;
      if (type===PAWN) {
        const next=from-16*side;
        if (!b[next]) {
          add(from,next);
          if (!tactical && (from>>4)===(side===1?6:1) && !b[next-side*16]) add(from,next-side*16);
        }
        for (const to of [next-1,next+1]) {
          if (to&0x88) continue;
          if (b[to]*side<0) add(from,to);
          else if (to===p.ep && b[to+16*side]===-side) add(from,to,true);
        }
        continue;
      }
      const directions=type===KNIGHT?jumps:type===BISHOP?diagonal:type===ROOK?straight:rays;
      for (const d of directions) {
        for (let to=from+d; !(to&0x88) && b[to]*side<=0; to+=d) {
          add(from,to);
          if (b[to] || type===KING || type===KNIGHT) break;
        }
      }
      if (type!==KING || tactical || !p.castle || from!==(side===1?116:4) || check(p)) continue;
      for (const d of [1,-1]) {
        const rook=from+(d>0?3:-4);
        if (!(p.castle & rights[rook]) || b[rook]!==side*ROOK || b[from+d] || b[from+2*d]) continue;
        if (d<0 && b[from-3]) continue;
        if (!attacked(b,from+d,-side)) add(from,from+2*d,false,true);
      }
    }
    return result;
  }

  function key(p) {
    const ep=p.ep!==-1 && moves(p,true).some(m=>m.ep)?p.ep:-1;
    return String.fromCharCode(...p.b,p.side,p.castle,ep);
  }
  function insufficient(p) {
    let minors=0, knights=0, bishops=0;
    for (const i of squares) {
      const type=Math.abs(p.b[i]);
      if (!type || type===KING) continue;
      if (type===KNIGHT) knights++;
      else if (type===BISHOP) bishops|=1<<((i+(i>>4))&1);
      else return false;
      minors++;
    }
    return minors<=1 || (!knights && bishops!==3);
  }
  function outcome(p,history=[],legal=moves(p)) {
    if (!legal.length) return check(p)?{winner:-p.side,reason:'Checkmate'}:{winner:0,reason:'Stalemate'};
    if (insufficient(p)) return {winner:0,reason:'Insufficient material'};
    if (p.half>=100) return {winner:0,reason:'Fifty-move rule'};
    const id=key(p);
    if (history.filter(k=>k===id).length>=3) return {winner:0,reason:'Threefold repetition'};
    return null;
  }
  function notation(p,m,next,legal=moves(p)) {
    const type=Math.abs(p.b[m.from]), src=name(m.from);
    let text='';
    if (m.castle) text=m.to>m.from?'O-O':'O-O-O';
    else {
      if (type!==PAWN) {
        text=letters[type];
        const same=legal.filter(t=>t.to===m.to && t.from!==m.from && p.b[t.from]===p.b[m.from]);
        if (same.length) {
          if (!same.some(t=>t.from%8===m.from%8)) text+=src[0];
          else if (!same.some(t=>(t.from>>4)===(m.from>>4))) text+=src[1];
          else text+=src;
        }
      } else if (m.capture) text=src[0];
      text+=(m.capture?'x':'')+name(m.to)+(m.promote?'='+letters[m.promote]:'');
    }
    return text+(check(next)?(moves(next).length?'+':'#'):'');
  }

  function evaluate(p) {
    let score=0, force=0, pairW=0, pairB=0;
    const white=new Int8Array(10), black=new Int8Array(10);
    const center=(x,y)=>7-Math.abs(x-3.5)-Math.abs(y-3.5);
    for (const i of squares) {
      const piece=p.b[i];
      if (!piece) continue;
      const s=Math.sign(piece), t=Math.abs(piece), x=i%8, y=i>>4;
      const advance=s===1?6-y:y-1, c=center(x,y);
      let bonus=0;
      switch (t) {
        case PAWN:
          (s===1?white:black)[x+1]++;
          bonus=advance*advance*3 + (x===3||x===4?advance*7:0) + c*3;
          break;
        case KNIGHT: bonus=10*c-34-(advance<0?10:0); break;
        case BISHOP:
          if (s>0) pairW++; else pairB++;
          bonus=5*c-(advance<0?14:0);
          break;
        case ROOK: bonus=advance===5?23:c*2; break;
        case QUEEN: bonus=c*2; break;
      }
      if (t!==PAWN) force+=value[t];
      score+=s*(value[t]+bonus);
    }
    for (let x=1;x<=8;x++) {
      for (const pawns of [white,black]) {
        if (!pawns[x]) continue;
        const penalty=(pawns[x]-1)*15+(!pawns[x-1]&&!pawns[x+1]?12:0);
        score+=pawns===white?-penalty:penalty;
      }
    }
    function safety(i,s) {
      const x=i%8, y=i>>4;
      if (force<2400) return center(x,y)*10;
      let bonus=(y===(s===1?7:0)?0:-32)+(x===6||x===2?32:0);
      for (let d=-1; d<=1; d++) if (p.b[i-16*s+d]===s) bonus+=9;
      return bonus;
    }
    score+=safety(p.wk,1)-safety(p.bk,-1)+(pairW>=2?26:0)-(pairB>=2?26:0);
    return p.side*score;
  }

  // Iterative deepening always returns the last fully searched root iteration.
  // Search noisy positions beyond the horizon to account for recaptures and checks.
  function search(root,level=1,history=[key(root)],budget=[100,550,1600][level]) {
    const mate=30000, stop=Symbol(), deadline=performance.now()+budget;
    const maxDepth=[1,3,6][level], extra=[0,3,5][level];
    const path=new Map(), preferred=new Map();
    for (const id of history) path.set(id,(path.get(id)||0)+1);
    const legal=moves(root);
    if (outcome(root,history,legal)) return null;
    let nodes=0, best=legal[0], depth=0, score=-Infinity;
    function order(p,list,first) {
      for (const m of list) {
        m.priority=10*value[m.capture]+value[m.promote||0]-(m.capture?value[Math.abs(p.b[m.from])]:0);
        if (first && m.from===first.from && m.to===first.to && m.promote===first.promote) m.priority+=20000;
      }
      return list.sort((a,b)=>b.priority-a.priority);
    }
    function negamax(p,left,alpha,beta,ply) {
      if ((++nodes&127)===0 && performance.now()>=deadline) throw stop;
      const id=key(p), visits=path.get(id)||0;
      const danger=check(p), list=moves(p);
      if (!list.length) return danger?-mate+ply:0;
      if (visits>=2 || p.half>=100 || insufficient(p)) return 0;
      let candidates=list, high=-Infinity;
      if (left<=0) {
        const stand=evaluate(p);
        if (left<=-extra) return stand;
        if (!danger) {
          if (stand>=beta) return stand;
          high=stand;
          alpha=Math.max(alpha,stand);
          candidates=list.filter(m=>m.capture||m.promote);
        }
      }
      path.set(id,visits+1);
      let choice;
      for (const m of order(p,candidates,preferred.get(id))) {
        const result=-negamax(play(p,m),left-1,-beta,-alpha,ply+1);
        if (result>high) { high=result; choice=m; }
        alpha=Math.max(alpha,result);
        if (alpha>=beta) break;
      }
      if (visits) path.set(id,visits); else path.delete(id);
      if (left>0 && choice) preferred.set(id,choice);
      return high;
    }
    for (let d=1;d<=maxDepth;d++) {
      try {
        let high=-Infinity, choice;
        for (const m of order(root,legal,depth?best:null)) {
          let result=-negamax(play(root,m),d-1,-Infinity,-high,1);
          if (level===0 && Math.abs(result)<mate-100) result+=Math.random()*65;
          if (result>high) { high=result; choice=m; }
        }
        best=choice; score=high; depth=d;
        if (score>=mate-100 || performance.now()>=deadline) break;
      } catch (err) {
        if (err!==stop) throw err;
        break;
      }
    }
    return {move:best,depth,score,nodes};
  }
  return {position, moves, play, key, check, king, outcome, notation, search, evaluate,
    name, index, color, uci, squares, value};
}
if (typeof module!=='undefined') module.exports=createChess;
