/* ====== Config ====== */
const COLORS = [
  {name:'橙 Orange', value:'#FF7A00'},
  {name:'黑 Deep Black', value:'#111111'},
  {name:'奶黄 Cream Yellow', value:'#FFE9A8'},
  {name:'粉 Pink', value:'#FF7FB0'},
  {name:'香槟米 Champagne', value:'#F7E7CE'},
  {name:'苔绿 Moss', value:'#597D4A'},
  {name:'酒红 Burgundy', value:'#7F1D2D'},
  {name:'天蓝 Sky', value:'#86C5FF'}
];

const STYLES = [
  {id:'moon-rabbit', name:'Moon Rabbit'},
  {id:'clean-fit',  name:'Clean Fit'},
  {id:'twill',      name:'Twill'},
  {id:'racing',     name:'Racing'},
  {id:'sports',     name:'Sports'},
  {id:'mountain',   name:'Mountain'},
  {id:'ballet',     name:'Ballet Girl'},
  {id:'y2k',        name:'Y2K'}
];

let state = {
  facingMode: 'user',
  beautyOn: true,
  bubblesOn: true,
  bandColor: COLORS[0].value,
  styleId: 'moon-rabbit',
  customText: 'ECI SPORTS',
  textSize: 36,
  textWeight: 700,
  loopText: true,
};

const video = document.getElementById('video');
const overlay = document.getElementById('overlay');
const octx = overlay.getContext('2d');
let stream = null;

/* ====== UI binding ====== */
const colorDot = document.getElementById('colorDot');
const colorSwatches = document.getElementById('colorSwatches');
const styleGallery = document.getElementById('styleGallery');
const shutterBtn = document.getElementById('shutterBtn');
const flipBtn = document.getElementById('flipBtn');
const colorPickerBtn = document.getElementById('colorPickerBtn');
const textInput = document.getElementById('customText');
const textSize = document.getElementById('textSize');
const textWeight = document.getElementById('textWeight');
const loopText = document.getElementById('loopText');
const beautyToggle = document.getElementById('beautyToggle');
const arToggle = document.getElementById('arToggle');
const helpBtn = document.getElementById('helpBtn');
const help = document.getElementById('help');
const closeHelp = document.getElementById('closeHelp');

function setColor(color) {
  state.bandColor = color;
  colorDot.style.background = color;
}
setColor(state.bandColor);

COLORS.forEach(c => {
  const b = document.createElement('button');
  b.title = c.name;
  b.style.background = c.value;
  b.addEventListener('click', () => setColor(c.value));
  colorSwatches.appendChild(b);
});

STYLES.forEach(s => {
  const b = document.createElement('button');
  b.innerHTML = `<span>${s.name}</span>`;
  b.addEventListener('click', ()=> state.styleId = s.id);
  styleGallery.appendChild(b);
});

document.querySelectorAll('.seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.seg-btn').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
    btn.classList.add('active');
    const tabId = btn.dataset.tab;
    document.getElementById('tab-'+tabId).classList.add('active');
  });
});

textInput.value = state.customText;
textSize.value = state.textSize;
textWeight.value = state.textWeight;
loopText.checked = state.loopText;

textInput.addEventListener('input', e=> state.customText = e.target.value);
textSize.addEventListener('input', e=> state.textSize = parseInt(e.target.value,10));
textWeight.addEventListener('input', e=> state.textWeight = parseInt(e.target.value,10));
loopText.addEventListener('change', e=> state.loopText = e.target.checked);

beautyToggle.addEventListener('click', ()=>{
  state.beautyOn = !state.beautyOn;
  beautyToggle.classList.toggle('on', state.beautyOn);
});
arToggle.addEventListener('click', ()=>{
  state.bubblesOn = !state.bubblesOn;
  arToggle.classList.toggle('on', state.bubblesOn);
});
helpBtn.addEventListener('click', ()=> help.classList.remove('hidden'));
closeHelp.addEventListener('click', ()=> help.classList.add('hidden'));

/* ====== Camera ====== */
async function startCamera() {
  if (stream) stream.getTracks().forEach(t=>t.stop());
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: state.facingMode, width:{ideal:1280}, height:{ideal:720} },
      audio: false
    });
  } catch(e){
    // fallback without facingMode (iOS older)
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio:false });
  }
  video.srcObject = stream;
  await video.play();
  resizeCanvas();
}
flipBtn.addEventListener('click', async ()=>{
  state.facingMode = (state.facingMode === 'user')? 'environment' : 'user';
  await startCamera();
});

