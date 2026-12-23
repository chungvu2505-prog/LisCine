(()=>{"use strict";
const clips=[];let busy=false,active=null,reviewUrl=null,reviewFile=null,reviewRaf=0,reviewLastPaint=0;
const $=id=>document.getElementById("liscineWb"+id[0].toUpperCase()+id.slice(1));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const linear=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)};
const encode=v=>{v=clamp(v,0,1);return v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055};

/* Một phép chỉnh duy nhất dùng cho cả xem trước và .cube */
function multipliers(c){
 const t=c.temp/100*.18,n=c.tint/100*.14,e=Math.pow(2,c.ev);
 return[c.gains[0]*(1+t)*(1-n*.35)*e,c.gains[1]*(1+n)*e,c.gains[2]*(1-t)*(1-n*.35)*e];
}
/* Đường tông: phơi sáng/WB (linear) → điểm đen → nén mềm highlight. Đầu vào, đầu ra 0..1 */
const oetf=v=>v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055;
function transfer(x,k,c){
 let y=oetf(linear(x*255)*k);
 if(c.black)y=(y-c.black)/(1-c.black);
 if(c.roll&&y>.8)y=.8+.2*(1-Math.exp(-(y-.8)/.2));
 return clamp(y,0,1);
}
function measure(d){
 const lum=[],skin=[],sum=[0,0,0];let n=0;
 for(let i=0;i<d.length;i+=16){
  const R=d[i],G=d[i+1],B=d[i+2],r=linear(R),g=linear(G),b=linear(B),y=.2126*r+.7152*g+.0722*b,hi=Math.max(r,g,b),lo=Math.min(r,g,b);
  lum.push(y);
  if(y>.035&&y<.82&&hi-lo<Math.max(.012,hi*.13)){sum[0]+=r;sum[1]+=g;sum[2]+=b;n++}
  const cb=128-.168736*R-.331264*G+.5*B,cr=128+.5*R-.418688*G-.081312*B;
  if(y>.035&&y<.78&&cb>77&&cb<127&&cr>133&&cr<173)skin.push(y);
 }
 lum.sort((a,b)=>a-b);skin.sort((a,b)=>a-b);
 const at=p=>lum[Math.floor((lum.length-1)*p)]||0;
 return{p01:at(.01),p05:at(.05),median:at(.5),p95:at(.95),p99:at(.99),skin:skin.length>lum.length*.03?skin[skin.length>>1]:null,neutral:n>=18?sum.map(v=>v/n):null};
}
const mid=a=>a.length?a.sort((x,y)=>x-y)[a.length>>1]:null;
function solveWb(frames){
 const ref=frames.filter(f=>f.neutral),enough=ref.length>=Math.max(3,frames.length*.25);
 if(!enough)return{gains:[1,1,1],review:true};
 const avg=[0,1,2].map(k=>mid(ref.map(f=>f.neutral[k]))),target=Math.cbrt(avg[0]*avg[1]*avg[2]);
 return{gains:avg.map(v=>clamp(target/Math.max(1e-5,v),.78,1.28)),review:false};
}
function solveLight(frames,gains=[1,1,1]){
 const get=k=>mid(frames.map(f=>f[k])),p01=get("p01"),p05=get("p05"),median=get("median"),p95=get("p95"),p99=get("p99");
 const skin=mid(frames.filter(f=>f.skin).map(f=>f.skin));
 const scene=median<.04?"low":median>.4?"high":p05<.03&&p95>.75?"back":"normal";
 const target={low:median*1.2,high:median*.95,back:.13,normal:.16}[scene];
 let ev=median>1e-4?.7*Math.log2(target/median):0;
 /* Da chỉ được kéo khi nằm ngoài khoảng 30–70% tín hiệu, không ép mọi màu da về một mức */
 if(skin&&scene!=="low"){const lo=linear(.3*255),hi=linear(.7*255);if(skin<lo)ev=Math.max(ev,.6*Math.log2(lo/skin));else if(skin>hi)ev=Math.min(ev,.6*Math.log2(hi/skin))}
 ev=Math.round(clamp(ev,scene==="low"?-.25:-1,scene==="low"?.4:1)*20)/20;
 const k=Math.pow(2,ev)*Math.max(...gains),floor=oetf(p01*Math.pow(2,ev));
 const black=floor>.05?Math.round(Math.min(.06,floor-.03)*1000)/1000:0;
 return{ev,black,roll:oetf(p99*k)>.95,scene};
}
function clipId(text){let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(16).padStart(8,"0")}
function lutName(name,id){
 const base=name.normalize("NFC").replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|\x00-\x1f]+/g,"-").trim().slice(0,80)||"clip";
 return base+"__WB__"+id+".cube";
}
function cube(c,title,size=33){
 const axis=multipliers(c).map(k=>Array.from({length:size},(_,i)=>transfer(i/(size-1),k,c).toFixed(6)));
 const out=['TITLE "'+title.replace(/"/g,"'")+'"',"LUT_3D_SIZE "+size,"DOMAIN_MIN 0.0 0.0 0.0","DOMAIN_MAX 1.0 1.0 1.0"];
 for(let b=0;b<size;b++)for(let g=0;g<size;g++)for(let r=0;r<size;r++)out.push(axis[0][r]+" "+axis[1][g]+" "+axis[2][b]);
 return out.join("\n")+"\n";
}
const table=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;return c>>>0});
function crc32(d){let c=0xFFFFFFFF;for(let i=0;i<d.length;i++)c=table[(c^d[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
/* ZIP không nén, tên file UTF-8 */
function zip(files){
 const enc=new TextEncoder(),parts=[],dir=[];let offset=0,dirSize=0;
 const header=n=>{const v=new DataView(new ArrayBuffer(n));return[v,(o,x)=>v.setUint16(o,x,true),(o,x)=>v.setUint32(o,x,true)]};
 for(const f of files){
  const name=enc.encode(f.name),data=enc.encode(f.text),crc=crc32(data);
  const[l,l16,l32]=header(30);l32(0,0x04034b50);l16(4,20);l16(6,0x800);l16(12,33);l32(14,crc);l32(18,data.length);l32(22,data.length);l16(26,name.length);
  const[c,c16,c32]=header(46);c32(0,0x02014b50);c16(4,20);c16(6,20);c16(8,0x800);c16(14,33);c32(16,crc);c32(20,data.length);c32(24,data.length);c16(28,name.length);c32(42,offset);
  parts.push(l.buffer,name,data);dir.push(c.buffer,name);offset+=30+name.length+data.length;dirSize+=46+name.length;
 }
 const[e,e16,e32]=header(22);e32(0,0x06054b50);e16(8,files.length);e16(10,files.length);e32(12,dirSize);e32(16,offset);
 return new Blob([...parts,...dir,e.buffer],{type:"application/zip"});
}

if(typeof module!=="undefined"){module.exports={solveWb,solveLight,transfer,measure,cube,zip,lutName,clipId};return}

const say=t=>{$("status").textContent=t};
function wait(v,ok){return new Promise((res,rej)=>{
 const done=e=>{clearTimeout(timer);v.removeEventListener(ok,done);v.removeEventListener("error",done);e&&e.type===ok?res():rej(Error("Safari không đọc được video"))};
 const timer=setTimeout(done,15000);v.addEventListener(ok,done);v.addEventListener("error",done);
})}
async function analyze(clip){
 const v=document.createElement("video"),url=URL.createObjectURL(clip.file);
 v.muted=true;v.playsInline=true;v.preload="auto";
 try{
  let ready=wait(v,"loadeddata");v.src=url;v.load();await ready;
  if(!Number.isFinite(v.duration)||v.duration<=0||!v.videoWidth)throw Error("Video không có khung hình hợp lệ");
  const scale=Math.min(1,480/Math.max(v.videoWidth,v.videoHeight)),cv=document.createElement("canvas");
  cv.width=Math.max(1,Math.round(v.videoWidth*scale));cv.height=Math.max(1,Math.round(v.videoHeight*scale));
  const ctx=cv.getContext("2d",{willReadFrequently:true}),count=clamp(Math.ceil(v.duration),9,45),frames=[];
  for(let i=0;i<count;i++){
   const t=v.duration*(i+.5)/count;
   if(Math.abs(v.currentTime-t)>.01){ready=wait(v,"seeked");v.currentTime=t;await ready}
   ctx.drawImage(v,0,0,cv.width,cv.height);const im=ctx.getImageData(0,0,cv.width,cv.height);
   frames.push(measure(im.data));if(i===count>>1)clip.frame=im;
   say("Đang phân tích "+clip.file.name+" · "+(i+1)+"/"+count);
  }
  clip.meta={duration:+v.duration.toFixed(3),width:v.videoWidth,height:v.videoHeight};
  clip.frames=frames;clip.auto={};clip.fix={gains:[1,1,1],temp:0,tint:0,ev:0,black:0,roll:false};clip.error="";
  clip.id=clipId([clip.file.name,clip.file.size,clip.meta.duration].join("|"));
  clip.lut=lutName(clip.file.name,clip.id);
 }finally{v.removeAttribute("src");v.load();URL.revokeObjectURL(url)}
}
function draw(){
 const c=active;$("editor").hidden=!c||!c.fix;if(!c||!c.fix)return;
 const{width:w,height:h,data}=c.frame,before=$("before"),after=$("after");
 before.width=after.width=w;before.height=after.height=h;
 before.getContext("2d").putImageData(c.frame,0,0);
 $("roll").checked=c.fix.roll;
 const out=new ImageData(new Uint8ClampedArray(data),w,h),m=multipliers(c.fix);
 const luts=m.map(k=>Array.from({length:256},(_,i)=>Math.round(transfer(i/255,k,c.fix)*255)));
 for(let i=0;i<data.length;i+=4)for(let k=0;k<3;k++)out.data[i+k]=luts[k][data[i+k]];
 after.getContext("2d").putImageData(out,0,0);
 const y=[],o=out.data;let clip=0,crush=0;
 for(let i=0;i<o.length;i+=16){const v=(.2126*o[i]+.7152*o[i+1]+.0722*o[i+2])/255;y.push(v);if(v>=.99)clip++;if(v<=.01)crush++}
 y.sort((a,b)=>a-b);const pc=p=>Math.round(y[Math.floor((y.length-1)*p)]*100)+"%",share=n=>+(n/y.length*100).toFixed(1);
 const names={low:"tối có chủ ý",high:"high-key",back:"ngược sáng",normal:"bình thường"};
 $("meter").textContent="Đen "+pc(.01)+" · Trung gian "+pc(.5)+" · Highlight "+pc(.99)+" · Cháy "+share(clip)+"% · Bệt đen "+share(crush)+"%"+(c.fix.scene?" · Cảnh: "+names[c.fix.scene]:"")+(share(clip)>2?" · ⚠ Cháy sáng nhiều":"")+(share(crush)>5?" · ⚠ Vùng tối bị bệt":"");
 for(const key of["temp","tint","ev","black"]){$(key).value=c.fix[key];$(key+"Value").textContent=c.fix[key]}
 $("lutName").textContent=c.lut;
}

function reviewTime(t){if(!Number.isFinite(t)||t<0)return"00:00";return String(Math.floor(t/60)).padStart(2,"0")+":"+String(Math.floor(t%60)).padStart(2,"0")}
function updateReviewTime(){
 const v=$("reviewVideo"),d=v.duration;
 $("reviewCurrent").textContent=reviewTime(v.currentTime);
 $("reviewDuration").textContent=reviewTime(d);
 $("reviewSeek").disabled=!Number.isFinite(d)||d<=0;
 if(Number.isFinite(d)&&d>0&&!$("reviewSeek").matches(":active"))$("reviewSeek").value=String(Math.round(v.currentTime/d*1000));
 $("reviewPlay").textContent=v.paused?"▶ Phát":"Ⅱ Tạm dừng";
}
function setReviewSplit(){
 const value=Number($("reviewCompare").value);
 $("reviewAfterLayer").style.clipPath="inset(0 0 0 "+(100-value)+"%)";
 $("reviewLine").style.left=value+"%";
}
function drawReviewFrame(){
 const c=active,v=$("reviewVideo"),cv=$("reviewAfter");
 if(!c||!v||v.readyState<2||!v.videoWidth||!cv)return;
 const scale=Math.min(1,800/Math.max(v.videoWidth,v.videoHeight)),w=Math.max(1,Math.round(v.videoWidth*scale)),h=Math.max(1,Math.round(v.videoHeight*scale));
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
 const scratch=document.createElement("canvas");scratch.width=w;scratch.height=h;
 const ctx=scratch.getContext("2d",{willReadFrequently:true});if(!ctx)return;
 ctx.drawImage(v,0,0,w,h);
 const image=ctx.getImageData(0,0,w,h),d=image.data;
 if(c.fix){
  const m=multipliers(c.fix),tables=m.map(k=>Array.from({length:256},(_,i)=>Math.round(transfer(i/255,k,c.fix)*255)));
  for(let i=0;i<d.length;i+=4){d[i]=tables[0][d[i]];d[i+1]=tables[1][d[i+1]];d[i+2]=tables[2][d[i+2]]}
  cv.getContext("2d").putImageData(image,0,0);
  $("reviewAfterLayer").hidden=false;
  $("reviewStatus").textContent="Đang review · "+c.file.name;
 }else{
  $("reviewAfterLayer").hidden=true;
  $("reviewStatus").textContent="Clip đã nạp · chờ cân bằng trắng/chỉnh sáng";
 }
 $("reviewEmpty").hidden=true;
}
function reviewTick(now){
 const v=$("reviewVideo");
 if(!v||v.paused||v.ended)return;
 if(now-reviewLastPaint>=100){drawReviewFrame();reviewLastPaint=now}
 if(typeof v.requestVideoFrameCallback==="function")reviewRaf=v.requestVideoFrameCallback(reviewTick);
 else reviewRaf=requestAnimationFrame(reviewTick);
}
function startReviewLoop(){
 const v=$("reviewVideo");reviewLastPaint=0;
 if(!v||v.paused)return;
 if(typeof v.requestVideoFrameCallback==="function")reviewRaf=v.requestVideoFrameCallback(reviewTick);
 else reviewRaf=requestAnimationFrame(reviewTick);
}
function syncReviewVideo(){
 const c=active,v=$("reviewVideo");
 if(!c){
  $("reviewEmpty").hidden=false;$("reviewAfterLayer").hidden=true;$("reviewCompare").disabled=true;$("reviewPlay").disabled=true;$("reviewSeek").disabled=true;$("reviewStatus").textContent="Chờ clip";return;
 }
 if(reviewFile!==c.file){
  v.pause();if(reviewUrl)URL.revokeObjectURL(reviewUrl);
  reviewFile=c.file;reviewUrl=URL.createObjectURL(c.file);v.src=reviewUrl;v.load();
  $("reviewEmpty").hidden=true;$("reviewAfterLayer").hidden=true;$("reviewCompare").disabled=false;$("reviewPlay").disabled=false;
  $("reviewStatus").textContent="Đang nạp "+c.file.name;
 }
 $("reviewCompare").disabled=!c.fix;
 $("reviewAfterLayer").hidden=!c.fix;
 drawReviewFrame();updateReviewTime();setReviewSplit();
}
function list(){
 const box=$("list");box.replaceChildren();
 clips.forEach(c=>{
  const b=document.createElement("button");b.type="button";b.className=c===active?"clip on":"clip";
  const state=c.error?"Lỗi: "+c.error:!c.fix?"Chưa chỉnh":(c.wb?"✓ Cân bằng trắng"+(c.review?" ⚠ cần xem lại":""):"○ Chưa cân bằng trắng")+" · "+(c.light?"✓ Chỉnh sáng":"○ Chưa chỉnh sáng");
  b.textContent=c.file.name+" · "+state;b.onclick=()=>{active=c;list();draw()};box.append(b);
 });
 for(const id of["wbOne","wbAll","lightOne","lightAll"])$(id).disabled=busy||!clips.length;
 $("export").disabled=busy||!clips.some(c=>c.wb||c.light);$("add").disabled=busy;
 syncReviewVideo();
}
$("add").onclick=()=>$("files").click();
$("files").onchange=e=>{
 for(const file of e.target.files)if(!clips.some(c=>c.file.name===file.name&&c.file.size===file.size))clips.push({file,error:""});
 e.target.value="";if(!active)active=clips[0]||null;list();
};
async function run(targets,kind){
 if(busy)return;busy=true;list();let done=0;
 for(const c of targets){
  try{
   if(!c.frames)await analyze(c);
   if(kind==="wb"){const r=solveWb(c.frames);c.auto.gains=r.gains;c.fix.gains=r.gains;c.review=r.review;c.wb=true;if(c.light)kind2(c)}
   else{kind2(c);c.light=true}
   c.error="";active=c;draw();done++;
  }catch(e){c.error=e.message}
  list();
 }
 busy=false;list();say("Xong "+done+"/"+targets.length+" clip. Xem lại từng clip trước khi xuất.");
}
function kind2(c){const r=solveLight(c.frames,c.fix.gains);Object.assign(c.auto,r);Object.assign(c.fix,r)}
$("wbOne").onclick=()=>run([active||clips[0]],"wb");
$("wbAll").onclick=()=>run(clips,"wb");
$("lightOne").onclick=()=>run([active||clips[0]],"light");
$("lightAll").onclick=()=>run(clips,"light");
$("roll").onchange=e=>{if(!active||!active.fix)return;active.fix.roll=e.target.checked;draw()};
for(const key of["temp","tint","ev","black"])$(key).oninput=e=>{if(!active)return;active.fix[key]=+e.target.value;draw()};
$("reset").onclick=()=>{if(!active)return;active.fix={gains:[1,1,1],temp:0,tint:0,ev:0,black:0,roll:false,...active.auto};draw()};
$("export").onclick=()=>{
 const done=clips.filter(c=>c.wb||c.light),files=done.map(c=>({name:c.lut,text:cube(c.fix,c.lut.replace(/\.cube$/,""))}));
 const manifest={schema:"liscine-wb/1",createdAt:new Date().toISOString(),stage:"white-balance",applyOrder:1,clips:done.map(c=>({
  id:c.id,source:{name:c.file.name,size:c.file.size,...c.meta},lut:c.lut,
  correction:{gains:c.fix.gains.map(v=>+v.toFixed(4)),temperature:c.fix.temp,tint:c.fix.tint,exposureEv:c.fix.ev,blackPoint:c.fix.black,highlightRollOff:c.fix.roll,whiteBalanced:!!c.wb,lightAdjusted:!!c.light,scene:c.fix.scene||null},needsReview:!!c.review}))};
 files.push({name:"liscine-wb-manifest.json",text:JSON.stringify(manifest,null,2)});
 const url=URL.createObjectURL(zip(files)),a=document.createElement("a");
 a.href=url;a.download="LisCine_WB_"+new Date().toISOString().slice(0,10)+"_"+done.length+"clip.zip";
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 say("Đã xuất "+done.length+" LUT và file danh mục.");
};

$("reviewVideo").addEventListener("loadedmetadata",updateReviewTime);
$("reviewVideo").addEventListener("loadeddata",()=>{drawReviewFrame();updateReviewTime()});
$("reviewVideo").addEventListener("seeked",()=>{drawReviewFrame();updateReviewTime()});
$("reviewVideo").addEventListener("timeupdate",()=>{drawReviewFrame();updateReviewTime()});
$("reviewVideo").addEventListener("play",startReviewLoop);
$("reviewVideo").addEventListener("pause",()=>{drawReviewFrame();updateReviewTime()});
$("reviewPlay").addEventListener("click",async()=>{const v=$("reviewVideo");if(v.paused){try{await v.play()}catch(e){$("reviewStatus").textContent="Safari không thể phát clip này: "+e.message}}else v.pause();updateReviewTime()});
$("reviewSeek").addEventListener("input",()=>{const v=$("reviewVideo");if(Number.isFinite(v.duration)&&v.duration>0){v.currentTime=Number($("reviewSeek").value)/1000*v.duration;drawReviewFrame();updateReviewTime()}});
$("reviewCompare").addEventListener("input",setReviewSplit);

function setPreviewMode(mode){
 const isWb=mode==="wb";
 const lut=document.getElementById("lutReviewMode");
 const wb=document.querySelector("#panel-color .wb-review-section");
 const lutButton=document.getElementById("previewModeLut");
 const wbButton=document.getElementById("previewModeWb");
 lut.hidden=isWb;wb.hidden=!isWb;
 lutButton.classList.toggle("is-active",!isWb);
 wbButton.classList.toggle("is-active",isWb);
 lutButton.setAttribute("aria-pressed",String(!isWb));
 wbButton.setAttribute("aria-pressed",String(isWb));
 if(isWb){drawReviewFrame();updateReviewTime()}
 else $("reviewVideo").pause();
}
document.getElementById("previewModeLut").addEventListener("click",()=>setPreviewMode("lut"));
document.getElementById("previewModeWb").addEventListener("click",()=>setPreviewMode("wb"));

list();

})();