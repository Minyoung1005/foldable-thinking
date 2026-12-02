// Projective registration of one planar, unfolded front. No 3D inference.
export const defaultRegistration=()=>({corners:[[.04,.04],[.96,.04],[.96,.96],[.04,.96]],columns:[0,.25,.5,.75,1],rows:[0,1/3,2/3,1]});
export function validateRegistration(r){
 if(!r||!Array.isArray(r.corners)||r.corners.length!==4||r.corners.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)||v<0||v>1)))throw Error('Mark four corners inside the photo, clockwise from top-left.');
 const crosses=r.corners.map((a,i)=>{const b=r.corners[(i+1)%4],c=r.corners[(i+2)%4];return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);});
 if(crosses.some(n=>n<=.002))throw Error('Corners must form a convex clockwise sheet, without crossing or tiny edges.');
 for(const [key,count] of [['columns',5],['rows',4]]){const a=r[key];if(!Array.isArray(a)||a.length!==count||a[0]!==0||a.at(-1)!==1||a.some((v,i)=>!Number.isFinite(v)||v<0||v>1||(i&&v-a[i-1]<.04)))throw Error('Grid boundaries must increase from 0 to 1, with cells at least 4% wide.');}
 return structuredClone(r);
}
export function sheetPoint(corners,u,v){
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=corners;
 const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,den=dx1*dy2-dx2*dy1;
 let g=0,h=0;if(Math.abs(dx3)+Math.abs(dy3)>1e-10){if(Math.abs(den)<1e-10)throw Error('Degenerate sheet corners.');g=(dx3*dy2-dx2*dy3)/den;h=(dx1*dy3-dx3*dy1)/den;}
 const d=g*u+h*v+1;return [((x1-x0+g*x1)*u+(x3-x0+h*x3)*v+x0)/d,((y1-y0+g*y1)*u+(y3-y0+h*y3)*v+y0)/d];
}
export function cellBounds(r,index){const col=index%4,row=Math.floor(index/4);return [r.columns[col],r.rows[row],r.columns[col+1],r.rows[row+1]];}
export function cellPoint(r,index,u,v){const [x0,y0,x1,y1]=cellBounds(r,index);return sheetPoint(r.corners,x0+u*(x1-x0),y0+v*(y1-y0));}
