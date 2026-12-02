// Photo-informed, continuous X-fold pose for Haoran's uncut sheet.
// This is a visualization mapping, not a strain-preserving paper solver.
export function haoranAmount(angles={}){
 const values=Object.values(angles).filter(Number.isFinite);
 return values.length?Math.max(0,Math.min(1,(180-Math.min(...values))/158)):0;
}
export function haoranPoint(point,amount=0){
 const t=Math.max(0,Math.min(1,Number.isFinite(amount)?amount:0));
 const [x,y]=point,u=Math.abs(x/1.65),v=Math.abs(y/2.2);
 // The diagonal valleys meet at the center. Shared original vertices always
 // map to exactly the same point, including during animation and unfolding.
 const ridge=Math.abs(u-v),compression=t*t;
 return [x*(1-.18*compression),y*(1-.65*compression),1.28*t*(ridge-.5)];
}
