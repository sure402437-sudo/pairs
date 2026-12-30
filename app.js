
'use strict';
const $=id=>document.getElementById(id), key='orchard-offline-random-v2';
const Orchard=window.OrchardEngine||{};
const settingsKey='orchard-settings-v2';
let orchardSettings={effects:true,lowPower:false};
try{orchardSettings={...orchardSettings,...JSON.parse(localStorage.getItem(settingsKey)||'{}')}}catch{}
window.orchardSettings=orchardSettings;
function visualsOff(){return orchardSettings.effects===false||orchardSettings.lowPower===true}
function saveSettings(){try{localStorage.setItem(settingsKey,JSON.stringify(orchardSettings))}catch{};window.orchardSettings=orchardSettings;document.documentElement.classList.toggle('low-power',!!orchardSettings.lowPower);document.documentElement.classList.toggle('effects-off',orchardSettings.effects===false)}
let W=7,H=10,N=W*H;
const names='草莓 香蕉 葡萄 胡萝卜 西兰花 苹果 西瓜 茄子 柠檬 桃子 樱桃 玉米 南瓜 蓝莓 梨 菠萝 猕猴桃 火龙果 椰子 橘子 牛油果 杨桃 树莓 李子 哈密瓜 荔枝 芒果 无花果 辣椒 豌豆 白萝卜 西柚'.split(' ');
const directions=['原地消除','向下落','向左靠','向上移','向右靠','上下分开','左右分开','上下聚拢','左右聚拢','轮换方向'];
const cells=[], trace=$('trace'),grid=$('grid');
let savedRun=null;let state,chosen=-1,marked=[],mode='ready',stamp=0,sound=true,ctx,notice,burst,late=0,combo=0,lastPair=0;
let mechanicReturn='pause',pendingMechanicChoice='auto';
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
function motionDisabled(){return reduced.matches||visualsOff()}
saveSettings();
let magic=false, taps=[], secretTimer;
function openSettings(){
  const effects=$('effectsToggle'),power=$('lowPowerToggle');
 $('shiftToggle').checked=!!orchardSettings.shift;
 $('mask').classList.add('settingsView');
  if(effects)effects.checked=orchardSettings.effects!==false;
  if(power)power.checked=orchardSettings.lowPower===true;
  $('settingsPanel').hidden=false;$('extras').hidden=true;$('garden').hidden=true;$('studio').hidden=true;$('posterPane').hidden=true;
  $('heading').textContent='特效与性能';$('desc').textContent='动画开关和低性能模式只影响本机显示，不改变关卡规则。';
  $('primary').hidden=true;$('secondary').hidden=true;$('third').hidden=true;
  $('settingsBack').focus({preventScroll:true});
}
function closeSettings(){$('settingsPanel').hidden=true;panel(active().length?'pause':'win')}
$('shiftToggle').onchange=e=>{orchardSettings.shift=e.target.checked;saveSettings();statusInfo()};
if($('settings'))$('settings').onclick=openSettings;
if($('settingsBack'))$('settingsBack').onclick=closeSettings;
if($('effectsToggle'))$('effectsToggle').onchange=e=>{orchardSettings.effects=e.target.checked;saveSettings()};
if($('lowPowerToggle'))$('lowPowerToggle').onchange=e=>{orchardSettings.lowPower=e.target.checked;saveSettings();theme()};
function isNight(){return state.level%5===0}
function fruitArt(c,v){
 c.setAttribute('data-fruit',v);c.classList.toggle('myPhoto',!!photos[v]);
 c.classList.toggle('extra',v>=16);
 c.style.setProperty('--x',(v%4)*100/3+'%');
 c.style.setProperty('--y',Math.floor((v%16)/4)*100/3+'%');
}
function book(){
 $('album').replaceChildren();
 names.forEach((n,i)=>{
  const found=state.found.includes(i),item=document.createElement('div'),icon=document.createElement('span');
  icon.className='sticker';fruitArt(icon,i);
  if(!found)item.className='locked';
  item.append(icon,found?n:'？');$('album').append(item);
 })
}
function theme(){
 const dark=magic||isNight()||state.plan?.hidden===true,stage=$('stage'),planTheme=state?.plan?.theme||'';
 stage.classList.toggle('night',dark);stage.classList.toggle('frost',!dark&&planTheme==='frost');stage.classList.toggle('aurora',wearing());
 const dust=$('dust');dust.replaceChildren();
 if((dark||wearing())&&!motionDisabled())for(let i=0;i<28;i++){
  let s=document.createElement('i');
  s.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*100+'%;animation-delay:-'+Math.random()*5+'s';
  dust.append(s)
 }
}
function celebrate(amount){
 if(motionDisabled())return;
 const colors=['#ff4657','#ffd631','#5dffc3','#f8faff','#62cfff','#f69cff'];
 const parent=$('stage');
 for(let k=0;k<amount;k++){
  const c=document.createElement('i');c.className='ribbon';
  c.style.cssText='left:'+Math.random()*100+'%;background:'+colors[k%colors.length]+';--dx:'+(Math.random()*144-72)+'px;animation-delay:'+Math.random()*.48+'s;animation-duration:'+(1.25+Math.random()*.7)+'s';
  parent.append(c);setTimeout(()=>c.remove(),2600);
 }
}
$('logo').onclick=()=>{
 const now=performance.now();taps=taps.filter(t=>now-t<1600);taps.push(now);
 if(taps.length===3){
  taps=[];magic=!magic;theme();celebrate(28);
  show(isNight()?'星光派对！':magic?'发现彩蛋 · 萤火之夜':'阳光果园',1100);
  [660,830,988,1320].forEach((v,i)=>tone(v,.16,i*.09));
 }
};
function flash(text,bonus){
 let n=document.createElement('strong');n.textContent=text;
 if(bonus)n.className='bonus';
 $('feedback').replaceChildren(n);
 setTimeout(()=>n.remove(),1050)
}
function slideTiles(slides){
 if(!slides?.length||motionDisabled()||!cells[0]?.animate)return;
 for(const [from,to] of slides){
  let [ax,ay]=point(from),[bx,by]=point(to);
  cells[to].animate([{transform:'translate('+((ax-bx)*105)+'%,'+((ay-by)*109)+'%)'},{transform:'translate(0,0)'}],{duration:160,easing:'cubic-bezier(.2,.75,.25,1)'});
 }
}

// Combo timing uses the same monotonic clock as the level timer.
let suspendedBeat=0;const WINDOW_MS=4000;
const guests=[
 ['蜜糖蜂','连续消除三种不同的果蔬','蜂蜜 +30 分'],
 ['冰雪兔','消除果子，融化一块冰','额外融化最多两块冰'],
 ['宝藏松鼠','揭开三张叠牌的下层','宝藏 +88 分'],
 ['月光猫头鹰','成功配对一张问号牌','看穿问号三回合'],
 ['果篮熊猫','一次配对同时揭开两张叠牌','丰收 +66 分'],
 ['彩虹独角兽','达成五连击','彩虹 +50 分'],
 ['好运锦鲤','成功绕外圈消除两次','好运 +68 分'],
 ['星星狐','达成八连击','星光 +128 分'],
 ['皇冠梨','趁金色皇冠还在，消掉发光的果子','皇冠 +188 分']
];
const ranks=['','再来一组','双响','漂亮','好节奏','太棒了','势不可挡','闪耀全场','火力全开'];
const palette=['','#56e5fc','#6fffab','#37ebff','#ac95ff','#ffcf35','#ff8143','#ff87cd','#ffe64a'];
// A short rising motif with a stable final cadence, even during long runs.
const notes=[[],[523,784],[587,880,1175],[659,988,1319],[784,988,1175,1568],[880,1109,1319,1760],[988,1245,1480,1976],[1047,1319,1568,2093],[1175,1480,1760,2349]];
function jingle(rank){
 if(!rank){tone(220);tone(140,.18,.075);return}
 const line=notes[rank];
 line.forEach((f,i)=>tone(f,.14+i*.018,i*.048,.092-i*.013));
 if(rank>=3)tone(line[0]/2,.21,0,.063,'triangle');
 if(rank>=5)tone(line[0]*.75,.29,.068,.044);
 if(rank>=7)tone(line[1]*.5,.32,.125,.044);
 if(rank===8)tone(1175,.31,.19,.042);
}
function beginVisitors(){
 if(!state.guests)state.guests=[];if(state.invite===undefined)state.invite=drawVisitor(state);if(!state.misses)state.misses=Array(9).fill(0);
 if(!state.party)state.party={seen:[],trail:[],stacks:0,edges:0,turns:0,peek:0,crowns:[],giftAt:11+Math.floor(Math.random()*6)};
 if(!state.party.tried)state.party.tried=[];
}
function pal(el,id){
 el.style.setProperty('--gx',id%3*50+'%');
 el.style.setProperty('--gy',Math.floor(id/3)*50+'%');
}
function friends(){
 const list=$('friends');list.replaceChildren();
 guests.forEach(([name,goal,bonus],i)=>{
  const found=state.guests.includes(i),row=document.createElement('div'),face=document.createElement('i'),label=document.createElement('span');
  row.className=found?'met':'unmet';face.className='visitor';pal(face,i);
  label.innerHTML='<b>'+(found?name:'神秘访客 '+(i+1))+'</b><small>'+(found?bonus:goal)+'</small>';
  row.append(face,label);list.append(row);
 });
}
function bookPage(toPals){
 $('garden').hidden=!toPals;if(toPals)prizeView();
 $('album').hidden=toPals;$('friends').hidden=!toPals;
 $('heading').textContent=toPals?'果园访客':'果蔬图鉴';
 const achievementCount=(state.achievements||[]).length;
 $('desc').textContent=toPals?'集齐 9 位访客，解锁限定装扮。练习不计入闯关。':(state.found.length===32?'全收集！轻点三次标题，看看夜空。':'配对后点亮图鉴。每 5 关有一次星光夜，找找会发光的杨桃。')+' 隐藏成就 '+achievementCount+'/6。';
 $('fruitTab').classList.toggle('current',!toPals);$('palTab').classList.toggle('current',toPals);
 document.querySelector('article').scrollTop=0;
}
function checkPals(fruit,bomb,act){
 const g=state.party;
 let points=0,entries=[];
 function visit(id,extra,why){
  if(g.seen.includes(id)||id!==1&&id!==8&&!chance(id))return false;
  g.seen.push(id);points+=extra;
  if(!state.guests.includes(id)){state.guests.push(id);if(!savedRun&&state.guests.length===9)winGarden()}
  entries.push({id,why});return true
 }
 if(g.peek)g.peek--;
 const gold=act.cells?.some(i=>g.crowns.includes(i));
 if(g.crowns.length){g.crowns=[]}
 if(bomb){g.trail=[];return {points,entries}}
 g.turns++;
 g.trail.push(fruit);if(g.trail.length>3)g.trail.shift();
 g.stacks+=act.layers||0;
 if(act.edge)g.edges++;
 if(gold)visit(8,188,'皇冠梨 +188 分');
 if(act.thaw&&chance(1)){
  const left=mix(active().filter(i=>state.ice[i]>0)).slice(0,2);
  left.forEach(i=>{state.ice[i]=0;stars(i);bounce(i,false)});
  visit(1,left.length?0:50,left.length?'雪兔帮忙破冰 ×'+left.length:'雪兔 +50 分');
 }
 if(act.hidden&&visit(3,0,'猫头鹰 · 透视三回合'))g.peek=3;
 if(state.kind!=='b'&&g.stacks>=3)visit(2,88,'松鼠宝藏 +88 分');
 if(act.layers>=2)visit(4,66,'果篮熊猫 +66 分');
 if(combo===8)visit(7,128,'星星狐 +128 分');
 if(combo===5)visit(5,50,'独角兽 +50 分');
 if(g.edges>=2)visit(6,68,'锦鲤 +68 分');
 if(new Set(g.trail).size===3)visit(0,30,'蜜糖蜂 +30 分');
 return {points,entries}
}
function placeCrown(prize){
 const g=state.party;
 if(state.kind==='b'||!active().length||g.turns!==g.giftAt||g.seen.includes(8))return;
 if(!chance(8))return;const pick=findPair(-1,true);
 if(pick){g.crowns=pick.slice(0,2);g.giftAt=-1;prize.entries.unshift({id:8,why:'下一对，找金色皇冠！'})}
}
function clearBeat(){
 suspendedBeat=0;combo=lastPair=0;
 $('beat').hidden=true;$('logo').parentElement.classList.remove('counting');
 $('frame').classList.remove('litFrame');
}
function beatTick(t){
 if(!lastPair||!combo)return;
 const left=WINDOW_MS-(t-lastPair);
 if(left<=0){clearBeat();return}
 $('beatClock').textContent=(Math.ceil(left/100)/10).toFixed(1)+'s';
 $('beatFill').style.transform='scaleX('+(left/WINDOW_MS)+')';
}
function comboDisplay(rank,points,seconds,prize,fruit,act){
 if(!rank){clearBeat();return}
 const bar=$('beat'),pic=$('beatPic'),frame=$('frame'),color=palette[rank],event=prize.entries[0];
 bar.hidden=false;bar.className='rank'+rank;$('logo').parentElement.classList.add('counting');
 bar.style.setProperty('--accent',color);frame.style.setProperty('--accent',color);
 $('beatCount').textContent=combo===1?'消除':combo+' 连击';
 $('beatPoints').textContent='+'+points;
 const message=event?.why||(state.party.peek?'问号透视 · 余 '+state.party.peek+' 回合':rank===1?'4 秒内再消一组':ranks[rank]);
 $('beatLabel').textContent=message+(seconds&&!state.free?'  +'+seconds+'秒':'');
 pic.className=event?'visitor':'sticker';
 if(event)pal(pic,event.id);else fruitArt(pic,fruit);
 beatTick(lastPair);
 frame.classList.toggle('litFrame',rank>=2);
 if(motionDisabled()||!bar.animate)return;
 pic.animate([{transform:'scale(.6) rotate(-16deg)'},{transform:'scale(1.14) rotate(8deg)'},{transform:'scale(1)'}],{duration:320});
 $('beatCount').animate([{transform:'scale(.82)'},{transform:'scale(1.13)'},{transform:'scale(1)'}],{duration:235});
 if(rank>=2){
  const pts=act.cells||[];
  for(const i of pts){
   let [x,y]=point(i),ring=document.createElement('i');ring.className='pulseRing';
   ring.style.left=(x+.5)*100/W+'%';ring.style.top=(y+.5)*100/H+'%';
   ring.style.width=86/W+'%';grid.append(ring);
   ring.animate([{transform:'translate(-50%,-50%) scale(.38)',opacity:1},{transform:'translate(-50%,-50%) scale('+(1.2+rank*.13)+')',opacity:0}],{duration:360,easing:'ease-out',fill:'both'});
   setTimeout(()=>ring.remove(),420);
  }
  if(rank>=3||event){
   const count=rank*2;
   for(let a=0;a<count;a++){
    const sp=document.createElement('i');sp.className='comet';
    sp.style.cssText='left:'+(a%2?0:100)+'%;top:'+(8+Math.random()*87)+'%;background:'+(rank>=7?palette[2+a%7]:a%3?color:'#fff')+';--hor:'+((a%2?-1:1)*(.4+Math.random()*1.2))+'em;--rise:'+(-1-Math.random()*3)+'em;animation-delay:'+Math.random()*.16+'s';
    frame.append(sp);setTimeout(()=>sp.remove(),850)
   }
  }
  if(rank>=5){
   const outline=document.createElement('i');outline.className='aura';if(rank===8)outline.classList.add('rainbow');
   frame.append(outline);setTimeout(()=>outline.remove(),540)
  }
 }
}

