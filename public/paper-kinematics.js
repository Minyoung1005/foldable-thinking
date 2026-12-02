// Rigid traditional fortune-teller geometry; see fortune-rigid.js for construction.
export {fortuneFoldPoint as fortunePoint} from './fortune-rigid.js';
const clamp=x=>Math.max(0,Math.min(1,x));
export function splitTriangle(points){
 const [a,b,c]=points,m=(p,q)=>p.map((v,i)=>(v+q[i])/2),ab=m(a,b),bc=m(b,c),ca=m(c,a);
 return [[a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]];
}
export function fortunePose(paper,angles){
 if(paper.pose==='flat')return {formation:0,opening:0};
 if(paper.pose==='pockets')return {formation:1,opening:0};
 if(paper.pose==='open-x')return {formation:1,opening:1};
 if(paper.pose==='open-y')return {formation:1,opening:-1};
 const a=Array.from({length:8},(_,i)=>angles[`F${i+1}`]??180);
 return {formation:clamp((180-Math.min(...a))/90),opening:Math.max(-1,Math.min(1,(a[0]+a[3]+a[4]+a[7]-a[1]-a[2]-a[5]-a[6])/520))};
}
