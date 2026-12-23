#!/usr/bin/env python3
"""LisCine LAB chroma transfer v1 baseline. Offline tool only.
Install: python -m pip install numpy opencv-python
Run: python tools/liscine_lab_transfer.py --a frames_A --b frames_B --out output
Optional masks: --mask-a masks_A --mask-b masks_B
Sampling: --sampling pooled|balanced-frame
Shot map JSON: {"shot_01":{"a":["a01.png"],"b":["b01.png"]}, ...}
"""
import argparse, csv, json, math, re, sys
from pathlib import Path
import cv2
import numpy as np

EXTS={".jpg",".jpeg",".png",".tif",".tiff",".bmp",".webp"}
N=33
MIN_VALID=1000
MIN_AFTER_TRIM=500
MAX_DELTA_AB=12.0

def die(msg): raise RuntimeError(msg)
def smoothstep(a,b,x):
    t=np.clip((x-a)/(b-a),0.0,1.0)
    return t*t*(3.0-2.0*t)
def finite(name,x):
    if not np.all(np.isfinite(x)): die(f"NaN/Inf detected in {name}")
def files(folder):
    if not folder.is_dir(): die(f"Missing directory: {folder}")
    out=sorted(p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in EXTS)
    if not out: die(f"No image frames in {folder}")
    return out
def read_image(path):
    x=cv2.imread(str(path),cv2.IMREAD_UNCHANGED)
    if x is None: die(f"Cannot read image: {path}")
    if x.ndim==2:
        x=cv2.cvtColor(x,cv2.COLOR_GRAY2BGR); valid=np.ones(x.shape[:2],bool)
    elif x.ndim==3 and x.shape[2]==4:
        valid=x[:,:,3]>0; x=x[:,:,:3]
    elif x.ndim==3 and x.shape[2]==3: valid=np.ones(x.shape[:2],bool)
    else: die(f"Unsupported image channels: {path}")
    if x.dtype!=np.uint8:
        if np.issubdtype(x.dtype,np.integer): x=np.clip(x.astype(np.float32)*255/np.iinfo(x.dtype).max,0,255).astype(np.uint8)
        else: die(f"Expected integer image: {path}")
    finite(f"image {path}",x)
    return x,valid
def mask_for(folder,image):
    if folder is None: return None
    for p in (folder/(image.stem+".png"),folder/(image.stem+".jpg"),folder/image.name):
        if p.is_file(): return p
    die(f"Missing matching mask for {image.name}")
def read_mask(path,shape):
    if path is None: return np.ones(shape,bool)
    m=cv2.imread(str(path),cv2.IMREAD_UNCHANGED)
    if m is None or m.shape[:2]!=shape: die(f"Invalid/mismatched mask: {path}")
    if m.ndim==3: m=m[:,:,3] if m.shape[2]==4 else cv2.cvtColor(m[:,:,:3],cv2.COLOR_BGR2GRAY)
    return m>0

# Exact app.js transfer convention: sRGB EOTF -> XYZ D65 -> CIELAB.
def srgb_decode(v):
    v=np.asarray(v,dtype=np.float64)/255.0
    return np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4)
def srgb_encode(v):
    v=np.maximum(np.asarray(v,dtype=np.float64),0.0)
    return 255.0*np.where(v<=.0031308,12.92*v,1.055*np.power(v,1/2.4)-.055)
def f_lab(t): return np.where(t>216/24389,np.cbrt(np.maximum(t,0)),(841/108)*t+4/29)
def inv_f_lab(t): return np.where(t>6/29,t*t*t,(108/841)*(t-4/29))
def rgb_to_lab(rgb):
    rgb=np.asarray(rgb,dtype=np.float64); finite("RGB input",rgb)
    lin=srgb_decode(rgb); R,G,B=np.moveaxis(lin,-1,0)
    X=(R*.4124564+G*.3575761+B*.1804375)/.95047
    Y=R*.2126729+G*.7151522+B*.0721758
    Z=(R*.0193339+G*.119192+B*.9503041)/1.08883
    fx,fy,fz=f_lab(X),f_lab(Y),f_lab(Z)
    return np.stack([np.clip(116*fy-16,0,100),np.clip(500*(fx-fy),-160,160),np.clip(200*(fy-fz),-160,160)],axis=-1)
