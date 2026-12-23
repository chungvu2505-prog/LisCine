(()=>{"use strict";
const clips=[];let busy=false,active=null;
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const linear=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)};
const encode=v=>{v=clamp(v,0,1);return v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055};

/* Một phép chỉnh duy nhất dùng cho cả xem trước và .cube */
function multipliers(c){
 const t=c.temp/100*.18,n=c.tint/100*.14,e=Math.pow(2,c.ev);
 return[c.gains[0]*(1+t)*(1-n*.35)*e,c.gains[1]*(1+n)*e,c.gains[2]*(1-t)*(1-n*.35)*e];
}
function measure(d){
 const lum=[],sum=[0,0,0];let n=0;
 for(let i=0;i<d.length;i+=16){
  const r=linear(d[i]),g=linear(d[i+1]),b=linear(d[i+2]),y=.2126*r+.7152*g+.0722*b,hi=Math.max(r,g,b),lo=Math.min(r,g,b);
  lum.push(y);
  if(y>.035&&y<.82&&hi-lo<Math.max(.012,hi*.13)){sum[0]+=r;sum[1]+=g;sum[2]+=b;n++}
 }
 lum.sort((a,b)=>a-b);
 return{median:lum[lum.length>>1]||0,p95:lum[Math.floor(lum.length*.95)]||0,neutral:n>=18?sum.map(v=>v/n):null};
}
function solve(frames){
 const mid=a=>a.sort((x,y)=>x-y)[a.length>>1],ref=frames.filter(f=>f.neutral);
 const enough=ref.length>=Math.max(3,frames.length*.25);
 let gains=[1,1,1];
 if(enough){
  const avg=[0,1,2].map(k=>mid(ref.map(f=>f.neutral[k]))),target=Math.cbrt(avg[0]*avg[1]*avg[2]);
  gains=avg.map(v=>clamp(target/Math.max(1e-5,v),.78,1.28));
 }
 const median=mid(frames.map(f=>f.median)),p95=mid(frames.map(f=>f.p95));
 let ev=median>1e-4?clamp(.6*Math.log2(.16/median),-1,1):0;
 if(p95>0)ev=Math.min(ev,Math.max(0,Math.log2(.95/(p95*Math.max(...gains)))));
 return{gains,ev:Math.round(ev*20)/20,temp:0,tint:0,review:!enough};
}
function clipId(text){let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(16).padStart(8,"0")}
function lutName(name,id){
 const base=name.normalize("NFC").replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|\x00-\x1f]+/g,"-").trim().slice(0,80)||"clip";
 return base+"__WB__"+id+".cube";
}
function cube(c,title,size=33){
 const m=multipliers(c),axis=m.map(k=>Array.from({length:size},(_,i)=>encode(linear(i/(size-1)*255)*k).toFixed(6)));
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

if(typeof module!=="undefined"){module.exports={solve,measure,cube,zip,lutName,clipId};return}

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
  clip.auto=solve(frames);clip.fix={...clip.auto};clip.error="";
  clip.id=clipId([clip.file.name,clip.file.size,clip.meta.duration].join("|"));
  clip.lut=lutName(clip.file.name,clip.id);
 }finally{v.removeAttribute("src");v.load();URL.revokeObjectURL(url)}
}
function draw(){
 const c=active;$("editor").hidden=!c||!c.fix;if(!c||!c.fix)return;
 const{width:w,height:h,data}=c.frame,before=$("before"),after=$("after");
 before.width=after.width=w;before.height=after.height=h;
 before.getContext("2d").putImageData(c.frame,0,0);
 const out=new ImageData(new Uint8ClampedArray(data),w,h),m=multipliers(c.fix);
 const luts=m.map(k=>Array.from({length:256},(_,i)=>Math.round(encode(linear(i)*k)*255)));
 for(let i=0;i<data.length;i+=4)for(let k=0;k<3;k++)out.data[i+k]=luts[k][data[i+k]];
 after.getContext("2d").putImageData(out,0,0);
 for(const key of["temp","tint","ev"]){$(key).value=c.fix[key];$(key+"Value").textContent=c.fix[key]}
 $("lutName").textContent=c.lut;
}
function list(){
 const box=$("list");box.replaceChildren();
 clips.forEach(c=>{
  const b=document.createElement("button");b.type="button";b.className=c===active?"clip on":"clip";
  const state=c.error?"Lỗi: "+c.error:!c.fix?"Chưa cân bằng":c.fix.review?"⚠ Cần xem lại":"✓ Đã cân bằng";
  b.textContent=c.file.name+" · "+state;b.onclick=()=>{active=c;list();draw()};box.append(b);
 });
 $("run").disabled=busy||!clips.length;$("export").disabled=busy||!clips.some(c=>c.fix);$("add").disabled=busy;
}
$("add").onclick=()=>$("files").click();
$("files").onchange=e=>{
 for(const file of e.target.files)if(!clips.some(c=>c.file.name===file.name&&c.file.size===file.size))clips.push({file,error:""});
 e.target.value="";list();
};
$("run").onclick=async()=>{
 busy=true;list();
 for(const c of clips){
  if(c.fix)continue;
  try{await analyze(c);active=c;draw()}catch(e){c.error=e.message}
  list();
 }
 busy=false;list();
 say("Xong "+clips.filter(c=>c.fix).length+"/"+clips.length+" clip. Kiểm tra các clip có dấu ⚠ trước khi xuất.");
};
for(const key of["temp","tint","ev"])$(key).oninput=e=>{if(!active)return;active.fix[key]=+e.target.value;draw()};
$("reset").onclick=()=>{if(!active)return;active.fix={...active.auto};draw()};
$("export").onclick=()=>{
 const done=clips.filter(c=>c.fix),files=done.map(c=>({name:c.lut,text:cube(c.fix,c.lut.replace(/\.cube$/,""))}));
 const manifest={schema:"liscine-wb/1",createdAt:new Date().toISOString(),stage:"white-balance",applyOrder:1,clips:done.map(c=>({
  id:c.id,source:{name:c.file.name,size:c.file.size,...c.meta},lut:c.lut,
  correction:{gains:c.fix.gains.map(v=>+v.toFixed(4)),temperature:c.fix.temp,tint:c.fix.tint,exposureEv:c.fix.ev},needsReview:c.fix.review}))};
 files.push({name:"liscine-wb-manifest.json",text:JSON.stringify(manifest,null,2)});
 const url=URL.createObjectURL(zip(files)),a=document.createElement("a");
 a.href=url;a.download="LisCine_WB_"+new Date().toISOString().slice(0,10)+"_"+done.length+"clip.zip";
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 say("Đã xuất "+done.length+" LUT cân bằng và file danh mục.");
};
list();
})();