const photosKey='orchard-diy-1';
let photos={},editing=-1,srcPhoto=null,drag=null,zoom=1,dx=0,dy=0,postSeq=0,resetAsked=false;
function photoRules(){
 let rules='';
 for(const [id,data] of Object.entries(photos)){
  if(!/^([0-9]|[12][0-9]|3[01])$/.test(id)||!/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(data))continue;
  rules+='[data-fruit="'+id+'"]{--pict:url("'+data+'")}';
 }
 $('photoStyle').textContent=rules;
}
try{photos=JSON.parse(localStorage.getItem(photosKey)||'{}')||{};photoRules()}catch{photos={}}
function photoMessage(msg){$('note').textContent=msg}
function photoSave(){
 photoRules();paint();
 try{localStorage.setItem(photosKey,JSON.stringify(photos));return true}catch{return false}
}
function renderStudio(message=''){
 const ids=[...new Set([...active().map(i=>state.board[i]),...state.under.flat(),...state.tray.map(a=>a.f)])];
 const list=$('photoGrid');list.replaceChildren();resetAsked=false;
 $('originals').hidden=!Object.keys(photos).length;$('originals').textContent='全部恢复原图';
 photoMessage(message||'点图选照片，绿色标记表示本关有这种果蔬。');
 for(const i of [...new Set([...ids,...names.map((n,j)=>j)])]){
  const card=document.createElement('div'),pick=document.createElement('button'),pic=document.createElement('span');
  pic.className='sticker';fruitArt(pic,i);pick.append(pic,names[i]);
  if(ids.includes(i))card.className='onBoard';
  pick.setAttribute('aria-label','替换'+names[i]);
  pick.onclick=()=>{editing=i;$('filepick').value='';$('filepick').click()};
  card.append(pick);
  if(photos[i]){
   const undo=document.createElement('button');undo.textContent='恢复';undo.className='erase';
   undo.onclick=()=>{delete photos[i];const ok=photoSave();renderStudio(ok?names[i]+'已恢复':"本次已恢复，浏览器未能保存")};
   card.append(undo)
  }
  list.append(card);
 }
}
function leaveCrop(){
 srcPhoto=null;drag=null;$('cut').hidden=true;$('closet').hidden=false;$('filepick').value='';
 $('primary').hidden=false;
 $('crop').getContext('2d').clearRect(0,0,432,432)
}
function renderCrop(){
 if(!srcPhoto)return;
 const c=$('crop'),ctx=c.getContext('2d'),s=c.width,scale=s*zoom/Math.min(srcPhoto.width,srcPhoto.height);
 const w=srcPhoto.width*scale,h=srcPhoto.height*scale;
 dx=Math.max((s-w)/2,Math.min((w-s)/2,dx));dy=Math.max((s-h)/2,Math.min((h-s)/2,dy));
 ctx.fillStyle='#fff6d9';ctx.fillRect(0,0,s,s);
 ctx.drawImage(srcPhoto,(s-w)/2+dx,(s-h)/2+dy,w,h)
}
function imgLoad(src){
 return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src})
}
$('filepick').onchange=async()=>{
 const f=$('filepick').files[0];if(!f)return;
 if(f.type==='image/svg+xml'||/\.svgz?$/i.test(f.name)){photoMessage('请选用相册中的照片或截图');return}
 const url=URL.createObjectURL(f);
 try{
  const image=await imgLoad(url);if(mode!=='studio')return;
  srcPhoto=image;dx=dy=0;zoom=1;$('zoom').value=100;
  $('cut').hidden=false;$('closet').hidden=true;$('primary').hidden=true;
  document.querySelector('article').scrollTop=0;renderCrop()
 }catch{photoMessage('这张图片读不了，请试试 JPG、PNG 或手机截图。')}
 finally{URL.revokeObjectURL(url)}
};
$('crop').onpointerdown=e=>{drag=[e.clientX,e.clientY,dx,dy];$('crop').setPointerCapture(e.pointerId)};
$('crop').onpointermove=e=>{
 if(!drag)return;
 const scale=432/$('crop').getBoundingClientRect().width;
 dx=drag[2]+(e.clientX-drag[0])*scale;dy=drag[3]+(e.clientY-drag[1])*scale;renderCrop()
};
$('crop').onpointercancel=$('crop').onpointerup=()=>drag=null;
$('zoom').oninput=e=>{const next=e.target.value/100;dx*=next/zoom;dy*=next/zoom;zoom=next;renderCrop()};
$('undoPick').onclick=leaveCrop;
$('usePhoto').onclick=()=>{
 if(!srcPhoto)return;
 const small=document.createElement('canvas');small.width=small.height=144;
 const ctx=small.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage($('crop'),0,0,144,144);
 photos[editing]=small.toDataURL('image/jpeg',.88);
 const ok=photoSave();leaveCrop();renderStudio(ok?names[editing]+'已换装，同类果子会一起变。':'浏览器空间不足，换装仅本次有效。')
};
$('originals').onclick=()=>{
 if(!resetAsked){resetAsked=true;$('originals').textContent='再点一次，确认恢复全部';return}
 photos={};const ok=photoSave();renderStudio(ok?'已恢复所有原图':'本次已恢复，浏览器未能保存')
};
function unlockedAurora(){return (savedRun||state).guests.length===9}
function wearing(){return unlockedAurora()&&(savedRun||state).aurora!==false}
function prizeView(){
 const main=savedRun||state;
 $('prizeNum').textContent=main.guests.length+' / 9';
 $('wear').disabled=!unlockedAurora();
 $('wear').textContent=unlockedAurora()?(wearing()?'换回原景':'启用极光'):'集齐解锁';
 $('rules').textContent='每个正式新关卡独立抽取稀有访客，基础概率 2%，连续 50 个正式关卡未触发时保底。换盘、重玩和练习不增加抽取次数。';
}
$('wear').onclick=()=>{if(!unlockedAurora())return;(savedRun||state).aurora=!wearing();theme();prizeView();store()};
function shootingStars(act,rank){
 if(!wearing()||motionDisabled()||!grid.animate)return;
 for(const i of act.cells||[]){
  const [x,y]=point(i);
  for(let j=0;j<3;j++){
   const ray=document.createElement('i');ray.className='meteor';
   ray.style.cssText='left:'+100*(x+.5)/W+'%;top:'+100*(y+.5)/H+'%;--tilt:'+(-80+j*45+Math.random()*12)+'deg;--flight:'+(2.8+Math.random()*1.7+rank*.14)+'em;animation-delay:'+j*.052+'s';
   grid.append(ray);setTimeout(()=>ray.remove(),870)
  }
 }
}
function winGarden(){
 state.aurora=true;state.party.justWon=true;theme();celebrate(54);
 show('九位访客集齐 · 极光花园已开启',2200);
 [659,831,988,1319,1661].forEach((f,k)=>tone(f,.38,.3+.095*k,.055))
}
const courses={
 i:['冰晶果园','先消冰块上下左右的果子，冰融化后就能配对。','破冰'],
 s:['叠层宝藏','先消掉带 ×2 的上层果子，看看它下面藏着什么。','揭开下层'],
 m:['记忆翻牌','点问号看看藏着的果子，再点相同的配成一对。换选后牌会盖回。','记住位置'],
 x:['混合机关','冰块、叠牌和问号牌一起出现。所有果子仍然两两连线消除。','综合挑战']
};
const lessonsKey='orchard-training-v1-',welcomeKey='orchard-welcome-v1';
let track='',pickBack='pause',drillCache={},canSaveDrill=true;
function training(modeName,n){
 const basket=modeName==='b';
 const [w,h]=[[6,8],[6,9],[7,10],[7,10],[8,10],[8,11],[8,12],[9,12],[9,12],[9,14],[10,14]][Math.min(n-1,10)];
 const depth=Math.min(n-1,12),count=w*h,late=Math.min(1,Math.max(0,(n-13)/22));
 let kind=modeName==='x'?(n>=16?'iimss':n>=6?'iims':'ims'):modeName;
 if(n>=4&&modeName==='i')kind='ii';
 if(n>=4&&modeName==='s')kind='ss';
 if(n>=9&&(n%3===0||n>=17&&n%2===0||n>=29)&&modeName!=='x'&&!basket)kind=({i:'iim',s:'mss',m:'ms'})[modeName];
 const kinds=basket?Math.min(22,4+Math.floor(n*.9)):Math.min(32,6+2*(n-1));
 const frost=kind.includes('i')?Math.floor(count*(.085+.012*depth+.07*late)):0;
 const hidden=kind.includes('m')?Math.floor(count*(modeName==='m'?.11+.022*depth+.11*late:.12+.09*late)):0;
 const lower=kind.includes('s')?2*Math.ceil(count*(modeName==='s'||modeName==='x'?.06+.012*depth+.05*late:.05+.035*late)):0;
 const groups=[10,13,16,19,22,26,30,34,38,42,46,50,54][depth]+Math.floor(late*6);
 const grade=n<3?'入门':n<6?'进阶':n<9?'挑战':n<12?'高手':n<24?'大师':'极限';
 return {kind,w,h,kinds,groups,frost,hidden,lower,grade}
}
function trainingInfo(t,n){
 const {kind,w,h,kinds,frost,hidden,lower,groups}=training(t,n);
 if(t==='b')return groups+' 组 · '+kinds+' 种果蔬';
 return [w+' × '+h+' 格',frost?frost+' 块冰':'',lower?'下层 '+lower+' 个':'',hidden?hidden+' 张问号牌':''].filter(Boolean).join(' · ')
}
function lessonTip(t,n){
 const p=training(t,n);
 if(t==='x')return n>=6?'厚冰和隐藏层同时出现，先寻找能解开机关的配对。':'优先消除冰块旁的果子，再揭开叠层和问号。';
 if(p.kind==='iim')return '加上问号牌，先找冰块旁边能配对的果子。';
 if(p.kind==='mss'||p.kind==='ms')return '问号和叠牌同场，先记住翻开的果子。';
 if(t==='i'&&n>=4)return '深蓝色的厚冰需要在旁边消除两次。';
 if(t==='s'&&n>=4)return '注意 ×3 标记，下面还藏着两层。';
 if(t==='b'&&n>=4)return '先拿上层的果子，给篮子留几个空位。';
 return courses[t][1]
}
function readLesson(t){
 if(drillCache[t])return drillCache[t];
 if(t==='x'){
  try{
   if(!localStorage.getItem(lessonsKey+t)){
    const old=JSON.parse(localStorage.getItem(lessonsKey+'b')||'null');
    if(old&&Number.isSafeInteger(old.level)){
     const level=old.level+Number(!old.board.some(v=>v>=0)&&!old.tray.length);
     return drillCache[t]={...old,track:t,level,legacyBasket:true,started:false}
    }
   }
  }catch{}
 }
 try{
  const v=JSON.parse(localStorage.getItem(lessonsKey+t));
  if(v?.track===t&&v.level>=1&&Number.isSafeInteger(v.level)&&v.board.length===v.width*v.height&&v.board.length<=140&&validateSave(v))return drillCache[t]=v
 }catch{}
 return null
}
function saveLesson(){
 drillCache[state.track]=state;
 try{localStorage.setItem(lessonsKey+state.track,JSON.stringify(state));canSaveDrill=true}catch{canSaveDrill=false}
}
function positionIn(t){
 const prior=readLesson(t);
 const done=prior&&!prior.legacyBasket&&!prior.board.some(x=>x>=0);
 const n=prior?prior.level+Number(done):1;
 return {prior,n,done,partial:!!prior?.started&&!done}
}
function chooseCourse(t){track=t;panel('brief')}
function enterTraining(){
 const {prior,n,done}=positionIn(track);
 savedRun=state;
 if(prior&&!done&&!prior.legacyBasket){
  state=prior;makeGrid();paint();resume();
  if(state.ms<=0&&!state.free)panel('over')
 }else{
  if(prior)state=prior;
  fresh(n,prior?.score||0,prior?.free??true)
 }
}
function swapTraining(){
 state=savedRun;savedRun=null;track='';makeGrid();paint();pickBack='pause';panel('picks')
}
function courseButtons(){
 const box=$('picks');box.replaceChildren();
 for(const t of Object.keys(courses)){
  const {n,partial}=positionIn(t),button=document.createElement('button');
  const icon=document.createElement('i');icon.className='visitor';pal(icon,({i:1,s:2,m:3,x:7})[t]);
  const sub=document.createElement('small');sub.textContent=(partial?'继续 · ':training(t,n).grade+' · ')+'第 '+n+' 关';
  button.append(icon,courses[t][0],sub);button.onclick=()=>chooseCourse(t);box.append(button)
 }
}
function example(t){
 const demo=$('example');demo.replaceChildren();demo.className='eg-'+(t||'pair');
 const frame=(v,kind='')=>{
  const face=document.createElement('i');face.className='sticker '+kind;fruitArt(face,v);demo.append(face);return face
 };
 const arrow=(text,kind='')=>{const a=document.createElement('span');a.textContent=text;a.className=kind;demo.append(a)};
 if(t==='x'){
  frame(2,'frost');frame(5,'layer');frame(0,'flip');arrow('→');frame(5,'reveal')
 }else if(t==='i'){
  frame(2,'frost');frame(5,'pop');frame(5,'pop');arrow('→');frame(2,'reveal')
 }else if(t==='s'){
  frame(0,'layer');arrow('+');frame(0,'pop');arrow('→');frame(1,'reveal')
 }else if(t==='m'){
  frame(0,'flip');arrow('→');frame(0,'reveal');arrow('+');frame(0,'pop')
 }else if(t==='b'){
  frame(5,'pickA');frame(5,'pickB');frame(5,'pickC');arrow('→');arrow('✓','check')
 }else{
  frame(0,'pickA');arrow('','pathline');frame(0,'pickB')
 }
}
function welcomeDone(){
 try{localStorage.setItem(welcomeKey,'1')}catch{}
}
function opening(){
 let first=false;
 try{first=!localStorage.getItem(welcomeKey)}catch{first=true}
 if(first&&mode==='ready'&&state.level===1&&!state.started)panel('welcome')
}
function lessonViews(type,views,replay){
 const demo=type==='brief'||type==='welcome'||type==='help';
 $('example').hidden=!demo;
 $('mask').classList.toggle('learning',demo||type==='picks');
 $('mask').classList.toggle('training',!!savedRun);
 $('help').hidden=type!=='pause';
 $('help').onclick=()=>panel('help');
 if(type==='pause'&&savedRun){
  $('collection').textContent='换个玩法';$('collection').onclick=swapTraining;
 }
 if(type==='picks'){
  $('summary').textContent='四种玩法 · 分开存档';
  views.picks=['机关练习','选一种从简单开始，过关后可以一直往下玩。练习进度单独保存。',['返回',()=>panel(pickBack)]];
  if(!canSaveDrill)views.picks[1]='当前浏览器空间不足，练习进度暂时只能保留在本页面。'
 }
 if(type==='welcome'){
  $('summary').textContent='配对消除 · 清空棋盘';example('');
  views.welcome=['碰个对儿','点两张相同的图，连线最多拐两次，可以绕外圈。暂停后点「照片换装」，还能用自己的照片玩。\n4 秒内再消一对就能连击。卡住点灯泡，想休息点右上角。',['开始闯关',()=>{welcomeDone();resume()}],['先玩机关练习',()=>{pickBack='welcome';panel('picks')}]]
 }
 if(type==='brief'){
  const {prior,n,partial}=positionIn(track),p=training(track,n);
  example(track);
  $('summary').textContent='练习第 '+n+' 关 · '+p.grade+' · '+(prior?.free===false?'倒计时':'不限时');
  let target=track==='b'?'不用连线，把所有果子收完。':'相同果子连成一对，最多拐两次。';
  const more=lessonTip(track,n);
  views.brief=[courses[track][0],courses[track][1]+'\n'+(more===courses[track][1]?target:more)+'\n'+trainingInfo(track,n),[partial?'继续第 '+n+' 关':'开始练习',()=>{welcomeDone();enterTraining()}],['换个玩法',()=>panel('picks')]]
 }
 if(type==='help'){
  const topic=savedRun?state.track:state.kind.includes('i')&&state.kind.includes('s')?'x':state.kind.includes('i')?'i':state.kind.includes('s')?'s':state.kind.includes('m')?'m':state.kind;
  example(topic);
  views.help=['玩法说明',currentInstructions()+(state.kind&&state.kind!=='b'?'\n相同果蔬最多拐两次，可以绕外圈。':'')+'\n4 秒内接着消就能连击。道具不限次数。',['继续游戏',resume],['返回暂停',()=>panel('pause')]]
 }
 if(!savedRun)return;
 if(['pause','help','win','over'].includes(type)){
  $('summary').textContent='练习第 '+state.level+' 关 · '+courses[state.track][0]+' · '+state.score+' 分'
 }
 if(type==='win'){
  const n=state.level+1,p=training(state.track,n);
  views.win=['第 '+state.level+' 关通过！','本关 +'+(state.score-state.base)+' 分 · 最高 '+state.best+' 连击\n下一关 · '+p.grade+' · '+trainingInfo(state.track,n)+'\n'+lessonTip(state.track,n),
   ['继续第 '+n+' 关',()=>fresh(n,state.score,state.free)],['换个玩法',swapTraining],['重玩本关',replay]]
 }
}
function drawVisitor(s){
 const eligible=[0,5,7],k=s.kind;
 if(k==='b')eligible.push(4);
 else{
  eligible.push(6,8);
  if(k.includes('i'))eligible.push(1);
  if(k.includes('s'))eligible.push(2,4);
  if(k.includes('m'))eligible.push(3);
 }
  if(replayHome||s.track||s.party?.seen?.length||s.party?.crowns?.length)return -1;
  const roll=Orchard.nextRareEvent?.({attempts:s.rareAttempts||0,level:s.level,seed:s.seed+'-'+Math.random()})||{triggered:Math.random()<.02,attempts:(s.rareAttempts||0)+1};
  s.rareAttempts=roll.triggered?0:roll.attempts;
  if(!roll.triggered)return -1;
 const newOnes=eligible.filter(id=>!s.guests.includes(id));
 const pool=newOnes.length?newOnes:eligible;
 return pool[Math.floor(Math.random()*pool.length)]
}
function chance(i){
 if(replayHome||savedRun||state.invite!==i||state.party.seen.length)return false;
 state.invite=-1;
 return true;
}

