(()=>{"use strict";
const $=id=>document.getElementById(id),MAX_EDGE=1280,SAMPLE_EDGE=420,EPS=1e-5;
const s={video:null,videoUrl:null,sourceFile:null,sourceQueue:[],activeSourceIndex:-1,whiteBalanceProfiles:new Map(),whiteBalanceProcessing:new Set(),whiteBalanceProfile:null,whiteBalanceEnabled:false,sourceFrameTimes:[],sourceImage:null,reference:null,refStats:null,refBalanceGains:[1,1,1],referenceUrl:null,referenceFile:null,sourceFrames:[],sourceStats:null,sourceGains:[1,1,1],whiteBalanceGains:[1,1,1],whiteBalanceEnabled:false,analysisToken:0,isAnalyzing:false,analysisPromise:null,analysisPromiseKey:null,analysisCompletedKey:null,analysisRunCount:0,previewSamples:[],lastLutAudit:null,raf:0,frameCallback:0,lastPaint:0,isProcessing:false,lastStats:null,mode:"video",lastError:"",webgl:null,webglProgram:null,webglVideoTexture:null,webglLutTexture:null,webglVao:null,webglError:"",webglLutKey:"",webglBypass:false,webglReady:false,maskEnabled:false,maskSegmenter:null,maskSegmenterPromise:null,maskDetector:null,maskDetectorPromise:null,maskVision:null,maskTracks:[],maskSubjectMasks:[],maskSelectedId:"background",maskNextTrackId:1,maskLastDetectAt:0,maskLastDetectTs:0,maskSettings:{},maskData:null,maskSoftData:null,maskWidth:0,maskHeight:0,maskRevision:0,maskUploadedRevision:-1,webglMaskTexture:null,maskLastError:""};
const clamp=(v,a=0,b=1)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):a;
const status=t=>{$("status").textContent=t};
function diagnose(error){const v=$("videoPlayer"),states=["Chưa có dữ liệu","Đã nhận thông tin","Có khung hình hiện tại","Có dữ liệu phát tiếp","Đủ dữ liệu phát"];$("diagFile").textContent=s.video?s.video.name:"Chưa";$("diagSize").textContent=v.videoWidth?v.videoWidth+" × "+v.videoHeight:"Chưa có";$("diagReady").textContent=v.readyState+" · "+(states[v.readyState]||"Không xác định");$("diagError").textContent=error||s.lastError||"Không có";$("playButton").disabled=!s.video||v.readyState<2;$("updateFrameButton").disabled=!s.video||v.readyState<2||!s.refStats}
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
function manualParams(){return{temperature:+$("manualTemperature").value/100,tint:+$("manualTint").value/100,saturation:+$("manualSaturation").value/100,exposure:+$("manualExposure").value,contrast:+$("manualContrast").value/100,highlights:+$("manualHighlights").value/100,shadows:+$("manualShadows").value/100}}
function applyManualAdjustments(rgb,m){if(!m||!(m.temperature||m.tint||m.saturation||m.exposure||m.contrast||m.highlights||m.shadows))return rgb;let c=rgb.map(v=>linear(v));const temp=m.temperature*.18,tint=m.tint*.14;c[0]*=1+temp;c[2]*=1-temp;c[1]*=1+tint;c[0]*=1-tint*.35;c[2]*=1-tint*.35;const exposure=Math.pow(2,m.exposure);c=c.map(v=>v*exposure);const contrast=1+m.contrast*.8;c=c.map(v=>(v-.18)*contrast+.18);const yc=.2126*c[0]+.7152*c[1]+.0722*c[2],hi=smoothstep(.28,.92,yc),sh=1-smoothstep(.04,.52,yc),toneFactor=1+m.highlights*.72*hi+m.shadows*.72*sh;c=c.map(v=>v*toneFactor);const sat=1+m.saturation;c=c.map(v=>yc+(v-yc)*sat);return c.map(v=>encode(clamp(v)))}
function transform(im,ss,rs,p,manual){const d=im.data,out=new Uint8ClampedArray(d.length),m=manual||manualParams();for(let i=0;i<d.length;i+=4){if(d[i+3]<1){out.set(d.subarray(i,i+4),i);continue}const rgb=applyManualAdjustments(mapPixel(d[i],d[i+1],d[i+2],ss,rs,p),m);out[i]=rgb[0];out[i+1]=rgb[1];out[i+2]=rgb[2];out[i+3]=d[i+3]}return new ImageData(out,im.width,im.height)}
function fit(w,h,max){const z=Math.min(1,(max||MAX_EDGE)/Math.max(w,h));return[Math.max(1,Math.round(w*z)),Math.max(1,Math.round(h*z))]}
function invalidate(){s.lastStats=null;$("exportButton").disabled=true;$("exportHaldButton").disabled=true;$("resultBadge").textContent="Chờ xem trước"}
function params(){const preset=$("stylePreset").value,base=preset==="cinema"?{sat:1.04,contrast:.82}:preset==="clean"?{sat:1.12,contrast:.38}:{sat:1,contrast:.48};return{intensity:+$("intensity").value/100,protection:$("keepLuminance").checked?(+$("luminanceProtection").value/100):0,saturation:base.sat*(+$("saturation").value/100),contrast:base.contrast*(+$("styleIntensity").value/100)}}
function formatFileSize(bytes){if(!Number.isFinite(bytes)||bytes<0)return "";if(bytes<1024*1024)return (bytes/1024).toFixed(0)+" KB";return (bytes/(1024*1024)).toFixed(1)+" MB"}
function showReferenceMeta(name,dimensions,count,size){$("referenceMeta").textContent=name+" · "+formatFileSize(size)}
function getReferenceStats(){if(!s.reference)return null;const im=new ImageData(new Uint8ClampedArray(s.reference.data),s.reference.width,s.reference.height);if($("autoBalance").checked)balance(im,s.refBalanceGains);return stats(im)}
async function loadReferenceImage(file){if(!file||!file.type.startsWith("image/"))return status("Vui lòng chọn ảnh màu mẫu hợp lệ.");let b;try{s.analysisToken++;s.isAnalyzing=false;s.referenceFile=null;status("Đang phân tích ảnh màu mẫu…");b=await createImageBitmap(file);const wh=fit(b.width,b.height,SAMPLE_EDGE),c=canvas(wh[0],wh[1]),ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(b,0,0,wh[0],wh[1]);b.close();b=null;s.reference=ctx.getImageData(0,0,wh[0],wh[1]);s.refBalanceGains=balanceGains(s.reference);s.refStats=getReferenceStats();$("referencePreview").src=URL.createObjectURL(await new Promise(resolve=>c.toBlob(resolve,"image/jpeg",.82)));$("referencePreview").hidden=false;$("referenceVideoPreview").hidden=true;$("referenceEmpty").hidden=true;showReferenceMeta(file.name,wh[0]+" × "+wh[1],0,file.size);release(c);invalidate();await maybeAutoProcess();status("Đã phân tích ảnh màu mẫu. Có thể xem trước áp style.")}catch(e){if(b)b.close();console.error(e);status("Không thể đọc ảnh màu mẫu. Hãy thử JPG, PNG hoặc WebP.")}}
function waitEvent(target,event){return new Promise((resolve,reject)=>{const done=()=>{clean();resolve()},fail=()=>{clean();reject(Error("Safari không đọc được video mẫu."))},clean=()=>{target.removeEventListener(event,done);target.removeEventListener("error",fail)};target.addEventListener(event,done,{once:true});target.addEventListener("error",fail,{once:true})})}
function referenceCrop(im){
 const d=im.data,w=im.width,h=im.height,blackRow=y=>{let dark=0,total=0;for(let x=0;x<w;x+=2){const i=(y*w+x)*4,r=d[i],g=d[i+1],b=d[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b);if(.2126*r+.7152*g+.0722*b<19&&mx-mn<17)dark++;total++}return total>0&&dark/total>.94};
 const blackCol=x=>{let dark=0,total=0;for(let y=0;y<h;y+=2){const i=(y*w+x)*4,r=d[i],g=d[i+1],b=d[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b);if(.2126*r+.7152*g+.0722*b<19&&mx-mn<17)dark++;total++}return total>0&&dark/total>.94};
 let top=Math.floor(h*(Number($("referenceCropTop").value)||0)/100),bottom=h-Math.floor(h*(Number($("referenceCropBottom").value)||0)/100),left=0,right=w;
 let n=0;while(top<Math.min(h*.18,bottom-h*.62)&&n++<Math.floor(h*.18)&&blackRow(top))top++;
 n=0;while(bottom>Math.max(top+h*.62,h*.82)&&n++<Math.floor(h*.18)&&blackRow(bottom-1))bottom--;
 n=0;while(left<w*.12&&n++<Math.floor(w*.12)&&blackCol(left))left++;
 n=0;while(right>w*.88&&n++<Math.floor(w*.12)&&blackCol(right-1))right--;
 if(bottom-top<Math.floor(h*.55)||right-left<Math.floor(w*.65))throw Error("Không tìm được vùng hình ảnh hợp lệ sau khi bỏ viền đen. Hãy giảm mức cắt mép.");
 const out=new ImageData(right-left,bottom-top);
 for(let y=top;y<bottom;y++){const from=(y*w+left)*4,to=(y-top)*(right-left)*4;out.data.set(d.subarray(from,from+(right-left)*4),to)}
 return out
}
function seekTo(video,time){
 if(Math.abs(video.currentTime-time)<.015&&video.readyState>=2)return Promise.resolve();
 const ready=waitEvent(video,"seeked");video.currentTime=time;return ready.then(async()=>{if(video.readyState<2)await waitEvent(video,"loadeddata")})
}
async function loadReferenceVideo(file){
 if(!file)return;
 const ext=(file.name.split(".").pop()||"").toLowerCase(),allowed=["mp4","mov","m4v","webm"];
 if(!file.type.startsWith("video/")&&!allowed.includes(ext))return status("Tệp video mẫu không đúng định dạng hỗ trợ.");
 let url;const v=document.createElement("video");
 try{
  s.analysisToken++;s.isAnalyzing=false;s.analysisCompletedKey=null;s.referenceFile=file;invalidate();status("Đang phân tích video mẫu…");
  url=URL.createObjectURL(file);v.muted=true;v.playsInline=true;v.preload="auto";v.src=url;
  const metadata=waitEvent(v,"loadedmetadata");v.load();await metadata;
  if(!Number.isFinite(v.duration)||v.duration<=0)throw Error("Video mẫu không có thời lượng hợp lệ.");
  const times=[.12,.31,.5,.69,.88].map(t=>Math.min(Math.max(.04,v.duration-.04),v.duration*t)),items=[];let dimensions="";
  for(const time of [...new Set(times)]){
   await seekTo(v,time);
   const wh=fit(v.videoWidth,v.videoHeight,SAMPLE_EDGE),cv=canvas(wh[0],wh[1]),ctx=cv.getContext("2d",{willReadFrequently:true});
   if(!ctx)throw Error("Không tạo được vùng đọc khung hình mẫu.");
   ctx.drawImage(v,0,0,wh[0],wh[1]);
   const trimmed=referenceCrop(ctx.getImageData(0,0,wh[0],wh[1])),sample=stats(trimmed);
   dimensions=wh[0]+" × "+wh[1];
   if(sample.mean[0]>=8)items.push(sample);
   release(cv)
  }
  if(items.length<2)throw Error("Chỉ còn "+items.length+" khung mẫu đủ sáng sau khi loại viền đen và khung quá tối. Cần ít nhất 2 khung hợp lệ.");
  s.refStats=combineStats(items);s.reference=null;s.refBalanceGains=[1,1,1];
  if(s.referenceUrl)URL.revokeObjectURL(s.referenceUrl);s.referenceUrl=url;url=null;
  $("referencePreview").hidden=true;$("referenceVideoPreview").src=s.referenceUrl;$("referenceVideoPreview").hidden=false;$("referenceVideoPreview").currentTime=0;$("referenceEmpty").hidden=true;
  showReferenceMeta(file.name,dimensions,items.length,file.size);invalidate();await maybeAutoProcess();
  status("Đã phân tích "+items.length+"/5 khung mẫu hợp lệ · đã lọc viền đen và khung quá tối.")
 }catch(e){console.error(e);s.refStats=null;invalidate();status("Lỗi phân tích video mẫu: "+(e.message||"Không đọc được video."))}
 finally{if(url)URL.revokeObjectURL(url);v.removeAttribute("src");v.load()}
}
function renderVideoQueue(){
 const list=$("videoQueue"),count=$("videoQueueCount");if(!list||!count)return;list.replaceChildren();count.textContent=s.sourceQueue.length+" video";
 if(!s.sourceQueue.length){const empty=document.createElement("p");empty.className="video-queue-empty";empty.textContent="Chưa có video. Bấm dấu cộng để thêm một hoặc nhiều video.";list.append(empty);renderPreviewVideoTabs();return}
 s.sourceQueue.forEach((file,index)=>{const row=document.createElement("div");row.className="video-queue-row"+(index===s.activeSourceIndex?" is-active":"");
 const select=document.createElement("button");select.type="button";select.className="video-queue-select";select.setAttribute("aria-pressed",index===s.activeSourceIndex?"true":"false");select.title="Xem trước "+file.name;
 const number=document.createElement("span");number.className="video-queue-number";number.textContent=String(index+1).padStart(2,"0");
 const name=document.createElement("span");name.className="video-queue-name";name.textContent=file.name;
 const size=document.createElement("small");size.className="video-queue-size";size.textContent=formatFileSize(file.size);
 const meta=document.createElement("span");meta.className="video-queue-meta";meta.append(name,size);select.append(number,meta);select.addEventListener("click",()=>{if(s.sourceFile!==file)setVideo(file)});
 const wb=document.createElement("span");wb.className="video-queue-wb";const wbState=s.whiteBalanceProfiles.get(file);if(s.whiteBalanceProcessing.has(file)){wb.classList.add("is-processing");wb.textContent="◌";wb.title="Đang cân bằng trắng và chỉnh sáng"}else if(wbState&&wbState.status==="done"){wb.classList.add("is-done");wb.textContent="✓";wb.title="Đã cân bằng trắng và chỉnh sáng"}else if(wbState&&wbState.status==="error"){wb.classList.add("is-error");wb.textContent="!";wb.title=wbState.message||"Cân bằng chưa hoàn tất"}else{wb.textContent="";wb.hidden=true;wb.title="Chưa cân bằng"}const remove=document.createElement("button");remove.type="button";remove.className="video-queue-remove";remove.textContent="×";remove.setAttribute("aria-label","Xóa "+file.name+" khỏi danh sách");remove.addEventListener("click",()=>removeQueuedVideo(index));row.append(select,wb,remove);list.append(row);
 });
 renderPreviewVideoTabs();
}
function renderPreviewVideoTabs(){
 const tabs=$("previewVideoTabs");if(!tabs)return;tabs.replaceChildren();
 s.sourceQueue.forEach((file,index)=>{
  const button=document.createElement("button");button.type="button";button.className="preview-video-tab"+(index===s.activeSourceIndex?" is-active":"");
  button.textContent=String(index+1);button.setAttribute("aria-label","Xem màu trước và sau của video "+(index+1)+": "+file.name);
  button.setAttribute("aria-pressed",index===s.activeSourceIndex?"true":"false");button.title="Video "+(index+1)+" · "+file.name;
  button.addEventListener("click",()=>{if(s.sourceFile!==file)setVideo(file)});
  tabs.append(button);
 });
 tabs.hidden=!s.sourceQueue.length;
}
function removeQueuedVideo(index){
 if(index<0||index>=s.sourceQueue.length)return;const wasActive=s.sourceQueue[index]===s.sourceFile;s.sourceQueue.splice(index,1);
 if(wasActive){const next=s.sourceQueue[Math.min(index,s.sourceQueue.length-1)];if(next){setVideo(next)}else{stopLoop();s.analysisToken++;s.isAnalyzing=false;s.analysisCompletedKey=null;const v=$("videoPlayer");v.pause();v.removeAttribute("src");v.load();if(s.videoUrl)URL.revokeObjectURL(s.videoUrl);s.videoUrl=null;s.video=null;s.sourceFile=null;s.activeSourceIndex=-1;s.sourceFrames=[];s.sourceStats=null;s.lastStats=null; s.mode="video";$("videoMeta").textContent="Chưa chọn video";$("playbackPlaceholder").hidden=false;$("playbackPlaceholder").textContent="Thêm video vào danh sách để xem trước";invalidate();diagnose();status("Danh sách video đã được làm trống.")}}
 else if(s.activeSourceIndex>index)s.activeSourceIndex--;
 renderVideoQueue();
}
function addVideos(files){
 const incoming=Array.from(files||[]),allowed=incoming.filter(file=>{const ext=(file.name.split(".").pop()||"").toLowerCase();return file.type.startsWith("video/")||["mp4","mov","m4v","webm"].includes(ext)});
 const invalid=incoming.length-allowed.length;let added=0;
 for(const file of allowed){if(s.sourceQueue.some(item=>item.name===file.name&&item.size===file.size&&item.lastModified===file.lastModified))continue;s.sourceQueue.push(file);added++}
 renderVideoQueue();if(invalid)status(invalid+" tệp không phải video đã được bỏ qua.");
 if(!s.sourceFile&&s.sourceQueue.length)setVideo(s.sourceQueue[0]);else if(added)status("Đã thêm "+added+" video vào danh sách. Chọn từng video để xem trước và áp màu.");else if(!invalid)status("Các video đã có trong danh sách.");
}
function setVideo(file){
 if(!file)return;
 s.activeSourceIndex=s.sourceQueue.indexOf(file);if(s.activeSourceIndex<0){s.sourceQueue.push(file);s.activeSourceIndex=s.sourceQueue.length-1}
 renderVideoQueue();
 const ext=(file.name.split(".").pop()||"").toLowerCase(),allowed=["mp4","mov","m4v","webm"];
 if(!file.type.startsWith("video/")&&!allowed.includes(ext)){status("Tệp không có định dạng video được hỗ trợ.");return}
 stopLoop();s.analysisToken++;s.isAnalyzing=false;s.analysisCompletedKey=null;s.sourceFile=file;s.sourceFrames=[];s.sourceFrameTimes=[];s.sourceStats=null;s.sourceGains=[1,1,1];const wbState=s.whiteBalanceProfiles.get(file);s.whiteBalanceProfile=wbState&&wbState.status==="done"?wbState.profile:null;s.whiteBalanceEnabled=!!s.whiteBalanceProfile;s.lastStats=null;
 const v=$("videoPlayer");v.pause();if(s.videoUrl)URL.revokeObjectURL(s.videoUrl);
 if(s.sourceImage){release(s.sourceImage);s.sourceImage=null}
 s.mode="video";s.maskData=null;s.maskSoftData=null;s.maskWidth=0;s.maskHeight=0;s.maskTracks=[];s.maskSubjectMasks=[];s.maskSelectedId="background";s.maskNextTrackId=1;s.maskSettings={};s.maskLastDetectAt=0;s.maskLastDetectTs=0;s.maskRevision++;s.maskUploadedRevision=-1;if(s.maskEnabled)$("maskStatus").textContent="Đang nhận video mới để tạo mặt nạ…";s.lastError="";s.videoUrl=URL.createObjectURL(file);s.video={name:file.name,size:file.size};updateWhiteBalanceUI();
 v.removeAttribute("src");v.src=s.videoUrl;v.hidden=false;v.muted=true;v.playsInline=true;v.setAttribute("playsinline","");v.preload="auto";
 $("videoEmpty").hidden=true;$("videoMeta").textContent=file.name+" · "+formatFileSize(file.size)+" · Đang nhận tệp…";invalidate();diagnose();v.load();status("Đã nhận video của tôi. Đang đọc thông tin video…")
}
async function loadStill(file){
 if(!file||!file.type.startsWith("image/"))return status("Vui lòng chọn ảnh gốc hợp lệ.");
 let b;try{b=await createImageBitmap(file);const wh=fit(b.width,b.height,MAX_EDGE),cv=canvas(wh[0],wh[1]);cv.getContext("2d").drawImage(b,0,0,wh[0],wh[1]);s.sourceImage=cv;s.mode="image";updateWhiteBalanceUI();$("videoPlayer").hidden=true;$("videoEmpty").hidden=false;$("videoEmpty").textContent="Đang dùng ảnh gốc để xem thử";$("videoMeta").textContent=file.name+" · "+formatFileSize(file.size);b.close();b=null;invalidate();if(s.refStats)renderFrame();status("Đã nạp ảnh gốc thử nghiệm.")}catch(e){if(b)b.close();status("Lỗi đọc ảnh gốc: "+(e.message||"Không thể đọc ảnh."))}
}
function rebuildSourceProfile(){
 if(!s.sourceFrames.length)return false;
 const perFrameGains=s.sourceFrames.map(im=>balanceGains(im));
 s.sourceGains=[0,1,2].map(k=>perFrameGains.reduce((sum,g)=>sum+g[k],0)/perFrameGains.length);
 const items=s.sourceFrames.map((im,i)=>{
  const copy=new ImageData(new Uint8ClampedArray(im.data),im.width,im.height);
  if(s.whiteBalanceProfile)applyWhiteBalanceCorrection(copy,getWhiteBalanceAt(s.sourceFrameTimes[i]||0));
  else if($("autoBalance").checked)balance(copy,s.sourceGains);
  return stats(copy)
 });
 s.sourceStats=combineStats(items);return true
}
const analysisFileIds=new WeakMap();let nextAnalysisFileId=1;
function analysisFileId(file){if(!file||typeof file!=="object")return"none";if(!analysisFileIds.has(file))analysisFileIds.set(file,nextAnalysisFileId++);return analysisFileIds.get(file)}
function currentAnalysisKey(){
 const reference=s.referenceFile||s.reference;
 return [analysisFileId(s.sourceFile),analysisFileId(reference),Number($("referenceCropTop").value)||0,Number($("referenceCropBottom").value)||0].join("|")
}
async function analyzeSourceVideo(){
 const v=$("videoPlayer");
 if(!s.video||!s.refStats||!v||v.readyState<2||!v.videoWidth||s.isAnalyzing)return;
 const key=currentAnalysisKey();
 if(s.analysisCompletedKey===key){console.info("[LisCine][ANALYSIS] SKIP already completed",key);return}
 if(s.analysisPromise&&s.analysisPromiseKey===key){console.info("[LisCine][ANALYSIS] SKIP duplicate request",key);return s.analysisPromise}
 const run=performSourceAnalysis();
 s.analysisPromise=run;s.analysisPromiseKey=key;
 try{await run}
 finally{
  if(s.analysisPromise===run){s.analysisPromise=null;s.analysisPromiseKey=null}
  if(key===currentAnalysisKey()){
   s.analysisCompletedKey=key;
   console.info("[LisCine][ANALYSIS] COMPLETE", "runs="+s.analysisRunCount, key, "success="+Boolean(s.sourceStats&&s.refStats))
  }
 }
}
async function performSourceAnalysis(){
 const v=$("videoPlayer");if(!s.video||!s.refStats||!v||v.readyState<2||!v.videoWidth||s.isAnalyzing)return;
 const token=++s.analysisToken,wasPaused=v.paused,originalTime=v.currentTime;s.analysisRunCount++;console.info("[LisCine][ANALYSIS] START #"+s.analysisRunCount,currentAnalysisKey());s.isAnalyzing=true;v.pause();s.sourceFrames=[];s.sourceStats=null;invalidate();
 try{
  status("Đang phân tích video của tôi… lấy mẫu nhiều khung hình.");
  if(!Number.isFinite(v.duration)||v.duration<=0)throw Error("Video của tôi không có thời lượng hợp lệ.");
  const times=[.08,.28,.5,.72,.92].map(t=>Math.min(Math.max(.03,v.duration-.03),v.duration*t)),frames=[];
  for(const time of [...new Set(times)]){
   if(token!==s.analysisToken)return;
   await seekTo(v,time);
   const wh=fit(v.videoWidth,v.videoHeight,SAMPLE_EDGE),cv=canvas(wh[0],wh[1]),ctx=cv.getContext("2d",{willReadFrequently:true});
   if(!ctx)throw Error("Không tạo được vùng đọc video của tôi.");
   ctx.drawImage(v,0,0,wh[0],wh[1]);frames.push(ctx.getImageData(0,0,wh[0],wh[1]));release(cv)
  }
  if(token!==s.analysisToken)return;
  if(frames.length<2)throw Error("Không đủ khung hình để tạo thống kê màu.");
  s.sourceFrames=frames;s.sourceFrameTimes=[...new Set(times)];
  if(!rebuildSourceProfile())throw Error("Không tạo được thống kê màu dùng chung.");
  status("Đã phân tích "+frames.length+" khung hình video của tôi. Đang dựng xem trước…");
 }catch(e){console.error(e);s.sourceFrames=[];s.sourceStats=null;invalidate();s.lastError="Lỗi phân tích video của tôi: "+(e.message||"Không xác định.");status(s.lastError)}
 finally{
  if(token===s.analysisToken){s.isAnalyzing=false;try{if(Number.isFinite(originalTime)&&Math.abs(v.currentTime-originalTime)>.02)await seekTo(v,originalTime)}catch(e){console.error(e);status("Đã phân tích nhưng không thể quay lại vị trí phát ban đầu: "+(e.message||"lỗi tua video."))}}
 }
 if(token===s.analysisToken&&s.sourceStats&&s.refStats){renderFrame();if(s.lastStats)prepareLutPlayback();$("playButton").disabled=false;status("Đã tự áp màu · thống kê chung từ "+s.sourceFrames.length+" khung hình video của tôi và video mẫu.");if(!wasPaused)try{await v.play()}catch(e){status("Đã phân tích xong. Chạm nút phát để tiếp tục video.")}}
}
async function maybeAutoProcess(){
 if(!s.refStats)return;
 if(s.mode==="image"&&s.sourceImage){renderFrame();return}
 if(s.video&&$("videoPlayer").readyState>=2)await analyzeSourceVideo();
}
$("pickVideoButton").addEventListener("click",()=>{const input=$("videoInput");input.value="";input.click()});
$("pickReferenceButton").addEventListener("click",()=>{const input=$("referenceVideoInput");input.value="";input.click()});
$("videoInput").addEventListener("change",e=>{const files=Array.from(e.target.files||[]);e.target.value="";if(files.length)addVideos(files)});
$("referenceInput").addEventListener("change",e=>loadReferenceImage(e.target.files[0]));
$("referenceVideoInput").addEventListener("change",e=>{const file=e.target.files&&e.target.files[0];e.target.value="";if(file)loadReferenceVideo(file)});
$("stillInput").addEventListener("change",e=>loadStill(e.target.files[0]));
$("videoPlayer").addEventListener("loadedmetadata",()=>{const v=$("videoPlayer"),wh=fit(v.videoWidth,v.videoHeight,MAX_EDGE),dur=Number.isFinite(v.duration)?Math.floor(v.duration/60)+":"+String(Math.floor(v.duration%60)).padStart(2,"0"):"Không xác định";$("videoMeta").textContent=(s.video?s.video.name:"Video")+" · "+formatFileSize(s.video?s.video.size:0);v.hidden=false;diagnose();maybeAutoProcess()});
$("videoPlayer").addEventListener("canplay",()=>{s.lastError="";diagnose();if(s.refStats)maybeAutoProcess();else status("Video của tôi đã sẵn sàng. Chọn video mẫu để tự phân tích và áp màu.")});
$("videoPlayer").addEventListener("error",()=>{const code=$("videoPlayer").error&&$("videoPlayer").error.code,msg=code===3||code===4?"Safari không giải mã được video. Hãy thử MP4 H.264 SDR.":"Không thể mở video trên Safari.";s.lastError=msg;diagnose(msg);status(msg)});
$("videoPlayer").addEventListener("play",()=>{diagnose();startLoop()});
$("videoPlayer").addEventListener("pause",()=>{stopLoop();if(!s.isAnalyzing)renderFrame();diagnose()});
$("videoPlayer").addEventListener("seeked",()=>{if(!s.isAnalyzing)renderFrame();diagnose()});
$("videoPlayer").addEventListener("timeupdate",()=>{if($("videoPlayer").paused&&!s.isAnalyzing)renderFrame();updatePlaybackTime();diagnose()});$("videoPlayer").addEventListener("durationchange",updatePlaybackTime);
function stopLoop(){if(s.raf)cancelAnimationFrame(s.raf);s.raf=0;const v=$("videoPlayer");if(s.frameCallback&&v.cancelVideoFrameCallback){v.cancelVideoFrameCallback(s.frameCallback);s.frameCallback=0}}
function startLoop(){stopLoop();s.lastPaint=0;const v=$("videoPlayer");if(typeof v.requestVideoFrameCallback==="function"){const tick=now=>{s.frameCallback=0;if(v.paused||v.ended)return;if(v.readyState>=2){drawLutVideoFrame();if(now-s.lastPaint>=120&&!s.isProcessing){renderFrame({playing:true});s.lastPaint=now}}if(!v.paused&&!v.ended)s.frameCallback=v.requestVideoFrameCallback(tick)};s.frameCallback=v.requestVideoFrameCallback(tick);return}const tick=t=>{if(v.paused||v.ended){s.raf=0;return}if(v.readyState>=2){drawLutVideoFrame();if(t-s.lastPaint>=120&&!s.isProcessing){renderFrame({playing:true});s.lastPaint=t}}s.raf=requestAnimationFrame(tick)};s.raf=requestAnimationFrame(tick)}

function updatePlaybackTime(){const v=$("videoPlayer"),fmt=t=>{if(!Number.isFinite(t)||t<0)return"00:00";return String(Math.floor(t/60)).padStart(2,"0")+":"+String(Math.floor(t%60)).padStart(2,"0")};$("previewCurrentTime").textContent=fmt(v.currentTime);$("previewDuration").textContent=fmt(v.duration);if(Number.isFinite(v.duration)&&v.duration>0&&!$("previewSeek").matches(":active"))$("previewSeek").value=String(Math.round(v.currentTime/v.duration*1000));$("previewSeek").disabled=!Number.isFinite(v.duration)||v.duration<=0}
function showNativeVideoFallback(message){s.webglReady=false;const v=$("videoPlayer");$("playbackFrame").classList.add("webgl-unavailable");$("videoLutCanvas").hidden=true;$("playbackPlaceholder").hidden=true;v.controls=true;v.hidden=false;v.muted=false;$("webglStatus").textContent=message+" Có thể phát bản gốc bằng trình phát thiết bị; không có xem trước LUT.";}
function compileWebGLShader(gl,type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(sh)||"Không biên dịch được bộ đổ bóng WebGL.";gl.deleteShader(sh);throw Error(msg)}return sh}
function initVideoLutWebGL(){
 if(s.webglReady)return true;if(s.webglError)return false;
 try{const cv=$("videoLutCanvas"),gl=cv.getContext("webgl2",{alpha:false,antialias:false,preserveDrawingBuffer:false,powerPreference:"high-performance"});
  if(!gl)throw Error("Thiết bị hoặc trình duyệt không hỗ trợ WebGL 2. Không thể xem trước LUT 33³ trên video.");
  if(gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)<33)throw Error("Thiết bị không hỗ trợ kết cấu LUT 3D kích thước 33³.");
  const vertex=`#version 300 es
precision highp float;out vec2 vUV;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vUV=p*0.5;gl_Position=vec4(p*2.0-1.0,0.0,1.0);}`;
  const fragment=`#version 300 es
precision highp float;precision highp sampler3D;uniform sampler2D uVideo;uniform sampler3D uLut;uniform sampler2D uMask;uniform int uLutSize;uniform bool uBypass;uniform bool uMaskEnabled;uniform bool uMaskBackground;uniform vec3 uPreBalance;uniform float uPreExposure;uniform float uMaskExposure;uniform float uMaskContrast;uniform float uMaskFeather;uniform float uMaskStrength;in vec2 vUV;out vec4 outColor;
vec3 lutSample(vec3 rgb){float n=float(uLutSize-1);vec3 p=clamp(rgb,0.0,1.0)*n;ivec3 lo=ivec3(floor(p));ivec3 hi=min(lo+ivec3(1),ivec3(uLutSize-1));vec3 f=fract(p);
vec3 c000=texelFetch(uLut,ivec3(lo.x,lo.y,lo.z),0).rgb;vec3 c100=texelFetch(uLut,ivec3(hi.x,lo.y,lo.z),0).rgb;vec3 c010=texelFetch(uLut,ivec3(lo.x,hi.y,lo.z),0).rgb;vec3 c110=texelFetch(uLut,ivec3(hi.x,hi.y,lo.z),0).rgb;
vec3 c001=texelFetch(uLut,ivec3(lo.x,lo.y,hi.z),0).rgb;vec3 c101=texelFetch(uLut,ivec3(hi.x,lo.y,hi.z),0).rgb;vec3 c011=texelFetch(uLut,ivec3(lo.x,hi.y,hi.z),0).rgb;vec3 c111=texelFetch(uLut,ivec3(hi.x,hi.y,hi.z),0).rgb;
return mix(mix(mix(c000,c100,f.x),mix(c010,c110,f.x),f.y),mix(mix(c001,c101,f.x),mix(c011,c111,f.x),f.y),f.z);}
vec3 srgbToLinear(vec3 c){return mix(c/12.92,pow((c+0.055)/1.055,vec3(2.4)),step(vec3(0.04045),c));}
vec3 linearToSrgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(0.0)),vec3(1.0/2.4))-0.055,step(vec3(0.0031308),c));}
void main(){vec4 src=texture(uVideo,vUV);vec3 pre=src.rgb;if(!uBypass){vec3 lin=srgbToLinear(src.rgb)*uPreBalance*exp2(uPreExposure);pre=linearToSrgb(clamp(lin,0.0,1.0));}vec3 graded=uBypass?src.rgb:lutSample(pre);if(uMaskEnabled&&!uBypass){float m=texture(uMask,vUV).r;float person=smoothstep(0.5-uMaskFeather,0.5+uMaskFeather,m);float region=uMaskBackground?1.0-person:person;float amount=region*uMaskStrength;vec3 lin=srgbToLinear(graded)*exp2(uMaskExposure);float lum=dot(lin,vec3(0.2126,0.7152,0.0722));lin=vec3(lum)+(lin-vec3(lum))*(1.0+uMaskContrast*0.65);vec3 local=linearToSrgb(max(lin,vec3(0.0)));graded=mix(graded,local,amount);}outColor=vec4(graded,src.a);}`;
  const vs=compileWebGLShader(gl,gl.VERTEX_SHADER,vertex),fs=compileWebGLShader(gl,gl.FRAGMENT_SHADER,fragment),program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||"Không liên kết được chương trình WebGL.");
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);const vt=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,vt);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const mt=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,mt);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,1,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array([0]));
  const lt=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_3D,lt);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_WRAP_R,gl.CLAMP_TO_EDGE);
  gl.useProgram(program);gl.uniform1i(gl.getUniformLocation(program,"uVideo"),0);gl.uniform1i(gl.getUniformLocation(program,"uLut"),1);gl.uniform1i(gl.getUniformLocation(program,"uMask"),2);gl.uniform1i(gl.getUniformLocation(program,"uLutSize"),33);
  s.webgl=gl;s.webglProgram=program;s.webglVideoTexture=vt;s.webglLutTexture=lt;s.webglMaskTexture=mt;s.webglVao=vao;s.webglReady=true;s.maskUploadedRevision=-1;cv.hidden=false;$("playbackPlaceholder").hidden=true;$("webglStatus").textContent="WebGL 2 sẵn sàng. LUT 33³ dùng cùng dữ liệu sáu chữ số với tệp .cube.";return true;
 }catch(e){s.webglError=e.message||"Không khởi tạo được WebGL 2.";showNativeVideoFallback(s.webglError);return false}
}
function syncWebGLLut(snapshot){if(!s.webglReady||!snapshot)return false;const n=Number($("lutSize").value)||33,key=JSON.stringify([snapshot.source,snapshot.reference,snapshot.params,snapshot.autoBalance,snapshot.sourceGains,n]);if(key===s.webglLutKey)return true;
try{if(n!==17&&n!==33)throw Error("Kích thước LUT xem trước không được hỗ trợ.");const ctx=validateLutContext(snapshot),data=new Float32Array(n*n*n*4);let i=0;for(let b=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++){const rgb=mappedLutRgb(r/(n-1)*255,g/(n-1)*255,b/(n-1)*255,ctx).map(v=>Number(v.toFixed(6)));data[i++]=rgb[0];data[i++]=rgb[1];data[i++]=rgb[2];data[i++]=1}
const gl=s.webgl;gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_3D,s.webglLutTexture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA32F,n,n,n,0,gl.RGBA,gl.FLOAT,data);gl.uniform1i(gl.getUniformLocation(s.webglProgram,"uLutSize"),n);const err=gl.getError();if(err!==gl.NO_ERROR)throw Error("Không thể nạp LUT "+n+"³ vào GPU (mã WebGL "+err+").");s.webglLutKey=key;$("webglStatus").textContent="Đang xem toàn bộ video bằng LUT "+n+"³ · cùng dữ liệu với tệp .cube.";return true}catch(e){s.webglError=e.message||"Không thể tạo LUT xem trước.";showNativeVideoFallback(s.webglError);status(s.webglError);return false}}
function drawLutVideoFrame(){const gl=s.webgl,v=$("videoPlayer"),cv=$("videoLutCanvas");if(!s.webglReady||!gl||!v||v.readyState<2||!v.videoWidth||!s.lastStats)return;if(!syncWebGLLut(s.lastStats))return;
try{const wh=fit(v.videoWidth,v.videoHeight,1920);if(cv.width!==wh[0]||cv.height!==wh[1]){cv.width=wh[0];cv.height=wh[1]}gl.viewport(0,0,cv.width,cv.height);gl.useProgram(s.webglProgram);gl.bindVertexArray(s.webglVao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,s.webglVideoTexture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,1);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,v);uploadMaskTexture();const pre=s.whiteBalanceProfile?getWhiteBalanceAt(v.currentTime):{gains:[1,1,1],exposure:0};gl.uniform3fv(gl.getUniformLocation(s.webglProgram,"uPreBalance"),pre.gains);gl.uniform1f(gl.getUniformLocation(s.webglProgram,"uPreExposure"),pre.exposure);gl.uniform1i(gl.getUniformLocation(s.webglProgram,"uBypass"),s.webglBypass?1:0);gl.uniform1i(gl.getUniformLocation(s.webglProgram,"uMaskEnabled"),s.maskEnabled&&!!s.maskSoftData?1:0);gl.uniform1i(gl.getUniformLocation(s.webglProgram,"uMaskBackground"),0);gl.uniform1f(gl.getUniformLocation(s.webglProgram,"uMaskExposure"),Number($("maskExposure").value));gl.uniform1f(gl.getUniformLocation(s.webglProgram,"uMaskContrast"),Number($("maskContrast").value)/100);gl.uniform1f(gl.getUniformLocation(s.webglProgram,"uMaskFeather"),Number($("maskFeather").value)/100*.22+.015);gl.uniform1f(gl.getUniformLocation(s.webglProgram,"uMaskStrength"),Number($("maskStrength").value)/100);gl.drawArrays(gl.TRIANGLES,0,3)}catch(e){s.webglError=e.message||"Lỗi khi xử lý video bằng WebGL.";showNativeVideoFallback(s.webglError);status(s.webglError)}}
function prepareLutPlayback(){if(s.mode!=="video"||!s.video||!s.refStats||!s.sourceStats){status("Hãy chọn video của bạn và video màu mẫu, rồi chờ phân tích hoàn tất.");return false}if(!s.lastStats){renderFrame();if(!s.lastStats){status("Chưa có dữ liệu màu để tạo LUT xem trước.");return false}}if(!initVideoLutWebGL())return false;if(!syncWebGLLut(s.lastStats))return false;drawLutVideoFrame();$("originalHoldButton").disabled=false;$("previewSeek").disabled=false;return true}
async function ensurePersonMaskSegmenter(){
 if(s.maskSegmenter)return s.maskSegmenter;if(s.maskSegmenterPromise)return s.maskSegmenterPromise;
 s.maskSegmenterPromise=(async()=>{
  const visionModule=await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs");
  const vision=await visionModule.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
  const model="https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite";
  const segmenter=await visionModule.ImageSegmenter.createFromOptions(vision,{baseOptions:{modelAssetPath:model,delegate:"CPU"},runningMode:"VIDEO",outputCategoryMask:true,outputConfidenceMasks:false});
  s.maskSegmenter=segmenter;s.maskVision=vision;s.maskVisionModule=visionModule;return segmenter;
 })().catch(error=>{s.maskSegmenterPromise=null;throw error});return s.maskSegmenterPromise;
}
async function ensurePersonDetector(){
 if(s.maskDetector)return s.maskDetector;if(s.maskDetectorPromise)return s.maskDetectorPromise;
 s.maskDetectorPromise=(async()=>{
  const module=s.maskVisionModule||await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs");
  const vision=s.maskVision||await module.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
  const model="https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float32/1/efficientdet_lite0.tflite";
  let detector;try{detector=await module.ObjectDetector.createFromOptions(vision,{baseOptions:{modelAssetPath:model,delegate:"GPU"},runningMode:"VIDEO",scoreThreshold:0.35,maxResults:6})}
  catch(e){console.warn("[LisCine][MASK] GPU detector fallback",e);detector=await module.ObjectDetector.createFromOptions(vision,{baseOptions:{modelAssetPath:model,delegate:"CPU"},runningMode:"VIDEO",scoreThreshold:0.35,maxResults:6})}
  s.maskDetector=detector;return detector;
 })().catch(e=>{s.maskDetectorPromise=null;throw e});return s.maskDetectorPromise;
}
function maskIoU(a,b){const x=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)),y=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)),inter=x*y,u=a.w*a.h+b.w*b.h-inter;return u?inter/u:0}
function updateMaskTracks(video){
 const now=performance.now();if(!s.maskDetector||now-s.maskLastDetectAt<350)return;s.maskLastDetectAt=now;
 try{
  const ts=Math.max(s.maskLastDetectTs+1,Math.round(now));s.maskLastDetectTs=ts;
  const ds=(s.maskDetector.detectForVideo(video,ts).detections||[]).map(d=>{
   const p=(d.categories||[]).find(c=>String(c.categoryName||"").toLowerCase()==="person"),b=d.boundingBox;
   return p&&p.score>=.35&&b?{x:clamp(b.originX/video.videoWidth),y:clamp(b.originY/video.videoHeight),w:clamp(b.width/video.videoWidth),h:clamp(b.height/video.videoHeight),score:p.score}:null;
  }).filter(Boolean).sort((a,b)=>b.w*b.h-a.w*a.h).slice(0,6);
  const used=new Set();
  for(const d of ds){let bi=-1,bv=.18;for(let i=0;i<s.maskTracks.length;i++)if(!used.has(i)){const q=maskIoU(d,s.maskTracks[i].box);if(q>bv){bv=q;bi=i}}
   if(bi>=0){const t=s.maskTracks[bi];used.add(bi);t.box=d;t.lastSeen=now;t.score=d.score}
   else if(s.maskTracks.length<6)s.maskTracks.push({id:"p"+s.maskNextTrackId++,box:d,lastSeen:now,score:d.score});
  }
  s.maskTracks=s.maskTracks.filter(t=>now-t.lastSeen<2200).slice(0,6);
 }catch(e){s.maskLastError=e.message||"Lỗi phát hiện chủ thể";console.error("[MASK_DETECT]",e)}
}
function updateMaskSelector(){
 const el=$("maskTarget"),old=s.maskSelectedId,opts=[{id:"background",label:"Background"}];
 s.maskTracks.slice().sort((a,b)=>Number(a.id.slice(1))-Number(b.id.slice(1))).forEach((t,i)=>opts.push({id:t.id,label:i===0?"Chủ thể chính":"Chủ thể "+(i+1)}));
 el.replaceChildren(...opts.map(o=>{const n=document.createElement("option");n.value=o.id;n.textContent=o.label;return n}));
 el.value=opts.some(o=>o.id===old)?old:"background";s.maskSelectedId=el.value;
 $("maskStatus").textContent="Đã phát hiện "+s.maskTracks.length+" chủ thể · đang chọn "+el.options[el.selectedIndex].text+".";
}
function buildInstanceMasks(raw,w,h){
 const tracks=s.maskTracks,items=tracks.map(t=>({id:t.id,data:new Uint8Array(w*h)}));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(raw[i]!==1)continue;const nx=(x+.5)/w,ny=(y+.5)/h;let best=-1,dist=1e9;
  for(let k=0;k<tracks.length;k++){const b=tracks[k].box;if(nx<b.x||nx>b.x+b.w||ny<b.y||ny>b.y+b.h)continue;const dx=(nx-b.x-b.w/2)/Math.max(.01,b.w),dy=(ny-b.y-b.h/2)/Math.max(.01,b.h),d=dx*dx+dy*dy;if(d<dist){dist=d;best=k}}
  if(best>=0)items[best].data[i]=255;
 }
 const union=new Uint8Array(w*h);for(const it of items)for(let i=0;i<union.length;i++)if(it.data[i])union[i]=255;
 const bg=new Uint8Array(w*h);for(let i=0;i<bg.length;i++)bg[i]=255-union[i];items.push({id:"background",data:bg});
 s.maskSubjectMasks=items;s.maskWidth=w;s.maskHeight=h;const chosen=items.find(x=>x.id===s.maskSelectedId)||items[items.length-1];s.maskData=chosen.data;s.maskSoftData=chosen.data;s.maskRevision++;updateMaskSelector();
}
function selectMaskSubject(id){
 saveMaskSettings();s.maskSelectedId=id;const item=s.maskSubjectMasks.find(x=>x.id===id);if(item){s.maskData=item.data;s.maskSoftData=item.data;s.maskRevision++}loadMaskSettings();updateMaskLabels();if(s.webglReady)drawLutVideoFrame();if(s.sourceStats&&s.refStats&&!s.isAnalyzing)renderFrame({playing:!$("videoPlayer").paused});
}
function saveMaskSettings(){s.maskSettings[s.maskSelectedId]={exposure:$("maskExposure").value,contrast:$("maskContrast").value,feather:$("maskFeather").value,strength:$("maskStrength").value}}
function loadMaskSettings(){const v=s.maskSettings[s.maskSelectedId]||{exposure:"-0.4",contrast:"18",feather:"45",strength:"80"};$("maskExposure").value=v.exposure;$("maskContrast").value=v.contrast;$("maskFeather").value=v.feather;$("maskStrength").value=v.strength}
function softenPersonMask(data,width,height){
 const out=new Uint8Array(data.length);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let total=0,count=0;
  for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
   const xx=x+ox,yy=y+oy;if(xx<0||yy<0||xx>=width||yy>=height)continue;
   total+=data[yy*width+xx]===1?255:0;count++;
  }
  out[y*width+x]=Math.round(total/Math.max(1,count));
 }
 return out;
}
function updatePersonMask(video){
 if(!s.maskEnabled||!s.maskSegmenter||!video||video.readyState<2||!video.videoWidth)return false;
 try{updateMaskTracks(video);let received=false;
  s.maskSegmenter.segmentForVideo(video,Math.max(1,Math.round(performance.now())),result=>{
   const mask=result&&result.categoryMask;if(!mask)throw Error("Mô hình không trả về mặt nạ phân vùng.");
   const raw=mask.getAsUint8Array(),w=mask.width||144,h=mask.height||256;if(!raw||raw.length!==w*h)throw Error("Kích thước mặt nạ AI không hợp lệ.");
   buildInstanceMasks(raw,w,h);received=true;if(typeof mask.close==="function")mask.close();
  });return received;
 }catch(error){s.maskLastError=error.message||"Không thể tạo mặt nạ AI.";$("maskStatus").textContent="Lỗi AI Mask: "+s.maskLastError;console.error("[LisCine][MASK]",error);return false}
}
function maskBlendAt(mask,x,y,width,height){
 if(!mask||!mask.data||!mask.width||!mask.height)return 0;
 const mx=Math.min(mask.width-1,Math.max(0,Math.floor(x/width*mask.width))),my=Math.min(mask.height-1,Math.max(0,Math.floor(y/height*mask.height)));
 let alpha=mask.data[my*mask.width+mx]/255;
 const feather=Number($("maskFeather").value)/100*.22+.015;
 alpha=smoothstep(.5-feather,.5+feather,alpha);
 return alpha;
}
function applyMaskAdjustments(image,mask){
 if(!s.maskEnabled||!mask||!mask.data)return image;
 const d=image.data,w=image.width,h=image.height,strength=Number($("maskStrength").value)/100;
 if(strength<=0)return image;
 const ev=Number($("maskExposure").value),contrast=1+Number($("maskContrast").value)/100*.65,exposure=Math.pow(2,ev);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const amount=maskBlendAt(mask,x,y,w,h)*strength;if(amount<=.001)continue;
  const i=(y*w+x)*4,r=linear(d[i]),g=linear(d[i+1]),b=linear(d[i+2]);
  const yy=.2126*r+.7152*g+.0722*b;
  const adjusted=[r,g,b].map(v=>clamp((v*exposure-.18)*contrast+.18));
  for(let k=0;k<3;k++){const value=[r,g,b][k]*(1-amount)+adjusted[k]*amount;d[i+k]=Math.round(encode(value))}
 }
 return image;
}
function uploadMaskTexture(){
 if(!s.webglReady||!s.webglMaskTexture||!s.maskSoftData||s.maskUploadedRevision===s.maskRevision)return;
 const gl=s.webgl,src=s.maskSoftData,w=s.maskWidth,h=s.maskHeight,flipped=new Uint8Array(src.length);
 for(let y=0;y<h;y++)flipped.set(src.subarray(y*w,(y+1)*w),(h-1-y)*w);
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,s.webglMaskTexture);
 gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,w,h,0,gl.RED,gl.UNSIGNED_BYTE,flipped);
 s.maskUploadedRevision=s.maskRevision;
}
function getFrame(maxEdge){const v=$("videoPlayer");if(s.mode==="image"&&s.sourceImage)return s.sourceImage.getContext("2d",{willReadFrequently:true}).getImageData(0,0,s.sourceImage.width,s.sourceImage.height);if(!v||v.readyState<2||v.videoWidth<=0)return null;const wh=fit(v.videoWidth,v.videoHeight,maxEdge||MAX_EDGE),c=canvas(wh[0],wh[1]),ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("Không tạo được canvas đọc video.");ctx.drawImage(v,0,0,wh[0],wh[1]);const im=ctx.getImageData(0,0,wh[0],wh[1]);release(c);return im}
function renderFrame(options){
 if(s.isProcessing||s.isAnalyzing)return;s.isProcessing=true;
 try{
  if(!s.refStats){status("Hãy chọn video mẫu trước.");return}
  const v=$("videoPlayer"),playing=!!(options&&options.playing);
  if(s.mode==="video"&&(!v||v.readyState<2||!v.videoWidth)){diagnose("Đang chờ video của tôi có khung hình hợp lệ.");return}
  if(s.mode==="video"&&!s.sourceStats){status("Đang phân tích video của tôi…");return}
  const frame=getFrame(playing?800:MAX_EDGE);if(!frame)return;
  const before=$("beforeCanvas"),after=$("afterCanvas"),comparison=$("comparison"),clip=$("afterClip"),w=frame.width,h=frame.height;
  for(const cv of [before,after]){if(cv.width!==w)cv.width=w;if(cv.height!==h)cv.height=h}
  const bctx=before.getContext("2d",{willReadFrequently:true}),actx=after.getContext("2d",{willReadFrequently:true});bctx.putImageData(frame,0,0);
  if(s.maskEnabled&&s.mode==="video"&&s.maskSegmenter)updatePersonMask(v);
  const p=params(),source=new ImageData(new Uint8ClampedArray(frame.data),w,h),gains=s.mode==="video"?s.sourceGains:[1,1,1];
  if(s.mode==="video"&&s.whiteBalanceProfile)applyWhiteBalanceCorrection(source,getWhiteBalanceAt(v.currentTime));else if($("autoBalance").checked)balance(source,gains);
  const sourceStats=s.mode==="video"?s.sourceStats:stats(source),manual=manualParams(),output=transform(source,sourceStats,s.refStats,p,manual);
  if(s.maskEnabled&&s.mode==="video"&&s.maskSoftData)applyMaskAdjustments(output,{data:s.maskSoftData,width:s.maskWidth,height:s.maskHeight});
  actx.putImageData(output,0,0);before.hidden=false;after.hidden=false;$("compareEmpty").hidden=true;$("compareRange").disabled=false;$("compareLine").hidden=false;
  clip.style.clipPath="inset(0 0 0 "+$("compareRange").value+"%)";$("resultBadge").textContent="Đã áp dụng LUT màu";
  const rect=comparison.getBoundingClientRect();for(const cv of [before,after]){cv.style.width=rect.width+"px";cv.style.height=rect.height+"px"}
  const sample=[];for(let gy=0;gy<5;gy++)for(let gx=0;gx<5;gx++){const x=Math.min(w-1,Math.floor((gx+.5)*w/5)),y=Math.min(h-1,Math.floor((gy+.5)*h/5)),i=(y*w+x)*4;sample.push([source.data[i],source.data[i+1],source.data[i+2]])}s.previewSamples=sample;
  s.lastStats={source:sourceStats,reference:s.refStats,params:p,autoBalance:$("autoBalance").checked&&!s.whiteBalanceProfile,sourceGains:gains,manual};if(s.webglReady)syncWebGLLut(s.lastStats);if(s.webglReady)drawLutVideoFrame();
  $("exportButton").disabled=false;$("exportHaldButton").disabled=false;
  if(!playing)status("Đã tự áp màu · "+(s.mode==="video"?"LUT thống nhất cho toàn video":"ảnh gốc thử nghiệm")+" · "+w+" × "+h+".");
  diagnose()
 }catch(e){console.error(e);s.lastError="Lỗi xem trước: "+(e.message||"không xác định");diagnose(s.lastError);status(s.lastError)}
 finally{s.isProcessing=false}
}

