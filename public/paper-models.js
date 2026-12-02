// Paper coordinates are in the XY plane. Every leaf shares an exact hinge
// with its parent. These are prototype-inspired rigid-panel crease patterns.
import {eleanorModel} from './eleanor-pattern.js';
import {paperCatalog} from './paper-catalog.js';
export const modelNames=Object.fromEntries(Object.entries(paperCatalog).map(([k,v])=>[k,v.name]));
export function paperModel(template='diagonal',count=4){
 if(template==='grid-4x3'){
  const panels=[];
  for(let row=0;row<3;row++)for(let col=0;col<4;col++){
   const x=col*1.5-3,top=2.25-row*1.5,bottom=top-1.5,id='F'+(row*4+col+1);
   const hinge=col?[[x,top],[x,bottom]]:[[x,top],[x+1.5,top]];
   panels.push({id,fixed:row===0&&col===0,parent:col?'F'+(row*4+col):row?'F'+((row-1)*4+1):null,hinge,points:[[x,bottom],[x+1.5,bottom],[x+1.5,top],[x,top]],defaultDirection:col%2?-1:1});
  }
  return {base:[],panels,sourceBounds:{minX:-3,maxX:3,minY:-2.25,maxY:2.25}};
 }
 if(template.endsWith('-blank'))return {...paperModel(paperCatalog[template].sourceTemplate,count),cleanSurface:true};
 if(template==='eleanor-original')return eleanorModel();
 if(template==='rebecca-original'){
  // The photographs show unequal upper and lower corner turnovers.
  const x=1.62,y=2.15,tl=[.99,1.38],tr=[1.28,1.25],bl=[1.12,1.18],br=[1.33,1.12];
  const corners=[[[ -x,y-tl[1]],[-x,y],[-x+tl[0],y]],[[x-tr[0],y],[x,y],[x,y-tr[1]]],[[x,-y+br[1]],[x,-y],[x-br[0],-y]],[[-x+bl[0],-y],[-x,-y],[-x,-y+bl[1]]]];
  const center=[corners[0][0],corners[0][2],corners[1][0],corners[1][2],corners[2][0],corners[2][2],corners[3][0],corners[3][2]];
  return {base:[],paperStyle:'lined',sourceBounds:{minX:-x,maxX:x,minY:-y,maxY:y},panels:[...corners.map((points,i)=>({id:'F'+(i+1),hinge:[points[0],points[2]],points})),{id:'F5',fixed:true,hinge:[center[0],center[1]],points:center}]};
 }
 if(template==='linda-original'){
  // A broad DJ panel at left, a narrow double flap at right and split edge strips.
  // This asymmetry is visible in the flat and raised photos; hidden slit ends are estimated.
  const rect=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  const panels=[
   {id:'F1',fixed:true,hinge:[[-.58,-.95],[1.18,-.95]],points:rect(-.58,-.95,1.18,.95)},
   {id:'F2',parent:'F1',hinge:[[-.58,.95],[-.58,-.95]],points:rect(-2.2,-.95,-.58,.95)},
   {id:'F3',parent:'F2',hinge:[[-2.2,.95],[-.58,.95]],points:rect(-2.2,.95,-.58,1.45)},
   {id:'F4',parent:'F2',hinge:[[-.58,-.95],[-2.2,-.95]],points:rect(-2.2,-1.45,-.58,-.95)},
   {id:'F5',parent:'F1',hinge:[[1.18,.95],[1.18,-.10]],points:rect(1.18,-.10,2.2,.95)},
   {id:'F6',parent:'F1',hinge:[[1.18,-.10],[1.18,-.95]],points:rect(1.18,-.95,2.2,-.10)},
   {id:'F7',parent:'F1',hinge:[[-.58,.95],[1.18,.95]],points:rect(-.58,.95,1.18,1.45)},
   {id:'F8',parent:'F5',hinge:[[1.18,.95],[2.2,.95]],points:rect(1.18,.95,2.2,1.45)},
   {id:'F9',parent:'F1',hinge:[[1.18,-.95],[-.58,-.95]],points:rect(-.58,-1.45,1.18,-.95)},
   {id:'F10',parent:'F6',hinge:[[2.2,-.95],[1.18,-.95]],points:rect(1.18,-1.45,2.2,-.95)}
  ];
  return {base:[],sourceBounds:{minX:-2.2,maxX:2.2,minY:-1.45,maxY:1.45},panels};
 }
 if(template==='haoran-original'){
  // Shared vertices preserve the uncut X/diamond sheet under the coupled pose.
  const panels=[],xs=[-1.65,0,1.65],ys=[-2.2,0,2.2];
  for(let row=0;row<2;row++)for(let col=0;col<2;col++){
   const x0=xs[col],x1=xs[col+1],y0=ys[row],y1=ys[row+1],center=[(x0+x1)/2,(y0+y1)/2],ring=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
   ring.forEach((p,i)=>panels.push({id:'F'+(panels.length+1),hinge:[center,p],points:[center,p,ring[(i+1)%4]]}));
  }
  return {base:[],cleanSurface:true,deform:'haoran',sourceBounds:{minX:-1.65,maxX:1.65,minY:-2.2,maxY:2.2},panels};
 }

 if(template==='eleanor'){
  const c=[[-.12,1.04],[1.25,.08],[.12,-.95],[-1.2,-.12]],corners=[[-2.2,1.7],[2.2,1.7],[2.2,-1.7],[-2.2,-1.7]];
  const cuts=[[-2.2,-.12],[-.12,1.7],[2.2,.08],[.12,-1.7]];
  return {base:c,panels:corners.map((corner,i)=>({id:'F'+(i+1),hinge:[c[(i+3)%4],c[i]],points:[c[(i+3)%4],cuts[i],corner,cuts[(i+1)%4],c[i]]}))};
 }
 if(template==='rebecca'){
  const x=1.62,y=2.15,w=1.35,h=1.45;
  const base=[[-x,y-h],[-x+w,y],[x-w,y],[x,y-h],[x,-y+h],[x-w,-y],[-x+w,-y],[-x,-y+h]];
  const triangles=[[[-x,y-h],[-x,y],[-x+w,y]],[[x-w,y],[x,y],[x,y-h]],[[x,-y+h],[x,-y],[x-w,-y]],[[-x+w,-y],[-x,-y],[-x,-y+h]]];
  return {base:[],paperStyle:'lined',panels:[...triangles.map((points,i)=>({id:'F'+(i+1),hinge:[points[0],points[2]],points})),{id:'F5',fixed:true,hinge:[base[0],base[1]],points:base}]};
 }
 if(template==='linda'){
  const base=[[-2.2,-.45],[2.2,-.45],[2.2,.45],[-2.2,.45]],panels=[];
  for(let row=0;row<2;row++)for(let col=0;col<4;col++){
   const x=-2.2+col*1.1,y=row?-.45:.45,edge=row?-1.65:1.65;
   const hinge=row?[[x+1.1,y],[x,y]]:[[x,y],[x+1.1,y]];
   panels.push({id:'F'+(panels.length+1),hinge,points:[hinge[0],[hinge[0][0],edge],[hinge[1][0],edge],hinge[1]]});
  }
  return {base:[],panels:[...panels,{id:'F9',fixed:true,hinge:[base[0],base[1]],points:base}]};
 }
 if(template==='haoran'){
  const panels=[];
  for(let i=0;i<5;i++){
   const top=2.2-i*.88,bottom=top-.88;
   panels.push({id:'F'+(i+1),fixed:i===0,parent:i?'F'+i:null,hinge:[[-1.65,top],[1.65,top]],points:[[-1.65,bottom],[1.65,bottom],[1.65,top],[-1.65,top]],defaultDirection:i%2?1:-1,
    guides:[[[0,top],[i%2?-1.65:1.65,bottom]],[[0,top],[i%2?1.65:-1.65,bottom]]]});
  }
  return {base:[],paperStyle:'lined',panels};
 }
 if(template==='fortune'){
  const ring=[[0,2],[2,2],[2,0],[2,-2],[0,-2],[-2,-2],[-2,0],[-2,2]];
  return {base:[],deform:'fortune',panels:ring.map((p,i)=>({id:'F'+(i+1),hinge:[[0,0],p],points:[[0,0],ring[(i+1)%8],p],pocket:Math.floor(i/2)}))};
 }
 if(template==='diagonal'&&count===4){
  const c=[[0,1.05],[1.05,0],[0,-1.05],[-1.05,0]];
  const corners=[[-2,2],[2,2],[2,-2],[-2,-2]];
  return {base:c,panels:corners.map((p,i)=>{
   const before=c[(i+3)%4],after=c[i];
   const outerBefore=i===0?[-2,0]:i===1?[0,2]:i===2?[2,0]:[0,-2];
   const outerAfter=i===0?[0,2]:i===1?[2,0]:i===2?[0,-2]:[-2,0];
   return {id:'F'+(i+1),parent:null,hinge:[before,after],points:[before,outerBefore,p,outerAfter,after]};
  })};
 }
 if(template==='tabs'&&count===4){
  return {base:[[-1,-1],[1,-1],[1,1],[-1,1]],panels:[
   {id:'F1',hinge:[[-1,1],[1,1]],points:[[-1,1],[-1,2.25],[1,2.25],[1,1]]},
   {id:'F2',hinge:[[1,1],[1,-1]],points:[[1,1],[2.25,1],[2.25,-1],[1,-1]]},
   {id:'F3',hinge:[[1,-1],[-1,-1]],points:[[1,-1],[1,-2.25],[-1,-2.25],[-1,-1]]},
   {id:'F4',hinge:[[-1,-1],[-1,1]],points:[[-1,-1],[-2.25,-1],[-2.25,1],[-1,1]]}
  ]};
 }
 const width=Math.min(.95,5/(count+1)),left=-(count+1)*width/2;
 return {base:[[left,-1.4],[left+width,-1.4],[left+width,1.4],[left,1.4]],panels:Array.from({length:count},(_,i)=>{
  const x=left+(i+1)*width;
  return {id:'F'+(i+1),parent:i?'F'+i:null,hinge:[[x,1.4],[x,-1.4]],points:[[x,-1.4],[x+width,-1.4],[x+width,1.4],[x,1.4]],defaultDirection:i%2?-1:1};
 })};
}
export function bounds(points){const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);return {minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)};}
