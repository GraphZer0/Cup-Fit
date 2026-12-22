import Phaser from 'phaser';
type Cell=[number,number];
type Mood='happy'|'curious'|'scared'|'laugh'|'sleep';
type Piece={mood?:Mood,last?:number,face?:Phaser.GameObjects.Graphics,body?:Phaser.GameObjects.Container,cells:Cell[],color:number,x:number,y:number,placed:boolean,view?:Phaser.GameObjects.Container};
const levels:Cell[][][]=[
 [[[0,0],[1,0],[2,0]],[[0,0],[1,0],[2,0]],[[0,0],[1,0],[2,0]]],
 [[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]]],
 [[[0,0],[0,1],[0,2]],[[0,0],[1,0],[2,0]],[[0,0],[0,1],[0,2]]]
];
const colors=[0xffbd16,0x76d91b,0xb747ed,0xff469b,0x219cff];
const S=64,BX=84,BY=145;
class Game extends Phaser.Scene{
 level=0; pieces:Piece[]=[]; selected:Piece|null=null; mode='move'; status!:Phaser.GameObjects.Text; won=false; cuts=0; busy=false;
 create(){this.startLevel(0)}
 wood(){const g=this.add.graphics();g.fillStyle(0xd58b49).fillRect(0,0,360,740);for(let i=0;i<100;i++){const y=i*8;g.lineStyle(1,i%3===0?0xffc887:0x9f542a,.22);g.beginPath();g.moveTo(0,y);g.lineTo(120,y+Math.sin(i)*3);g.lineTo(250,y-2);g.lineTo(360,y+1);g.strokePath();}g.fillStyle(0xf4b46a,.8).fillRoundedRect(12,365,336,270,18);g.lineStyle(3,0xb66b32).strokeRoundedRect(12,365,336,270,18);}
 button(x:number,y:number,label:string,fn:()=>void){return this.add.text(x,y,label,{fontSize:'15px',backgroundColor:'#99501f',padding:{x:10,y:9},color:'#fff'}).setOrigin(.5).setInteractive({useHandCursor:true}).on('pointerdown',fn)}
 startLevel(n:number){this.busy=false;this.tweens.killAll();this.children.removeAll(true);this.input.removeAllListeners();this.level=n;this.selected=null;this.mode='move';this.won=false;this.cuts=0;
 this.wood();this.add.text(180,35,'Cup-Fit',{fontSize:'32px',fontStyle:'bold',color:'#fff0a8',stroke:'#783b16',strokeThickness:6}).setOrigin(.5);
 this.add.text(180,80,'Уровень '+(n+1)+' / 3',{fontSize:'20px',color:'#542c16'}).setOrigin(.5);
 this.status=this.add.text(180,110,['Заполни поле фигурами','Разрежь квадрат на полоски','Поворачивай фигуры'][n],{fontSize:'15px',color:'#542c16'}).setOrigin(.5);
 const g=this.add.graphics();g.fillStyle(0x743c1c,.5).fillRoundedRect(66,137,228,228,23);g.fillStyle(0xa85c24).fillRoundedRect(66,127,228,228,23);g.fillStyle(0xffc478).fillRoundedRect(66,123,228,224,23);g.lineStyle(3,0xe49a4e).strokeRoundedRect(71,128,218,214,20);g.fillStyle(0x85451e).fillRoundedRect(80,141,200,200,12);
 for(let y=0;y<3;y++)for(let x=0;x<3;x++){g.fillStyle(0x99501f).fillRoundedRect(BX+x*S,BY+y*S,S-2,S-2,7);g.fillStyle(0xc78242).fillRoundedRect(BX+x*S+3,BY+y*S+4,S-8,S-8,5);}
 this.pieces=levels[n].map((cells,i)=>({cells:cells.map(c=>[...c] as Cell),color:colors[i],x:20+i*110,y:350,placed:false}));
 this.layout();this.button(55,650,'✂ Ножницы',()=>{this.mode='cut';this.status.setText('Нажми на фигуру для разреза')});
 this.button(180,650,'↻ Поворот',()=>this.rotate());this.button(305,650,'Сброс',()=>this.startLevel(n));
 this.button(180,700,'✋ Двигать',()=>{this.mode='move';this.status.setText('Перетащи фигуру на поле')});
 this.input.on('drag',(_p:Phaser.Input.Pointer,v:Phaser.GameObjects.Container,x:number,y:number)=>{if(this.mode==='move'&&!this.won&&!this.busy){v.setPosition(x,y);const p=this.pieces.find(q=>q.view===v);if(p)this.mood(p,'curious')}});
 this.input.on('dragend',(_p:Phaser.Input.Pointer,v:Phaser.GameObjects.Container)=>{const p=this.pieces.find(q=>q.view===v);if(p&&this.mode==='move'&&!this.won&&!this.busy)this.drop(p)});
 }
 layout(){let x=18,y=370,h=0;for(const p of this.pieces){if(p.placed)continue;const w=(Math.max(...p.cells.map(c=>c[0]))+1)*S;const ph=(Math.max(...p.cells.map(c=>c[1]))+1)*S;if(x+w>345){x=18;y+=h+10;h=0}p.x=x;p.y=y;x+=w+12;h=Math.max(h,ph)}this.redraw()}
 redraw(){for(const p of this.pieces){if(p.view){this.tweens.killTweensOf(p.view);for(const child of p.view.list)this.tweens.killTweensOf(child);p.view.destroy()}const v=this.add.container(p.x,p.y);p.view=v;const w=(Math.max(...p.cells.map(c=>c[0]))+1)*S,h=(Math.max(...p.cells.map(c=>c[1]))+1)*S;
 const body=this.add.container(w/2,h/2);v.add(body);p.body=body;
 const g=this.add.graphics();g.setPosition(-w/2,-h/2);body.add(g);
 const dark=Phaser.Display.Color.IntegerToColor(p.color).darken(36).color;
 const has=(x:number,y:number)=>p.cells.some(c=>c[0]===x&&c[1]===y);
 // Layered silhouette: all cells share the same bevel, with bridges across internal edges.
 for(let layer=0;layer<20;layer++){const t=layer/19;const col=Phaser.Display.Color.IntegerToColor(p.color);if(t<.35)col.darken(36*(1-t/.35));else col.lighten(20*(t-.35)/.65);
 const inset=2+Math.max(0,layer-13)*.45,dy=8-layer*.42;
 g.fillStyle(layer===0?dark:col.color);
 for(const [x,y] of p.cells){const X=x*S,Y=y*S+dy;g.fillRoundedRect(X+inset,Y+inset,S-2*inset,S-2*inset,Math.max(7,15-inset));if(has(x+1,y))g.fillRect(X+S/2,Y+inset,S,S-2*inset);if(has(x,y+1))g.fillRect(X+inset,Y+S/2,S-2*inset,S);if(has(x+1,y)&&has(x,y+1)&&has(x+1,y+1))g.fillRect(X+S/2,Y+S/2,S,S);}}
 for(const [x,y] of p.cells){if(!has(x,y-1)){g.fillStyle(0xffffff,.25).fillRoundedRect(x*S+12,y*S+8, S-24,4,2);if(!has(x-1,y))g.fillStyle(0xffffff,.7).fillEllipse(x*S+13,y*S+13,11,6);}}
 const [fx,fy]=p.cells[Math.floor(p.cells.length/2)];const face=this.add.graphics();face.setPosition(fx*S+S/2-w/2,fy*S+S/2-h/2);body.add(face);p.face=face;p.last??=this.time.now;p.mood??='happy';this.paintFace(p);
 this.tweens.add({targets:body,scaleX:1.025,scaleY:.975,duration:950+Math.random()*500,yoyo:true,repeat:-1,ease:'Sine.InOut'});
 this.tweens.add({targets:v,alpha:{from:.65,to:1},duration:180});
 v.setInteractive(new Phaser.Geom.Rectangle(0,0,w,h),Phaser.Geom.Rectangle.Contains);this.input.setDraggable(v);v.on('pointerdown',()=>{if(this.won||this.busy)return;this.selected=p;this.mood(p,'curious');if(this.mode==='cut')this.cut(p);else{this.children.bringToTop(v);this.status.setText('Фигура выбрана')}})
 }}
 drop(p:Piece){const v=p.view!;v.setScale(1);const gx=Math.round((v.x-BX)/S),gy=Math.round((v.y-BY)/S);const occupied=new Set<string>();for(const q of this.pieces)if(q!==p&&q.placed)for(const [x,y] of q.cells)occupied.add((Math.round((q.x-BX)/S)+x)+','+(Math.round((q.y-BY)/S)+y));
 if(p.cells.every(([x,y])=>gx+x>=0&&gx+x<3&&gy+y>=0&&gy+y<3&&!occupied.has((gx+x)+','+(gy+y)))){p.x=BX+gx*S;p.y=BY+gy*S;p.placed=true;this.mood(p,'laugh');v.setPosition(p.x,p.y);this.tweens.add({targets:v,scaleX:.94,scaleY:1.06,duration:90,yoyo:true});this.time.delayedCall(650,()=>{if(this.pieces.includes(p)&&p.mood==='laugh')this.mood(p,'happy')})}else{this.mood(p,'happy');this.tweens.add({targets:v,x:p.x,y:p.y,duration:220,ease:'Back.Out'})}this.check()}
 cut(p:Piece){if(this.busy||this.won)return;if(p.cells.length<2||p.placed){this.status.setText('Выбери свободную большую фигуру');return}const axis=p.cells.some(c=>c[1]>0)?1:0;const a=p.cells.filter(c=>c[axis]===0),b=p.cells.filter(c=>c[axis]>0);if(!a.length||!b.length)return;const norm=(cs:Cell[]):Cell[]=>{const x=Math.min(...cs.map(c=>c[0])),y=Math.min(...cs.map(c=>c[1]));return cs.map(c=>[c[0]-x,c[1]-y])};this.busy=true;this.mood(p,'scared');const w=(Math.max(...p.cells.map(c=>c[0]))+1)*S,h=(Math.max(...p.cells.map(c=>c[1]))+1)*S;
 const line=this.add.graphics().setDepth(30);line.lineStyle(2,0xffffff,.9);if(axis===0){for(let i=0;i<h;i+=10)line.lineBetween(p.x+S,p.y+i,p.x+S,p.y+i+5)}else{for(let i=0;i<w;i+=10)line.lineBetween(p.x+i,p.y+S,p.x+i+5,p.y+S)}
 const sc=this.add.container(axis===0?p.x+S:p.x-12,axis===0?p.y+h+12:p.y+S).setDepth(31);if(axis===1)sc.setAngle(90);
 const blades=[-1,1].map(sign=>{const blade=this.add.graphics();blade.fillStyle(0xdce5ed).fillTriangle(-4,0,sign*7,-35,5,0);blade.lineStyle(6,0xe9432e).strokeCircle(sign*9,12,8);sc.add(blade);this.tweens.add({targets:blade,angle:sign*25,duration:100,yoyo:true,repeat:-1});return blade});
 this.tweens.add({targets:sc,x:axis===0?p.x+S:p.x+w+12,y:axis===0?p.y-12:p.y+S,duration:850,onComplete:()=>{for(const blade of blades)this.tweens.killTweensOf(blade);sc.destroy();line.destroy();this.spark(p.x+32,p.y+32,0xffe6a1);if(p.body)this.tweens.killTweensOf(p.body);p.view?.destroy();this.pieces.splice(this.pieces.indexOf(p),1,...[a,b].map((cs,i)=>({cells:norm(cs),color:colors[(this.cuts+i)%colors.length],x:0,y:0,placed:false})));this.cuts++;this.selected=null;this.mode='move';this.layout();this.status.setText('Разрез выполнен!');this.busy=false;}})}
 rotate(){const p=this.selected;if(!p||p.placed||this.won||this.busy)return;const m=Math.max(...p.cells.map(c=>c[1]));p.cells=p.cells.map(([x,y])=>[m-y,x]);this.layout();if(p.view){p.view.setAngle(-90);this.tweens.add({targets:p.view,angle:0,duration:220,ease:'Cubic.Out'})}this.status.setText('Фигура повёрнута')}
 mood(p:Piece,m:Mood){p.mood=m;p.last=this.time.now;this.paintFace(p)}
 paintFace(p:Piece){const g=p.face;if(!g)return;g.clear();const m=p.mood;const closed=m==='sleep'||m==='laugh';for(const dx of [-11,11]){g.fillStyle(0xff7893,.7).fillEllipse(dx*1.5,8,10,5);if(closed){g.lineStyle(3,0x39211b);g.beginPath();g.arc(dx,-4,6,m==='laugh'?Math.PI:0,m==='laugh'?2*Math.PI:Math.PI,false);g.strokePath()}else{g.fillStyle(0xffffff).fillCircle(dx,-5,m==='scared'?10:8);g.fillStyle(0x39211b).fillCircle(dx+(m==='curious'?3:0),-5,m==='scared'?4:5);g.fillStyle(0xffffff).fillCircle(dx-2+(m==='curious'?3:0),-7,2);}}
 g.fillStyle(0x57251e).fillEllipse(0,11,m==='laugh'?20:m==='scared'?12:13,m==='scared'?17:m==='sleep'?6:10);g.fillStyle(0xff8a91).fillEllipse(0,13,7,3);if(m==='sleep'){g.lineStyle(2,0xffffff,.9);g.lineBetween(19,-22,27,-22);g.lineBetween(27,-22,19,-14);g.lineBetween(19,-14,27,-14);}}
 update(){for(const p of this.pieces){if(p.mood!=='sleep'&&p.mood!=='scared'&&this.time.now-(p.last??0)>60000){p.mood='sleep';this.paintFace(p)}else if(p.mood==='happy'&&p.face){const phase=(this.time.now+(p.x*37+p.y*13))%4300;p.face.setScale(1,phase<100?.15:1)}}}
 spark(x:number,y:number,color:number){for(let i=0;i<16;i++){const a=i*Math.PI/8;const d=25+Math.random()*65;const dot=this.add.circle(x,y,3+Math.random()*3,color).setDepth(20);this.tweens.add({targets:dot,x:x+Math.cos(a)*d,y:y+Math.sin(a)*d+20,alpha:0,scale:0.3,duration:450+Math.random()*250,onComplete:()=>dot.destroy()})}}
 check(){if(this.pieces.every(p=>p.placed)&&this.pieces.reduce((a,p)=>a+p.cells.length,0)===9){this.won=true;try{localStorage.setItem('cup-fit-progress',String(Math.max(this.level+1,Number(localStorage.getItem('cup-fit-progress')||0))))}catch{}this.status.setText('Победа! ★★★');for(const p of this.pieces){if(p.view)this.tweens.add({targets:p.view,y:p.y-9,duration:180,yoyo:true,repeat:2});this.spark(p.x+32,p.y+32,p.color);}this.button(180,350,this.level<2?'Следующий уровень':'Играть снова',()=>this.startLevel((this.level+1)%3))}}
}
new Phaser.Game({type:Phaser.AUTO,parent:'game',width:360,height:740,backgroundColor:'#d58b49',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:Game});