const recordKey='orchard-level-atlas-v1';
let atlas={main:{},i:{},s:{},m:{},x:{}},replayHome=null,mapPage=0,mapReturn='pause';
try{
 const stored=JSON.parse(localStorage.getItem(recordKey)||'{}');
 for(const t of Object.keys(atlas))if(stored[t]&&typeof stored[t]==='object')atlas[t]=stored[t]
}catch{}
function saveAtlas(){try{localStorage.setItem(recordKey,JSON.stringify(atlas))}catch{}}
function anchor(){return replayHome||state}
function frontier(s=anchor()){return s.level+Number(!s.board.some(v=>v>=0))}
function routeKey(s=anchor()){return s.track||'main'}
function recordWin(){
 const bag=atlas[routeKey()];
 if(!bag)return;
 const n=state.level,rating=1+Number(state.best>=5)+Number(!state.assisted);
 const old=bag[n]||{};
 bag[n]={stars:Math.max(old.stars||0,rating),combo:Math.max(old.combo||0,state.best),score:Math.max(old.score||0,state.score-state.base)};
 saveAtlas()
}
function mapName(n,t){return t==='main'?(variety(n)?gameName(variety(n)):'经典果园'):gameName(training(t,n).kind)}
function mechanicLabel(id){return Orchard.MECHANIC_META?.[id]?.label||id}
function mechanicChoiceLabel(choice){
 if(choice==='auto')return '自动推荐';
 if(!choice?.length)return '纯连线';
 return choice.map(mechanicLabel).join(' + ')
}
function mechanicChoiceKey(choice){return choice==='auto'?'auto':(choice||[]).slice().sort().join('|')}
function currentMechanicChoice(){
 if(state?.mechanicChoice==='custom')return Array.isArray(state.mechanicSelection)?state.mechanicSelection.slice():state.plan?.mechanics?.slice()||[];
 return 'auto'
}
function renderMechanicPicker(){
 const level=Math.max(1,Number(state?.level)||1),presets=Orchard.mechanicPresets?.(level)||[],options=Orchard.mechanicOptions?.(level)||[];
 const hint=$('mechanicsHint'),presetRoot=$('mechanicPresets'),choiceRoot=$('mechanicChoices');
 if(!hint||!presetRoot||!choiceRoot)return;
 hint.textContent='第 '+level+' 关 · 当前选择：'+mechanicChoiceLabel(pendingMechanicChoice)+'。选择后会重新生成本关棋盘。';
 presetRoot.replaceChildren();
 for(const preset of presets){
  const button=document.createElement('button'),choice=preset.mechanics===null?'auto':preset.mechanics;
  button.type='button';button.className=mechanicChoiceKey(choice)===mechanicChoiceKey(pendingMechanicChoice)?'selected':'';
  button.setAttribute('aria-pressed',String(button.classList.contains('selected')));
  button.append(preset.label);
  const small=document.createElement('small');small.textContent=preset.description;button.append(small);
  button.onclick=()=>{pendingMechanicChoice=choice==='auto'?'auto':choice.slice();renderMechanicPicker()};
  presetRoot.append(button)
 }
 choiceRoot.replaceChildren();
 for(const option of options){
  const label=document.createElement('label');label.className='mechanicChoice'+(option.unlocked?'':' locked');
  const input=document.createElement('input');input.type='checkbox';input.value=option.id;input.disabled=!option.unlocked;
  input.checked=pendingMechanicChoice!=='auto'&&pendingMechanicChoice.includes(option.id);
  const text=document.createElement('span');text.append(option.label);
  const small=document.createElement('small');small.textContent=option.unlocked?option.description:'第 '+option.unlock+' 关解锁';text.append(small);
  label.append(input,text);choiceRoot.append(label);
  input.onchange=()=>{pendingMechanicChoice=[...choiceRoot.querySelectorAll('input:checked')].map(node=>node.value);renderMechanicPicker()}
 }
}
function openMechanicsPicker(){
 if(savedRun){show('练习关卡使用固定机关组合',900);return}
 mechanicReturn=['pause','win','map','welcome'].includes(mode)?mode:'pause';
 pendingMechanicChoice=currentMechanicChoice();
 panel('mechanics');renderMechanicPicker()
}
function applyMechanicChoice(){
 if(savedRun)return;
 const choice=pendingMechanicChoice,selection=choice==='auto'?undefined:choice.slice();
 const level=state.level,score=state.base,free=state.free,sequence=[state.rule,...(state.pool||[])];
 fresh(level,score,free,sequence,selection);
 if(mechanicReturn==='welcome'){welcomeDone();resume()}
 show('已选择机关组合 · '+mechanicChoiceLabel(choice),1200)
}
function chapter(n){return n<=12?'晴日果园':n<=24?'萤光秘径':n<=48?'冰晶迷径':n<=72?'星月森林':'极光深处'}
function openMap(){
 mapReturn=mode==='win'?'win':mode==='welcome'?'welcome':'pause';
 mapPage=Math.floor((frontier()-1)/12);
 panel('map')
}
function drawAtlas(){
 const root=$('atlasNodes'),s=anchor(),limit=frontier(s),t=routeKey(s),records=atlas[t]||{},maxPage=Math.floor((limit+11)/12);
 mapPage=Math.max(0,Math.min(mapPage,maxPage));
 const start=mapPage*12+1;
 $('atlas').setAttribute('data-region',start<=12?'day':start<=48?'night':'aurora');
 $('chapterTitle').textContent=(t==='main'?chapter(start):courses[t][0])+' · '+(mapPage+1)+' 区';
 $('chapterProgress').textContent=(start)+'–'+(start+11)+' 关';
 $('mapPrev').disabled=mapPage===0;$('mapNext').disabled=mapPage===maxPage;
 root.replaceChildren();
 for(let i=0;i<12;i++){
  const n=start+i,locked=n>limit,done=n<limit,current=n===limit;
  const button=document.createElement('button'),num=document.createElement('b'),label=document.createElement('small'),stars=document.createElement('span');
  button.className='mapNode '+(locked?'closed':current?'current':'passed');
  button.disabled=locked;button.setAttribute('aria-label','第 '+n+' 关 '+mapName(n,t)+(locked?' 未解锁':current?' 当前可玩':' 已过关'));
  num.textContent=locked?'🔒':n;label.textContent=locked?'第 '+n+' 关':mapName(n,t);
  stars.textContent=locked?'未解锁':current?'▶ 继续':records[n]?'★'.repeat(records[n].stars)+'☆'.repeat(3-records[n].stars):'已通关';
  button.append(num,label,stars);button.onclick=()=>mapSelect(n);root.append(button)
 }
}
function mapSelect(n){
 const limit=frontier();
 if(n<1||n>limit)return;
 if(n===limit){
  if(replayHome){state=replayHome;replayHome=null;makeGrid();paint()}
  if(!active().length){fresh(n,state.score,state.free);return}
  if(state.ms<=0&&!state.free){panel('over');return}
  welcomeDone();resume();return
 }
 if(!replayHome)replayHome=state;
 fresh(n,0,replayHome.free)
}
function endReplay(){
 if(!replayHome)return;
 state=replayHome;replayHome=null;makeGrid();paint();
 if(!active().length)panel('win');else if(state.ms<=0&&!state.free)panel('over');else resume()
}
function atlasViews(type,views){
 const visible=type==='map';
 $('atlas').hidden=!visible;
 $('mapButton').hidden=!['pause','win','welcome'].includes(type);
 $('mapButton').onclick=openMap;
 $('mechanicsButton').hidden=!!savedRun||!!replayHome||!active().length||!['pause','welcome','map'].includes(type);
 $('mechanicsButton').onclick=openMechanicsPicker;
 $('mask').classList.toggle('mapMode',visible);
 if(visible){
  $('summary').textContent=(routeKey()==='main'?'正式闯关':courses[routeKey()][0])+' · 已解锁至第 '+frontier()+' 关';
  $('mapPrev').onclick=()=>{mapPage--;drawAtlas()};$('mapNext').onclick=()=>{mapPage++;drawAtlas()};
  drawAtlas();mapFX();views.map=['关卡地图','已通关的关卡可以重新挑战，保留当前关卡进度。',['返回',()=>panel(mapReturn)]]
 }
 if(type==='win')recordWin();
 if(replayHome){
  if(type==='win')views.win=['第 '+state.level+' 关挑战成功！','本局 '+state.score+' 分 · 最高 '+state.best+' 连击',['返回关卡地图',openMap],['回到当前关卡',endReplay]];
  if(type==='pause'||type==='win'){
   $('trial').hidden=false;$('trial').textContent='回到当前关卡';$('trial').onclick=endReplay;
   $('collection').hidden=true;if(type==='pause')views.pause[1]='回玩关卡 · '+currentInstructions()+'\n结束回玩后，原关卡进度仍会保留。'
  }
 }
}
// Generate tiles by following an actual legal elimination sequence, then restore the board.
// Token IDs identify layers even when the real movement rule moves the top tiles.
let generationWitness=[];
function witnessBoard(){
 const real=state;
 const allPairs=[];
 for(let i=0;i<32;i++){
  const total=real.board.filter(v=>v===i).length+real.under.flat().filter(v=>v===i).length;
  for(let j=0;j<total/2;j++)allPairs.push(i)
 }
 mix(allPairs);
 let uid=0;
 const top=real.board.map(v=>v<0?-1:uid++),stacks=real.under.map(row=>row.map(()=>uid++));
 const ice=real.ice.slice(),ids=Array(uid),solution=[];
 state={...real,board:top.slice(),under:stacks.map(row=>row.slice()),ice:ice.slice()};
 try{
  while(active().length){
   const opts=mix(unlocked());
   let best=null,rating=-Infinity,samples=0;
   search:for(let a=0;a<opts.length;a++)for(let b=a+1;b<opts.length;b++){
    const i=opts[a],j=opts[b],p=path(i,j,true);if(!p)continue;
    const near=new Set([...nearby(i),...nearby(j)]);
    const frost=[...near].filter(k=>state.ice[k]).length;
    const weight=state.under[i].length+state.under[j].length;
    const dist=p.reduce((u,g,z)=>z?u+Math.abs(g[0]-p[z-1][0])+Math.abs(g[1]-p[z-1][1]):0,0);
    const score=frost*4+weight*2+(real.level>=10?Math.min(dist,9)*.24:-dist*.4)+Math.random()*2;
    if(score>rating){rating=score;best=[i,j]}
    if(++samples>=18)break search
   }
   if(!best)return false;
   const [i,j]=best,value=allPairs.pop();
   ids[state.board[i]]=ids[state.board[j]]=value;
   solution.push([i,j]);
   for(const k of best){state.board[k]=state.under[k].length?state.under[k].pop():-1;for(const m of nearby(k))if(state.ice[m])state.ice[m]--}
   movement()
  }
  if(allPairs.length||ids.some(v=>v===undefined))return false;
  real.board=top.map(v=>v<0?-1:ids[v]);real.under=stacks.map(row=>row.map(v=>ids[v]));generationWitness=solution;
  return true
 }finally{state=real}
}
function safeDeal(types){
 generationWitness=[];
 // Keep full-sized layouts and retry obstacle placement when geometric constraints block a plan.
 const initial=state.board.slice(),k=state.kind;
 for(let attempt=0;attempt<16;attempt++){
  if(attempt){state.board=initial.slice();initPuzzle(k,types)}
  if(witnessBoard())return
 }
 // A deterministic layout with lighter obstacles is still randomized by its pair order.
 for(let attempt=0;attempt<12;attempt++){
  state.board=initial.slice();initPuzzle(k,types);
  state.ice=state.ice.map((v,i)=>v&&i%2===0?1:0);
  if(witnessBoard())return
 }
 rearrange()
}
function setupV2Mechanics(){
 const n=state.board.length,plan=state.plan||{},m=plan.mechanics||[];
 state.chainCount=Number(state.chainCount)||0;
 if(!Array.isArray(state.locked)||state.locked.length!==n)state.locked=Array(n).fill(0);
 // Preserve actual progress in saved games, including already-opened locks.
 if(state.v2Ready){
  state.locked=state.locked.map((v,i)=>v&&state.board[i]>=0&&!state.fog[i]&&!state.under[i].length&&!state.ice[i]?1:0);
  state.portals=state.portals||[];state.obstacles=state.obstacles||[];
  cleanMarkers();return
 }
 const options=mix(active().filter(i=>!state.ice[i]&&!state.under[i].length&&!state.fog[i]));
 const used=new Set(),rows=new Set();
 // The generating solution must always open a neighbour before reaching a lock.
 if(m.includes('lock')){
  const order=Array(n).fill(Infinity);
  generationWitness.forEach((pair,t)=>pair.forEach(i=>order[i]=Math.min(order[i],t)));
  for(const i of options){
   if(used.size>=(plan.lockedCells||1))break;
   const r=Math.floor(i/W);
   if(rows.has(r)||!nearby(i).some(j=>order[j]<order[i]))continue;
   state.locked[i]=1;used.add(i);rows.add(r)
  }
 }
 state.portals=[];state.obstacles=[];
 if(m.includes('portal')){
  for(const i of options){
   if(state.portals.length>=(plan.portals||1))break;
   if(used.has(i))continue;
   const j=options.find(j=>!used.has(j)&&state.board[j]===state.board[i]&&Math.abs(Math.floor(i/W)-Math.floor(j/W))>1&&!path(i,j));
   if(j===undefined)continue;
   state.portals.push([i,j]);used.add(i);used.add(j)
  }
 }
 rows.clear();
 if(m.includes('obstacle'))for(const i of options){
  if(state.obstacles.length>=Math.min(plan.obstacles||1,3))break;
  const r=Math.floor(i/W);
  if(used.has(i)||rows.has(r))continue;
  state.obstacles.push(i);rows.add(r)
 }
 state.v2Ready=true;
}
function cleanMarkers(){
 if(!state.locked)state.locked=Array(N).fill(0);
 const ok=i=>state.board[i]>=0&&!state.locked[i]&&!state.ice[i]&&!state.fog[i]&&!state.under[i].length;
 state.portals=(state.portals||[]).filter(([a,b])=>a!==b&&ok(a)&&ok(b)&&state.board[a]===state.board[b]);
 const ends=new Set(state.portals.flat());
 state.obstacles=(state.obstacles||[]).filter(i=>ok(i)&&!ends.has(i));
}
function v2Decoration(c,i){
 const locked=state.locked?.[i],portal=1+(state.portals||[]).findIndex(pair=>pair.includes(i)),obstacle=state.obstacles?.includes(i);
 c.setAttribute('data-gate',portal?'ABCD'[portal-1]:'');
 c.classList.toggle('v2Locked',!!locked);c.classList.toggle('portal',!!portal);c.classList.toggle('obstacle',!!obstacle);
 if(locked)c.setAttribute('aria-label','锁定格 · '+(names[state.board[i]]||'空位'));
 else if(portal)c.setAttribute('aria-label','传送门 · '+(names[state.board[i]]||'空位'));
 else if(obstacle)c.setAttribute('aria-label','特殊障碍 · '+(names[state.board[i]]||'空位'));
}
function portalPath(i,j){
 if(i===j||!state.portals?.length||!playable(i)||!playable(j)||state.board[i]!==state.board[j])return null;
 const linked=state.portals.some(pair=>pair.includes(i)&&pair.includes(j));
 return linked?Object.assign([point(i),point(j)],{gate:true}):null;
}
function unlockMechanisms(i,j){
 const adjacent=new Set([...nearby(i),...nearby(j)]),unlocked=[];
 for(const k of adjacent)if(state.locked?.[k]){state.locked[k]=0;unlocked.push(k);bounce(k,true)}
 if(unlocked.length)show('锁定格已解开 ×'+unlocked.length,700);
 if(state.plan?.mechanics?.includes('chain')){
  state.chainCount=(state.chainCount||0)+1;
  if(state.chainCount>=3){state.chainCount=0;const frozen=active().find(k=>state.ice[k]);if(frozen){state.ice[frozen]=Math.max(0,state.ice[frozen]-1);show('连锁机关触发 · 破冰',800)}}
 }
}
function achievement(id){
 if(!state.achievements)state.achievements=[];
 if(!state.achievements.includes(id)){state.achievements.push(id);show('隐藏成就 · '+((Orchard.ACHIEVEMENTS||[]).find(a=>a.id===id)?.title||id),1200);return true}
 return false
}
function mapFX(){
 if(motionDisabled()||!$('atlas').animate)return;
 $('atlas').animate([{opacity:.72,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:210,easing:'ease-out'})
}

function extrasPanel(type){
 $('mask').classList.remove('settingsView');
 const normal=type==='pause'||type==='win';
 $('settingsPanel').hidden=true;
 $('extras').hidden=!normal;$('shareCard').hidden=!!savedRun;
 $('dress').onclick=()=>panel('studio');$('shareCard').onclick=()=>panel('poster');
 $('studio').hidden=type!=='studio';$('posterPane').hidden=type!=='poster';$('garden').hidden=true;
 if(type==='studio'){leaveCrop();renderStudio()}
 if(type==='poster')renderPoster()
}
function backGame(){panel(active().length?'pause':'win')}
$('codeToggle').onchange=()=>renderPoster();
async function renderPoster(){
 const seq=++postSeq,code=$('codeToggle').checked;
 $('downloadCard').hidden=true;$('poster').hidden=true;
 try{
 const url=getComputedStyle($('prize')).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)[1];
 const faces=getComputedStyle($('mascotSheet')).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)[1];
 const [bg,pals,qr]=await Promise.all([imgLoad(url),imgLoad(faces),imgLoad('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASgAAAEoAQAAAADDfFG0AAABrUlEQVR4nO2Z3arDMAyDpcPe/5W1Cznuz+nGLkbtgdOxdeGDCuM4ikvhg/H3CTTUUEMNdSv1AAD6XqBAyP+Vs33VF8ULAhw1yuHSYbat+qp4RYgIIb+FDFxb9fUUnWaE3lHffOJPU4QEESBb6WpDxXpU/hCi6JqfOdZVfVW8Mpkoh4vaz7ZVXxSvrVYJgIO1n22rvsp/2WtJoIsXMr1mf7ygBGkZLwqCyJge/3VBESRAygEjKC2Dr0JdXSkBomQ/7wzzEmXU/Nbqb6W4HH0kk7fGOEeCU79OI86Py3WtTZFejoqAdlVf5ldhV5+nRoq+1dSv/5Qd16pfyDSjNPXrgqIvAvJFJ5qTrE5XZypcPcGoWStoxbqaUatfyHT52V0d//WaotehT0SQ/SuyKd1c/Y1U9nPC3HthRj8H4PiJ4+C+jxrRypN2Lsiu6qv6E76XwHT3q+oX6epNSdJyqrEy/Zn6dRqH90NYDiwX5dSvt5SAsK3MI1IHXX2ox+Gfu4Rx7ub2zqOr+jLKzS/tXteGIyvW1Y7avwgSw9VvPbDZH0/j4L9ueeJQQw011HeoJ/5ov0x7wfbeAAAAAElFTkSuQmCC')]);
 if(mode!=='poster'||seq!==postSeq)return;
 const ca=document.createElement('canvas');ca.width=1080;ca.height=1920;
 const c=ca.getContext('2d');
 c.drawImage(bg,0,0,1080,1920);
 c.fillStyle='rgba(7,8,68,.30)';c.fillRect(0,0,1080,1920);
 function label(t,x,y,size,color='#fff',thick=800){
  c.save();c.textAlign='center';c.fillStyle=color;c.font=thick+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
  c.shadowColor='#291a70';c.shadowBlur=15;c.shadowOffsetY=5;c.fillText(t,x,y,910);c.restore()
 }
 function slab(x,y,w,h,r,fill,stroke){
  c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();
  c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=4;c.stroke()}
 }
 label('✦  碰 个 对 儿  ✦',540,220,58,'#fff3a6');
 label(unlockedAurora()?'极光花园已点亮':'我的果园奇遇',540,359,88);
 label(state.best+' 连击',540,585,164,'#ffe86c');
 label('本关最高连击',540,657,40,'#d7f8ff',600);
 slab(120,729,840,157,48,'#171249ac','#d0d7ff99');
 label('第 '+state.level+' 关',345,827,57);
 label(state.score+' 分',735,827,55,'#ffec87');
 label('果园访客    '+state.guests.length+' / 9',540,993,48,'#fef5cf');
 for(let i=0;i<9;i++){
  const x=310+i%3*228,y=1110+Math.floor(i/3)*173;
  const has=state.guests.includes(i);
  slab(x-83,y-83,166,166,65,has?'#ffefb1':'#241957b3',has?'#fff':'#bcb1ffa8');
  if(has)c.drawImage(pals,i%3*pals.width/3,Math.floor(i/3)*pals.height/3,pals.width/3,pals.height/3,x-78,y-78,156,156);
  else label('?',x,y+29,83,'#c9bfff');
 }
 if(code){
  c.imageSmoothingEnabled=false;c.drawImage(qr,669,1580,222,222);
  label('到你啦！',400,1670,58,'#fff091');label('扫码来挑战',400,1747,43);
 }else{
  label('4 秒接力，你能连几次？',540,1680,57,'#ffef88');
  label('✦   来挑战我的记录   ✦',540,1765,39)
 }
 const src=ca.toDataURL('image/png');
 $('poster').src=src;$('poster').hidden=false;
 $('downloadCard').href=src;$('downloadCard').hidden=false
 }catch{$('desc').textContent='海报生成失败，请重新打开试试。'}
}