$("updateFrameButton").addEventListener("click",()=>maybeAutoProcess());
$("playButton").addEventListener("click",()=>{const v=$("videoPlayer");if(v.paused){const ready=prepareLutPlayback();v.muted=false;if(!ready&&s.webglError){const p=v.play();if(p&&p.catch)p.catch(()=>status("Trình duyệt không thể phát video nguồn."));return}if(!ready)return;const p=v.play();if(p&&p.catch)p.catch(()=>status("Safari không thể phát video. Hãy chạm lại nút phát."))}else v.pause()});
function setPreviewPlaybackView(show){const box=$("comparison"),frame=$("playbackFrame");if(show){frame.hidden=false;box.classList.add("is-playback-view")}else if(document.fullscreenElement!==box){frame.hidden=true;box.classList.remove("is-playback-view")}}
$("videoPlayer").addEventListener("play",()=>{$("playButton").textContent="Ⅱ Tạm dừng";setPreviewPlaybackView(true)});
$("videoPlayer").addEventListener("pause",()=>{$("playButton").textContent="▶ Phát";setPreviewPlaybackView(false)});
document.addEventListener("fullscreenchange",()=>{if(document.fullscreenElement!==$("comparison")&&$("videoPlayer").paused)setPreviewPlaybackView(false)});
document.addEventListener("webkitfullscreenchange",()=>{if(!document.webkitFullscreenElement&&$("videoPlayer").paused)setPreviewPlaybackView(false)});
const previewScrollRail=$("previewScrollRail"),previewScrollThumb=$("previewScrollThumb");
function syncPreviewScrollRail(){
 if(!previewScrollRail||!previewScrollThumb)return;
 const doc=document.documentElement,maxScroll=Math.max(0,doc.scrollHeight-window.innerHeight),trackHeight=previewScrollRail.clientHeight;
 if(trackHeight<=0)return;
 const thumbHeight=maxScroll>2?Math.min(trackHeight,Math.max(44,trackHeight*window.innerHeight/doc.scrollHeight)):trackHeight;
 const maxThumb= Math.max(0,trackHeight-thumbHeight),progress=maxScroll>0?window.scrollY/maxScroll:0;
 previewScrollThumb.style.height=thumbHeight+"px";
 previewScrollThumb.style.transform="translateY("+Math.max(0,Math.min(maxThumb,progress*maxThumb))+"px)";
 previewScrollRail.hidden=maxScroll<=2;
 previewScrollRail.setAttribute("aria-valuemin","0");
 previewScrollRail.setAttribute("aria-valuemax",String(Math.round(maxScroll)));
 previewScrollRail.setAttribute("aria-valuenow",String(Math.round(window.scrollY)));
}
function scrollPageFromRail(clientY,centerThumb){
 const rect=previewScrollRail.getBoundingClientRect(),track=previewScrollRail.clientHeight,thumb=previewScrollThumb.offsetHeight;
 const maxScroll=Math.max(0,document.documentElement.scrollHeight-window.innerHeight),maxThumb=Math.max(1,track-thumb);
 const local=clientY-rect.top-(centerThumb?thumb/2:previewRailStartY);
 window.scrollTo({top:Math.max(0,Math.min(maxScroll,local/maxThumb*maxScroll)),behavior:"auto"});
}
previewScrollThumb.addEventListener("pointerdown",event=>{
 event.preventDefault();previewRailDragging=true;previewRailStartY=event.clientY-previewScrollThumb.getBoundingClientRect().top;previewRailStartScroll=window.scrollY;
 previewScrollThumb.classList.add("is-dragging");previewScrollThumb.setPointerCapture(event.pointerId);
});
previewScrollThumb.addEventListener("pointermove",event=>{
 if(!previewRailDragging)return;
 const rect=previewScrollRail.getBoundingClientRect(),track=previewScrollRail.clientHeight,thumb=previewScrollThumb.offsetHeight;
 const maxScroll=Math.max(0,document.documentElement.scrollHeight-window.innerHeight),maxThumb=Math.max(1,track-thumb);
 const top=Math.max(0,Math.min(maxThumb,event.clientY-rect.top-previewRailStartY));
 window.scrollTo({top:top/maxThumb*maxScroll,behavior:"auto"});
});
function endPreviewRailDrag(){previewRailDragging=false;previewScrollThumb.classList.remove("is-dragging")}
["pointerup","pointercancel","lostpointercapture"].forEach(name=>previewScrollThumb.addEventListener(name,endPreviewRailDrag));
previewScrollRail.addEventListener("pointerdown",event=>{
 if(event.target===previewScrollThumb)return;
 event.preventDefault();const rect=previewScrollRail.getBoundingClientRect(),track=previewScrollRail.clientHeight,thumb=previewScrollThumb.offsetHeight;
 const maxScroll=Math.max(0,document.documentElement.scrollHeight-window.innerHeight),maxThumb=Math.max(1,track-thumb);
 const top=Math.max(0,Math.min(maxThumb,event.clientY-rect.top-thumb/2));
 window.scrollTo({top:top/maxThumb*maxScroll,behavior:"auto"});
});
previewScrollRail.addEventListener("keydown",event=>{
 const step=event.key==="PageDown"||event.key==="PageUp"?window.innerHeight*.85:120;
 if(event.key==="ArrowDown"||event.key==="PageDown"){event.preventDefault();window.scrollBy({top:step,behavior:"auto"})}
 else if(event.key==="ArrowUp"||event.key==="PageUp"){event.preventDefault();window.scrollBy({top:-step,behavior:"auto"})}
 else if(event.key==="Home"){event.preventDefault();window.scrollTo({top:0,behavior:"auto"})}
 else if(event.key==="End"){event.preventDefault();window.scrollTo({top:document.documentElement.scrollHeight,behavior:"auto"})}
});
window.addEventListener("scroll",syncPreviewScrollRail,{passive:true});
window.addEventListener("resize",syncPreviewScrollRail);

