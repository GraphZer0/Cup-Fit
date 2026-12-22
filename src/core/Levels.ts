import {normalize,type Cell,type Piece} from './GameEngine';
export type Level={pieces:Piece[];cuts:number;title:string;solution:{cells:Cell[];position:Cell}[]};
const colors=[0xb747ed,0x76d91b,0xffbd16,0xff469b,0x219cff,0xff7533];
const layouts=[
['AAAA','BBBB','CCCC','DDDD'],
['AABB','AABB','CCDD','CCDD'],
['AAAB','ACBB','CCBD','CDDD'],
['AAAB','ABBB','CCDD','CCDD'],
['AABB','ACCB','DCCD','DDDD'],
['AAAB','ACBB','CCDD','CDDD'],
['ABBB','AABB','ACDD','CCDD'],
['AAAB','ACBB','DCCD','DDDD'],
['AABB','ACBB','ACDD','CCDD'],
['AAAB','ACBB','DCCD','DDDD']
];
export function level(index:number):Level{
 const rows=layouts[index%layouts.length],groups=new Map<string,Cell[]>();
 rows.forEach((row,y)=>[...row].forEach((c,x)=>{const a=groups.get(c)||[];a.push([x,y]);groups.set(c,a);}));
 const solution=[...groups.values()].map(cells=>({cells:normalize(cells),position:[Math.min(...cells.map(c=>c[0])),Math.min(...cells.map(c=>c[1]))] as Cell}));
 const pieces=solution.map((s,i)=>({id:'p'+i,cells:s.cells,color:colors[i],position:null,cuttable:true}));
 // An extra attached cell must be removed or left unused after cutting.
 if(index===1||index>=3){const p=pieces[0],w=Math.max(...p.cells.map(c=>c[0]))+1;const edge=p.cells.find(c=>c[0]===w-1)!;p.cells=[...p.cells,[w,edge[1]]];}
 return {pieces,cuts:index===0||index===2?0:index>=7?2:1,title:['Первые шаги','Ножницы','Формы','Точный разрез','Цветные блоки','Повороты','Лабиринт','Два разреза','Мозаика','Мастер'][index%10],solution};
}