def _lab_raw_rgb(lab):
    L,a,b=np.moveaxis(lab,-1,0); fy=(np.clip(L,0,100)+16)/116
    X=.95047*inv_f_lab(fy+a/500); Y=inv_f_lab(fy); Z=1.08883*inv_f_lab(fy-b/200)
    return np.stack([X*3.2404542+Y*-1.5371385+Z*-.4985314,
      X*-.969266+Y*1.8760108+Z*.041556,
      X*.0556434+Y*-.2040259+Z*1.0572252],axis=-1)
def lab_to_rgb(lab):
    lab=np.asarray(lab,dtype=np.float64); L,a,b=np.moveaxis(lab,-1,0)
    raw=_lab_raw_rgb(lab); good=np.all((raw>=0)&(raw<=1),axis=-1)
    if not np.all(good):
        lo=np.zeros(L.shape); hi=np.ones(L.shape)
        neutral=lab.copy(); neutral[...,1:]=0; best=_lab_raw_rgb(neutral)
        for _ in range(10):
            mid=(lo+hi)/2; test=lab.copy(); test[...,1:]=lab[...,1:]*mid[...,None]
            candidate=_lab_raw_rgb(test); ok=np.all((candidate>=0)&(candidate<=1),axis=-1)
            best=np.where(ok[...,None],candidate,best)
            lo=np.where(ok,mid,lo); hi=np.where(ok,hi,mid)
        raw=np.where(good[...,None],raw,best)
    return np.clip(srgb_encode(raw),0,255)

def valid_pixels(bgr,alpha,mask):
    return alpha & mask & (cv2.cvtColor(bgr,cv2.COLOR_BGR2GRAY)>3)
def frame_points(path,mask_dir,seed,max_points):
    im,alpha=read_image(path)
    valid=valid_pixels(im,alpha,read_mask(mask_for(mask_dir,path),im.shape[:2]))
    count=int(valid.sum())
    if count<MIN_VALID: die(f"Too few valid pixels after alpha/mask/black guard in {path.name}: {count} < {MIN_VALID}")
    ab=rgb_to_lab(im[:,:,::-1].astype(np.float64))[...,1:]
    pts=ab.reshape(-1,2)[valid.ravel()]; finite(f"valid LAB samples {path.name}",pts)
    if len(pts)>max_points:
        rng=np.random.default_rng(seed); pts=pts[rng.choice(len(pts),size=max_points,replace=False)]
    radius=np.linalg.norm(pts,axis=1); lo,hi=np.percentile(radius,[1,99]); pts=pts[(radius>=lo)&(radius<=hi)]
    if len(pts)<MIN_AFTER_TRIM: die(f"Too few samples after robust trim in {path.name}: {len(pts)} < {MIN_AFTER_TRIM}")
    finite(f"trimmed samples {path.name}",pts)
    return pts,{"file":path.name,"width":im.shape[1],"height":im.shape[0],"valid_pixels_after_mask":count,"fit_samples":int(len(pts))}
