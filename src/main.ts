import Phaser from 'phaser';
type Cell=[number,number];
type Piece={cells:Cell[],color:number,x:number,y:number,placed:boolean,view?:Phaser.GameObjects.Container};
const levels:Cell[][][]=[
 [[[0,0],[1,0],[2,0]],[[0,0],[1,0],[2,0]],[[0,0],[1,0],[2,0]]],
 [[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]]],
 [[[0,0],[0,1],[0,2]],[[0,0],[1,0],[2,0]],[[0,0],[0,1],[0,2]]]
];
const colors=[0xf6b84a,0x68c9a4,0x9b91ee,0xf58e9b,0x65b9ef];
const S=48,BX=108,BY=155;
class Game extends Phaser.Scene{
 level=0; pieces:Piece[]=[]; selected:Piece|null=null; mode='move'; status!:Phaser.GameObjects.Text; won=false; cuts=0;
 create(){this.startLevel(0)}
 button(x:number,y:number,label:string,fn:()=>void){return this.add.text(x,y,label,{fontSize:'17px',backgroundColor:'#554467',padding:{x:10,y:9},color:'#fff'}).setOrigin(.5).setInteractive({useHandCursor:true}).on('pointerdown',fn)}
 startLevel(n:number){this.children.removeAll(true);this.input.removeAllListeners();this.level=n;this.selected=null;this.mode='move';this.won=false;this.cuts=0;
 this.add.text(180,35,'CUP-FIT',{fontSize:'32px',fontStyle:'bold',color:'#ffe4ad'}).setOrigin(.5);
 this.add.text(180,80,'Уровень '+(n+1)+' / 3',{fontSize:'20px'}).setOrigin(.5);
 this.status=this.add.text(180,110,['Заполни поле фигурами','Разрежь квадрат на полоски','Поворачивай фигуры'][n],{fontSize:'15px',color:'#e6d9f0'}).setOrigin(.5);
 this.add.rectangle(180,227,164,164,0xa66b3c).setStrokeStyle(5,0xe0a96c);
 for(let y=0;y<3;y++)for(let x=0;x<3;x++)this.add.rectangle(BX+x*S+S/2,BY+y*S+S/2,S-3,S-3,0x493748);
 this.pieces=levels[n].map((cells,i)=>({cells:cells.map(c=>[...c] as Cell),color:colors[i],x:20+i*110,y:350,placed:false}));
 this.layout();this.button(55,560,'Ножницы',()=>{this.mode='cut';this.status.setText('Нажми на фигуру для разреза')});
 this.button(180,560,'Поворот',()=>this.rotate());this.button(305,560,'Сброс',()=>this.startLevel(n));
 this.button(180,610,'Двигать',()=>{this.mode='move';this.status.setText('Перетащи фигуру на поле')});
 this.input.on('drag',(_p:Phaser.Input.Pointer,v:Phaser.GameObjects.Container,x:number,y:number)=>{if(this.mode==='move'&&!this.won){v.setPosition(x,y)}});
 this.input.on('dragend',(_p:Phaser.Input.Pointer,v:Phaser.GameObjects.Container)=>{const p=this.pieces.find(q=>q.view===v);if(p&&this.mode==='move'&&!this.won)this.drop(p)});
 }
 layout(){let x=18,y=330,h=0;for(const p of this.pieces){if(p.placed)continue;const w=(Math.max(...p.cells.map(c=>c[0]))+1)*S;const ph=(Math.max(...p.cells.map(c=>c[1]))+1)*S;if(x+w>345){x=18;y+=h+10;h=0}p.x=x;p.y=y;x+=w+12;h=Math.max(h,ph)}this.redraw()}
 redraw(){for(const p of this.pieces){p.view?.destroy();const v=this.add.container(p.x,p.y);p.view=v;const w=(Math.max(...p.cells.map(c=>c[0]))+1)*S,h=(Math.max(...p.cells.map(c=>c[1]))+1)*S;
 for(const [x,y] of p.cells){const a=x*S+24,b=y*S+24;v.add(this.add.rectangle(a,b,45,45,p.color).setStrokeStyle(2,0xffffff,.5));v.add(this.add.circle(a-7,b-4,2.5,0x33263a));v.add(this.add.circle(a+7,b-4,2.5,0x33263a));v.add(this.add.text(a,b+7,'⌣',{fontSize:'15px',color:'#33263a'}).setOrigin(.5))}
 v.setInteractive(new Phaser.Geom.Rectangle(0,0,w,h),Phaser.Geom.Rectangle.Contains);this.input.setDraggable(v);v.on('pointerdown',()=>{if(this.won)return;this.selected=p;if(this.mode==='cut')this.cut(p);else{this.children.bringToTop(v);this.status.setText('Фигура выбрана')}})
 }}
 drop(p:Piece){const v=p.view!;const gx=Math.round((v.x-BX)/S),gy=Math.round((v.y-BY)/S);const occupied=new Set<string>();for(const q of this.pieces)if(q!==p&&q.placed)for(const [x,y] of q.cells)occupied.add((Math.round((q.x-BX)/S)+x)+','+(Math.round((q.y-BY)/S)+y));
 if(p.cells.every(([x,y])=>gx+x>=0&&gx+x<3&&gy+y>=0&&gy+y<3&&!occupied.has((gx+x)+','+(gy+y)))){p.x=BX+gx*S;p.y=BY+gy*S;p.placed=true;v.setPosition(p.x,p.y)}else{v.setPosition(p.x,p.y)}this.check()}
 cut(p:Piece){if(p.cells.length<2||p.placed){this.status.setText('Выбери свободную большую фигуру');return}const axis=p.cells.some(c=>c[1]>0)?1:0;const a=p.cells.filter(c=>c[axis]===0),b=p.cells.filter(c=>c[axis]>0);if(!a.length||!b.length)return;const norm=(cs:Cell[]):Cell[]=>{const x=Math.min(...cs.map(c=>c[0])),y=Math.min(...cs.map(c=>c[1]));return cs.map(c=>[c[0]-x,c[1]-y])};p.view?.destroy();this.pieces.splice(this.pieces.indexOf(p),1,...[a,b].map((cs,i)=>({cells:norm(cs),color:colors[(this.cuts+i)%colors.length],x:0,y:0,placed:false})));this.cuts++;this.selected=null;this.mode='move';this.layout();this.status.setText('Разрез выполнен!')}
 rotate(){const p=this.selected;if(!p||p.placed||this.won)return;const m=Math.max(...p.cells.map(c=>c[1]));p.cells=p.cells.map(([x,y])=>[m-y,x]);this.layout();this.status.setText('Фигура повёрнута')}
 check(){if(this.pieces.every(p=>p.placed)&&this.pieces.reduce((a,p)=>a+p.cells.length,0)===9){this.won=true;try{localStorage.setItem('cup-fit-progress',String(Math.max(this.level+1,Number(localStorage.getItem('cup-fit-progress')||0))))}catch{}this.status.setText('Победа! ★★★');this.button(180,285,this.level<2?'Следующий уровень':'Играть снова',()=>this.startLevel((this.level+1)%3))}}
}
new Phaser.Game({type:Phaser.AUTO,parent:'game',width:360,height:650,backgroundColor:'#282033',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:Game});