function fit(){
 const main=document.querySelector('main'),css=getComputedStyle(main);
 const h=main.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom),w=main.clientWidth-(parseFloat(css.paddingLeft)||0)-(parseFloat(css.paddingRight)||0);
 const wide=matchMedia('(orientation:landscape) and (max-height:600px)').matches;
 const size=wide?Math.min(w*.94/2.04,h*.71):Math.min(w*.96,h/1.935,550);
 Object.assign($('game').style,{width:size*(wide?2:1)+'px',height:(wide?size*1.42:Math.min(h,size*2.14))+'px',fontSize:size*.051+'px'});
}
fit();window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);
function tone(hz,d=.085,delay=0,volume=.095,wave="sine"){
 if(!sound)return;
 try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();
 const t=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();
 o.type=wave;o.frequency.value=hz;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(volume,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+d);
 o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+d+.01)}catch{}
}
function show(msg,duration=1100){clearTimeout(notice);$('toast').textContent=msg;$('toast').classList.add('show');notice=setTimeout(()=>$('toast').classList.remove('show'),duration)}
function store(){if(replayHome)return;if(savedRun){if(state.track)saveLesson();return}try{localStorage.setItem(key,JSON.stringify({version:2,state,sound,settings:orchardSettings}))}catch{}}
function mix(a){for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const point=i=>[i%W,Math.floor(i/W)];
function empty(x,y){return x<0||x>=W||y<0||y>=H||state.board[x+y*W]===-1}
function path(i,j,any=false){
 if(i===j||!playable(i)||!playable(j)||(!any&&state.board[i]!==state.board[j]))return null;
 const a=point(i),b=point(j),[x,y]=a,[u,v]=b;
 function clear([r,s],[m,n]){
   const dx=Math.sign(m-r),dy=Math.sign(n-s);
   while(r!==m||s!==n){r+=dx;s+=dy;if(!(r===u&&s===v)&&!empty(r,s))return false}
   return true;
 }
 function valid(list){
  for(let k=1;k<list.length;k++)if(!clear(list[k-1],list[k]))return null;
  return list;
 }
 if(x===u||y===v){if(valid([a,b]))return [a,b]}
 else{let corner=valid([a,[u,y],b])||valid([a,[x,v],b]);if(corner)return corner}
 let best=null,len=Infinity;
 function tryRoute(p,q,d){if(d<len&&valid([a,p,q,b])){best=[a,p,q,b];len=d}}
 if(y!==v)for(let k=-1;k<=W;k++)if(k!==x&&k!==u)tryRoute([k,y],[k,v],Math.abs(k-x)+Math.abs(k-u)+Math.abs(y-v));
 if(x!==u)for(let k=-1;k<=H;k++)if(k!==y&&k!==v)tryRoute([x,k],[u,k],Math.abs(k-y)+Math.abs(k-v)+Math.abs(x-u));
 return best;
}
function active(){return state.board.map((v,i)=>v<0?-1:i).filter(i=>i>=0)}
function findPair(first=-1,random=false){
 const indices=unlocked();if(random)mix(indices);
 for(const i of first<0?indices:[first])for(const j of indices){
  if(first<0&&!random&&j<=i)continue;
  const p=path(i,j)||portalPath(i,j);if(p)return [i,j,p]
 }
 return null;
}
function variety(l){
 const early=['','i','s','m','is','ms','im','ii','ims','iis'];
 if(l<=early.length)return early[l-1];
 const middle=['ss','is','im','ms','ims','iim','ss','mss','iis','ims','ii','ims'];
 const advanced=['iim','mss','iis','iim','ims','iiss','imss','iims','mss','iiss','iimss','iims'];
 return (l<25?middle:advanced)[(l-11)%12]
}
function mechanicKind(mechanics,level){
 const list=Array.isArray(mechanics)?mechanics:[];
 let kind='';
 if(list.includes('ice'))kind+=level>=16?'ii':'i';
 if(list.includes('hidden'))kind+='m';
 if(list.includes('cover'))kind+=level>=24?'ss':'s';
 return kind
}
function gameName(kind){
 return ({'':'经典果园',i:'冰晶果园',s:'双层宝藏',m:'记忆翻牌',b:'丰收果篮',is:'冰下宝藏',ms:'秘密夹层',ii:'冰川挑战',iis:'极地宝藏',im:'冰封谜题',ss:'三层宝藏',ims:'奇幻迷宫',iim:'冰雪迷踪',mss:'三重谜盒',iiss:'冰层迷城',imss:'幻影叠层',iims:'冰封幻境',iimss:'极光密境'})[kind]
}
function currentInstructions(){
 let notes=instructions(state.kind);
 if(state.locked?.some(Boolean))notes+='消除锁旁的牌就能开锁。';
 if(state.portals?.length)notes+='相同字母的传送门可以直接配对。';
 if(movementRule())notes+='消除后'+directions[movementRule()]+'。';
 return notes
}
function instructions(k){
 if(k==='b')return '旧版果篮模式已迁移为经典连连看。所有正式关卡都使用相同果蔬两两连线，最多两个拐弯。';
 const notes=[];
 if(k.includes('i'))notes.push('消除冰块上下左右的果子来破冰。'+(k.includes('ii')?'深蓝冰要敲两次。':''));
 if(k.includes('m'))notes.push('点问号翻牌，换选后会盖回。');
 if(k.includes('s'))notes.push('消掉叠牌才会露出下层。');
 return notes.join('')||'点两个相同的果蔬，连线最多拐两次，可绕外圈。'
}
function boardRule(l,prev){
 const k=variety(l);
 return k&&!(k==='s'&&l>8||k==='ss')?0:nextRule(l,prev);
}
function remaining(){
 return (active().length+state.under.reduce((a,row)=>a+row.length,0)+state.tray.length)/(state.kind==='b'?3:2)
}
function initPuzzle(k,types){
 const L=state.level,b=state.board,n=b.length,ids=mix(b.map((_,i)=>i));
 const plan=state.track?training(state.track,L):null,step=Math.min(1,Math.max(0,(L-15)/35));
 const ice=Array(n).fill(0),under=b.map(()=>[]),fog=Array(n).fill(false);
 Object.assign(state,{kind:k,ice,under,fog,tray:[]});
 if(k==='b'){
  const silhouette=([['01100110','11111111','11111111','11111111','11111111','11111111','01111110','00111100','00011000'],
   ['11000011','11100111','11111111','01111110','00111100','01111110','11111111','11100111','01100110'],
   ['00011000','00011000','00111100','11111111','11111111','01111110','01111110','11100111','11000011']])[plan?(L-1)%3:Math.floor((L-5)/6)%3];
  let places=ids.filter(i=>silhouette[Math.floor(Math.floor(i/state.width)*9/state.height)][Math.floor((i%state.width+.5)*8/state.width)]==='1');
  if(plan&&places.length>plan.groups*3)places=places.slice(0,plan.groups*3);
  const size=places.length,all=size+Math.floor(size*(L<10?.5:L<20?.83:1.15+step*.24)),total=plan?plan.groups*3:all-all%3;
  const pack=[];
  for(let i=0;i<total/3;i++){let f=types[i%types.length];pack.push(f,f,f)}
  mix(pack);
  b.fill(-1);for(const i of places)b[i]=pack.pop();
  for(let t=0;pack.length;t++)under[places[t%Math.max(Math.ceil(size*.6),Math.ceil((total-size)/2))]].push(pack.pop());
  return
 }
 if(k.includes('s')){
  const deep=k.includes('ss'),count=plan?plan.lower:2*Math.floor(n*(L<5?.10:L<13?.13:.16+step*.035));
  const hidden=[];
  for(let i=0;i<count/2;i++){const f=types[Math.floor(Math.random()*types.length)];hidden.push(f,f)}
  mix(hidden);
  for(let i=0;i<count;i++)under[ids[i%(deep?Math.ceil(count*.64):count)]].push(hidden[i])
 }
 mix(ids);
 if(k.includes('i')){
  const amount=plan?plan.frost:Math.floor(n*(L<5?.1:L<10?.135:.18+step*.07));
  const eligible=ids.filter(i=>!under[i].length);
  for(let j=0;j<amount;j++)ice[eligible[j]]=k.includes('ii')&&j<Math.ceil(amount*(plan?Math.min(.85,.23+.055*(L-4)):.5+.27*step))?2:1;
 }
 if(k.includes('m')){
  const eligible=mix(ids.filter(i=>!ice[i]&&!under[i].length));
  const fogCount=plan?plan.hidden:Math.floor(n*(L<6?.18:L<13?.23:.26+step*.13));
  for(let j=0;j<Math.min(fogCount,eligible.length,Math.floor(.80*n)-ice.filter(Boolean).length-under.filter(row=>row.length).length);j++)fog[eligible[j]]=true;
 }
}
function playable(i){return i>=0&&i<N&&state.board[i]>=0&&!state.ice[i]&&!state.locked?.[i]}
function unlocked(){return active().filter(playable)}
function rearrange(){
 const b=state.board;
 if(state.kind==='b'){
  const ids=active(),vals=mix(ids.map(i=>b[i]));
  ids.forEach((i,j)=>b[i]=vals[j]);prepareBasket();return
 }
 if(active().length===1){const top=active()[0],hole=b.indexOf(-1);b[hole]=state.under[top].pop();state.fog[hole]=false;state.ice[hole]=0;state.locked[hole]=0}
 let ids=unlocked();
 for(let r=0;r<6;r++){
  const vals=mix(ids.map(i=>b[i]));ids.forEach((i,j)=>b[i]=vals[j]);
  if(findPair())return
 }
 // Find a legal route between two exposed positions, then place a pair there.
 for(;;){
  let route;
  outer:for(const i of ids)for(const j of ids)if(j>i&&path(i,j,true)){route=[i,j];break outer}
  if(route){
   const [i,j]=route;
   let a=ids.find(x=>ids.some(y=>y!==x&&b[y]===b[x]));
   if(a!==undefined){
    [b[a],b[i]]=[b[i],b[a]];
    const z=ids.find(x=>x!==i&&b[x]===b[i]);
    [b[j],b[z]]=[b[z],b[j]];return
   }
   // Rare endgame with all the mates still under the surface.
   const pile=state.under.find(row=>row.includes(b[i]));
   if(pile){let at=pile.indexOf(b[i]);[b[j],pile[at]]=[pile[at],b[j]];return}
  }
  const lock=active().find(i=>state.locked?.[i]);
  if(lock!==undefined){state.locked[lock]=0;if(playable(lock))ids.push(lock);continue}
  const frozen=active().filter(i=>state.ice[i]);
  if(!frozen.length)throw Error('缺少成对果蔬');
  const f=frozen.find(i=>ids.some(j=>b[j]===b[i]))??frozen[0];
  state.ice[f]=0;ids.push(f);
 }
}
function nearby(i){return [i-W,i+W,i%W?i-1:-1,(i+1)%W?i+1:-1].filter(x=>x>=0&&x<N)}
function popFruit(i){
 state.fog[i]=false;
 const stack=state.under[i];state.board[i]=stack.length?stack.pop():-1;
 if(state.board[i]>=0)bounce(i,true)
}
function bounce(i,flip){
 if(motionDisabled()||!cells[i]?.animate)return;
 cells[i].animate(flip?[{transform:'scale(.46) rotateY(-90deg)'},{transform:'scale(1.08)'},{transform:'scale(1)'}]:[{filter:'brightness(2)',transform:'scale(.8)'},{filter:'brightness(1)',transform:'scale(1)'}],{duration:285})
}
function uncover(i,j){
 popFruit(i);popFruit(j);
 let thaw=0;
 for(const pos of [i,j])for(const a of nearby(pos))if(state.ice[a]){
  if(--state.ice[a]===0){stars(a);thaw++}
  bounce(a,false)
 }
 if(thaw){tone(1480,.2,.045);tone(1760,.18,.09)}
 unlockMechanisms(i,j);
 return thaw;
}
function statusInfo(){
 const k=state.kind,logo=$('logo');
 logo.parentElement.classList.toggle('challenge',!!k);
 if(!k){logo.innerHTML='<span class="wordmark" aria-hidden="true"><i>碰</i><i>个</i><i>对</i><i>儿</i></span>';return}
 const frozen=state.ice.filter(Boolean).length,depth=state.under.reduce((a,v)=>a+v.length,0),fog=state.fog.filter(Boolean).length;
 let details=[];if(movementRule())details.push(directions[movementRule()]);
 if(frozen)details.push('冰块 '+frozen);
 if(fog)details.push('问号 '+fog);
 if(depth)details.push('下层 '+depth);
 if(state.locked?.filter(Boolean).length)details.push('锁定 '+state.locked.filter(Boolean).length);
 if(state.portals?.length)details.push('门 '+state.portals.length);
 if(state.obstacles?.length)details.push('障碍 '+state.obstacles.length);
 if(state.plan?.mechanics?.includes('chain')&&frozen)details.push('连锁');
 const guide=k==='b'?'凑三个消除 · 点篮中果子放回':!state.started?
  ({i:'消掉冰块旁的果子来破冰',s:'消掉上层，露出新果子',m:'点问号翻牌，记住它的位置',ii:'深蓝冰块需要破冰两次',is:'相邻破冰 · 消除揭开下层',ms:'问号翻牌 · 消除揭开下层',iis:'深蓝冰要敲两次 · 还有下层',im:'相邻破冰 · 问号翻牌',ss:'有的果子下面还藏了两层',ims:'破冰 · 翻牌 · 揭开下层',iim:'双重破冰 · 问号翻牌',mss:'问号翻牌 · 揭开三层宝藏',iiss:'厚冰 · 三层宝藏',imss:'破冰 · 翻牌 · 三层宝藏',iims:'厚冰 · 翻牌 · 揭开下层',iimss:'厚冰 · 翻牌 · 多层宝藏'})[k]:
  details.slice(0,4).join(' · ')||'机关已清除！还剩 '+remaining()+' 对';
 const title=k==='b'?'果篮 · '+remaining()+' 组':(isNight()?'✦ ':'')+gameName(k);
 logo.innerHTML='<b>'+title+'</b><small>'+guide+'</small>';
}
function decoration(c,i){
 const {board,ice,under,fog}=state;
 const frozen=ice[i],layers=under[i].length;
 c.classList.toggle('iced',!!frozen);
 c.classList.toggle('thick',frozen===2);
 c.classList.toggle('mystery',fog[i]);
 c.classList.toggle('stacked',!!layers);
 c.classList.toggle('triple',layers>=2);
 c.setAttribute('data-depth',layers+1);
 c.setAttribute('aria-label',fog[i]?'问号牌':(frozen?'冰块'+frozen+'层':'')+(names[board[i]]||'空位')+(layers?'，下方还有'+layers+'层':''));
}
function drawTray(){
 const tray=$('tray');tray.hidden=state.kind!=='b';tray.replaceChildren();
 if(tray.hidden)return;
 for(let i=0;i<6;i++){
  const obj=state.tray[i],slot=document.createElement('button');
  slot.className='slot';slot.disabled=!obj;
  if(obj){
   slot.classList.add('sticker');fruitArt(slot,obj.f);slot.setAttribute('aria-label','放回'+names[obj.f]);
   slot.onclick=()=>putBack(i)
  }else slot.setAttribute('aria-label','空篮位');
  tray.append(slot)
 }
 tray.classList.toggle('almost',state.tray.length>=5)
}
function putBack(idx){
 if(!start())return;
 const [obj]=state.tray.splice(idx,1),i=obj.i;
 if(state.board[i]>=0)state.under[i].push(state.board[i]);
 state.board[i]=obj.f;prepareBasket();paint();bounce(i,true);tone(415);store();
}
function flyToTray(i,fruit,idx){
 if(motionDisabled()||!cells[i].animate)return;
 const r=cells[i].getBoundingClientRect(),to=$('tray').children[idx].getBoundingClientRect();
 const fly=document.createElement('span');fly.className='sticker flying';fruitArt(fly,fruit);
 fly.style.cssText+=';top:'+r.y+'px;left:'+r.x+'px;width:'+r.width+'px;height:'+r.width+'px;';
 $('stage').append(fly);
 fly.animate([{transform:'scale(1.1)'},{transform:'translate('+(to.x-r.x)+'px,'+(to.y-r.y)+'px) scale(.88)',opacity:.5}],{duration:210,easing:'ease-in',fill:'forwards'});setTimeout(()=>fly.remove(),240);
}
function basketTap(i){
 const fruit=state.board[i],t=state.tray;
 if(t.length>=6){show('篮子满了，点篮里的果子放回');return}
 popFruit(i);t.push({f:fruit,i});t.sort((a,b)=>a.f-b.f);
 flyToTray(i,fruit,t.map(o=>o.f).lastIndexOf(fruit));
 if(t.filter(a=>a.f===fruit).length===3){
  state.tray=t.filter(a=>a.f!==fruit);stars(i);scoreFruit(fruit,false,{cells:[i]});return
 }
 tone(410+t.length*56);paint();store();
 if(t.length===6)show('篮子满了，点篮里的果子放回',1500)
}
function basketHint(){
 resetMark();
 const ids=active(),t=state.tray;
 const have=f=>t.filter(o=>o.f===f).length;
 const targets=[...new Set(ids.map(i=>state.board[i]))].sort((a,b)=>have(b)-have(a));
 const f=targets.find(f=>have(f)+ids.filter(i=>state.board[i]===f).length>=3);
 if(t.length===6||f!==undefined&&t.length-have(f)>3){show('先把篮里落单的果子放回去');return}
 marked=ids.filter(i=>state.board[i]===(f??targets[0])).slice(0,3-have(f??targets[0]));
 marked.forEach(i=>cells[i].classList.add('hint'));tone(880);
 if(f===undefined)show('先拿上层，找找下面的果子')
}
function basketBomb(){
 const f=state.tray[0]?.f??state.board[marked[0]??active()[0]];
 let need=3;
 state.tray=state.tray.filter(obj=>{if(obj.f===f&&need){need--;return false}return true});
 for(const i of active())while(need&&state.board[i]===f){popFruit(i);stars(i);need--}
 for(const row of state.under)while(need&&row.includes(f)){row.splice(row.indexOf(f),1);need--}
 scoreFruit(f,true)
}
function validateSave(s){
 const n=s.board.length;
 if(!s.under){s.under=s.board.map(()=>[]);s.kind='';s.tray=[];s.ice=Array(n).fill(0);s.fog=Array(n).fill(false);s.pool=[boardRule(s.level+1,s.rule)]}
 if(![s.under,s.ice,s.fog].every(a=>a.length===n)||s.under.some((row,i)=>row.length&&s.board[i]<0))return false;
 const values=[...s.board,...s.under.flat(),...s.tray.map(o=>o.f)];
 return names.every((_,i)=>values.filter(v=>v===i).length%(s.kind==='b'?3:2)===0)
}
// When no set is exposed, lift a matching set to the surface without changing the stacks' heights.
function prepareBasket(){
 if(state.tray.length)return;
 const b=state.board,ids=active();
 if(ids.length<3)return;
 const count=Array(32).fill(0);
 for(const i of ids)if(++count[b[i]]>=3)return;
 const f=count.indexOf(Math.max(...count));
 for(const row of state.under)while(count[f]<3&&row.includes(f)){
  const i=ids.find(j=>b[j]!==f),at=row.indexOf(f);
  row[at]=b[i];b[i]=f;count[f]++
 }
}

function movementRule(){
 // Keep ice, hidden cards and fixed mechanisms anchored to their original tiles.
 if(!orchardSettings.shift || state.kind.replace(/s/g,'') || state.plan?.mechanics?.some(m=>['lock','portal','obstacle'].includes(m)))return 0;
 return state.rule;
}
function movement(){
 let d=movementRule();
 if(!d)return;
 if(d===9)d=1+(Math.max(0,Math.floor((N-active().length)/2)-1)%4);

 if(!d)return;
 const vertical=[1,3,5,7].includes(d),outer=vertical?W:H,inner=vertical?H:W;
 const b=state.board,slides=[];
 function pack(ids,end){
  const stacks=ids.map(i=>state.under[i]);const vals=ids.map(i=>b[i]).filter(v=>v>=0),pad=Array(ids.length-vals.length).fill(-1),v=end?pad.concat(vals):vals.concat(pad);
  const from=ids.filter(i=>b[i]>=0);
  ids.forEach((i,k)=>{b[i]=v[k];state.under[i]=[];if(b[i]>=0){const old=from[k-(end?pad.length:0)];state.under[i]=stacks[ids.indexOf(old)];if(old!==i)slides.push([old,i])}});
 }
 for(let i=0;i<outer;i++){
  const ids=Array.from({length:inner},(_,k)=>vertical?i+k*W:i*W+k);
  if(d<5)pack(ids,d===1||d===4);
  else{let m=Math.floor(inner/2);pack(ids.slice(0,m),d>=7);pack(ids.slice(m),d<7)}
 }
 return slides
}
function makeGrid(){
 beginVisitors();clearBeat();
 W=state.width;H=state.height;N=W*H;grid.classList.toggle('basket',state.kind==='b');
 grid.style.gridTemplateColumns='repeat('+W+',minmax(0,1fr))';
 grid.style.gridTemplateRows='repeat('+H+',minmax(0,1fr))';
 grid.style.setProperty('--co',W);grid.style.setProperty('--ro',H);
 trace.setAttribute('viewBox','0 0 '+W*100+' '+H*100);
 trace.setAttribute('preserveAspectRatio','none');
 grid.replaceChildren(trace);cells.length=0;
 for(let i=0;i<N;i++){
 const tile=document.createElement('button');tile.className='tile';tile.onclick=()=>tap(i);cells.push(tile);grid.append(tile);
 }
 theme();
}
grid.onclick=e=>{
 if(e.target!==grid)return;
 const r=grid.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*W/r.width),y=Math.floor((e.clientY-r.top)*H/r.height);
 if(x>=0&&x<W&&y>=0&&y<H)tap(x+y*W);
};
function resetMark(){
 chosen=-1;marked=[];cells.forEach(c=>c.classList.remove('chosen','hint','no'));
}
function paint(){
 resetMark();
 cells.forEach((c,i)=>{
  let v=state.board[i];c.disabled=v<0;c.setAttribute('aria-label',names[v]||'空位');
  fruitArt(c,v);decoration(c,i);v2Decoration(c,i);
 const crowned=state.party.crowns.includes(i),peek=state.party.peek>0&&state.fog[i];
 c.classList.toggle('crowned',crowned);c.classList.toggle('insight',peek);
 if(crowned||peek)c.setAttribute('aria-label',(crowned?'皇冠':'')+names[v]);c.classList.toggle('gold',isNight()&&v===21&&!state.fog[i]&&!state.ice[i]);
 });
 drawTray();statusInfo();$('level').textContent=replayHome?'回玩 '+state.level:savedRun?'练习 '+state.level:'第 '+state.level+' 关';$('score').textContent=state.score;
 $('score').style.fontSize=state.score>=1000000?'.68em':state.score>=100000?'.8em':'1em';
 $('level').style.fontSize=state.level>=100?'.83em':'1em';
 updateClock();
}
function updateClock(){
 const s=Math.max(0,Math.ceil(state.ms/1000)),two=n=>('0'+n).slice(-2);
 $('time').textContent=state.free?'不限时':String(Math.floor(s/60)).padStart(2,'0')+':'+two(s%60);
 $('fill').style.transform='scaleX('+(state.free?1:Math.min(1,state.ms/state.duration))+')';
 $('hud').classList.toggle('low',!state.free&&s<=20);
}
function tick(){
 if(mode!=='play')return;
 const t=performance.now(),elapsed=t-stamp;stamp=t;beatTick(t);
 if(!state.free){
  state.ms=Math.max(0,state.ms-elapsed);updateClock();
  if(state.ms<=0){panel('over');return}
  if(t-late>=2500){late=t;store()}
 }
}
setInterval(tick,130);
function start(){
 if(mode==='ready'){mode='play';stamp=performance.now();state.started=true;store()}
 tick();return mode==='play';
}
function spec(level){
 const [w,h]=level<3?[7,10]:level<5?[8,10]:level<7?[8,11]:level<10?[8,12]:level<14?[9,12]:level<18?[9,14]:[10,14];
 const count=w*h,kinds=Math.min(32,12+Math.min(4,(level-1)*2)+Math.floor(Math.max(0,level-3)*.8));
 const sec=Math.round((count/2)*Math.max(3.15,5.15-.068*(level-1)));
 return {w,h,count,kinds,sec}
}
function nextRule(level,prev){
 if(level===1)return 0;
 if(level===2)return 1;
 if(level===3)return 2;
 if(level===4)return 4;
 if(level===5)return 0;
 if(level===6)return 5;
 if(level===9)return 7;
 if(level===13)return 9;
 const max=level<9?6:level<13?8:9;
 return mix(Array.from({length:max+1},(_,i)=>i).filter(n=>n!==prev&&n!==({8:7,12:9})[level]))[0]
}
function fresh(level,score,free,sequence,mechanicSelection){
 const plan=savedRun?training(track,level):null,customMechanics=!plan&&mechanicSelection!==undefined;
 const mechanicSeed=customMechanics?`orchard-${level}:${mechanicSelection.length?mechanicSelection.join('-'):'classic'}`:`orchard-${level}`;
 const v2Plan=plan||Orchard.levelPlan?.(level,mechanicSeed,customMechanics?{mechanics:mechanicSelection}:undefined)||{};
 const kind=plan?.kind??(customMechanics?mechanicKind(v2Plan.mechanics,level):variety(level)),rule=plan?0:sequence?.[0]??boardRule(level,state?.rule),next=plan?0:sequence?.[1]??boardRule(level+1,rule);
 const {w,h:height,sec=180}=plan||spec(level),basket=kind==='b',h=height-(basket?2:0),count=w*h,kinds=plan?.kinds??(basket?Math.min(21,7+Math.floor(level/4)):spec(level).kinds),board=[];
 const invite=!plan&&state?.level===level?state.invite:undefined;
 const misses=state?.misses?.slice()||Array(9).fill(0),aurora=state?.aurora??true,guests=state?.guests?.slice()||[],known=state?.found?.slice()||[],bag=mix(Array.from({length:32},(_,i)=>i));
 // Keep the night bonus and a selection of both classic and new fruit on the board.
 const priority=level%5===0?[21]:[];
 if(level===1)priority.push(0,1,2,6,16,17,18,20);
 if(level>1)priority.push(...bag.filter(i=>!known.includes(i)).slice(0,3));
 const types=mix([...new Set([...priority,...bag])].slice(0,kinds));
 for(let i=0;i<count/2;i++)board.push(types[i%kinds],types[i%kinds]);
 const duration=sec*1000;
 state={version:2,level,track:plan?track:'',invite:plan||replayHome?-1:invite,width:w,height:h,rule,pool:[next],base:score,score,board,duration,ms:duration,free,started:false,best:0,assisted:false,aurora,misses,guests,found:known,achievements:state?.achievements?.slice()||[],rareAttempts:state?.rareAttempts||0,seed:v2Plan.seed||`orchard-${level}`,plan:v2Plan,mechanicChoice:customMechanics?'custom':'auto',mechanicSelection:customMechanics?v2Plan.mechanics.slice():null,blocked:Array(w*h).fill(false),locked:Array(w*h).fill(0),portals:[]};
 initPuzzle(kind,types);
 state.ms=state.duration=Math.round((basket?Math.max(185,remaining()*6):sec*remaining()*2/count+(kind?30:0)))*1000;
  mode='ready';$('mask').hidden=true;combo=lastPair=0;trace.replaceChildren();$('toast').classList.remove('show');
  $('feedback').replaceChildren();makeGrid();safeDeal(types);setupV2Mechanics();paint();store();
 if(plan)show('练习第 '+level+' 关 · '+plan.grade+' · '+(basket?plan.groups+' 组':plan.kinds+' 种果蔬'),1000);else if(level>1&&isNight())show(free?'星光夜 · 金杨桃奖励 100 分':'星光夜 · 金杨桃奖励 10 秒',1300);else if(level>1&&movementRule())show('第 '+level+' 关 · '+directions[movementRule()]+' · '+count+' 格',1200);
  if(v2Plan.hidden===true)show('隐藏关卡 · 萤火之夜',1500);
}