function resizeCanvas(){
  overlay.width = video.videoWidth || overlay.clientWidth;
  overlay.height = video.videoHeight || overlay.clientHeight;
}
window.addEventListener('resize', resizeCanvas);

/* ====== FaceMesh ====== */
let latestResults = null;
const faceMesh = new FaceMesh.FaceMesh({locateFile: (f)=>`https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${f}`});
faceMesh.setOptions({
  maxNumFaces: 1,
  refineLandmarks: true,
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5,
});
faceMesh.onResults((results)=>{
  latestResults = results;
});

async function runFaceMesh(){
  if (!video.videoWidth) { requestAnimationFrame(runFaceMesh); return; }
  await faceMesh.send({image: video});
  requestAnimationFrame(runFaceMesh);
}

/* ====== Render Headband & AR ====== */
function lerp(a,b,t){return a+(b-a)*t;}
function dist(a,b){const dx=a.x-b.x, dy=a.y-b.y; return Math.hypot(dx,dy);}
function px(pt){ return { x: pt.x*overlay.width, y: pt.y*overlay.height }; }

// Procedural pattern painter
function fillPattern(ctx, rect, styleId, baseColor){
  const {x,y,w,h,angle} = rect;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = baseColor;
  roundRect(ctx, -w/2, -h/2, w, h, Math.min(h/2, 24));
  ctx.fill();

  // create pattern canvas
  const p = document.createElement('canvas');
  p.width = 128; p.height = 64;
  const pc = p.getContext('2d');
  pc.clearRect(0,0,p.width,p.height);
  pc.globalAlpha = 0.9;

  switch(styleId){
    case 'moon-rabbit': {
      // dotted sky + small moon (ear-like)
      pc.fillStyle = shade(baseColor, -30);
      pc.fillRect(0,0,p.width,p.height);
      pc.fillStyle = 'rgba(255,255,255,.25)';
      for(let i=0;i<70;i++){
        const rx = Math.random()*p.width, ry = Math.random()*p.height;
        pc.beginPath(); pc.arc(rx,ry,Math.random()*1.2+0.6,0,Math.PI*2); pc.fill();
      }
      // tiny moon
      pc.fillStyle = 'rgba(255,220,120,.9)';
      pc.beginPath(); pc.arc(98,18,10,0,Math.PI*2); pc.fill();
      pc.fillStyle = 'rgba(255,255,255,.7)';
      pc.beginPath(); pc.arc(108,18,6,0,Math.PI*2); pc.fill();
      break;
    }
    case 'clean-fit': {
      pc.fillStyle = shade(baseColor, -10);
      pc.fillRect(0,0,p.width,p.height);
      pc.fillStyle = 'rgba(255,255,255,.7)';
      pc.fillRect(0, p.height/2-4, p.width, 8);
      break;
    }
    case 'twill': {
      pc.fillStyle = shade(baseColor, -15);
      pc.fillRect(0,0,p.width,p.height);
      pc.strokeStyle = 'rgba(255,255,255,.35)';
      pc.lineWidth = 2;
      for(let x=-64;x<p.width+64;x+=8){
        pc.beginPath(); pc.moveTo(x,0); pc.lineTo(x+64,p.height); pc.stroke();
      }
      break;
    }
    case 'racing': {
      pc.fillStyle = shade(baseColor, -20);
      pc.fillRect(0,0,p.width,p.height);
      pc.fillStyle = 'rgba(255,255,255,.95)';
      pc.fillRect(p.width/2-8,0,6,p.height);
      pc.fillRect(p.width/2+6,0,6,p.height);
      break;
    }
    case 'sports': {
      pc.fillStyle = shade(baseColor, -15);
      pc.fillRect(0,0,p.width,p.height);
      pc.fillStyle = 'rgba(255,255,255,.35)';
      for(let yy=6;yy<p.height;yy+=10){
        for(let xx=6;xx<p.width;xx+=10){
          pc.beginPath(); pc.arc(xx,yy,2.3,0,Math.PI*2); pc.fill();
        }
      }
      break;
    }
    case 'mountain': {
      pc.fillStyle = shade(baseColor, -25);
      pc.fillRect(0,0,p.width,p.height);
      pc.fillStyle = 'rgba(255,255,255,.75)';
      pc.beginPath();
      pc.moveTo(12,48); pc.lineTo(36,18); pc.lineTo(60,48); pc.closePath(); pc.fill();
      pc.beginPath();
      pc.moveTo(60,48); pc.lineTo(88,28); pc.lineTo(112,48); pc.closePath(); pc.fill();
      break;
    }
    case 'ballet': {
      pc.fillStyle = shade(baseColor, -12);
      pc.fillRect(0,0,p.width,p.height);
      // ribbon bow
      pc.strokeStyle = 'rgba(255,255,255,.85)'; pc.lineWidth = 4;
      pc.beginPath();
      pc.moveTo(30,32); pc.quadraticCurveTo(12,8,30,12);
      pc.moveTo(30,32); pc.quadraticCurveTo(48,8,30,12);
      pc.moveTo(98,32); pc.quadraticCurveTo(80,8,98,12);
      pc.moveTo(98,32); pc.quadraticCurveTo(116,8,98,12);
      pc.stroke();
      break;
    }
    case 'y2k': {
      pc.fillStyle = shade(baseColor, -18);
      pc.fillRect(0,0,p.width,p.height);
      pc.fillStyle = 'rgba(255,255,255,.85)';
      // little star sparkles
      function sparkle(cx,cy,r){
        pc.beginPath();
        for(let i=0;i<8;i++){
          const ang = (Math.PI*2*i)/8;
          const rr = i%2 ? r*0.45 : r;
          const x = cx + Math.cos(ang)*rr;
        const y = cy + Math.sin(ang)*rr;
          if(i===0) pc.moveTo(x,y); else pc.lineTo(x,y);
        }
        pc.closePath(); pc.fill();
      }
      sparkle(24,16,7); sparkle(60,12,5); sparkle(92,22,6); sparkle(114,8,4);
      break;
    }
  }

  const pat = ctx.createPattern(p,'repeat');
  ctx.fillStyle = pat;
  roundRect(ctx, -w/2, -h/2, w, h, Math.min(h/2, 22));
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.restore();
}