def sample_frames(paths,mask_dir,limit,seed,mode="pooled"):
    chunks=[]; records=[]
    per_frame=max(MIN_VALID,limit//len(paths)) if mode=="balanced-frame" else limit
    for i,p in enumerate(paths):
        pts,rec=frame_points(p,mask_dir,seed+i,per_frame); chunks.append(pts); records.append(rec)
    if mode=="balanced-frame":
        n=min(len(v) for v in chunks); chunks=[v[:n] for v in chunks]
    allpts=np.concatenate(chunks,axis=0)
    if len(allpts)>limit:
        rng=np.random.default_rng(seed); allpts=allpts[rng.choice(len(allpts),size=limit,replace=False)]
    finite("combined frame samples",allpts)
    return allpts,records
def sqrt_cov(cov,inverse=False):
    vals,vecs=np.linalg.eigh(cov)
    if not np.all(np.isfinite(vals)): die("Non-finite covariance eigenvalues")
    vals=np.maximum(vals,1e-4)
    return (vecs*(1/np.sqrt(vals) if inverse else np.sqrt(vals)))@vecs.T
def fit(A,B):
    if len(A)<MIN_AFTER_TRIM or len(B)<MIN_AFTER_TRIM: die("Insufficient A/B fit samples")
    finite("A fit",A); finite("B fit",B)
    ma=A.mean(axis=0); mb=B.mean(axis=0)
    ca=np.cov(A,rowvar=False)+np.eye(2)*1e-3; cb=np.cov(B,rowvar=False)+np.eye(2)*1e-3
    M=sqrt_cov(ca)@sqrt_cov(cb,True)
    if not all(np.all(np.isfinite(v)) for v in (ma,mb,M)): die("Non-finite fit parameters")
    return mb,ma,M,{"mean_A_ab":ma.tolist(),"mean_B_ab":mb.tolist(),"matrix":M.tolist(),"cov_A":ca.tolist(),"cov_B":cb.tolist()}
def skin_weight(L,a,b):
    chroma=np.hypot(a,b); hue=np.degrees(np.arctan2(b,a+1e-9))
    w=(smoothstep(5,13,a)*(1-smoothstep(34,46,a))*smoothstep(5,14,b)*(1-smoothstep(44,56,b))*
       smoothstep(12,24,hue)*(1-smoothstep(72,88,hue))*smoothstep(14,25,L)*(1-smoothstep(86,94,L))*
       smoothstep(5,14,chroma))
    return np.clip(w,0,1)
def map_lab(lab_img,mb,ma,M,strength=.70):
    finite("input LAB image",lab_img)
    L=lab_img[...,0]; ab=lab_img[...,1:]; a=ab[...,0]; b=ab[...,1]
    mapped=(ab-mb.astype(np.float64))@M.astype(np.float64).T+ma.astype(np.float64)
    delta=np.clip(mapped-ab,-MAX_DELTA_AB,MAX_DELTA_AB)
    chroma=np.hypot(a,b); low_chroma=smoothstep(3,16,chroma)
    tonal=smoothstep(5,13,L)*(1-smoothstep(91,98,L))
    skin_roll=1.0-.72*skin_weight(L,a,b)
    cast=float(np.linalg.norm(ma)); release=float(np.clip((cast-4)/20,0,1)*.12)
    neutral=np.where(chroma<3,release,smoothstep(2,8,chroma))
    weight=(float(strength)*low_chroma*tonal*skin_roll*neutral)[...,None]
    out=lab_img.copy(); out[...,1:]=ab+delta*weight
    finite("transferred LAB",out)
    return out
def write_lut(path,mb,ma,M,strength,title):
    lines=[f'TITLE "{title}"',f"LUT_3D_SIZE {N}","DOMAIN_MIN 0.0 0.0 0.0","DOMAIN_MAX 1.0 1.0 1.0"]
    grid=np.linspace(0,1,N,dtype=np.float64)
    blue,green,red=np.meshgrid(grid,grid,grid,indexing="ij")
    identity=np.stack([red,green,blue],axis=-1)*255
    transformed=lab_to_rgb(map_lab(rgb_to_lab(identity),mb,ma,M,1.0))/255
    result=np.clip(strength*transformed+(1-strength)*identity/255,0,1).reshape(-1,3)
    finite("LUT grid",result)
    if result.shape!=(N**3,3): die(f"LUT grid shape mismatch: {result.shape}")
    lines.extend(" ".join(f"{v:.6f}" for v in row) for row in result)
    expected=N**3
    if len(lines)!=expected+4: die(f"LUT count {len(lines)-4}, expected {expected}")
    pat=re.compile(r"^(?:0|1)\.\d{6} (?:0|1)\.\d{6} (?:0|1)\.\d{6}$")
    for i,row in enumerate(lines[4:],1):
        if not pat.fullmatch(row): die(f"Invalid RGB formatting at row {i}")
        vals=[float(v) for v in row.split(" ")]
        if len(vals)!=3 or not all(math.isfinite(v) and 0<=v<=1 for v in vals): die(f"Invalid RGB value at row {i}")
    data=("\n".join(lines)+"\n").encode("utf-8")
    if data.startswith(b"\xef\xbb\xbf") or b"\r" in data: die("BOM/CR detected")
    text=data.decode("utf-8")
    if text.startswith("\n") or "\n\n" in text or not text.endswith("\n"): die("Blank line detected")
    if len(text[:-1].split("\n"))!=expected+4: die("Serialized line count mismatch")
    tmp=path.with_suffix(path.suffix+".tmp"); tmp.write_bytes(data); tmp.replace(path)
def metrics(bgr,valid):
    count=int(valid.sum())
    if count<MIN_VALID: die(f"Too few valid pixels for brightness measurement: {count}")
    L=rgb_to_lab(bgr[:,:,::-1].astype(np.float64))[...,0]
    rgb=bgr[:,:,::-1].astype(np.float64)/255
    lin=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
    Y=.2126*lin[:,:,0]+.7152*lin[:,:,1]+.0722*lin[:,:,2]
    finite("brightness metrics",np.stack([L[valid],Y[valid]],axis=-1))
    return {"mean_Lstar":float(L[valid].mean()),"mean_Y":float(Y[valid].mean()),"measured_pixels":count}
def appjs_stats(samples):
    triplets=np.column_stack([np.full(len(samples),50.0),samples])
    return {"mean":triplets.mean(axis=0),"std":triplets.std(axis=0)}
def appjs_map(rgb,ss,rs,intensity=.70,saturation=1.0):
    L,a,b=rgb_to_lab(np.asarray(rgb,dtype=np.float64).reshape(1,1,3))[0,0]
    roll=float(smoothstep(4,20,L)*(1-smoothstep(80,97,L)))
    def safe_scale(src,ref): return 1.0 if not np.isfinite(src) or not np.isfinite(ref) or src<3 or ref<3 else float(np.clip(ref/src,.78,1.28))
    ta=rs["mean"][1]+(a-ss["mean"][1])*safe_scale(ss["std"][1],rs["std"][1])
    tb=rs["mean"][2]+(b-ss["mean"][2])*safe_scale(ss["std"][2],rs["std"][2])
    blend=float(np.clip(intensity,0,1))*roll
    aa=(a+(ta-a)*blend)*saturation; bb=(b+(tb-b)*blend)*saturation
    src=math.hypot(a,b); dst=math.hypot(aa,bb); floor=src*(.82+.18*(1-blend)) if src>4 else 0
    if dst<floor and dst>1e-9: aa*=floor/dst; bb*=floor/dst
    elif dst<=1e-9 and floor>0: aa=a/src*floor; bb=b/src*floor
    return np.clip(lab_to_rgb(np.array([[[L,aa,bb]]]))[0,0]/255,0,1)
def parity_report(out,mb,ma,M,A,B,strength):
    ss=appjs_stats(B); rs=appjs_stats(A)
    probes=[[0,0,0],[16,16,16],[32,32,32],[64,64,64],[128,128,128],[192,192,192],[255,255,255],[180,120,90],[80,130,170],[220,180,130]]
    rows=[]
    for requested in probes:
        ci=np.rint(np.asarray(requested,dtype=float)/255*32).astype(int); cr=ci/32*255
        cl=rgb_to_lab(cr.reshape(1,1,3))
        pyc=np.clip(strength*lab_to_rgb(map_lab(cl,mb,ma,M,1.0))[0,0]/255+(1-strength)*cr/255,0,1)
        jsc=np.clip(strength*appjs_map(cr,ss,rs)+(1-strength)*cr/255,0,1)
        hi=np.rint(np.asarray(requested,dtype=float)/255*63).astype(int); hr=hi/63*255
        hl=rgb_to_lab(hr.reshape(1,1,3))
        pyh=np.clip(strength*lab_to_rgb(map_lab(hl,mb,ma,M,1.0))[0,0]/255+(1-strength)*hr/255,0,1)
        jsh=np.clip(strength*appjs_map(hr,ss,rs)+(1-strength)*hr/255,0,1)
        blue,green,red=hi[2],hi[1],hi[0]; px=(blue%8)*64+red; py=(blue//8)*64+green
        rows.append({"requested_rgb":requested,"cube33_grid_rgb":np.round(cr,3).tolist(),
          "python_cube33_rgb_8bit":np.round(pyc*255,3).tolist(),"app_js_cube33_rgb_8bit":np.round(jsc*255,3).tolist(),
          "cube33_abs_delta_rgb_8bit":np.round(np.abs(pyc-jsc)*255,3).tolist(),
          "hald64_grid_rgb":np.round(hr,3).tolist(),"hald64_png_pixel_xy":{"x":int(px),"y":int(py)},
          "python_hald64_grid_rgb_8bit":np.round(pyh*255,3).tolist(),"app_js_hald64_grid_rgb_8bit":np.round(jsh*255,3).tolist(),
          "hald64_abs_delta_rgb_8bit":np.round(np.abs(pyh-jsh)*255,3).tolist()})
    payload={"note":"Pixel probes compare Python covariance transfer against current app.js exporter math at 33^3 .cube and 64^3 HaldCLUT grid nodes. app.js uses per-channel mean/std; Python uses 2D covariance. Differences are diagnostic, not concealed or treated as gamma errors.",
      "transfer_function":"Same app.js transfer: sRGB EOTF C/12.92 when C<=0.04045, else ((C+0.055)/1.055)^2.4; XYZ D65 matrix/white point; CIE Lab piecewise f(t). Reverse path mirrors app.js rawRgb/rgbSafe with 10-step chroma gamut compression.",
      "opencv_role":"OpenCV is used for decoding, masks, grayscale matte guard and PNG writing only. cv2.COLOR_BGR2LAB / COLOR_LAB2BGR are not used.",
      "hald_layout":"Level 8, 64^3 grid in 512x512 PNG: tile index blue; red advances X; green advances Y; x=(blue%8)*64+red, y=(blue//8)*64+green.","probes":rows}
    (out/"appjs-lut-pixel-parity.json").write_text(json.dumps(payload,indent=2),encoding="utf-8")
    with (out/"appjs-lut-pixel-parity.csv").open("w",newline="",encoding="utf-8") as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0].keys())); w.writeheader()
        for row in rows: w.writerow({k:(json.dumps(v,separators=(",",":")) if isinstance(v,(list,dict)) else v) for k,v in row.items()})
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--a",required=True,type=Path); ap.add_argument("--b",required=True,type=Path); ap.add_argument("--out",required=True,type=Path)
    ap.add_argument("--mask-a",type=Path); ap.add_argument("--mask-b",type=Path)
    ap.add_argument("--strength",type=float,default=.70); ap.add_argument("--max-samples",type=int,default=250000)
    ap.add_argument("--sampling",choices=["pooled","balanced-frame"],default="pooled")
    ap.add_argument("--shot-map",type=Path,help="JSON: {shot:{a:[filenames],b:[filenames]}}; writes one LUT per shot")
    ap.add_argument("--title",default="LisCine LAB Chroma Transfer 33")
    x=ap.parse_args()
    if not 0<=x.strength<=1: die("strength must be in [0,1]")
    if x.max_samples<2000: die("max-samples must be >= 2000")
    apaths=files(x.a); bpaths=files(x.b); x.out.mkdir(parents=True,exist_ok=True)
    A,ar=sample_frames(apaths,x.mask_a,x.max_samples//2,100,x.sampling)
    B,br=sample_frames(bpaths,x.mask_b,x.max_samples//2,200,x.sampling)
    mb,ma,M,fit_info=fit(A,B)
    lut_path=x.out/"liscine-lab-chroma-33.cube"; write_lut(lut_path,mb,ma,M,x.strength,x.title)
    src=bpaths[0]; before,alpha=read_image(src)
    valid=valid_pixels(before,alpha,read_mask(mask_for(x.mask_b,src),before.shape[:2]))
    if int(valid.sum())<MIN_VALID: die(f"Too few valid B pixels for preview after mask: {int(valid.sum())}")
    full_lab=rgb_to_lab(before[:,:,::-1].astype(np.float64))
    full_after=np.clip(lab_to_rgb(map_lab(full_lab,mb,ma,M,1.0))[:,:,::-1],0,255).astype(np.uint8)
    after=np.clip(x.strength*full_after.astype(np.float64)+(1-x.strength)*before.astype(np.float64),0,255).astype(np.uint8)
    after[~valid]=before[~valid]
    comparison=np.concatenate([before,np.full((before.shape[0],8,3),32,np.uint8),after],axis=1)
    comp_path=x.out/"liscine-before-after.png"
    if not cv2.imwrite(str(comp_path),comparison): die("Cannot write comparison PNG")
    bm=metrics(before,valid); am=metrics(after,valid)
    dL=am["mean_Lstar"]-bm["mean_Lstar"]; dY=am["mean_Y"]-bm["mean_Y"]
    parity_report(x.out,mb,ma,M,A,B,x.strength)
    shot_outputs=[]
    if x.shot_map:
        spec=json.loads(x.shot_map.read_text(encoding="utf-8"))
        if not isinstance(spec,dict) or not spec: die("shot-map must be a non-empty JSON object")
        for shot,entry in spec.items():
            if not isinstance(entry,dict) or not entry.get("a") or not entry.get("b"): die(f"shot-map entry {shot} requires non-empty a and b filename lists")
            aa=[x.a/name for name in entry["a"]]; bb=[x.b/name for name in entry["b"]]
            if any(not p.is_file() for p in aa+bb): die(f"shot-map {shot} references missing A/B frame")
            sa,_=sample_frames(aa,x.mask_a,x.max_samples//2,301,"balanced-frame")
            sb,_=sample_frames(bb,x.mask_b,x.max_samples//2,401,"balanced-frame")
            smb,sma,sM,_=fit(sa,sb); safe=re.sub(r"[^A-Za-z0-9_.-]+","_",shot)
            sp=x.out/f"liscine-{safe}-33.cube"; write_lut(sp,smb,sma,sM,x.strength,f"LisCine {shot} LAB Transfer 33")
            shot_outputs.append({"shot":shot,"lut":str(sp)})
    report={"project":"LisCine","method":"2D covariance transfer in CIELAB a*/b*; L* held constant","sampling_mode":x.sampling,
      "reference_A_frames":ar,"target_B_frames":br,"strength":x.strength,"identity_blend":1-x.strength,
      "lut":{"path":str(lut_path),"size":"33x33x33","rgb_entries":N**3,"header_lines":4,"encoding":"UTF-8 no BOM","newline":"LF","order":"Blue outer, Green middle, Red inner (R fastest)"},
      "color_space":{"rgb_transfer":"sRGB EOTF/OETF","xyz_white":"D65","lab":"CIELAB, app.js-compatible matrices/constants","opencv_lab_conversion":"not used; cv2.cvtColor RGB<->LAB deliberately avoided"},
      "fit":fit_info,"brightness":{"before":bm,"after":am,"delta_mean_Lstar":float(dL),"delta_mean_Y":float(dY),
      "note":"L* is fixed by LAB chroma transform; small measured delta can result from RGB gamut compression, 8-bit quantization and RGB blend."},
      "protection":{"skin":"feathered conservative skin envelope, smoothly rolls transfer down to 28%","low_chroma":"smooth fade-in from chroma 3 to 16",
      "neutral":"white/black anchor with up to 12% release for clear reference cast","shadow_highlight":"soft tonal feather","delta_ab_clip":f"±{MAX_DELTA_AB} Lab units"},
      "appjs_parity":{"json":"appjs-lut-pixel-parity.json","csv":"appjs-lut-pixel-parity.csv","status":"DIAGNOSTIC: app.js mean/std and Python covariance are different algorithms; RGB pixel deltas recorded."},
      "shot_luts":shot_outputs,"halation_glow":"Not embedded in standard 3D .cube; separate post-production pass.",
      "comparison_image":str(comp_path),"warnings":["Distribution-based transfer, not semantic object matching.","Review skin and neutral areas visually.",
      "Masks and near-black matte pixels excluded from fitting/measurement.","No missing frame or pixel data is fabricated; insufficient valid data aborts the run."]}
    report_path=x.out/"liscine-color-report.json"; report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print("PASS LUT:",lut_path); print("PASS comparison:",comp_path); print("PASS report:",report_path)
    print("PASS parity diagnostics:",x.out/"appjs-lut-pixel-parity.json")
    print(f"Mean L*: {bm['mean_Lstar']:.4f} -> {am['mean_Lstar']:.4f} (delta {dL:+.4f})")
    print(f"Mean Y: {bm['mean_Y']:.6f} -> {am['mean_Y']:.6f} (delta {dY:+.6f})")
    print("Halation/glow requires separate post-production pass.")
    return 0
if __name__=="__main__":
    try: raise SystemExit(main())
    except Exception as e: print("FAIL-FAST:",e,file=sys.stderr); raise SystemExit(1)