function draw(p){
 trace.replaceChildren();clearTimeout(burst);
 const points=p.map(([x,y])=>[Math.max(-14,Math.min(W*100+14,x*100+50)),Math.max(-14,Math.min(H*100+14,y*100+50))].join(',')).join(' ');
 for(const [col,width] of [['#008f75',16],['#fcff62',11],['white',5]]){
  let line=document.createElementNS('http://www.w3.org/2000/svg','polyline');
  line.setAttribute('points',points);line.setAttribute('stroke',col);line.setAttribute('stroke-width',width);trace.append(line)
 }
 burst=setTimeout(()=>trace.replaceChildren(),255)
}
function stars(i){
 let [x,y]=point(i);
 for(let k=0;k<7;k++){let s=document.createElement('i');s.className='spark';let a=k*2*Math.PI/7;
 s.style.left=(x+.5)*100/W+'%';s.style.top=(y+.5)*100/H+'%';s.style.setProperty('--dx',(Math.cos(a)*1.7-.5)+'em');s.style.setProperty('--dy',(Math.sin(a)*1.7-.5)+'em');if(k%2)s.style.background='#fff';grid.append(s);setTimeout(()=>s.remove(),460)}
}
function removePair(i,j,p,bomb=false){
 if(p&&!p.gate)draw(p);else trace.replaceChildren();if(p?.gate)show('传送门配对成功',650);stars(i);stars(j);
 const fruit=state.board[i],act={cells:[i,j],hidden:state.fog[i]||state.fog[j],layers:Number(!!state.under[i].length)+Number(!!state.under[j].length),edge:p?.some(([x,y])=>x<0||x>=W||y<0||y>=H)};
 act.thaw=uncover(i,j);scoreFruit(fruit,bomb,act)
}
function scoreFruit(fruit,bomb,act={}){
 const now=performance.now();
 combo=bomb?0:lastPair&&now-lastPair<=WINDOW_MS?combo+1:1;lastPair=bomb?0:now;
 if(bomb)state.assisted=true;
 state.best=Math.max(state.best,combo);
 if(!bomb)achievement('first-pair');
 if(combo>=8)achievement('combo-8');
 if(isNight()&&!bomb)achievement('night-fruit');
 if(state.level>=50)achievement('level-50');
 const special=!bomb&&isNight()&&fruit===21,streak=combo>0&&combo%5===0;
 const plus=(special?10:0)+(streak?5:0);
 const prize=checkPals(fruit,bomb,act),rank=Math.min(combo,8);
 const points=prize.points+(bomb?10:10*Math.min(combo,5))+(special?100:0)+(streak?50:0);
 state.score+=points;
 if(plus&&!state.free)state.ms+=plus*1000;
 if(!state.found.includes(fruit)){
  state.found.push(fruit);
   if(state.found.length===32){celebrate(40);show('果蔬图鉴集齐啦！',1500);achievement('collector-32')}
 }
 jingle(rank);
 if(state.kind==="b")prepareBasket();
 const slides=movement(),end=!active().length;cleanMarkers();
 const dead=!end&&state.kind!=='b'&&!findPair();
 
 if(!bomb)placeCrown(prize);
 paint();store();if(!dead)slideTiles(slides);
 shootingStars(act,rank);if(!end)comboDisplay(rank,points,plus,prize,fruit,act);else clearBeat();
 if(dead){clearBeat();panel('stuck');return}
 if(end){[523,659,784,1047].forEach((v,i)=>tone(v,.22,.15*i));panel('win');celebrate(64)}
 else if(combo>1){
  const label=$('score');if(label.animate&&!motionDisabled())label.animate([{transform:'scale(1.24)',color:'#ff6300'},{transform:'scale(1)'}],{duration:250})
 }
}