// helper
function roundRect(ctx, x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r, y);
  ctx.lineTo(x+w-r, y);
  ctx.quadraticCurveTo(x+w, y, x+w, y+r);
  ctx.lineTo(x+w, y+h-r);
  ctx.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
  ctx.lineTo(x+r, y+h);
  ctx.quadraticCurveTo(x, y+h, x, y+h-r);
  ctx.lineTo(x, y+r);
  ctx.quadraticCurveTo(x, y, x+r, y);
  ctx.closePath();
}

function shade(hex, amt){
  let col = hex.replace('#','');
  if (col.length===3){
    col = col.split('').map(c=>c+c).join('');
  }
  const num = parseInt(col,16);
  let r = (num>>16)+amt, g = (num>>8 & 0x00FF)+amt, b = (num & 0x0000FF)+amt;
  r=Math.max(0,Math.min(255,r)); g=Math.max(0,Math.min(255,g)); b=Math.max(0,Math.min(255,b));
  return '#'+(r<<16 | g<<8 | b).toString(16).padStart(6,'0');
}

// Bubble system
const bubbles = [];
let lastBubbleAt = 0;
function spawnBubble(x,y){
  const r = 10 + Math.random()*12;
  bubbles.push({x,y, r, vy: -(1.2+Math.random()*1.2), vx: (Math.random()-.5)*0.6, a:1, rot: Math.random()*Math.PI});
}

