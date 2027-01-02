'use strict';
const $=id=>document.getElementById(id), teal='#007068', rust='#b34620', gray='#80949c';
const pct=(x,d=x<.0001?5:x<.001?4:3)=>(100*x).toFixed(d)+'%';
const names=['Early','Late','No click'], decisions=['ZZIIIII','IIZIIII'];
const tstr=t=>t.toFixed(1).replace('-','−');
let sim, data, scan, active, pinnedCut, code, signs=1;
let flags=[0,0,1,1,1,1,1], cfg;
const svg=(w,h,title,s)=>'<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+title+'">'+s+'</svg>';
const line=(a,b,c,d,col='#d8e1df',extra='')=>'<path d="M'+a+' '+b+' L'+c+' '+d+'" stroke="'+col+'" fill="none" '+extra+'/>';
const txt=(x,y,t,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+t+'</text>';
const dot=(x,y,r,color)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'" stroke="white" stroke-width="1.1"/>';
const path=(xy,color,extra='')=>'<path d="M'+xy.map(a=>a.map(x=>x.toFixed(2)).join(' ')).join(' L')+'" stroke="'+color+'" fill="none" stroke-linejoin="round" stroke-width="2.3" '+extra+'/>';
const plotSettings=()=>{
  const width=$('photon').clientWidth, w=Math.max(330,width), h=width<490?190:175;
  const left=50, right=w-14, top=13, bottom=h-28;
  return {left,right,top,bottom,w,h,x:t=>left+(t+8)/20*(right-left)};
};
function charts(){
  const {left,right,top,bottom,w,h,x}=plotSettings();
  for(const flux of [true,false]){
    const a=flux?sim.trace:scan.arr.map(v=>[v.t,v.physical,v.logical]);
    const series=flux?[[1,gray],[2,teal],[3,rust]]:[[1,teal],[2,rust]];
    const mx=Math.max(...a.flatMap(v=>series.map(([i])=>v[i])))*1.09;
    const y=v=>bottom-v/mx*(bottom-top);
    let buf='';
    if(flux)buf='<rect x="'+left+'" y="'+top+'" width="'+(x(active.t)-left)+'" height="'+(bottom-top)+'" fill="#e7f5f1"/><rect x="'+x(active.t)+'" y="'+top+'" width="'+(right-x(active.t))+'" height="'+(bottom-top)+'" fill="#fff3e9"/>';
    for(let i=0;i<=3;i++){
      const v=mx*i/3;
      buf+=line(left,y(v),right,y(v))+txt(left-6,y(v)+4,flux?v.toFixed(2):pct(v,1),'end');
    }
    for(const t of [-8,-4,0,4,8,12])buf+=txt(x(t),bottom+18,tstr(t).replace('.0',''));
    if(w>480) buf+=txt(x(10),bottom+18,flux?'κt':'κτ');
    for(const [i,c] of series)buf+=path(a.map(v=>[x(v[0]),y(v[i])]),c,c===gray?'stroke-dasharray="5 4"':'');
    if(!flux) {
      if(pinnedCut.t!==active.t) {
        buf+=line(x(pinnedCut.t),top,x(pinnedCut.t),bottom,'#48616d','stroke-width="1.6" stroke-dasharray="1 4" stroke-linecap="round"');
      }
      for(const [v,k,c] of [[scan.physical,'physical',teal],[scan.logical,'logical',rust]])buf+=dot(x(v.t),y(v[k]),5,c);
    }
    buf+=line(x(active.t),top,x(active.t),bottom,'#102734','stroke-width="1.4" stroke-dasharray="4 3"');
    if(flux){
      if(x(active.t)-left>68)buf+=txt(left+8,top+14,'EARLY','start');
      if(right-x(active.t)>62)buf+=txt(right-8,top+14,'LATE','end');
    } else for(const [k,c] of [['physical',teal],['logical',rust]])buf+=dot(x(active.t),y(active[k]),4,c);
    $(flux?'photon':'errors').innerHTML=svg(w,h,flux?'Input and reflected photon densities against scaled time':'Physical and logical error probability by cut. Dashed line is B. Dotted line is A when the cuts differ.',buf);
  }
}
function inspect(){
  const r=opticsLab.witness(flags,active.p,3);
  flags.forEach((f,i)=>{
    const el=$('s'+i);
    el.className='f'+f;
    el.innerHTML='<b>'+['E','L','Ø'][f]+'</b><span>q'+(i+1)+'</span>';
    el.setAttribute('aria-label','Spin '+(i+1)+', '+names[f]+'. Cycle record');
    el.title=names[f]+' · '+pct(active.p[f],2)+' residual Z';
  });
  $('current').textContent='Spin records · κτ = '+tstr(active.t);
  if(!r||flags.some(f=>active.q[f]<1e-12)){
    $('post').textContent='This record has negligible probability for this cut. Change the cut or the spin records.';return;
  }
  const win=r[0]>=.5?0:1;
  $('post').innerHTML=r.map((v,j)=>'<div class="'+(win===j?'winner':'')+'"><div class="barlabel"><span>'+decisions[j]+'</span><span>'+pct(v,2)+'</span></div><div class="bar"><div style="width:'+pct(v)+'"></div></div></div>').join('')+
    '<p>Apply Z to '+(win?'spin 3':'spins 1 and 2')+'. The other class has '+pct(r[1-win],2)+' posterior probability.</p>';
}
function deltaPoints(a,b){
  const delta=100*(b-a);
  if(delta===0)return '0.000 pp';
  const magnitude=Math.abs(delta);
  const digits=magnitude>=.001?3:6;
  const display=magnitude<.000001?magnitude.toExponential(2):magnitude.toFixed(digits);
  return (delta<0?'−':'+')+display+' pp';
}

function showCutPair(){
  const row=(name,cut)=>'<tr><th scope="row">'+name+' · '+tstr(cut.t)+'</th><td>'+pct(cut.physical)+'</td><td>'+pct(cut.logical)+'</td></tr>';
  $('cutPairRows').innerHTML=row('A',pinnedCut)+row('B',active)+
    '<tr class="deltaRow"><th scope="row">B − A</th><td>'+deltaPoints(pinnedCut.physical,active.physical)+
    '</td><td>'+deltaPoints(pinnedCut.logical,active.logical)+'</td></tr>';
  $('compare-cuts').hidden=false;
}

function select(row){
  active=row;
  $('time').value=Math.round(row.t*10);
  $('cut').textContent=tstr(row.t);
  $('time').setAttribute('aria-valuetext',tstr(row.t)+' cavity lifetimes');
  $('pval').textContent=pct(row.physical);
  $('lval').textContent=pct(row.logical);
  const p=scan.physical,l=scan.logical;
  $('bestP').textContent='Physical min · '+tstr(p.t);
  $('bestL').textContent='Logical min · '+tstr(l.t);
  for(const [id,v] of [['bestP',p],['bestL',l]])$(id).setAttribute('aria-pressed',row.t===v.t);
  $('comparison').innerHTML=p.t===l.t?'Both objectives select <b>κτ = '+tstr(p.t)+'</b> on this grid. Timing does not separate the minima here.':
    'Moving from the physical to the logical minimum <b>reduces logical failure by '+pct(1-l.logical/p.logical,2)+'</b> while raising physical error by '+pct(l.physical/p.physical-1,2)+'. Both changes are relative.';
  $('bins').innerHTML=names.map((n,i)=>'<tr><td class="flag '+['cold','hot',''][i]+'">'+n+'</td><td>'+pct(row.q[i],2)+'</td><td>'+(row.q[i]<1e-12?'n/a':pct(row.p[i],2))+'</td></tr>').join('');
  $('coarse').textContent=pct(scan.coarse);
  $('blind').textContent=pct(row.blind);
  $('aware').textContent=pct(row.logical);
  showCutPair();charts();inspect();
}
function calculate(){
  const sigma=+$('sigma').value, delta=+$('delta').value, eff=+$('eff').value;
  const jitter=[0,.25,.5,1][$('eff').selectedIndex];
  code=$('family').value;
  if(!cfg||cfg.sigma!==sigma||cfg.delta!==delta) sim=opticsLab.pulse(sigma,delta);
  data=opticsLab.flags(sim,eff,jitter);
  cfg={sigma,delta,eff,jitter,code};
  scan=opticsLab.sweep(data,code);
  pinnedCut=scan.physical;
  select(scan.logical);
}
function reset(){
  $('sigma').value='2';$('delta').value='2';$('eff').value='1';$('family').value='steane';
  flags=[0,0,1,1,1,1,1];calculate();
}
function shareState(){
  const params=new URLSearchParams();
  for(const id of ['sigma','delta','eff','family'])params.set(id,$(id).value);
  params.set('cut',$('time').value);
  params.set('pin',String(Math.round(pinnedCut.t*10)+80));
  params.set('flags',flags.join(''));
  const url=new URL(location.href);
  url.hash='state='+params.toString();
  history.replaceState(null,'',url);
  const button=$('share');
  const done=()=>{button.textContent='Link copied';setTimeout(()=>button.textContent='Copy share link ↗',1800)};
  if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(url.href).then(done,()=>button.textContent='Copy URL from address bar');}
  else button.textContent='Copy URL from address bar';
}
function shareNotice(text){
  const status=$('share-status');
  if(!status)return;
  status.textContent=text;
  status.hidden=!text;
}
function restoreShareState(){
  if(!location.hash.startsWith('#state='))return;
  const params=new URLSearchParams(location.hash.slice(7));
  const expected=['sigma','delta','eff','family','cut','pin','flags'];
  const validOptions=(id,value)=>[...$(id).options].some(option=>option.value===value);
  const integer=(value)=>/^-?\\d+$/.test(value)&&Number.isInteger(Number(value));
  const cutValue=Number(params.get('cut')),pinValue=Number(params.get('pin'));
  const malformed=expected.some(id=>!params.has(id)) ||
    [...params.keys()].some(id=>!expected.includes(id)) ||
    !validOptions('sigma',params.get('sigma')) ||
    !validOptions('delta',params.get('delta')) ||
    !validOptions('eff',params.get('eff')) ||
    !validOptions('family',params.get('family')) ||
    !integer(params.get('cut')) || !integer(params.get('pin')) ||
    cutValue<0 || cutValue>=scan.arr.length ||
    pinValue<0 || pinValue>=scan.arr.length ||
    !/^[012]{7}$/.test(params.get('flags'));
  if(malformed){
    shareNotice('This saved link is incomplete. The demo kept the default settings. Copy a fresh link to share a valid state.');
    return;
  }
  for(const id of ['sigma','delta','eff','family'])$(id).value=params.get(id);
  flags=[...params.get('flags')].map(Number);
  calculate();
  pinnedCut=scan.arr[pinValue];
  select(scan.arr[cutValue]);
  shareNotice('');
}
function exportData(){
  const header='sigma,delta,efficiency,jitter,code,kappa_tau,physical_Z,logical_failure,logical_ignore_flags,logical_coarse,early_share,late_share,miss_share,z_early,z_late,z_miss,phase_early_rad,phase_late_rad,phase_miss_rad';
  const rows=scan.arr.map(v=>[...Object.values(cfg),v.t,v.physical,v.logical,v.blind,scan.coarse,...v.q,...v.p,...v.phase].join(','));
  const url=URL.createObjectURL(new Blob([[header,...rows].join('\n')+'\n'],{type:'text/csv'}));
  const a=document.createElement('a');a.href=url;a.download='after-the-click-'+code+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function calibration(sign){
  signs=sign;
  $('plus').setAttribute('aria-pressed',sign>0);$('minus').setAttribute('aria-pressed',sign<0);
  const predicted=[-.0935453894,.5446826094,.8416980563,.6705524601,.2551937368];
  const counts=[[697,874],[1075,315],[3520,318],[8500,1757],[1817,1127]];
  const w=Math.max(328,$('calplot').clientWidth),h=244,y=u=>113-96*u;
  let drawing='',sse=0;
  for(const level of [-1,-.5,0,.5,1])drawing+=line(32,y(level),w-4,y(level),level?'#e0e6e3':'#9ba6ac')+txt(25,y(level)+4,level,'end');
  counts.forEach(([a,b],i)=>{
    const center=34+(w-38)*(i+.5)/5, py=sign*predicted[i], m=(a-b)/(a+b),se=Math.sqrt((1-m*m)/(a+b));
    sse+=(m-py)**2;
    drawing+=line(center-6,y(py),center+6,y(m),'#879ca4')+dot(center-6,y(py),4.3,teal);
    drawing+=dot(center+6,y(m),3.8,rust)+line(center+6,y(m-se),center+6,y(m+se),rust,'stroke-width="1.5"');
    for(const b of [-1,1])drawing+=line(center+2,y(m+b*se),center+10,y(m+b*se),rust);
    drawing+=txt(center,231,['< 0','0 to 1','1 to 2','≥ 2','Miss'][i]);
  });
  $('calplot').innerHTML=svg(w,h,'Mean spin Y and predicted Y by scaled detection time or no click',drawing);
  $('rmse').innerHTML='Y prediction RMSE <b>'+Math.sqrt(sse/5).toFixed(4)+'</b> · '+(sign>0?'sign selected by Ramsey data':'opposite sign, identical timing likelihood');
}
for(let i=0;i<7;i++){
  const btn=document.createElement('button');btn.id='s'+i;
  btn.onclick=()=>{flags[i]=(flags[i]+1)%3;inspect()};$('spins').appendChild(btn);
}
$('wreset').onclick=reset;
$('bestP').onclick=()=>select(scan.physical);
$('bestL').onclick=()=>select(scan.logical);
$('pinCut').onclick=()=>{
  pinnedCut=active;
  showCutPair();
  charts();
};
$('reset').onclick=reset;$('share').onclick=()=>{shareNotice('');shareState()};$('csv').onclick=exportData;
$('plus').onclick=()=>calibration(1);$('minus').onclick=()=>calibration(-1);
$('time').oninput=e=>select(scan.arr[+e.target.value+80]);
for(const id of ['sigma','delta','eff','family'])$(id).onchange=calculate;
for(const id of ['photon','errors']){
  const el=$(id);
  function move(e){
    const {left,right,w}=plotSettings(), r=el.getBoundingClientRect();
    const j=Math.round(200*((e.clientX-r.left)*w/r.width-left)/(right-left));
    select(scan.arr[Math.max(0,Math.min(200,j))]);
  }
  el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);move(e)};
  el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))move(e)};
}
window.addEventListener('resize',()=>{charts();calibration(signs)});
$('example').innerHTML=`<i>def</i> <b>steane</b>(joint):
    mass = np.ones((len(RECORDS), 1))
    <i>for</i> flags <i>in</i> RECORDS.T:
        mass = (mass[:, :, <i>None</i>] *
                joint[flags, <i>None</i>, :]).reshape(len(flags), -1)

    classes = mass[:, ORDER].reshape(
        len(RECORDS), 8, 2, 8
    ).sum(axis=-1)
    <i>return</i> classes.min(axis=-1).sum()`;
reset();calibration(1);restoreShareState();
document.querySelectorAll('[data-preset]').forEach(button=>button.onclick=()=>{
  const [s,d,eff]=button.dataset.preset.split(',');
  $('sigma').value=s;$('delta').value=d;
  $('eff').value=eff.startsWith('0.')?eff.slice(1):eff;
  $('family').value='steane';calculate();
  $('bestL').focus({preventScroll:true});
  document.querySelector('.controls').scrollIntoView({block:'start'});
});