function tap(i){
 if(i<0||i>=N||state.board[i]<0||!['ready','play'].includes(mode))return;
 if(state.locked?.[i]){show('先消除锁定格旁边的果蔬');bounce(i,false);return}
 if(state.ice[i]){show(state.ice[i]===2?'相邻消除两次，破开厚冰':'消除冰块上、下、左、右的果子');bounce(i,false);return}
 if(!start())return;
 if(state.kind==='b'){$('toast').classList.remove('show');basketTap(i);return}
 if(state.fog[i])bounce(i,true);
 $('toast').classList.remove('show');
 if(chosen===i){resetMark();tone(370);return}
 if(chosen>=0){
   const p=path(chosen,i)||portalPath(chosen,i);
  if(p){removePair(chosen,i,p);return}
  const same=state.board[chosen]===state.board[i];resetMark();
  if(same){cells[i].classList.add('no');tone(180,.16);show('这条路不通',620)}
 }
 if(!marked.includes(i))resetMark();
 chosen=i;cells[i].classList.remove('hint');cells[i].classList.add('chosen');tone(495);
}
$('hint').onclick=()=>{
 if(!start())return;if(state.kind==='b'){basketHint();return}let pair=chosen>=0?findPair(chosen):null;
 if(!pair)pair=findPair(-1,true);
 resetMark();if(!pair){panel('stuck');return}state.assisted=true;store();marked=pair.slice(0,2);marked.forEach(i=>cells[i].classList.add('hint'));tone(784);tone(1047,.15,.09);
};
function reshuffle(free){
 if(!free)state.assisted=true;
 state.party.crowns=[];trace.replaceChildren();rearrange();cleanMarkers();paint();store();tone(395);tone(590,.15,.06);
 if(!motionDisabled()&&grid.animate)grid.animate([{opacity:.55,transform:'scale(.98)'},{opacity:1,transform:'scale(1)'}],{duration:230})
}
$('shuffle').onclick=()=>{if(start())reshuffle(!findPair())};
$('bomb').onclick=()=>{
 if(!start())return;
 if(state.kind==='b'){basketBomb();return}
 if(!findPair()){panel('stuck');return}
 const ids=unlocked(),prefer=chosen>=0?chosen:marked[0]??mix(ids)[0];
 const match=ids.find(k=>k!==prefer&&state.board[k]===state.board[prefer]);
 if(match===undefined){
  const pair=findPair();if(!pair){panel('stuck');return}const [a,b]=pair;show('同伴还没露面，先炸掉另一对');removePair(a,b,null,true)
 }else removePair(prefer,match,null,true);
};
$('add').onclick=()=>{
 if(state.free){show('已开启不限时模式');return}
 if(!start())return;
 state.assisted=true;state.ms+=30000;updateClock();store();tone(660);tone(988,.2,.08);show('时间 +30 秒',720)
};
function setSound(){$('sound').classList.toggle('mute',!sound);$('sound').setAttribute('aria-label',sound?'关闭音效':'开启音效')}
$('sound').onclick=()=>{sound=!sound;setSound();tone(700);store()};
function resume(){mode=state.started?'play':'ready';stamp=performance.now();$('mask').hidden=true;
 if(suspendedBeat>0&&combo){lastPair=stamp-(WINDOW_MS-suspendedBeat);suspendedBeat=0;beatTick(stamp)}else clearBeat();
 updateClock();store()}
