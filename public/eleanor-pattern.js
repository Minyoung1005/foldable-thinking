// Traced from BOTH 600-dpi scans and the two photographs of the same sheet.
// Normalized tracing coordinates use the upright reverse scan. Front = (u,1-v).
const A=[.105,.417],D=[.4,.075],R=[1,.43],H=[.68,.477],E=[.215,.737];
const on=(a,b,x)=>[x,a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])];
const F=on(D,R,.53),B=on(A,H,.52),I=[.52,.737],J=on(H,[1,1],H[0]+(.737-H[1])/(1-H[1])*(1-H[0]));
const T0=[.4,0],T1=[.6,0],L=[0,.39],B0=[.52,1],B1=[.17,1],TL=[0,0],TR=[1,0],BL=[0,1],BR=[1,1];
const world=p=>[(p[0]-.5)*4.4,(p[1]-.5)*3.4];
const panel=(id,points,hinge,parent,fixed=false)=>{
 const ps=points.map(world),hs=hinge.map(world),center=ps.reduce((a,p)=>a.map((v,i)=>v+p[i]/ps.length),[0,0]);
 if((hs[1][0]-hs[0][0])*(center[1]-hs[0][1])-(hs[1][1]-hs[0][1])*(center[0]-hs[0][0])<0)hs.reverse();
 return {id,points:ps,hinge:hs,...(parent?{parent}:{}),...(fixed?{fixed:true}:{})};
};
export const eleanorCuts=[[L,A],[T0,D],[T1,F],[R,H],[B0,B],[B1,E]].map(line=>line.map(world));
export function eleanorModel(){
 return {base:[],geometryVersion:2,sourceBounds:{minX:-2.2,maxX:2.2,minY:-1.7,maxY:1.7},cuts:eleanorCuts,panels:[
  panel('F5',[A,D,F,R,H,B],[A,D],null,true),
  panel('F1',[A,B,I,E],[A,B],'F5'),
  panel('F2',[B,H,BR,B0],[B,H],'F5'),
  panel('F3',[T1,TR,R,F],[F,R],'F5'),
  panel('F4',[TL,T0,D,A,L],[A,D],'F5'),
  panel('F6',[T0,T1,F,D],[D,F],'F5'),
  panel('F7',[L,A,E,B1,BL],[A,E],'F1'),
  panel('F8',[E,I,B0,B1],[E,I],'F1'),
  panel('F9',[H,R,BR],[H,BR],'F2')
 ].map(p=>p.id==='F2'?{...p,guides:[[world(I),world(J)]]}:p)};
}
// Exact collinear cut/edge overlaps; each side follows its own hinged panel.
export function panelCuts(points,cuts=eleanorCuts){
 const result=[];
 for(const [a,b] of cuts)for(let i=0;i<points.length;i++){
  const p=points[i],q=points[(i+1)%points.length],d=[b[0]-a[0],b[1]-a[1]],l=d[0]**2+d[1]**2;
  const cross=r=>d[0]*(r[1]-a[1])-d[1]*(r[0]-a[0]);if(Math.abs(cross(p))>1e-8||Math.abs(cross(q))>1e-8)continue;
  const t=r=>((r[0]-a[0])*d[0]+(r[1]-a[1])*d[1])/l;
  const lo=Math.max(0,Math.min(t(p),t(q))),hi=Math.min(1,Math.max(t(p),t(q)));if(hi-lo>1e-8)result.push([lo,hi].map(v=>a.map((x,j)=>x+v*d[j])));
 }
 return result;
}
