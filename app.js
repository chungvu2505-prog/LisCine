(()=>{"use strict";
const $=id=>document.getElementById(id);
const MAX_EDGE=1800, EPS=1e-6;
const state={source:null,reference:null,lutText:null,lutStats:null};
const clamp=(v,a=0,b=1)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):a;
const finite=(v,f=0)=>Number.isFinite(v)?v:f;
function status(s){$("status").textContent=s}
function releaseCanvas(c){if(c){c.width=1;c.height=1}}
function makeCanvas(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return c}
async function load(file,which){
 if(!file||!file.type.startsWith("image/"))return status("Vui lòng chọn một tệp hình ảnh hợp lệ.");
 status("Đang tải ảnh và tối ưu kích thước…");
 let bitmap;
 try{
  bitmap=await createImageBitmap(file);
  const ow=bitmap.width,oh=bitmap.height,scale=Math.min(1,MAX_EDGE/Math.max(ow,oh));
  const w=Math.max(1,Math.round(ow*scale)),h=Math.max(1,Math.round(oh*scale));
  const c=makeCanvas(w,h),ctx=c.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(bitmap,0,0,w,h);bitmap.close();bitmap=null;
  const workingData=ctx.getImageData(0,0,w,h);
  const previewBlob=await new Promise(resolve=>c.toBlob(resolve,"image/jpeg",.88));releaseCanvas(c);
  if(!previewBlob)throw new Error("Không thể tạo ảnh xem trước");
  const previewUrl=URL.createObjectURL(previewBlob);
  const target=$(which+"Image"),well=$(which+"Well"),old=state[which];
  if(old?.previewUrl)URL.revokeObjectURL(old.previewUrl);
  target.src=previewUrl;target.hidden=false;well.querySelector(".empty-state").hidden=true;
  state[which]={data:workingData,previewUrl,name:file.name,width:w,height:h};
  $(which+"Meta").textContent=file.name+" · "+ow+" × "+oh+" → "+w+" × "+h;
  const large=scale<1;
  $("memoryNotice").hidden=!(large||state.source?.width>1500||state.reference?.width>1500);
  $("memoryNotice").textContent=large?"Ảnh có kích thước lớn, đã được thu nhỏ. Cạnh dài tối đa "+MAX_EDGE+" px để giảm mức sử dụng bộ nhớ.":"Ảnh được xử lý với cạnh dài tối đa "+MAX_EDGE+" px.";
  state.lutText=null;$("exportButton").disabled=true;$("resultBadge").textContent="AWAITING MATCH";
  $("matchButton").disabled=!(state.source&&state.reference);
  status("Đã tải ảnh và tối ưu kích thước xử lý.");
 }catch(e){if(bitmap)bitmap.close();console.error(e);status("Không thể tải ảnh. Bố hãy thử định dạng khác hoặc ảnh có kích thước nhỏ hơn.");}
}
$("sourceInput").addEventListener("change",e=>load(e.target.files[0],"source"));
$("referenceInput").addEventListener("change",e=>load(e.target.files[0],"reference"));
[$("sourceWell"),$("referenceWell")].forEach((w,i)=>w.addEventListener("click",()=>$(i?"referenceInput":"sourceInput").click()));
function linearize(v){v=clamp(v/255);return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)}
function encodeSRGB(v){v=clamp(v);return 255*(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055)}
function labF(t){t=Math.max(0,finite(t));return t>216/24389?Math.cbrt(t):(841/108)*t+4/29}
function labInv(t){return t>6/29?t*t*t:(108/841)*(t-4/29)}
function toLab(r,g,b){
 const R=linearize(r),G=linearize(g),B=linearize(b);
 const x=(R*.4124564+G*.3575761+B*.1804375)/.95047;
 const y=(R*.2126729+G*.7151522+B*.072175)/1;
 const z=(R*.0193339+G*.119192+B*.9503041)/1.08883;
 const fx=labF(x),fy=labF(y),fz=labF(z);
 return [clamp(116*fy-16,0,100),clamp(500*(fx-fy),-160,160),clamp(200*(fy-fz),-160,160)];
}
function toRgb(L,a,b){
 L=clamp(L,0,100);a=clamp(a,-160,160);b=clamp(b,-160,160);
 const fy=(L+16)/116,fx=fy+a/500,fz=fy-b/200;
 const x=.95047*labInv(fx),y=labInv(fy),z=1.08883*labInv(fz);
 const R=x*3.2404542+y*-1.5371385+z*-.4985314;
 const G=x*-.969266+y*1.8760108+z*.041556;
 const B=x*.0556434+y*-.2040259+z*1.0572252;
 return [encodeSRGB(R),encodeSRGB(G),encodeSRGB(B)];
}
function getImageData(c){return c.getContext("2d",{willReadFrequently:true}).getImageData(0,0,c.width,c.height)}
function calcStats(im){
 const sum=[0,0,0],sq=[0,0,0];let n=0;const d=im.data;
 const stride=Math.max(1,Math.floor(Math.sqrt(d.length/4/18000)));
 for(let y=0;y<im.height;y+=stride)for(let x=0;x<im.width;x+=stride){
  const i=(y*im.width+x)*4;if(d[i+3]<16)continue;
  const p=toLab(d[i],d[i+1],d[i+2]);
  for(let k=0;k<3;k++){sum[k]+=p[k];sq[k]+=p[k]*p[k]}n++;
 }
 if(!n)return{mean:[0,0,0],std:[0,0,0]};
 const mean=sum.map(v=>finite(v/n));
 const std=sq.map((v,k)=>Math.sqrt(Math.max(0,finite(v/n-mean[k]*mean[k]))));
 return{mean,std};
}
function safeRatio(sourceStd,refStd){
 if(!Number.isFinite(sourceStd)||sourceStd<EPS||!Number.isFinite(refStd)||refStd<EPS)return 1;
 return clamp(refStd/sourceStd,0,8);
}
function balanceImage(im){
 const d=im.data,s=[0,0,0];let n=0;
 for(let i=0;i<d.length;i+=4)if(d[i+3]>=16){for(let k=0;k<3;k++)s[k]+=d[i+k];n++}
 if(!n)return;
 const avg=s.map(v=>v/n),gray=(avg[0]+avg[1]+avg[2])/3;
 const gains=avg.map(v=>clamp(gray/Math.max(v,1),.82,1.2));
 for(let i=0;i<d.length;i+=4)if(d[i+3]>=16)for(let k=0;k<3;k++)d[i+k]=Math.round(clamp(d[i+k]*gains[k]/255)*255);
}
function transferLab(p,ss,rs,intensity){
 return p.map((v,k)=>{
  const ratio=safeRatio(ss.std[k],rs.std[k]);
  const target=(v-ss.mean[k])*ratio+rs.mean[k];
  return clamp(v+(finite(target,v)-v)*intensity,k===0?0:-160,k===0?100:160);
 });
}
function matchImages(src,ref,intensity,auto){
 if(auto){balanceImage(src);balanceImage(ref)}
 const ss=calcStats(src),rs=calcStats(ref),out=new Uint8ClampedArray(src.data.length),d=src.data;
 for(let i=0;i<d.length;i+=4){
  if(d[i+3]===0){out.set(d.subarray(i,i+4),i);continue}
  const rgb=toRgb(...transferLab(toLab(d[i],d[i+1],d[i+2]),ss,rs,intensity));
  out[i]=rgb[0];out[i+1]=rgb[1];out[i+2]=rgb[2];out[i+3]=d[i+3];
 }
 return{image:new ImageData(out,src.width,src.height),sourceStats:ss,referenceStats:rs,sourceData:src};
}
function draw(canvas,data){canvas.width=data.width;canvas.height=data.height;canvas.getContext("2d").putImageData(data,0,0)}
function makeLut(ss,rs,intensity,size){
 const lines=['TITLE "LisCine Reinhard CIE LAB Color Match"',"LUT_3D_SIZE "+size,"DOMAIN_MIN 0.0 0.0 0.0","DOMAIN_MAX 1.0 1.0 1.0"];
 for(let blue=0;blue<size;blue++)for(let green=0;green<size;green++)for(let red=0;red<size;red++){
  const p=toLab(red/(size-1)*255,green/(size-1)*255,blue/(size-1)*255);
  const rgb=toRgb(...transferLab(p,ss,rs,intensity));
  const row=rgb.map(v=>(clamp(v/255)).toFixed(6));
  if(row.some(v=>!Number.isFinite(Number(v))))throw new Error("Non-finite LUT value");
  lines.push(row.join(" "));
 }
 const expected=size*size*size;
 if(lines.length!==expected+4)throw new Error("Unexpected LUT row count");
 const output=lines.join("\n")+"\n";
 if(/NaN|Infinity/.test(output))throw new Error("Invalid LUT numeric value");
 return output;
}
function updateSplit(v){$("afterClip").style.width=v+"%";$("compareLine").style.left=v+"%"}
$("matchButton").addEventListener("click",()=>{
 let srcData=null,refData=null;
 try{
  $("matchButton").disabled=true;status("Đang phân tích và cân chỉnh màu (CIE Lab)…");
  srcData=new ImageData(new Uint8ClampedArray(state.source.data.data),state.source.data.width,state.source.data.height);refData=new ImageData(new Uint8ClampedArray(state.reference.data.data),state.reference.data.width,state.reference.data.height);
  const result=matchImages(srcData,refData,+$("intensity").value/100,$("autoBalance").checked);
  draw($("beforeCanvas"),result.sourceData);draw($("afterOverlay"),result.image);
  $("compareEmpty").hidden=true;
  ["beforeCanvas","afterOverlay","compareLine","beforeLabel","afterLabel"].forEach(id=>$(id).hidden=false);
  $("afterClip").style.display="block";$("compareRange").disabled=false;
  updateSplit(+$("compareRange").value);
  state.lutStats={source:result.sourceStats,reference:result.referenceStats,intensity:+$("intensity").value/100};
  state.lutText=makeLut(result.sourceStats,result.referenceStats,state.lutStats.intensity,+$("lutSize").value);
  $("exportButton").disabled=false;$("resultBadge").textContent="MATCH COMPLETE";
  status("Đã cân chỉnh màu. Bố có thể xem kết quả hoặc xuất LUT.");
 }catch(e){console.error(e);state.lutText=null;$("exportButton").disabled=true;status("Đã xảy ra lỗi hoặc thiết bị không đủ bộ nhớ. Bố hãy thử ảnh nhỏ hơn.");}
 finally{$("matchButton").disabled=!(state.source&&state.reference)}
});
$("compareRange").addEventListener("input",e=>updateSplit(+e.target.value));
$("intensity").addEventListener("input",e=>{$("intensityValue").textContent=e.target.value+"%"});
["intensity","autoBalance"].forEach(id=>$(id).addEventListener("change",()=>{if(state.source&&state.reference)$("matchButton").click()}));
$("lutSize").addEventListener("change",()=>{if(state.lutStats){try{state.lutText=makeLut(state.lutStats.source,state.lutStats.reference,state.lutStats.intensity,+$("lutSize").value);$("exportButton").disabled=false}catch(e){status("Không thể tạo LUT với thiết lập này.");$("exportButton").disabled=true}}});
$("exportButton").addEventListener("click",()=>{
 if(!state.lutText)return;
 const blob=new Blob([state.lutText],{type:"text/plain;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="LisCine-ColorMatch-"+$("lutSize").value+"x.cube";a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);status("Đã xuất tệp .cube. Bố có thể nhập LUT vào phần mềm dựng phim.");
});
})();