function exitTrial(){
 state=savedRun;savedRun=null;track='';combo=lastPair=0;makeGrid();paint();resume()
}
function panel(type){
 if(type==='pause'&&mode==='play'&&combo)suspendedBeat=Math.max(0,WINDOW_MS-(performance.now()-lastPair));
 mode=type;store();$('mask').hidden=false;extrasPanel(type);
 $('mechanicsPanel').hidden=type!=='mechanics';
 $('trial').hidden=type!=='pause'&&!(savedRun&&type==='win');
 $('trial').textContent=savedRun?'返回闯关':'机关练习';
 $('trial').onclick=savedRun?exitTrial:()=>{pickBack='pause';panel('picks')};
 $('picks').hidden=type!=='picks';
 if(type==='picks')courseButtons();
 $('album').hidden=type!=='book';$('collection').hidden=type!=='pause'&&type!=='win';
 $('collection').textContent='图鉴与访客  ›';
 $('bookTabs').hidden=type!=='book';$('friends').hidden=true;
 if(type==='book'){
  friends();
  $('fruitTab').textContent='果蔬 '+state.found.length+'/32';$('palTab').textContent='访客 '+state.guests.length+'/9';
  $('fruitTab').onclick=()=>bookPage(false);$('palTab').onclick=()=>bookPage(true);
  bookPage(false);
 }
 $('collection').onclick=()=>panel('book');
 $('medals').hidden=type!=='win';$('offlineInfo').style.display=type==='pause'?'':'none';
 $('shrink').hidden=type!=='pause';
 const rating=1+Number(state.best>=5)+Number(!state.assisted);
 if(type==='win')$('medals').innerHTML=[1,2,3].map(i=>'<span class="'+(i<=rating?'lit':'')+'">★</span>').join('');
 if(type==='book')book();
 document.querySelector('article').scrollTop=0;
 $('summary').textContent='第 '+state.level+' 关 · '+(state.kind?gameName(state.kind):directions[state.rule])+' · '+remaining()+(state.kind==='b'?' 组 · ':' 对 · ')+state.score+' 分';
 const replay=()=>fresh(state.level,state.base,state.free,[state.rule,...state.pool],state.mechanicChoice==='custom'?state.mechanicSelection:undefined);
 const freeSwitch=()=>{state.free=!state.free;if(!state.ms)state.ms=30000;resume()};
 const views={
 stuck:['暂时没有可连的牌','已暂停计时。免费解围会重排剩余图案，必要时打开锁或冰块，不影响三星评价。',['免费解围',()=>{reshuffle(true);resume()}],['查看棋盘',resume]],
 studio:['照片换装','仅保存在本机浏览器，不会上传。',['返回',backGame]],
 poster:['战绩海报','9∶16 竖版，不含你的私人照片。',['返回',backGame]],
 mechanics:['选择机关组合','本关会重新生成棋盘，机关仍然遵守最多两拐的经典连连看规则。',['返回',()=>panel(mechanicReturn)]],
 picks:['机关试玩','任选一种玩法，不限时。点暂停就能返回原来的关卡。',['返回',()=>panel('pause')]],
 book:['果蔬图鉴',state.found.length===32?'全收集！轻点三次标题，看看夜空。':'配对后点亮图鉴。每 5 关有一次星光夜，找找会发光的杨桃。',['返回',()=>panel(active().length?'pause':'win')]],
 pause:['已暂停',currentInstructions()+'\n4 秒内接着消，2 连起有特效，8 连满档。过关、五连击、不用道具各得一星。',['继续游戏',resume],[state.free?'切回倒计时':'切换为不限时',freeSwitch],['本关换一盘',()=>panel('confirm')]],
 confirm:['随机换一盘？','保留当前关卡和之前的得分，随机生成新棋盘。本关进度和本关得分会重置。',['再想想',()=>panel('pause')],['确定换一盘',replay]],
 over:['时间到啦','还剩 '+remaining()+(state.kind==='b'?' 组':' 对')+'果蔬，可以继续加时。',['加时 30 秒继续',()=>{state.assisted=true;state.ms=30000;resume()}],['切换为不限时',freeSwitch],['本关换一盘',replay]],
 win:['过关啦！','本关 +'+(state.score-state.base)+' 分 · 最高 '+state.best+' 连击\n下一关 '+(state.level%5===4?'星光夜 · ':'')+(variety(state.level+1)?gameName(variety(state.level+1)):directions[state.pool[0]])+'\n'+instructions(variety(state.level+1)),['下一关',()=>fresh(state.level+1,state.score,state.free,state.pool)],['本关换一盘',replay]]
 };
 lessonViews(type,views,replay);atlasViews(type,views);
 if(type==='win'&&state.party.seen.length)views.win[1]+='\n本关遇见 '+state.party.seen.map(i=>guests[i][0]).join('、');
 if(type==='win'&&state.party.justWon)views.win[0]='极光花园已解锁！';
 const [title,desc,...ops]=views[type];$('heading').textContent=title;$('desc').textContent=desc;
 ['primary','secondary','third'].forEach((id,i)=>{let btn=$(id);btn.hidden=!ops[i];if(ops[i]){btn.textContent=ops[i][0];btn.onclick=ops[i][1]}});
 $('primary').focus({preventScroll:true});
}
if($('mechanicsCancel'))$('mechanicsCancel').onclick=()=>panel(mechanicReturn);
if($('mechanicsApply'))$('mechanicsApply').onclick=applyMechanicChoice;
function pause(){tick();if(mode==='play'||mode==='ready')panel('pause')}
$('pause').onclick=pause;
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('pagehide',pause);
window.addEventListener('blur',()=>{if(mode==='play')pause()});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('stage').classList.contains('playing')){if(['studio','poster'].includes(mode)){if(mode==='studio'&&!$('cut').hidden)leaveCrop();else backGame()}else if(mode==='book'||mode==='picks'||mode==='help')$('primary').click();else if(mode==='brief')panel('picks');else if(mode==='map'||mode==='mechanics')panel(mode==='mechanics'?mechanicReturn:mapReturn);else if(!$('settingsPanel').hidden)closeSettings();else if(mode==='pause')resume();else pause()}});
function boot(){
 try{
  let data=JSON.parse(localStorage.getItem(key)||localStorage.getItem('orchard-offline-random-v1')||localStorage.getItem('orchard-link-v1'));
  data=Orchard.migrateSave?.(data)||data;const s=data?.state;
 if(s&&s.rule===undefined&&s.level>0){s.rule=(s.level-1)%10;s.pool=mix(Array.from({length:10},(_,k)=>k).filter(n=>n!==s.rule))}
 if(s&&Number.isInteger(s.rule)&&s.pool?.length&&Number.isInteger(s.level)&&s.level>0&&Array.isArray(s.board)&&s.board.length===(s.width||7)*(s.height||10)&&s.board.every(i=>Number.isInteger(i)&&i>=-1&&i<32)&&validateSave(s)){
 state={width:7,height:10,best:0,assisted:false,found:[],...s};
 sound=data.sound;setSound();
 if(state.kind==='b'){const old=state;fresh(old.level+Number(!old.board.some(v=>v>=0)&&!old.tray.length),old.score,old.free);show('果篮已升级为混合连连看，关卡和分数保留',1700);return}
  makeGrid();setupV2Mechanics();paint();
 if(!active().length)panel('win');else if(state.ms<=0&&!state.free)panel('over');else if(!findPair())panel('stuck');else if(state.started)panel('pause');else if(!s.track&&s.track!==undefined){mode='ready';$('mask').hidden=true;store()}else fresh(state.level,state.base,state.free);return;
 }
 }catch{}
 fresh(1,0,false);
}
boot();opening();
const levelEntry=$('level');
if(levelEntry?.addEventListener){
 levelEntry.setAttribute('role','button');levelEntry.setAttribute('aria-label','关卡地图');levelEntry.tabIndex=0;
 const choose=()=>{if(mode==='play'||mode==='ready'){pause();openMap()}};
 levelEntry.addEventListener('click',choose);levelEntry.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}});
}