if("ResizeObserver" in window)new ResizeObserver(syncPreviewScrollRail).observe(document.body);
syncPreviewScrollRail();


function updateMaskLabels(){
 $("maskExposureValue").textContent=(Number($("maskExposure").value)>0?"+":"")+Number($("maskExposure").value).toFixed(1)+" EV";
 $("maskContrastValue").textContent=$("maskContrast").value;
 $("maskFeatherValue").textContent=$("maskFeather").value+"%";
 $("maskStrengthValue").textContent=$("maskStrength").value+"%";
}
function rerenderMask(){
 updateMaskLabels();
 if(s.mode==="video"&&s.video&&s.sourceStats&&s.refStats&&!s.isAnalyzing){renderFrame({playing:!$("videoPlayer").paused});if(s.webglReady)drawLutVideoFrame()}
}
$("maskEnabled").addEventListener("change",async()=>{
 s.maskEnabled=$("maskEnabled").checked;
 if(!s.maskEnabled){$("maskStatus").textContent="AI Mask đã tắt.";if(s.webglReady)drawLutVideoFrame();rerenderMask();return}
 if(s.mode!=="video"||!s.video){s.maskEnabled=false;$("maskEnabled").checked=false;$("maskStatus").textContent="Hãy chọn video của bạn trước khi bật AI Mask.";return}
 $("maskStatus").textContent="Đang tải Object Detector và mô hình phân vùng người…";
 try{await ensurePersonMaskSegmenter();await ensurePersonDetector();s.maskTracks=[];s.maskSubjectMasks=[];s.maskNextTrackId=1;s.maskLastDetectAt=0;s.maskLastDetectTs=0;rerenderMask()}
 catch(error){s.maskEnabled=false;$("maskEnabled").checked=false;$("maskStatus").textContent="Không tải được AI Mask: "+(error.message||"lỗi không xác định")+". Kiểm tra kết nối mạng rồi thử lại.";console.error("[LisCine][MASK_INIT]",error)}
});
$("maskTarget").addEventListener("change",()=>selectMaskSubject($("maskTarget").value));
["maskExposure","maskContrast","maskFeather","maskStrength"].forEach(id=>$(id).addEventListener("input",()=>{saveMaskSettings();rerenderMask()}));
updateMaskLabels();
$("lutSize").addEventListener("change",()=>{s.webglLutKey="";if(s.webglReady&&s.lastStats){syncWebGLLut(s.lastStats);drawLutVideoFrame()}});
$("previewSeek").addEventListener("input",()=>{const v=$("videoPlayer");if(Number.isFinite(v.duration)&&v.duration>0){v.currentTime=Number($("previewSeek").value)/1000*v.duration;updatePlaybackTime()}});
$("previewFullscreen").addEventListener("click",async()=>{const box=$("comparison");if(!s.webglReady&&s.lastStats)prepareLutPlayback();if(s.webglReady)drawLutVideoFrame();setPreviewPlaybackView(true);try{if(document.fullscreenElement)await document.exitFullscreen();else if(box.requestFullscreen)await box.requestFullscreen();else if(box.webkitRequestFullscreen)box.webkitRequestFullscreen();else status("Trình duyệt này chưa hỗ trợ toàn màn hình cho khung xem.")}catch(e){status("Không thể mở toàn màn hình trên thiết bị này.")}});
function setOriginalBypass(value){s.webglBypass=!!value;if(s.webglReady)drawLutVideoFrame();$("originalHoldButton").setAttribute("aria-pressed",s.webglBypass?"true":"false")}
$("originalHoldButton").addEventListener("pointerdown",e=>{e.preventDefault();setOriginalBypass(true);try{$("originalHoldButton").setPointerCapture(e.pointerId)}catch(_){}});
["pointerup","pointercancel","pointerleave","lostpointercapture"].forEach(name=>$("originalHoldButton").addEventListener(name,()=>setOriginalBypass(false)));
$("originalHoldButton").addEventListener("contextmenu",e=>e.preventDefault());
$("compareRange").addEventListener("input",()=>{$("afterClip").style.clipPath="inset(0 0 0 "+$("compareRange").value+"%)";$("compareLine").style.left=$("compareRange").value+"%"});
const manualIds=["manualTemperature","manualTint","manualSaturation","manualExposure","manualContrast","manualHighlights","manualShadows"];let manualUndoStack=[],manualRedoStack=[],manualLastState=null;
function readManualState(){return Object.fromEntries(manualIds.map(id=>[id,$(id).value]))}
function sameManual(x,y){return !!x&&!!y&&manualIds.every(id=>String(x[id])===String(y[id]))}
function refreshManualLabels(){for(const id of manualIds){const o=$(id+"Value"),v=Number($(id).value);o.textContent=id==="manualExposure"?((v>0?"+":"")+v.toFixed(2)+" EV"):((v>0?"+":"")+v)}}
function updateManualHistory(){$("manualUndo").disabled=!manualUndoStack.length;$("manualRedo").disabled=!manualRedoStack.length}
function commitManualHistory(){const now=readManualState();if(!sameManual(manualLastState,now)){manualUndoStack.push(manualLastState||now);if(manualUndoStack.length>40)manualUndoStack.shift();manualRedoStack=[];manualLastState=now;updateManualHistory()}}
function commitManualHistoryFrom(before){const now=readManualState();if(!sameManual(before,now)){manualUndoStack.push(before);if(manualUndoStack.length>40)manualUndoStack.shift();manualRedoStack=[];manualLastState=now;updateManualHistory()}}
function setManualState(state){for(const id of manualIds)$(id).value=state[id];refreshManualLabels();manualLastState=readManualState();rerender();updateManualHistory()}
manualLastState=readManualState();
manualIds.forEach(id=>{const el=$(id);el.addEventListener("input",()=>{refreshManualLabels();rerender()});el.addEventListener("change",commitManualHistory);el.addEventListener("dblclick",()=>{const before=readManualState();el.value="0";commitManualHistoryFrom(before);refreshManualLabels();rerender()})});
$("manualUndo").addEventListener("click",()=>{if(!manualUndoStack.length)return;manualRedoStack.push(readManualState());setManualState(manualUndoStack.pop())});
$("manualRedo").addEventListener("click",()=>{if(!manualRedoStack.length)return;manualUndoStack.push(readManualState());setManualState(manualRedoStack.pop())});
$("manualReset").addEventListener("click",()=>{const before=readManualState();for(const id of manualIds)$(id).value="0";commitManualHistoryFrom(before);refreshManualLabels();rerender()});
document.querySelectorAll("[data-adjust-tab]").forEach(btn=>btn.addEventListener("click",()=>{const tab=btn.dataset.adjustTab;document.querySelectorAll("[data-adjust-tab]").forEach(b=>{const active=b===btn;b.classList.toggle("is-active",active);b.setAttribute("aria-selected",active?"true":"false")});$("manualAdjustments").parentElement.hidden=tab!=="basic";$("outputControls").parentElement.hidden=tab!=="copy"}));
document.querySelectorAll("[data-adjust-mode]").forEach(btn=>btn.addEventListener("click",()=>{const mode=btn.dataset.adjustMode;document.querySelectorAll("[data-adjust-mode]").forEach(b=>{const active=b===btn;b.classList.toggle("is-active",active);b.setAttribute("aria-pressed",active?"true":"false")});$("manualAdjustments").dataset.mode=mode;$("manualAdvancedNote").hidden=mode!=="advanced";manualIds.forEach(id=>{$(id).step=id==="manualExposure"?(mode==="advanced"?"0.01":"0.05"):"1"})}));


