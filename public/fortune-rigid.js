// Traditional square fortune teller: two opposite blintz folds, then four
// connected rigid pockets. Coordinates use a 4 × 4 sheet, [-2,2]².
// Diagram sources: Origami Resource Center /fortune-teller/ and Scholastic's
// Klutz_HowtoFold_Cootie%20Catcher.pdf. The mechanism below preserves every
// triangle's metric; it is a zero-thickness kinematic model, not a cloth solver.
const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const localTriangles=[
 [[0,0],[1,0],[1,1]],[[0,0],[1,1],[0,1]],
 [[1,0],[2,0],[1,1]],[[2,0],[2,1],[1,1]],
 [[0,1],[1,1],[0,2]],[[0,2],[1,1],[1,2]],
 [[1,1],[2,1],[2,2]],[[1,1],[2,2],[1,2]]
];

// A logical note sector is one eighth of the original square. The correct
// crease subdivision is a four-triangle fan at (±1,±1), NOT midpoint subdivision.
// Midpoint subdivision creates faces crossing a crease and collapses their edges.
export function fortuneTriangles(points){
 const corner=points.find(p=>Math.abs(p[0])===2&&Math.abs(p[1])===2);
 const edge=points.find(p=>(Math.abs(p[0])===2&&p[1]===0)||(Math.abs(p[1])===2&&p[0]===0));
 if(!corner||!edge)throw new Error('A fortune sector needs the center, a square corner and an edge midpoint.');
 const k=corner.map(v=>v/2),path=[[0,0],edge.map(v=>v/2),edge,edge.map((v,i)=>(v+corner[i])/2),corner],sign=Math.sign(orient(...points));
 return path.slice(0,-1).map((p,i)=>{const q=path[i+1];return Math.sign(orient(k,p,q))===sign?[k,p,q]:[k,q,p];});
}

function foldAt(point,normal,offset,angle){
 const d=point[0]*normal[0]+point[1]*normal[1]-offset;if(d<=1e-9)return point;
 const z=point[2],along=d*Math.cos(angle)-z*Math.sin(angle);
 return [point[0]+normal[0]*(along-d),point[1]+normal[1]*(along-d),d*Math.sin(angle)+z*Math.cos(angle)];
}

// Closed-form spherical linkage. C—Ex—K and C—K—Ey are unit right triangles.
// K lies on a radius-√2 sphere and on the planes K·Ex=K·Ey=1.
// Reflecting C across Ex/Ey/K creates the opposite lip D of a finger pocket.
export function fortunePocketGrid(pop=1,opening=0){
 const t=clamp(pop),o=Math.max(-1,Math.min(1,opening));
 // A 30° opening keeps the finger pockets spacious. The opposing triangular
// faces still coincide exactly; opening to 45° would flatten the entire model.
 const alpha=Math.abs(o)*Math.PI/6,k=Math.SQRT2*Math.sin(alpha),z=Math.SQRT2*Math.cos(alpha);
 let hx=(z-k)/2,hy=1/z;if(o<0)[hx,hy]=[hy,hx];
 const tx=Math.asin(hx)*t,ty=Math.asin(hy)*t;
 const ex=[Math.cos(tx),0,Math.sin(tx)],ey=[0,Math.cos(ty),Math.sin(ty)],c=dot(ex,ey),n=cross(ex,ey),nl=Math.hypot(...n);
 const q=Math.sqrt(Math.max(0,2*c/(1+c)));
 const tip=ex.map((v,i)=>(v+ey[i])/(1+c)+q*n[i]/nl);
 const normal=cross(sub(ey,ex),sub(tip,ex)),n2=dot(normal,normal),distance=dot(ex,normal);
 const lip=normal.map(v=>2*distance*v/n2),origin=[0,0,0];
 return [[origin,ex,origin],[ey,tip,ex],[origin,ey,lip]];
}

export function fortuneRigidPoint(original,pop=1,opening=0){
 const sx=original[0]<0?-1:1,sy=original[1]<0?-1:1,p=original.map(Math.abs),grid=fortunePocketGrid(pop,opening);
 for(const tri of localTriangles){
  const [a,b,c]=tri,den=orient(a,b,c),w=[orient(p,b,c)/den,orient(a,p,c)/den,orient(a,b,p)/den];
  if(w.some(v=>v< -1e-8))continue;
  const out=[0,0,0];tri.forEach(([x,y],i)=>grid[y][x].forEach((v,d)=>out[d]+=w[i]*v));
  return [sx*out[0],sy*out[1],out[2]];
 }
 throw new Error('Point is outside the fortune-teller sheet.');
}

export function fortuneFoldPoint(original,formation,opening=0){
 const f=clamp(formation),[x,y]=original,q=Math.SQRT1_2;
 if(f>=.6)return fortuneRigidPoint(original,smooth((f-.6)/.4),opening);
 let p=foldAt([x,y,0],[(Math.sign(x)||1)*q,(Math.sign(y)||1)*q],2*q,Math.PI*smooth(f/.3));
 if(f<=.3)return p;
 const angle=-Math.PI*smooth((f-.3)/.3);
 p=foldAt(p,[Math.sign(p[0])||1,0],1,angle);
 return foldAt(p,[0,Math.sign(p[1])||1],1,angle);
}