function drawBubbles(ctx){
  for (let i=bubbles.length-1;i>=0;i--){
    const b = bubbles[i];
    b.x += b.vx;
    b.y += b.vy;
    b.a -= 0.01;
    b.r *= 1.003;
    if (b.a<=0){ bubbles.splice(i,1); continue; }
    ctx.save();
    ctx.globalAlpha = Math.max(0,b.a);
    const grad = ctx.createRadialGradient(b.x-2,b.y-2,1,b.x,b.y,b.r);
    grad.addColorStop(0,'rgba(255,255,255,.9)');
    grad.addColorStop(1,'rgba(255,255,255,.15)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.fill();
    // fake logo text
    ctx.fillStyle = 'rgba(50,50,200,.9)';
    ctx.font = 'bold 10px Inter, system-ui, -apple-system';
    ctx.textAlign = 'center';
    ctx.fillText('ECI', b.x, b.y+3);
    ctx.restore();
  }
}

function render(){
  octx.clearRect(0,0,overlay.width, overlay.height);
  if (latestResults && latestResults.multiFaceLandmarks && latestResults.multiFaceLandmarks.length){
    const lm = latestResults.multiFaceLandmarks[0];
    // temples (approx)
    const L = px(lm[127]);
    const R = px(lm[356]);
    const C = { x: (L.x+R.x)/2, y: (L.y+R.y)/2 };
    const faceW = Math.hypot(R.x-L.x, R.y-L.y);
    const angle = Math.atan2(R.y-L.y, R.x-L.x);

    // headband rect
    const width = faceW * 1.55;        // cover to head sides
    const height = Math.max(28, faceW * 0.22); // thicker default
    const offset = -faceW * 0.22;      // lift up to forehead/hairline
    const rect = { x: C.x + Math.cos(angle - Math.PI/2)*(-offset),
                   y: C.y + Math.sin(angle - Math.PI/2)*(-offset),
                   w: width, h: height, angle: angle };

    // band
    fillPattern(octx, rect, state.styleId, state.bandColor);

    // text
    octx.save();
    octx.translate(rect.x, rect.y);
    octx.rotate(rect.angle);
    octx.fillStyle = '#fff';
    octx.strokeStyle = 'rgba(0,0,0,.25)';
    octx.lineWidth = 4;
    octx.font = `bold ${state.textSize}px Inter, system-ui, -apple-system`;
    octx.textAlign = 'center';
    if (state.customText){
      if (state.loopText){
        const spacing = octx.measureText(state.customText + '   ').width;
        const count = Math.ceil(rect.w / spacing) + 2;
        const t = (Date.now()/600) % 1;
        for(let i=-1;i<count;i++){
          const x = -rect.w/2 + (i*spacing) + (1-t)*spacing;
          octx.strokeText(state.customText, x, 10);
          octx.fillText(state.customText, x, 10);
        }
      } else {
        octx.strokeText(state.customText, 0, 10);
        octx.fillText(state.customText, 0, 10);
      }
    }
    octx.restore();

    // mouth open detection -> bubbles
    const topLip = px(lm[13]);
    const botLip = px(lm[14]);
    const mouthGap = Math.hypot(topLip.x-botLip.x, topLip.y-botLip.y);
    const ratio = mouthGap / faceW;
    const now = Date.now();
    if (state.bubblesOn && ratio > 0.065 && (now - lastBubbleAt) > 100){
      spawnBubble((topLip.x+botLip.x)/2, (topLip.y+botLip.y)/2);
      lastBubbleAt = now;
    }
  }

  drawBubbles(octx);
  requestAnimationFrame(render);
}

/* ====== Capture ====== */
const preview = document.getElementById('preview');
const previewImg = document.getElementById('previewImg');
const dlBtn = document.getElementById('dlBtn');
const shareBtn = document.getElementById('shareBtn');
const closePreview = document.getElementById('closePreview');

shutterBtn.addEventListener('click', ()=>{
  const w = overlay.width, h = overlay.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  // beautify via canvas filter when capturing
  if (state.beautyOn){
    ctx.filter = 'brightness(1.06) contrast(1.04) saturate(1.05) blur(0.4px)';
  }
  ctx.drawImage(video, 0,0, w,h);
  ctx.filter = 'none';
  ctx.drawImage(overlay, 0,0, w,h);

  const url = c.toDataURL('image/png');
  previewImg.src = url;
  dlBtn.href = url;
  preview.classList.remove('hidden');
});

closePreview.addEventListener('click', ()=> preview.classList.add('hidden'));

shareBtn.addEventListener('click', async ()=>{
  try{
    const res = await fetch(previewImg.src);
    const blob = await res.blob();
    const file = new File([blob],'headband.png',{type:'image/png'});
    if (navigator.canShare && navigator.canShare({files:[file]})){
      await navigator.share({ files:[file], title:'Headband', text:'Web AR 运动头带' });
    } else {
      alert('当前浏览器不支持原生分享，可直接“下载图片”。');
    }
  }catch(e){
    alert('分享失败，请先下载图片。');
  }
});

/* ====== Boot ====== */
(async function boot(){
  await startCamera();
  runFaceMesh();
  render();
})();