const stage=document.getElementById('stage');
const expand=document.getElementById('expand');
const shrink=document.getElementById('shrink');
const immersive=document.getElementById('immersive');
function resizeStage(){fit();requestAnimationFrame(fit)}
function leaveStage(){
 if(document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{});
 if(immersive.open){immersive.close();immersive.after(stage)}
 stage.classList.remove('playing');
 resizeStage();
}
function maximize(){
 if(immersive.showModal&&!immersive.open){immersive.append(stage);immersive.showModal()}
 resizeStage();
}
expand.onclick=async()=>{
 if(stage.classList.contains('playing'))return;
 stage.classList.add('playing');
 if(document.fullscreenEnabled&&stage.requestFullscreen){
  try{await stage.requestFullscreen();resizeStage()}catch{maximize()}
 }else maximize();
 show('点右上角暂停，可退出全屏',1750);
};
immersive.addEventListener('cancel',e=>{e.preventDefault();leaveStage()});
shrink.onclick=()=>{leaveStage();if(mode==='pause')resume()};
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&!immersive.open)stage.classList.remove('playing');resizeStage()});
if('serviceWorker' in navigator){
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!document.hidden&&mode==='ready')fit()});
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(async reg=>{
  const cached=await caches.match(new URL('./index.html',document.baseURI).href);
  if(cached&&reg.active){
   const info=document.getElementById('offlineInfo');info.hidden=false;info.textContent='已缓存，可在本浏览器离线游玩';
  }
 }).catch(()=>{});
}
