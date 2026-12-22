export type Cell = readonly [number,number];
export type Piece = {id:string;cells:Cell[];color:number;position:Cell|null;cuttable:boolean};
export type State = {pieces:Piece[];cuts:number};
const key=([x,y]:Cell)=>x+','+y;
export function normalize(cells:Cell[]):Cell[]{
  const x=Math.min(...cells.map(c=>c[0])),y=Math.min(...cells.map(c=>c[1]));
  return cells.map(c=>[c[0]-x,c[1]-y]);
}
export function split(cells:Cell[],axis:'x'|'y',line:number):Cell[][]{
  const a=axis==='x'?0:1,remaining=new Map(cells.map(c=>[key(c),c])),parts:Cell[][]=[];
  while(remaining.size){
    const first=remaining.values().next().value!;remaining.delete(key(first));
    const queue=[first],part:Cell[]=[];
    for(let i=0;i<queue.length;i++){
      const c=queue[i];part.push(c);
      for(const d of [[1,0],[-1,0],[0,1],[0,-1]]){
        const n:Cell=[c[0]+d[0],c[1]+d[1]],v=remaining.get(key(n));
        if(v&&(v[a]<line)===(first[a]<line)){remaining.delete(key(n));queue.push(v);}
      }
    }
    parts.push(normalize(part));
  }
  return parts;
}
export class GameEngine{
  private history:State[]=[];
  private serial=0;
  state:State;
  constructor(readonly size:number,pieces:Piece[],cuts:number){this.state=structuredClone({pieces,cuts});}
  private save(){this.history.push(structuredClone(this.state));}
  fits(id:string,pos:Cell){
    const p=this.state.pieces.find(p=>p.id===id);if(!p||!pos.every(Number.isInteger))return false;
    const occupied=new Set<string>();
    for(const q of this.state.pieces)if(q.id!==id&&q.position)for(const c of q.cells)occupied.add(key([c[0]+q.position[0],c[1]+q.position[1]]));
    return p.cells.every(c=>{const x=c[0]+pos[0],y=c[1]+pos[1];return x>=0&&y>=0&&x<this.size&&y<this.size&&!occupied.has(key([x,y]));});
  }
  snap(id:string,x:number,y:number,previous:Cell|null=null):Cell|null{
    let best:Cell|null=null,d=.85;
    for(let j=Math.round(y)-1;j<=Math.round(y)+1;j++)for(let i=Math.round(x)-1;i<=Math.round(x)+1;i++){
      const distance=Math.hypot(i-x,j-y);if(distance<=d&&this.fits(id,[i,j])){best=[i,j];d=distance;}
    }
    if(best&&previous&&this.fits(id,previous)&&Math.hypot(previous[0]-x,previous[1]-y)<=Math.min(.85,d+.12))return previous;
    return best;
  }
  place(id:string,pos:Cell|null){
    const p=this.state.pieces.find(p=>p.id===id);if(!p||(pos&&!this.fits(id,pos)))return false;
    if(JSON.stringify(p.position)===JSON.stringify(pos))return true;
    this.save();p.position=pos;return true;
  }
  cut(id:string,axis:'x'|'y',line:number){
    const p=this.state.pieces.find(p=>p.id===id);
    if(!p||p.position||!p.cuttable||this.state.cuts<=0||!Number.isInteger(line))return false;
    const a=axis==='x'?0:1;if(!p.cells.some(c=>c[a]<line)||!p.cells.some(c=>c[a]>=line))return false;
    const parts=split(p.cells,axis,line);if(parts.length<2)return false;
    this.save();this.state.cuts--;
    this.state.pieces.splice(this.state.pieces.indexOf(p),1,...parts.map(cells=>({id:p.id+'-'+(++this.serial),cells,color:p.color,position:null,cuttable:false})));return true;
  }
  rotate(id:string){const p=this.state.pieces.find(p=>p.id===id);if(!p||p.position)return false;this.save();p.cells=normalize(p.cells.map(([x,y])=>[-y,x]));return true;}
  paint(id:string,color:number){const p=this.state.pieces.find(p=>p.id===id);if(!p)return false;this.save();p.color=color;return true;}
  undo(){const old=this.history.pop();if(!old)return false;this.state=old;return true;}
  get filled(){return this.state.pieces.reduce((n,p)=>n+(p.position?p.cells.length:0),0);}
  get won(){return this.filled===this.size*this.size;}
}
