const CLASSES = [
  {id:'mug',   ar:'كوب',    en:'mug'},
  {id:'phone', ar:'موبايل', en:'phone'},
  {id:'book',  ar:'كتاب',   en:'book'}
];
const IMG = 128;
const $ = s => document.querySelector(s);
const statusEl = $('#status');
let model = null, stream = null, busy = false;

function setStatus(t, err){ statusEl.textContent = t; statusEl.className = 'status' + (err ? ' err' : ''); }

function renderBars(probs){
  const order = probs.map((p,i)=>({p,i})).sort((a,b)=>b.p-a.p);
  const best = order[0];
  $('#label').textContent = CLASSES[best.i].ar;
  $('#pct').textContent = Math.round(best.p*100) + '%';
  $('#caption').textContent = best.p > 0.75 ? 'تصنيف واثق' : (best.p > 0.5 ? 'تصنيف مرجّح' : 'التصنيف مش واضح — جرّب إضاءة أفضل');
  $('#bars').innerHTML = order.map(({p,i})=>`
    <div class="bar">
      <span>${CLASSES[i].ar}</span>
      <span class="track"><span class="fill ${i===best.i?'lead':''}" style="width:${(p*100).toFixed(1)}%"></span></span>
      <span class="v">${Math.round(p*100)}%</span>
    </div>`).join('');
}

function squareCanvas(src, sw, sh){
  const side = Math.min(sw, sh);
  const c = document.createElement('canvas'); c.width = IMG; c.height = IMG;
  const ctx = c.getContext('2d');
  ctx.drawImage(src, (sw-side)/2, (sh-side)/2, side, side, 0, 0, IMG, IMG);
  return c;
}

async function classify(canvas){
  if (!model || busy) return;
  busy = true;
  try{
    const t0 = performance.now();
    const input = tf.browser.fromPixels(canvas).toFloat().expandDims(0);
    let out = model.predict(input);
    if (Array.isArray(out)) out = out[0];
    const probs = Array.from(await out.data());
    input.dispose(); out.dispose();
    const ms = Math.round(performance.now() - t0);
    renderBars(probs);
    setStatus('خلص التصنيف في ' + ms + ' مللي ثانية');
  }catch(e){
    setStatus('حصل خطأ في التصنيف: ' + e.message, true);
  }finally{ busy = false; }
}

async function startCamera(){
  try{
    stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}, audio:false});
    const v = $('#video'); v.srcObject = stream; await v.play();
    v.style.display = 'block'; $('#preview').style.display = 'none'; $('#placeholder').style.display = 'none';
    $('#camBtn').textContent = 'اقفل الكاميرا';
    $('#shotBtn').disabled = false;
    setStatus('الكاميرا شغالة — قرّب الشيء واملأ الإطار');
  }catch(e){
    setStatus('مش قادر أفتح الكاميرا (' + e.name + '). ارفع صورة بدل كده.', true);
  }
}
function stopCamera(){
  if (stream){ stream.getTracks().forEach(t=>t.stop()); stream = null; }
  $('#video').style.display = 'none'; $('#shotBtn').disabled = true;
  $('#camBtn').textContent = 'شغّل الكاميرا';
  $('#placeholder').style.display = 'block';
  setStatus('الكاميرا مقفولة');
}

function wire(){
  $('#camBtn').addEventListener('click', ()=> stream ? stopCamera() : startCamera());
  $('#shotBtn').addEventListener('click', ()=>{
    const v = $('#video');
    if (!v.videoWidth) return;
    classify(squareCanvas(v, v.videoWidth, v.videoHeight));
  });
  $('#fileBtn').addEventListener('click', ()=> $('#fileInput').click());
  $('#fileInput').addEventListener('change', ev=>{
    const f = ev.target.files && ev.target.files[0]; if (!f) return;
    const img = new Image();
    img.onload = ()=>{
      if (stream) stopCamera();
      const p = $('#preview'); p.src = img.src; p.style.display = 'block'; $('#placeholder').style.display='none';
      classify(squareCanvas(img, img.naturalWidth, img.naturalHeight));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(f);
  });
}

async function boot(){
  wire();
  $('#classes').innerHTML = CLASSES.map(c=>`
    <div class="cls">
      <div class="hd"><span class="nm">${c.ar}</span><span class="ct">6 صور من مجموعة البيانات</span></div>
      <div class="thumbs">${[1,2,3,4,5,6].map(i=>`<img src="samples/${c.id}${i}.jpg" alt="${c.ar}" loading="lazy">`).join('')}</div>
    </div>`).join('');
  try{
    model = await tf.loadGraphModel('model/model.json');
    // warm-up so the first real tap is fast on phones
    const dummy = tf.zeros([1,IMG,IMG,3]);
    model.predict(dummy).dispose(); dummy.dispose();
    ['#camBtn','#shotBtn','#fileBtn'].forEach(s=>$(s).disabled=false);
    setStatus('الموديل جاهز — شغّل الكاميرا أو ارفع صورة');
  }catch(e){
    setStatus('الموديل مش بيحمّل: ' + e.message, true);
  }
}
boot();
