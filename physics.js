/* After the Click | Chen Gadi
   A single-excitation, two-port optical calculation and a flagged Pauli decoder.
   t is in 1/kappa and all rates are angular frequencies in kappa.
   Closed optical transitions only. No events are postselected. */
const opticsLab = (() => {
  'use strict';
  const h = 0.025, gamma = .15, eta = .96, g = 1;
  const cuts = Array.from({length:201}, (_,i)=>(i-80)/10);
  const sums = (a,b,f=1) => a.map((v,i)=>v+f*b[i]);
  const integrate = (a,b,f=1) => {for(let j=0;j<a.length;j++) a[j]+=f*b[j]};
  const zero = () => [0,0,0,0];
  // Each row holds the two input populations and Re,Im of the coherence
  // multiplier in the ideal Z frame. Amplitudes are never added across ports.
  function pulse(sigma, delta) {
    const input=t=>Math.exp(-.25*(t/sigma)**2)/(2*Math.PI*sigma*sigma)**.25;
    function derivative(t,[dark,x,y,u,v]) {
      const drive=Math.sqrt(eta)*input(t);
      return [drive-dark/2, drive-x/2+g*v, -y/2-g*u,
              -gamma*u/2+delta*v+g*y,-gamma*v/2-delta*u-g*x];
    }
    const leak=zero(), reflected=zero(), points=[], trace=[];
    let state=[0,0,0,0,0];
    for(let i=-Math.ceil(12*sigma/h); i<=Math.ceil((12*sigma+250)/h); i++) {
      const t=i*h, [dark,x,y,u,v]=state;
      const field=input(t), a=field-Math.sqrt(eta)*dark;
      const b=field-Math.sqrt(eta)*x, c=-Math.sqrt(eta)*y;
      const row=[a*a,b*b+c*c,-a*b,a*c];
      integrate(reflected,row,h);
      integrate(leak,[dark*dark,x*x+y*y,-dark*x,dark*y],(1-eta)*h);
      leak[1]+=gamma*(u*u+v*v)*h;
      if(t<=22) points.push({t,row});
      if(i%2===0 && t>=-8 && t<=12) trace.push([t,field*field,row[0],row[1],u*u+v*v]);
      const k1=derivative(t,state);
      const k2=derivative(t+h/2,sums(state,k1,h/2));
      const k3=derivative(t+h/2,sums(state,k2,h/2));
      const k4=derivative(t+h,sums(state,k3,h));
      for(let j=0;j<5;j++) state[j]+=h*(k1[j]+2*k2[j]+2*k3[j]+k4[j])/6;
    }
    const budget=Math.max(...[0,1].map(i=>Math.abs(reflected[i]+leak[i]-1)));
    if(!(budget<1e-6)) throw Error("Flux check failed");
    return {trace,points,reflected,leak,budget};
  }
  // Approximate the Gaussian CDF. Absolute error below 8e-8.
  function normal(x) {
    const t=1/(1+.2316419*Math.abs(x));
    const q=.3989422804014327*Math.exp(-x*x/2)*t*
      (.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
    return x<0?q:1-q;
  }
  function channel(rows) {
    const w=rows.map(r=>Math.max(0,(r[0]+r[1])/2));
    const norm=w.reduce((a,b)=>a+b);
    const p=rows.map((r,i)=> w[i]>1e-13?Math.max(0,(1-Math.hypot(r[2],r[3])/w[i])/2):.5);
    const phase=rows.map(r=>Math.atan2(r[3],r[2]));
    const q=w.map(a=>a/norm);
    return {q,p,phase,physical:q.reduce((a,b,i)=>a+b*p[i],0)};
  }
  function flags(sim,eff,jitter) {
    const click=sim.reflected.map(x=>x*eff);
    const miss=sums(sim.leak,sim.reflected,1-eff);
    const coarse=channel([click,miss]);
    const bins=cuts.map(cut=>{
      const early=zero();
      for(const {t,row} of sim.points) {
        if(t>cut+9*jitter+h)break;
        const f=jitter?(t<=cut-9*jitter?1:normal((cut-t)/jitter)):Math.max(0,Math.min(1,.5+(cut-t)/h));
        integrate(early,row,h*eff*f);
      }
      return channel([early,sums(click,early,-1),miss]);
    });
    return {coarse,bins};
  }

  function columns(code) {
    if(code==='steane') return [1,2,3,4,5,6,7];
    const n=Number(code.slice(-1));
    return Array.from({length:n},(_,i)=>(i>0?1<<(n-i-1):0)|(i<n-1?1<<(n-i-2):0));
  }
  // Record permutations that only relabel syndromes give identical average
  // risks. For Steane these are the 168 invertible maps of F_2^3.
  const cache=new Map();
  function records(code,m) {
    const key=code+m;
    if(cache.has(key)) return cache.get(key);
    const cols=columns(code), n=cols.length, steane=code==='steane', group=[];
    const sizes=new Map();
    if(steane) for(const a of cols) for(const b of cols) for(const c of cols)
      if(a!==b && c!==a && c!==b && c!==(a^b)) group.push([a,b,a^b,c,a^c,b^c,a^b^c].map(k=>k-1));
    for(let word=0;word<m**n;word++) {
      const f=cols.map((_,j)=>Math.floor(word/m**j)%m);
      let id=Infinity;
      if(!steane) id=f.sort().join('');
      else for(const perm of group) {
        let label=0;
        for(let j=0;j<n;j++) label=label*m+f[perm[j]];
        id=Math.min(id,label);
      }
      if(!sizes.has(id)) sizes.set(id,{f,count:0});
      sizes.get(id).count++;
    }
    cache.set(key,[...sizes.values()]);
    return cache.get(key);
  }
  // Each label is 2*syndrome + parity. Parity distinguishes the two
  // logical classes at fixed X syndrome for these particular odd codes.
  function masses(cols,f,p,d) {
    d.fill(0); d[0]=1;
    for(let i=0;i<cols.length;i++){
      const flip=2*cols[i]+1, z=p[f[i]];
      for(let j=0;j<d.length;j+=2){
        const k=j^flip, x=d[j], y=d[k];
        d[j]=x*(1-z)+y*z; d[k]=y*(1-z)+x*z;
      }
    }
    return d;
  }
  function logical({q,p},code) {
    const cols=columns(code);
    const d=new Float64Array(code==='steane'?16:2**cols.length);
    let risk=0;
    for(const {f,count} of records(code,q.length)){
      let weight=count;
      for(const flag of f)weight*=q[flag];
      masses(cols,f,p,d);
      let loss=0;
      for(let j=0;j<d.length;j+=2)loss+=Math.min(d[j],d[j+1]);
      risk+=weight*loss;
    }
    return risk;
  }
  function sweep({coarse,bins},code){
    const arr=bins.map((x,i)=>({...x,t:cuts[i],logical:logical(x,code),
      blind:logical({q:[1],p:[x.physical]},code)}));
    const best=k=>arr.reduce((a,b)=>b[k]<a[k]-1e-12?b:a);
    return {arr,physical:best('physical'),logical:best('logical'),coarse:logical(coarse,code)};
  }
  function witness(f,p,s){
    const d=masses(columns('steane'),f,p,new Float64Array(16));
    const total=d[2*s]+d[2*s+1];
    return total?[d[2*s]/total,d[2*s+1]/total]:null;
  }
  return {pulse,flags,sweep,witness,cuts,logical};
})();
if(typeof module!=='undefined') module.exports=opticsLab;
