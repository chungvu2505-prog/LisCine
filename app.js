(()=>{"use strict";
const $=id=>document.getElementById(id),MAX_EDGE=1280,SAMPLE_EDGE=420,EPS=1e-5;
const s={video:null,videoUrl:null,sourceImage:null,reference:null,refStats:null,refBalanceGains:[1,1,1],referenceUrl:null,raf:0,frameCallback:0,lastPaint:0,isProcessing:false,lastStats:null,mode:"video",lastError:""};
const clamp=(v,a=0,b=1)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):a;
const status=t=>{$("status").textContent=t};
function diagnose(error){const v=$("videoPlayer"),states=["HAVE_NOTHING","HAVE_METADATA","HAVE_CURRENT_DATA","HAVE_FUTURE_DATA","HAVE_ENOUGH_DATA"];$("diagFile").textContent=s.video?s.video.name:"Chưa";$("diagSize").textContent=v.videoWidth?v.videoWidth+" × "+v.videoHeight:"Chưa có";$("diagReady").textContent=v.readyState+" · "+(states[v.readyState]||"UNKNOWN");$("diagError").textContent=error||s.lastError||"Không có";$("playButton").disabled=!s.video||v.readyState<2;$("updateFrameButton").disabled=!s.video||v.readyState<2||!s.refStats}
function canvas(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return c}
function release(c){if(c){c.width=1;c.height=1}}
function linear(v){v=clamp(v/255);return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)}
function encode(v){return 255*(v<=.0031308?12.92*v:1.055*Math.pow(Math.max(0,v),1/2.4)-.055)}
function fLab(t){return t>216/24389?Math.cbrt(Math.max(0,t)):(841/108)*t+4/29}
function iLab(t){return t>6/29?t*t*t:(108/841)*(t-4/29)}
function toLab(r,g,b){const R=linear(r),G=linear(g),B=linear(b),x=(R*.4124564+G*.3575761+B*.1804375)/.95047,y=R*.2126729+G*.7151522+B*.0721758,z=(R*.0193339+G*.119192+B*.9503041)/1.08883,fx=fLab(x),fy=fLab(y),fz=fLab(z);return[clamp(116*fy-16,0,100),clamp(500*(fx-fy),-160,160),clamp(200*(fy-fz),-160,160)]}
function rawRgb(L,a,b){const fy=(clamp(L,0,100)+16)/116,fx=fy+a/500,fz=fy-b/200,x=.95047*iLab(fx),y=iLab(fy),z=1.08883*iLab(fz),R=x*3.2404542+y*-1.5371385+z*-.4985314,G=x*-.969266+y*1.8760108+z*.041556,B=x*.0556434+y*-.2040259+z*1.0572252;return[encode(R),encode(G),encode(B)]}
function rgbSafe(L,a,b){let rgb=rawRgb(L,a,b);if(rgb.every(v=>v>=0&&v<=255))return rgb;let lo=0,hi=1,best=rawRgb(L,0,0);for(let n=0;n<10;n++){const m=(lo+hi)/2,test=rawRgb(L,a*m,b*m);if(test.every(v=>v>=0&&v<=255)){lo=m;best=test}else hi=m}return best}
function stats(im){const sum=[0,0,0],sq=[0,0,0],d=im.data;let n=0;const step=Math.max(1,Math.floor(Math.sqrt(d.length/4/12000)));for(let y=0;y<im.height;y+=step)for(let x=0;x<im.width;x+=step){const i=(y*im.width+x)*4;if(d[i+3]<16)continue;const p=toLab(d[i],d[i+1],d[i+2]);for(let k=0;k<3;k++){sum[k]+=p[k];sq[k]+=p[k]*p[k]}n++}if(!n)return{mean:[50,0,0],std:[0,0,0]};const mean=sum.map(v=>v/n);return{mean,std:sq.map((v,k)=>Math.sqrt(Math.max(0,sq[k]/n-mean[k]*mean[k])))}}
function combineStats(items){const n=items.length,mean=[0,0,0],second=[0,0,0];if(!n)return{mean:[50,0,0],std:[0,0,0]};for(const x of items)for(let k=0;k<3;k++){mean[k]+=x.mean[k]/n;second[k]+=(x.std[k]*x.std[k]+x.mean[k]*x.mean[k])/n}return{mean,std:second.map((v,k)=>Math.sqrt(Math.max(0,v-mean[k]*mean[k])))}}
function safeScale(src,ref){if(!Number.isFinite(src)||!Number.isFinite(ref)||src<3||ref<3)return 1;return clamp(ref/src,.78,1.28)}
function balanceGains(im){const d=im.data,sum=[0,0,0];let n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>16){for(let k=0;k<3;k++)sum[k]+=d[i+k];n++}if(!n)return[1,1,1];const avg=sum.map(v=>v/n),gray=(avg[0]+avg[1]+avg[2])/3;return avg.map(v=>clamp(gray/Math.max(1,v),.9,1.1))}
function balance(im,gains){const d=im.data;gains=gains||balanceGains(im);for(let i=0;i<d.length;i+=4)if(d[i+3]>16){const old=[d[i],d[i+1],d[i+2]],lum=.2126*linear(old[0])+.7152*linear(old[1])+.0722*linear(old[2]),rgb=old.map((v,k)=>v*gains[k]),y=.2126*linear(rgb[0])+.7152*linear(rgb[1])+.0722*linear(rgb[2]),f=y>EPS?lum/y:1;for(let k=0;k<3;k++)d[i+k]=Math.round(clamp(linear(rgb[k])*f)*255)}return gains}
function smoothstep(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
function toneCurve(L,amount){const x=clamp(L/100),edge=x*(1-x);return clamp((x+amount*(2*x-1)*edge*1.8)*100,0,100)}
function mapPixel(r,g,b,ss,rs,p){const v=toLab(r,g,b),L=v[0],roll=smoothstep(4,20,L)*(1-smoothstep(80,97,L)),as=safeScale(ss.std[1],rs.std[1]),bs=safeScale(ss.std[2],rs.std[2]),ta=rs.mean[1]+(v[1]-ss.mean[1])*as,tb=rs.mean[2]+(v[2]-ss.mean[2])*bs,blend=clamp(p.intensity)*roll;let a=(v[1]+(ta-v[1])*blend)*p.saturation,b2=(v[2]+(tb-v[2])*blend)*p.saturation;const src=Math.hypot(v[1],v[2]),dst=Math.hypot(a,b2),floor=src>4?src*(.82+.18*(1-blend)):0;if(dst<floor&&dst>EPS){a*=floor/dst;b2*=floor/dst}else if(dst<=EPS&&floor>0){a=v[1]/src*floor;b2=v[2]/src*floor}const curved=toneCurve(L,p.contrast*.55*roll),outL=L+(curved-L)*(1-clamp(p.protection));return rgbSafe(outL,a,b2)}
function transform(im,ss,rs,p){const d=im.data,out=new Uint8ClampedArray(d.length);for(let i=0;i<d.length;i+=4){if(d[i+3]<1){out.set(d.subarray(i,i+4),i);continue}const rgb=mapPixel(d[i],d[i+1],d[i+2],ss,rs,p);out[i]=rgb[0];out[i+1]=rgb[1];out[i+2]=rgb[2];out[i+3]=d[i+3]}return new ImageData(out,im.width,im.height)}
function fit(w,h,max){const z=Math.min(1,(max||MAX_EDGE)/Math.max(w,h));return[Math.max(1,Math.round(w*z)),Math.max(1,Math.round(h*z))]}
function invalidate(){s.lastStats=null;$("exportButton").disabled=true;$("exportHaldButton").disabled=true;$("resultBadge").textContent="CHỜ XEM TRƯỚC"}
function params(){const preset=$("stylePreset").value,base=preset==="cinema"?{sat:1.04,contrast:.82}:preset==="clean"?{sat:1.12,contrast:.38}:{sat:1,contrast:.48};return{intensity:+$("intensity").value/100,protection:$("keepLuminance").checked?(+$("luminanceProtection").value/100):0,saturation:base.sat*(+$("saturation").value/100),contrast:base.contrast*(+$("styleIntensity").value/100)}}
function showReferenceMeta(name,dimensions,count){$("referenceMeta").textContent=name+" · "+dimensions+(count?" · "+count+" khung hình":"")}
function getReferenceStats(){if(!s.reference)return null;const im=new ImageData(new Uint8ClampedArray(s.reference.data),s.reference.width,s.reference.height);if($("autoBalance").checked)balance(im,s.refBalanceGains);return stats(im)}
async function loadReferenceImage(file){if(!file||!file.type.startsWith("image/"))return status("Vui lòng chọn ảnh màu mẫu hợp lệ.");let b;try{status("Đang phân tích ảnh màu mẫu…");b=await createImageBitmap(file);const wh=fit(b.width,b.height,SAMPLE_EDGE),c=canvas(wh[0],wh[1]),ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(b,0,0,wh[0],wh[1]);b.close();b=null;s.reference=ctx.getImageData(0,0,wh[0],wh[1]);s.refBalanceGains=balanceGains(s.reference);s.refStats=getReferenceStats();$("referencePreview").src=URL.createObjectURL(await new Promise(resolve=>c.toBlob(resolve,"image/jpeg",.82)));$("referencePreview").hidden=false;$("referenceVideoPreview").hidden=true;$("referenceEmpty").hidden=true;showReferenceMeta(file.name,wh[0]+" × "+wh[1],0);release(c);invalidate();if(s.video||s.sourceImage)renderFrame();status("Đã phân tích ảnh màu mẫu. Có thể xem trước áp style.")}catch(e){if(b)b.close();console.error(e);status("Không thể đọc ảnh màu mẫu. Hãy thử JPG, PNG hoặc WebP.")}}
function waitEvent(target,event){return new Promise((resolve,reject)=>{const done=()=>{clean();resolve()},fail=()=>{clean();reject(Error("Safari không đọc được video mẫu."))},clean=()=>{target.removeEventListener(event,done);target.removeEventListener("error",fail)};target.addEventListener(event,done,{once:true});target.addEventListener("error",fail,{once:true})})}
async function loadReferenceVideo(file){if(!file||!file.type.startsWith("video/"))return status("Vui lòng chọn video màu mẫu hợp lệ.");let url;const v=document.createElement("video");try{status("Đang mở video mẫu và lấy khung hình tham chiếu…");url=URL.createObjectURL(file);v.muted=true;v.playsInline=true;v.preload="auto";v.src=url;const metadataReady=waitEvent(v,"loadedmetadata");v.load();await metadataReady;if(!Number.isFinite(v.duration)||v.duration<=0)throw Error("Video mẫu không có thời lượng hợp lệ.");const times=[.12,.31,.5,.69,.88].map(t=>Math.min(Math.max(.04,v.duration-.04),v.duration*t)),items=[];let dimensions="";for(const time of times){const seekReady=waitEvent(v,"seeked");v.currentTime=time;await seekReady;if(v.readyState<2)await waitEvent(v,"loadeddata");const wh=fit(v.videoWidth,v.videoHeight,SAMPLE_EDGE),c=canvas(wh[0],wh[1]),ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(v,0,0,wh[0],wh[1]);items.push(stats(ctx.getImageData(0,0,wh[0],wh[1])));dimensions=wh[0]+" × "+wh[1];release(c)}s.refStats=combineStats(items);s.reference=null;s.refBalanceGains=[1,1,1];if(s.referenceUrl)URL.revokeObjectURL(s.referenceUrl);s.referenceUrl=url;url=null;$("referencePreview").hidden=true;$("referenceVideoPreview").src=s.referenceUrl;$("referenceVideoPreview").hidden=false;$("referenceVideoPreview").currentTime=0;$("referenceEmpty").hidden=true;showReferenceMeta(file.name,dimensions,items.length);invalidate();if(s.video||s.sourceImage)renderFrame();status("Đã lấy "+items.length+" khung hình rải đều từ video mẫu và gộp thống kê màu.")}catch(e){console.error(e);status("Không thể phân tích video mẫu. Hãy thử MP4 H.264 hoặc dùng ảnh màu mẫu dự phòng.")}finally{if(url)URL.revokeObjectURL(url);v.removeAttribute("src");v.load()}}
function setVideo(file){if(!file)return;const ext=(file.name.split(".").pop()||"").toLowerCase(),allowed=["mp4","mov","m4v","webm"];if(!file.type.startsWith("video/")&&!allowed.includes(ext)){status("Tệp không có định dạng video được hỗ trợ.");return}stopLoop();const v=$("videoPlayer");v.pause();if(s.videoUrl)URL.revokeObjectURL(s.videoUrl);if(s.sourceImage){release(s.sourceImage);s.sourceImage=null}s.mode="video";s.lastError="";s.videoUrl=URL.createObjectURL(file);s.video={name:file.name,size:file.size};v.removeAttribute("src");v.src=s.videoUrl;v.hidden=false;v.muted=true;v.playsInline=true;v.setAttribute("playsinline","");v.preload="metadata";$("videoEmpty").hidden=true;$("videoMeta").textContent=file.name+" · Đang nhận tệp…";invalidate();diagnose();v.load();status("Đã nhận video gốc. Đang đọc metadata…")}
async function loadStill(file){if(!file||!file.type.startsWith("image/"))return status("Vui lòng chọn ảnh gốc hợp lệ.");let b;try{b=await createImageBitmap(file);const wh=fit(b.width,b.height,MAX_EDGE),c=canvas(wh[0],wh[1]);c.getContext("2d").drawImage(b,0,0,wh[0],wh[1]);s.sourceImage=c;s.mode="image";$("videoPlayer").hidden=true;$("videoEmpty").hidden=false;$("videoEmpty").textContent="Đang dùng ảnh gốc để xem thử";$("videoMeta").textContent=file.name;b.close();b=null;invalidate();if(s.refStats)renderFrame();status("Đã nạp ảnh gốc thử nghiệm.")}catch(e){if(b)b.close();status("Không thể đọc ảnh gốc.")}}
$("videoInput").addEventListener("change",e=>setVideo(e.target.files[0]));$("referenceInput").addEventListener("change",e=>loadReferenceImage(e.target.files[0]));$("referenceVideoInput").addEventListener("change",e=>loadReferenceVideo(e.target.files[0]));$("stillInput").addEventListener("change",e=>loadStill(e.target.files[0]));
$("videoPlayer").addEventListener("loadedmetadata",()=>{const v=$("videoPlayer"),wh=fit(v.videoWidth,v.videoHeight,MAX_EDGE),dur=Number.isFinite(v.duration)?Math.floor(v.duration/60)+":"+String(Math.floor(v.duration%60)).padStart(2,"0"):"Không xác định";$("videoMeta").textContent=(s.video?s.video.name:"Video")+" · "+dur+" · "+v.videoWidth+" × "+v.videoHeight+" · xem trước "+wh[0]+" × "+wh[1];v.hidden=false;diagnose();if(s.refStats)renderFrame()});
$("videoPlayer").addEventListener("canplay",()=>{s.lastError="";diagnose();status("Video gốc đã sẵn sàng. Bố có thể phát, tua hoặc cập nhật khung hình.");if(s.refStats)renderFrame()});
$("videoPlayer").addEventListener("error",()=>{const code=$("videoPlayer").error&&$("videoPlayer").error.code,msg=code===3||code===4?"Safari không giải mã được video. Hãy thử MP4 H.264 SDR.":"Không thể mở video trên Safari.";s.lastError=msg;diagnose(msg);status(msg)});
$("videoPlayer").addEventListener("play",()=>{diagnose();startLoop()});$("videoPlayer").addEventListener("pause",()=>{stopLoop();renderFrame();diagnose()});$("videoPlayer").addEventListener("seeked",()=>{renderFrame();diagnose()});$("videoPlayer").addEventListener("timeupdate",()=>{if($("videoPlayer").paused)renderFrame();diagnose()});
function stopLoop(){if(s.raf)cancelAnimationFrame(s.raf);s.raf=0;const v=$("videoPlayer");if(s.frameCallback&&v.cancelVideoFrameCallback){v.cancelVideoFrameCallback(s.frameCallback);s.frameCallback=0}}
function startLoop(){stopLoop();s.lastPaint=0;const v=$("videoPlayer");if(typeof v.requestVideoFrameCallback==="function"){const tick=now=>{s.frameCallback=0;if(v.paused||v.ended)return;if(now-s.lastPaint>=120&&!s.isProcessing&&v.readyState>=2){renderFrame({playing:true});s.lastPaint=now}if(!v.paused&&!v.ended)s.frameCallback=v.requestVideoFrameCallback(tick)};s.frameCallback=v.requestVideoFrameCallback(tick);return}const tick=t=>{if(v.paused||v.ended){s.raf=0;return}if(t-s.lastPaint>=120&&!s.isProcessing){if(v.readyState>=2)renderFrame({playing:true});s.lastPaint=t}s.raf=requestAnimationFrame(tick)};s.raf=requestAnimationFrame(tick)}
function getFrame(maxEdge){const v=$("videoPlayer");if(s.mode==="image"&&s.sourceImage)return s.sourceImage.getContext("2d",{willReadFrequently:true}).getImageData(0,0,s.sourceImage.width,s.sourceImage.height);if(!v||v.readyState<2||v.videoWidth<=0)return null;const wh=fit(v.videoWidth,v.videoHeight,maxEdge||MAX_EDGE),c=canvas(wh[0],wh[1]),ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("Không tạo được canvas đọc video.");ctx.drawImage(v,0,0,wh[0],wh[1]);const im=ctx.getImageData(0,0,wh[0],wh[1]);release(c);return im}
function renderFrame(options){if(s.isProcessing)return;s.isProcessing=true;try{if(!s.refStats){status("Hãy chọn video màu mẫu hoặc ảnh màu mẫu trước.");return}const v=$("videoPlayer"),playing=!!(options&&options.playing);if(s.mode==="video"&&(!v||v.readyState<2||!v.videoWidth)){diagnose("Đang chờ video gốc có khung hình hợp lệ.");return}const frame=getFrame(playing?800:MAX_EDGE);if(!frame)return;const before=$("beforeCanvas"),after=$("afterCanvas"),comparison=$("comparison"),clip=$("afterClip"),w=frame.width,h=frame.height;for(const c of [before,after]){if(c.width!==w)c.width=w;if(c.height!==h)c.height=h}const bctx=before.getContext("2d",{willReadFrequently:true}),actx=after.getContext("2d",{willReadFrequently:true});bctx.putImageData(frame,0,0);let output,sourceStats,gains=[1,1,1],p=params();const source=new ImageData(new Uint8ClampedArray(frame.data),w,h);if($("autoBalance").checked)gains=balance(source);sourceStats=stats(source);output=transform(source,sourceStats,s.refStats,p);actx.putImageData(output,0,0);before.hidden=false;after.hidden=false;$("compareEmpty").hidden=true;$("compareRange").disabled=false;$("compareLine").hidden=false;clip.style.clipPath="inset(0 0 0 "+$("compareRange").value+"%)";$("resultBadge").textContent="ĐÃ ÁP MÀU · OUTPUT";const rect=comparison.getBoundingClientRect();for(const c of [before,after]){c.style.width=rect.width+"px";c.style.height=rect.height+"px"}if(!playing){s.lastStats={source:sourceStats,reference:s.refStats,params:p,autoBalance:$("autoBalance").checked,sourceGains:gains};$("exportButton").disabled=false;$("exportHaldButton").disabled=false}status("Đã cập nhật khung hình"+(s.mode==="video"&&Number.isFinite(v.currentTime)?" tại "+v.currentTime.toFixed(2)+" giây":"")+" · "+w+" × "+h+".");diagnose()}catch(e){console.error(e);s.lastError="Lỗi xem trước: "+(e.message||"không xác định");diagnose(s.lastError);status(s.lastError)}finally{s.isProcessing=false}}
$("updateFrameButton").addEventListener("click",()=>renderFrame());
$("playButton").addEventListener("click",async()=>{const v=$("videoPlayer");if(v.paused){try{await v.play()}catch(e){status("Safari không thể phát video. Hãy chạm nút phát trên trình phát.")}}else v.pause()});
$("videoPlayer").addEventListener("play",()=>{$("playButton").textContent="Ⅱ TẠM DỪNG"});$("videoPlayer").addEventListener("pause",()=>{$("playButton").textContent="▶ PHÁT"});
$("compareRange").addEventListener("input",()=>{$("afterClip").style.clipPath="inset(0 0 0 "+$("compareRange").value+"%)";$("compareLine").style.left=$("compareRange").value+"%"});
function updateLabels(){$("intensityValue").textContent=$("intensity").value+"%";$("saturationValue").textContent=$("saturation").value+"%";$("styleIntensityValue").textContent=$("styleIntensity").value+"%"}
function rerender(){updateLabels();invalidate();if($("videoPlayer").paused&&s.refStats&&(s.video||s.sourceImage))renderFrame()}
["intensity","saturation","styleIntensity","stylePreset"].forEach(id=>$(id).addEventListener(id==="stylePreset"?"change":"input",rerender));
$("autoBalance").addEventListener("change",()=>{if(s.reference)s.refStats=getReferenceStats();rerender()});
$("keepLuminance").addEventListener("change",()=>{updateProtectionState();rerender()});
$("luminanceProtection").addEventListener("input",()=>{$("luminanceProtectionValue").textContent=$("luminanceProtection").value+"%";rerender()});
function updateProtectionState(){const locked=$("keepLuminance").checked;$("luminanceProtection").disabled=!locked;$("luminanceState").textContent=locked?"GIỮ CẤU TRÚC SÁNG GỐC · "+$("luminanceProtection").value+"%":"CHO PHÉP STYLE ĐIỀU CHỈNH ĐỘ SÁNG"}
$("toneOnlyButton").addEventListener("click",()=>{$("keepLuminance").checked=true;$("luminanceProtection").value=96;$("luminanceProtectionValue").textContent="96%";$("autoBalance").checked=false;updateProtectionState();rerender();status("Đã bật chế độ ưu tiên màu, giữ cấu trúc sáng gốc.")});
const LUT_3D_SIZE=33;
function validateLutContext(snapshot){
 if(!snapshot)throw Error("Chưa có kết quả xem trước. Hãy nạp nguồn, reference và cập nhật khung hình trước khi xuất LUT.");
 const validTriplet=x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite);
 for(const key of ["source","reference"]){
  const item=snapshot[key];
  if(!item||!validTriplet(item.mean)||!validTriplet(item.std)||item.std.some(v=>v<0))throw Error("Thiếu hoặc sai thống kê màu "+key+". Hãy phân tích lại nguồn và reference.");
 }
 const p=snapshot.params;
 if(!p||!["intensity","protection","saturation","contrast"].every(k=>Number.isFinite(p[k])))throw Error("Thiếu thông số chỉnh màu hiện tại.");
 if(snapshot.autoBalance&&(!validTriplet(snapshot.sourceGains)||snapshot.sourceGains.some(v=>v<=0)))throw Error("Thiếu dữ liệu cân bằng màu hợp lệ.");
 return{ss:snapshot.source,rs:snapshot.reference,p,auto:!!snapshot.autoBalance,gains:snapshot.sourceGains||[1,1,1]};
}
function mappedLutRgb(r,g,b,ctx){
 const input=[r,g,b],balanced=ctx.auto?input.map((v,k)=>clamp(v*ctx.gains[k],0,255)):input;
 const rgb=mapPixel(balanced[0],balanced[1],balanced[2],ctx.ss,ctx.rs,ctx.p);
 if(!Array.isArray(rgb)||rgb.length!==3||!rgb.every(Number.isFinite))throw Error("LUT chứa giá trị RGB không hữu hạn.");
 const out=rgb.map(v=>clamp(v/255));
 if(!out.every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error("LUT chứa NaN, Infinity hoặc giá trị ngoài miền 0–1.");
 return out;
}
function downloadBlob(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
$("exportButton").addEventListener("click",()=>{
 try{
  const size=Number($("lutSize").value)||LUT_3D_SIZE;
  if(size!==17&&size!==33)throw Error("Kích thước LUT không được hỗ trợ.");
  const ctx=validateLutContext(s.lastStats),expected=size**3,header=[
   'TITLE "LisCine Video Style '+size+'"',
   "LUT_3D_SIZE "+size,
   "DOMAIN_MIN 0.0 0.0 0.0",
   "DOMAIN_MAX 1.0 1.0 1.0"
  ];
  const data=[];
  // .cube order: Blue outer, Green middle, Red inner. Red changes fastest.
  for(let blue=0;blue<size;blue++){
   for(let green=0;green<size;green++){
    for(let red=0;red<size;red++){
     const rgb=mappedLutRgb(red/(size-1)*255,green/(size-1)*255,blue/(size-1)*255,ctx);
     data.push(rgb.map(v=>v.toFixed(6)).join(" "));
    }
   }
  }
  if(data.length!==expected)throw Error("Nguồn LUT không đầy đủ: nhận "+data.length+" / "+expected+" bộ RGB. Không tự nội suy hoặc bù dữ liệu.");
  const rowPattern=/^(?:0|1)\.\d{6} (?:0|1)\.\d{6} (?:0|1)\.\d{6}$/;
  for(let i=0;i<data.length;i++){
   const row=data[i];
   if(!rowPattern.test(row)||row.split(" ").length!==3||row.split(" ").some(v=>!Number.isFinite(Number(v))||Number(v)<0||Number(v)>1))throw Error("Dữ liệu RGB không hợp lệ tại dòng LUT "+(i+1)+".");
  }
  const cubeText=header.join("\n")+"\n"+data.join("\n")+"\n";
  if(header.length!==4||header[0]!=='TITLE "LisCine Video Style '+size+'" ' .trim()||header[1]!=="LUT_3D_SIZE "+size||header[2]!=="DOMAIN_MIN 0.0 0.0 0.0"||header[3]!=="DOMAIN_MAX 1.0 1.0 1.0")throw Error("Header LUT không đúng chuẩn.");
  if(cubeText.charCodeAt(0)===0xFEFF||cubeText.includes("\r")||cubeText.startsWith("\n")||cubeText.includes("\n\n")||!cubeText.endsWith("\n")||cubeText.slice(0,-1).endsWith("\n"))throw Error("LUT có BOM, CR hoặc dòng trống đầu/cuối.");
  const lines=cubeText.slice(0,-1).split("\n");
  if(lines.length!==expected+4||lines.slice(4).length!==expected)throw Error("Tổng số dòng LUT sai: "+lines.length+"; cần "+(expected+4)+".");
  // Blob is intentionally created only after all content and line-count checks pass.
  const blob=new Blob([cubeText],{type:"application/octet-stream"});
  if(blob.size===0)throw Error("Tệp LUT rỗng.");
  downloadBlob(blob,size===33?"liscine33.cube":"liscine17.cube");
  status("Đã xuất "+(size===33?"liscine33.cube":"liscine17.cube")+" · "+expected.toLocaleString("en-US")+" bộ RGB hợp lệ · UTF-8 không BOM · LF.");
 }catch(e){console.error(e);status("Không thể xuất LUT: "+(e.message||"lỗi không xác định"))}
});
$("exportButton").disabled=true;
$("exportHaldButton").disabled=true;
$("exportHaldButton").addEventListener("click",async()=>{
 let c=null;
 try{
  const ctx=validateLutContext(s.lastStats),level=8,cubeSize=level*level,dimension=level*cubeSize,expected=cubeSize**3;
  status("Đang tạo HaldCLUT PNG 64³ (512 × 512 px)…");
  c=canvas(dimension,dimension);
  const g=c.getContext("2d",{willReadFrequently:true});
  if(!g)throw Error("Không tạo được canvas HaldCLUT.");
  const image=g.createImageData(dimension,dimension),pixels=image.data,samples=[[0,0,0],[cubeSize-1,cubeSize-1,cubeSize-1],[17,29,41]],sampleExpected=[];
  // HaldCLUT level 8: 8×8 tiles, each 64×64. Tile index is blue;
  // red advances across X, green down Y. This is the canonical RGB cube layout.
  let count=0;
  for(let blue=0;blue<cubeSize;blue++){
   for(let green=0;green<cubeSize;green++){
    for(let red=0;red<cubeSize;red++){
     const rgb=mappedLutRgb(red/(cubeSize-1)*255,green/(cubeSize-1)*255,blue/(cubeSize-1)*255,ctx);
     const x=(blue%level)*cubeSize+red,y=Math.floor(blue/level)*cubeSize+green,offset=(y*dimension+x)*4;
     const out=rgb.map(v=>Math.round(v*255));
     pixels[offset]=out[0];pixels[offset+1]=out[1];pixels[offset+2]=out[2];pixels[offset+3]=255;
     if(samples.some(q=>q[0]===red&&q[1]===green&&q[2]===blue))sampleExpected.push({x,y,rgba:out.concat(255)});
     count++;
    }
   }
  }
  if(count!==expected||pixels.length!==dimension*dimension*4)throw Error("Số điểm hoặc kích thước pixel HaldCLUT không đúng.");
  g.putImageData(image,0,0);
  if(c.width!==512||c.height!==512)throw Error("Kích thước HaldCLUT phải là 512 × 512 px.");
  const verify=g.getImageData(0,0,dimension,dimension).data;
  for(const q of sampleExpected){
   const o=(q.y*dimension+q.x)*4;
   for(let k=0;k<4;k++)if(verify[o+k]!==q.rgba[k])throw Error("Pixel mẫu HaldCLUT không khớp tại ("+q.x+","+q.y+").");
  }
  const blob=await new Promise(resolve=>c.toBlob(resolve,"image/png"));
  if(!blob||blob.type!=="image/png"||blob.size<100)throw Error("Không mã hóa được PNG HaldCLUT hợp lệ.");
  const bytes=new Uint8Array(await blob.slice(0,24).arrayBuffer()),signature=[137,80,78,71,13,10,26,10];
  if(signature.some((v,i)=>bytes[i]!==v))throw Error("PNG không có chữ ký hợp lệ.");
  const read32=i=>bytes[i]*0x1000000+(bytes[i+1]<<16)+(bytes[i+2]<<8)+bytes[i+3];
  if(read32(16)!==512||read32(20)!==512)throw Error("Kích thước IHDR PNG không phải 512 × 512.");
  downloadBlob(blob,"liscine-haldclut-64.png");
  status("Đã xuất HaldCLUT PNG · 512 × 512 px · 64³ điểm màu · pixel mẫu đã kiểm tra. Đây là LUT trung gian cho phần mềm hỗ trợ HaldCLUT, không xác nhận CapCut iPad nhập trực tiếp.");
 }catch(e){console.error(e);status("Không thể xuất HaldCLUT: "+(e.message||"lỗi không xác định"))}
 finally{if(c)release(c)}
});
updateLabels();updateProtectionState();$("luminanceProtectionValue").textContent=$("luminanceProtection").value+"%";diagnose();
window.addEventListener("pagehide",()=>{stopLoop();if(s.videoUrl)URL.revokeObjectURL(s.videoUrl);if(s.referenceUrl)URL.revokeObjectURL(s.referenceUrl)});
})();