/* LisCine V55 · independent undo/redo/reset history for every adjustment */
(function installPerControlHistory(){
 const selectors=[
  "#manualAdjustments input[type=range]",
  "#outputControls input[type=range]",
  ".advanced-controls input[type=range]",
  ".advanced-controls input[type=checkbox]",
  ".advanced-controls select"
 ];
 const controls=[...new Set(selectors.flatMap(q=>Array.from(document.querySelectorAll(q))))];
 const read=el=>el.type==="checkbox"?!!el.checked:String(el.value);
 const write=(el,value)=>{
  if(el.type==="checkbox")el.checked=!!value;
  else el.value=String(value);
  el.dispatchEvent(new Event("input",{bubbles:true}));
  el.dispatchEvent(new Event("change",{bubbles:true}));
 };
 const labelFor=el=>{
  if(el.id){const l=document.querySelector('label[for="'+el.id+'"]');if(l)return l.textContent.trim()}
  const wrap=el.closest("label");if(wrap)return wrap.textContent.trim();
  return el.getAttribute("aria-label")||el.id||"Thông số";
 };
 controls.forEach(el=>{
  if(el.dataset.historyReady==="true")return;
  el.dataset.historyReady="true";
  const state={undo:[],redo:[],last:read(el),busy:false};
  const host=el.closest(".manual-slider,.intensity-control,.style-select,.protection-control,.mask-field,.toggle-row")||el.parentElement;
  const head=host.querySelector(".manual-slider-heading,.control-label")||host;
  const bar=document.createElement("span");
  bar.className="setting-history";
  bar.setAttribute("role","group");
  bar.setAttribute("aria-label","Lịch sử riêng: "+labelFor(el));
  const make=(kind,glyph,title,fn)=>{
   const b=document.createElement("button");b.type="button";b.className="setting-history-button";b.textContent=glyph;b.title=title;b.setAttribute("aria-label",title+" · "+labelFor(el));b.addEventListener("click",fn);bar.appendChild(b);return b;
  };
  const update=()=>{
   bar.children[0].disabled=!state.undo.length;
   bar.children[1].disabled=!state.redo.length;
   bar.children[2].disabled=String(read(el))===String(el.type==="checkbox"?el.defaultChecked:(el.defaultValue??el.getAttribute("value")??""));
  };
  const push=(stack,value)=>{stack.push(value);if(stack.length>40)stack.shift()};
  const resetValue=()=>el.type==="checkbox"?el.defaultChecked:(el.defaultValue??el.getAttribute("value")??"");
  const apply=value=>{
   state.busy=true;write(el,value);state.last=read(el);state.busy=false;update();
  };
  make("undo","↶","Hoàn tác",()=>{if(!state.undo.length)return;push(state.redo,read(el));apply(state.undo.pop())});
  make("redo","↷","Làm lại",()=>{if(!state.redo.length)return;push(state.undo,read(el));apply(state.redo.pop())});
  make("reset","⟲","Đặt lại mục này",()=>{const now=read(el),initial=resetValue();if(String(now)===String(initial))return;push(state.undo,now);state.redo=[];apply(initial)});
  if(head===host)host.appendChild(bar);else head.appendChild(bar);
  el.addEventListener("change",()=>{
   const now=read(el);if(!state.busy&&String(now)!==String(state.last)){push(state.undo,state.last);state.redo=[];state.last=now}update();
  });
  el.addEventListener("input",update);
  update();
 });
})();



function percentile(sorted,p){if(!sorted.length)return 0;return sorted[Math.min(sorted.length-1,Math.max(0,Math.round((sorted.length-1)*p)))]}
function measureCorrectionFrame(im){
 const d=im.data,lumas=[],skin=[],neutral=[0,0,0];let neutralCount=0,skinCount=0;
 const stride=Math.max(1,Math.floor(Math.sqrt(im.width*im.height/24000)));
 for(let y=0;y<im.height;y+=stride)for(let x=0;x<im.width;x+=stride){
  const i=(y*im.width+x)*4;if(d[i+3]<16)continue;
  const r=d[i],g=d[i+1],b=d[i+2],lr=linear(r),lg=linear(g),lb=linear(b),lum=.2126*lr+.7152*lg+.0722*lb;
  lumas.push(lum);
  const hi=Math.max(lr,lg,lb),lo=Math.min(lr,lg,lb);
  if(lum>.035&&lum<.82&&hi-lo<Math.max(.012,hi*.13)){neutral[0]+=lr;neutral[1]+=lg;neutral[2]+=lb;neutralCount++}
  const cb=128-.168736*r-.331264*g+.5*b,cr=128+.5*r-.418688*g-.081312*b;
  if(lum>.035&&lum<.78&&cb>72&&cb<132&&cr>128&&cr<180){skin.push(lum);skinCount++}
 }
 lumas.sort((a,b)=>a-b);skin.sort((a,b)=>a-b);
 let gains=[1,1,1];
 if(neutralCount>=18){
  const avg=neutral.map(v=>v/neutralCount),target=Math.pow(Math.max(EPS,avg[0]*avg[1]*avg[2]),1/3);
  gains=avg.map(v=>clamp(target/Math.max(EPS,v),.78,1.28))
 }
 return{median:percentile(lumas,.5),p05:percentile(lumas,.05),p95:percentile(lumas,.95),skinMedian:skinCount>=18?percentile(skin,.5):null,skinCount,gains,neutralCount}
}
function buildWhiteBalanceProfile(samples,duration){
 if(!samples.length)throw Error("Không đọc được frame nào để cân bằng.");
 const measures=samples.map(x=>({...x,measure:measureCorrectionFrame(x.image)}));
 const medians=measures.map(x=>x.measure.median).filter(x=>x>EPS).sort((a,b)=>a-b);
 if(!medians.length)throw Error("Không tìm được dữ liệu độ sáng hợp lệ.");
 const targetMedian=percentile(medians,.5),skinMedians=measures.map(x=>x.measure.skinMedian).filter(x=>x&&x>EPS).sort((a,b)=>a-b),targetSkin=skinMedians.length>=3?percentile(skinMedians,.5):null;
 const raw=measures.map(item=>{
  const m=item.measure;let exposure=clamp(Math.log2(targetMedian/Math.max(EPS,m.median)),-.75,.75);
  if(targetSkin&&m.skinMedian){const skinEv=clamp(Math.log2(targetSkin/Math.max(EPS,m.skinMedian)),-.45,.45);exposure=exposure*.72+skinEv*.28}
  if(m.p95>EPS)exposure=Math.min(exposure,Math.log2(.985/m.p95));
  if(m.p05>.012)exposure=Math.max(exposure,Math.log2(.008/m.p05));
  exposure=clamp(exposure,-.75,.75);
  return{time:item.time,gains:m.gains,exposure,neutralCount:m.neutralCount,skinCount:m.skinCount,median:m.median,p05:m.p05,p95:m.p95}
 });
 const points=raw.map((p,i)=>{
  const first=Math.max(0,i-2),neighbors=raw.slice(first,Math.min(raw.length,i+3)),weights=neighbors.map((_,j)=>Math.max(1,3-Math.abs(first+j-i))),total=weights.reduce((a,b)=>a+b,0);
  const gains=[0,1,2].map(k=>Math.exp(neighbors.reduce((sum,q,j)=>sum+Math.log(Math.max(EPS,q.gains[k]))*weights[j],0)/total));
  const exposure=neighbors.reduce((sum,q,j)=>sum+q.exposure*weights[j],0)/total;
  return{...p,gains,exposure}
 });
 return{duration,points,frameCount:samples.length,hasNeutralReference:raw.some(x=>x.neutralCount>=18),skinFrames:raw.filter(x=>x.skinCount>=18).length,method:"neutral RGB + percentile exposure + optional skin anchor + temporal smoothing"}
}
function getWhiteBalanceAt(time,profile=s.whiteBalanceProfile){
 if(!profile||!profile.points||!profile.points.length)return{gains:[1,1,1],exposure:0};
 const pts=profile.points;if(time<=pts[0].time)return pts[0];if(time>=pts[pts.length-1].time)return pts[pts.length-1];
 let i=0;while(i<pts.length-1&&pts[i+1].time<time)i++;
 const a=pts[i],b=pts[i+1],t=clamp((time-a.time)/Math.max(EPS,b.time-a.time));
 return{gains:a.gains.map((v,k)=>Math.exp(Math.log(Math.max(EPS,v))*(1-t)+Math.log(Math.max(EPS,b.gains[k]))*t)),exposure:a.exposure*(1-t)+b.exposure*t}
}
function applyWhiteBalanceCorrection(im,correction){
 const d=im.data,g=correction.gains||[1,1,1],ev=Math.pow(2,correction.exposure||0);
 for(let i=0;i<d.length;i+=4){if(d[i+3]<1)continue;for(let k=0;k<3;k++)d[i+k]=Math.round(encode(clamp(linear(d[i+k])*g[k]*ev)))}
 return im
}
function updateWhiteBalanceUI(){
 const active=!!s.video&&!!s.sourceFile;
 $("whiteBalanceCurrentButton").disabled=!active||s.whiteBalanceProcessing.size>0;
 $("whiteBalanceBatchButton").disabled=!s.sourceQueue.length||s.whiteBalanceProcessing.size>0;
 $("whiteBalanceResetButton").disabled=!s.whiteBalanceProfile;
 $("whiteBalanceReadout").hidden=!s.whiteBalanceProfile;
 if(s.whiteBalanceProfile){
  const p=s.whiteBalanceProfile,avg=[0,1,2].map(k=>p.points.reduce((sum,x)=>sum+x.gains[k],0)/p.points.length),ev=p.points.reduce((sum,x)=>sum+x.exposure,0)/p.points.length;
  $("whiteBalanceReadout").textContent="WB RGB "+avg.map(x=>x.toFixed(3)).join(" / ")+" · Exposure "+(ev>0?"+":"")+ev.toFixed(2)+" EV · "+p.frameCount+" frame";
 }
 renderVideoQueue();
}
function applyWhiteBalanceProfile(file,profile){
 s.whiteBalanceProfiles.set(file,{status:"done",profile});
 if(s.sourceFile===file){s.whiteBalanceProfile=profile;s.whiteBalanceEnabled=true;if(s.sourceFrames.length)rebuildSourceProfile();invalidate();rerender()}
 updateWhiteBalanceUI();
}
async function sampleQueuedVideoForWhiteBalance(file){
 const v=document.createElement("video"),url=URL.createObjectURL(file),samples=[];
 v.muted=true;v.playsInline=true;v.preload="auto";v.setAttribute("playsinline","");
 try{
  const metadata=new Promise((resolve,reject)=>{
   const cleanup=()=>{v.removeEventListener("loadedmetadata",ok);v.removeEventListener("error",fail)};
   const ok=()=>{cleanup();resolve()};const fail=()=>{cleanup();reject(Error("Safari không đọc được "+file.name))};
   v.addEventListener("loadedmetadata",ok,{once:true});v.addEventListener("error",fail,{once:true});
  });
  v.src=url;v.load();await metadata;
  if(!Number.isFinite(v.duration)||v.duration<=0||!v.videoWidth)throw Error("Video không có frame hợp lệ: "+file.name);
  const count=Math.max(15,Math.min(120,Math.ceil(v.duration*1.5))),times=Array.from({length:count},(_,i)=>Math.min(Math.max(.03,v.duration-.03),v.duration*(i+.5)/count));
  for(let i=0;i<times.length;i++){
   await seekTo(v,times[i]);const wh=fit(v.videoWidth,v.videoHeight,360),cv=canvas(wh[0],wh[1]),ctx=cv.getContext("2d",{willReadFrequently:true});
   if(!ctx)throw Error("Không tạo được vùng đọc frame: "+file.name);
   ctx.drawImage(v,0,0,wh[0],wh[1]);samples.push({time:times[i],image:ctx.getImageData(0,0,wh[0],wh[1])});release(cv);
   $("whiteBalanceStatus").textContent="Đang phân tích "+file.name+" · "+(i+1)+"/"+times.length+" frame";
  }
  return buildWhiteBalanceProfile(samples,v.duration)
 }finally{v.pause();v.removeAttribute("src");v.load();URL.revokeObjectURL(url)}
}
async function runWhiteBalanceCurrent(){
 const file=s.sourceFile;if(!file)return;
 s.whiteBalanceProcessing.add(file);renderVideoQueue();updateWhiteBalanceUI();
 try{const profile=await sampleQueuedVideoForWhiteBalance(file);applyWhiteBalanceProfile(file,profile);$("whiteBalanceStatus").textContent="✓ Đã cân bằng trắng và chỉnh sáng video hiện tại · "+profile.frameCount+" frame · "+(profile.hasNeutralReference?"có tham chiếu vùng trung tính":"không đủ vùng trung tính, giữ cân bằng trắng an toàn")+"."}
 catch(e){s.whiteBalanceProfiles.set(file,{status:"error",message:e.message||"Lỗi không xác định"});$("whiteBalanceStatus").textContent="Không thể cân bằng video: "+(e.message||"lỗi không xác định")}
 finally{s.whiteBalanceProcessing.delete(file);updateWhiteBalanceUI()}
}
async function runWhiteBalanceBatch(){
 const files=s.sourceQueue.slice();if(!files.length)return;
 const button=$("whiteBalanceBatchButton");button.disabled=true;let done=0,failed=0;
 for(let i=0;i<files.length;i++){
  const file=files[i];s.whiteBalanceProcessing.add(file);renderVideoQueue();$("whiteBalanceStatus").textContent="Đang cân bằng hàng loạt · video "+(i+1)+"/"+files.length+" · "+file.name;updateWhiteBalanceUI();
  try{const profile=await sampleQueuedVideoForWhiteBalance(file);applyWhiteBalanceProfile(file,profile);done++}
  catch(e){s.whiteBalanceProfiles.set(file,{status:"error",message:e.message||"Lỗi không xác định"});failed++;console.error("[LisCine][WHITE_BALANCE]",file.name,e)}
  finally{s.whiteBalanceProcessing.delete(file);renderVideoQueue()}
 }
 updateWhiteBalanceUI();button.disabled=false;
 $("whiteBalanceStatus").textContent=failed?"✓ Hoàn tất "+done+"/"+files.length+" video · "+failed+" video cần kiểm tra lỗi.":"✓ Cân bằng trắng và chỉnh sáng hoàn tất cho "+done+"/"+files.length+" video. Dấu tích xanh đã xuất hiện ở từng video.";
}
$("whiteBalanceCurrentButton").addEventListener("click",runWhiteBalanceCurrent);
$("whiteBalanceBatchButton").addEventListener("click",runWhiteBalanceBatch);
$("whiteBalanceResetButton").addEventListener("click",()=>{
 const file=s.sourceFile;if(!file)return;s.whiteBalanceProfiles.delete(file);s.whiteBalanceProfile=null;s.whiteBalanceEnabled=false;
 if(s.sourceFrames.length)rebuildSourceProfile();updateWhiteBalanceUI();invalidate();rerender();
 $("whiteBalanceStatus").textContent="Đã đặt lại cân bằng trắng và chỉnh sáng cho video hiện tại. Video gốc vẫn được giữ nguyên."
});
function updateLabels(){$("intensityValue").textContent=$("intensity").value+"%";$("saturationValue").textContent=$("saturation").value+"%";$("styleIntensityValue").textContent=$("styleIntensity").value+"%"}
function rerender(){updateLabels();invalidate();if(s.mode==="video"&&s.sourceStats&&s.refStats){renderFrame({playing:!$("videoPlayer").paused})}else if(s.mode==="image"&&s.refStats&&s.sourceImage)renderFrame()}
["intensity","saturation","styleIntensity","stylePreset"].forEach(id=>$(id).addEventListener(id==="stylePreset"?"change":"input",rerender));
$("autoBalance").addEventListener("change",()=>{if(s.reference)s.refStats=getReferenceStats();if(s.sourceFrames.length)rebuildSourceProfile();rerender()});
$("keepLuminance").addEventListener("change",()=>{updateProtectionState();rerender()});
$("luminanceProtection").addEventListener("input",()=>{$("luminanceProtectionValue").textContent=$("luminanceProtection").value+"%";rerender()});
function updateProtectionState(){const locked=$("keepLuminance").checked;$("luminanceProtection").disabled=!locked;$("luminanceState").textContent=locked?"Giữ cấu trúc sáng gốc · "+$("luminanceProtection").value+"%":"Cho phép style điều chỉnh độ sáng"}
$("toneOnlyButton").addEventListener("click",()=>{$("keepLuminance").checked=true;$("luminanceProtection").value=96;$("luminanceProtectionValue").textContent="96%";$("autoBalance").checked=false;updateProtectionState();rerender();status("Đã bật chế độ ưu tiên màu, giữ cấu trúc sáng gốc.")});
const LUT_3D_SIZE=33;
function validateLutContext(snapshot){
 if(!snapshot)throw Error("Chưa có kết quả xem trước. Hãy chọn đủ hai nguồn và chờ phân tích hoàn tất.");
 const validTriplet=x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite);
 for(const key of ["source","reference"]){
  const item=snapshot[key];
  if(!item||!validTriplet(item.mean)||!validTriplet(item.std)||item.std.some(v=>v<0))throw Error("Thiếu hoặc sai thống kê màu "+key+". Hãy phân tích lại nguồn và reference.");
 }
 const p=snapshot.params;
 if(!p||!["intensity","protection","saturation","contrast"].every(k=>Number.isFinite(p[k])))throw Error("Thiếu thông số chỉnh màu hiện tại.");
 if(snapshot.autoBalance&&(!validTriplet(snapshot.sourceGains)||snapshot.sourceGains.some(v=>v<=0)))throw Error("Thiếu dữ liệu cân bằng màu hợp lệ.");
 return{ss:snapshot.source,rs:snapshot.reference,p,auto:!!snapshot.autoBalance,gains:snapshot.sourceGains||[1,1,1],manual:snapshot.manual||{temperature:0,tint:0,saturation:0,exposure:0,contrast:0,highlights:0,shadows:0}};
}
function mappedLutRgb(r,g,b,ctx){
 const input=[r,g,b],balanced=ctx.auto?input.map((v,k)=>clamp(v*ctx.gains[k],0,255)):input;
 const rgb=applyManualAdjustments(mapPixel(balanced[0],balanced[1],balanced[2],ctx.ss,ctx.rs,ctx.p),ctx.manual);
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
function interpolateCube(values,size,rgb){
 const p=rgb.map(v=>clamp(v/255)*(size-1)),lo=p.map(Math.floor),hi=p.map((v,i)=>Math.min(size-1,lo[i]+1)),f=p.map((v,i)=>v-lo[i]),out=[0,0,0];
 for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
  const r=dx?hi[0]:lo[0],g=dy?hi[1]:lo[1],b=dz?hi[2]:lo[2],weight=(dx?f[0]:1-f[0])*(dy?f[1]:1-f[1])*(dz?f[2]:1-f[2]),offset=((b*size+g)*size+r)*3;
  for(let k=0;k<3;k++)out[k]+=values[offset+k]*weight
 }
 return out
}
$("exportButton").addEventListener("click",()=>{
 try{
  const size=Number($("lutSize").value)||LUT_3D_SIZE;if(size!==17&&size!==33)throw Error("Kích thước LUT không được hỗ trợ.");
  const ctx=validateLutContext(s.lastStats),expected=size**3,header=['TITLE "LisCine Video Style '+size+'"',"LUT_3D_SIZE "+size,"DOMAIN_MIN 0.0 0.0 0.0","DOMAIN_MAX 1.0 1.0 1.0"],data=[],values=new Float32Array(expected*3);
  for(let blue=0;blue<size;blue++)for(let green=0;green<size;green++)for(let red=0;red<size;red++){
   const index=((blue*size+green)*size+red)*3,rgb=mappedLutRgb(red/(size-1)*255,green/(size-1)*255,blue/(size-1)*255,ctx);
   const row=rgb.map(v=>v.toFixed(6));for(let k=0;k<3;k++)values[index+k]=Number(row[k]);
   data.push(row.join(" "))
  }
  if(data.length!==expected)throw Error("Nguồn LUT không đầy đủ: nhận "+data.length+" / "+expected+" bộ RGB.");
  const rowPattern=/^(?:0|1)\.\d{6} (?:0|1)\.\d{6} (?:0|1)\.\d{6}$/;
  for(let i=0;i<data.length;i++){const row=data[i];if(!rowPattern.test(row)||row.split(" ").some(v=>!Number.isFinite(Number(v))||Number(v)<0||Number(v)>1))throw Error("Dữ liệu RGB không hợp lệ tại dòng LUT "+(i+1)+".")}
  const cubeText=header.join("\n")+"\n"+data.join("\n")+"\n";
  if(header.length!==4||cubeText.charCodeAt(0)===0xFEFF||cubeText.includes("\r")||cubeText.includes("\n\n")||!cubeText.endsWith("\n"))throw Error("Header hoặc định dạng .cube không hợp lệ.");
  const lines=cubeText.slice(0,-1).split("\n");if(lines.length!==expected+4)throw Error("Tổng số dòng LUT sai.");
  const blob=new Blob([cubeText],{type:"application/octet-stream"});if(blob.size===0)throw Error("Tệp LUT rỗng.");
  if(!s.previewSamples.length)throw Error("Không có điểm ảnh xem trước để đo sai số LUT.");
  const errors=[];for(const rgb of s.previewSamples){const direct=mappedLutRgb(rgb[0],rgb[1],rgb[2],ctx).map(v=>Math.round(v*255)/255),lut=interpolateCube(values,size,rgb);for(let k=0;k<3;k++)errors.push(Math.abs(direct[k]-lut[k])*255)}
  const mean=errors.reduce((sum,x)=>sum+x,0)/errors.length,max=Math.max(...errors);
  s.lastLutAudit={size,points:s.previewSamples.length,meanAbsoluteChannelError:mean,maxAbsoluteChannelError:max,unit:"8-bit RGB",method:"Trilinear interpolation of generated .cube versus direct preview transform",timestamp:new Date().toISOString()};
  const audit=$("lutAudit");if(audit)audit.textContent="Sai số .cube so với xem trước: Trung bình "+mean.toFixed(3)+" / 255 · Lớn nhất "+max.toFixed(3)+" / 255 · "+s.previewSamples.length+" điểm.";
  downloadBlob(blob,size===33?"liscine33.cube":"liscine17.cube");
  status("Đã xuất "+(size===33?"liscine33.cube":"liscine17.cube")+" · "+expected.toLocaleString("en-US")+" điểm màu · Sai số xem trước: Trung bình "+mean.toFixed(3)+" / 255, lớn nhất "+max.toFixed(3)+" / 255.")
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
$("referenceCropTop").addEventListener("input",()=>{$("referenceCropTopValue").textContent=$("referenceCropTop").value+"%"});$("referenceCropTop").addEventListener("change",()=>{if(s.referenceFile)loadReferenceVideo(s.referenceFile)});
$("referenceCropBottom").addEventListener("input",()=>{$("referenceCropBottomValue").textContent=$("referenceCropBottom").value+"%"});$("referenceCropBottom").addEventListener("change",()=>{if(s.referenceFile)loadReferenceVideo(s.referenceFile)});
function switchWorkspacePanel(name){
 const valid=["home","edit","template","coming","color"].includes(name)?name:"home";
 document.querySelectorAll(".app-panel").forEach(panel=>{panel.hidden=panel.id!=="panel-"+valid});
 document.body.dataset.workspace=valid;
 $("topExportButton").hidden=valid==="home";
 try{localStorage.setItem("liscine-active-panel",valid)}catch(error){}
 try{sessionStorage.setItem("liscine-active-panel",valid)}catch(error){}
 try{history.replaceState(null,"",location.pathname+"?workspace="+valid+"#workspace="+valid)}catch(error){}
 window.scrollTo({top:0,behavior:"auto"});
 requestAnimationFrame(syncPreviewScrollRail);
}
function getSavedWorkspace(){
 const allowed=["home","edit","template","coming","color"];
 try{
  const query=new URLSearchParams(location.search).get("workspace");
  if(allowed.includes(query))return query;
 }catch(error){}
 try{
  const match=location.hash.match(/(?:^#|&)workspace=(home|edit|template|coming|color)(?:&|$)/);
  if(match&&allowed.includes(match[1]))return match[1];
 }catch(error){}
 try{
  const stored=localStorage.getItem("liscine-active-panel");
  if(allowed.includes(stored))return stored;
 }catch(error){}
 try{
  const stored=sessionStorage.getItem("liscine-active-panel");
  if(allowed.includes(stored))return stored;
 }catch(error){}
 return "home";
}
document.querySelectorAll("[data-panel]").forEach(control=>control.addEventListener("click",event=>{event.preventDefault();switchWorkspacePanel(control.dataset.panel)}));
$("brandHome").addEventListener("click",event=>{event.preventDefault();switchWorkspacePanel("home")});
$("topExportButton").addEventListener("click",event=>{event.preventDefault();switchWorkspacePanel("color");requestAnimationFrame(()=>{$("exportTitle").scrollIntoView({behavior:"smooth",block:"start"})})});
switchWorkspacePanel(getSavedWorkspace());
window.addEventListener("pageshow",()=>{
 const saved=getSavedWorkspace();
 if(saved!==document.body.dataset.workspace)switchWorkspacePanel(saved);
});
updateLabels();updateProtectionState();$("luminanceProtectionValue").textContent=$("luminanceProtection").value+"%";$("referenceCropTopValue").textContent=$("referenceCropTop").value+"%";$("referenceCropBottomValue").textContent=$("referenceCropBottom").value+"%";diagnose();updateWhiteBalanceUI();
window.addEventListener("pagehide",()=>{stopLoop();if(s.videoUrl)URL.revokeObjectURL(s.videoUrl);if(s.referenceUrl)URL.revokeObjectURL(s.referenceUrl)});
})();