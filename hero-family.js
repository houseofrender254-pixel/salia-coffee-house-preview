// Approved pixels only. Responsive derivatives never exceed the 1409px source.
const familySource='/salia-coffee-house-preview/assets/brand-v6/family-refined.png';
const familySet=[640,960,1409].map(w=>`/salia-coffee-house-preview/assets/brand-v6/family-${w}.webp ${w}w`).join(', ');
export function familyFigure(){return `<figure class="family-composition" data-family>
 <div class="family-toolbar"><span>THE COMPLETE COLLECTION</span><div role="group" aria-label="Product family view"><button type="button" data-family-mode="detail" aria-pressed="true" aria-controls="family-pan">Closer look</button><button type="button" data-family-mode="all" aria-pressed="false" aria-controls="family-pan">Full lineup</button></div></div>
 <div class="family-viewport" id="family-pan" role="region" aria-label="SALIA product family. Swipe, or use arrow keys, to explore the photograph." tabindex="0">
  <button class="family-zoom" data-family-zoom aria-label="View the complete SALIA product family photograph"><picture><source type="image/webp" srcset="${familySet}" sizes="(max-width:600px) 860px, (max-width:1100px) 94vw, (min-width:1800px) 1116px, 62vw"><img src="${familySource}" alt="The complete approved SALIA coffee family: specialty pouches, Kenya Icons packaging, capsules, drip bags, Cascara Tea and Black Coffee pouch, in their original arrangement" width="1409" height="604" fetchpriority="high" decoding="async"></picture></button>
 </div>
 <div class="family-controls"><button type="button" data-family-step="-1" aria-label="View products to the left" aria-controls="family-pan">←</button><span>Swipe to explore <span aria-hidden="true">·</span> <output data-family-position>Centre</output></span><button type="button" data-family-step="1" aria-label="View products to the right" aria-controls="family-pan">→</button></div>
 <div class="family-overview-map" aria-hidden="true"><picture><source type="image/webp" srcset="/salia-coffee-house-preview/assets/brand-v6/family-640.webp"><img src="${familySource}" alt="" width="1409" height="604" decoding="async"></picture><span class="family-view-window"></span></div>
 <figcaption><span>THE SALIA COLLECTION / 01</span><button class="text-link" data-family-zoom>View the complete photograph <span aria-hidden="true">↗</span></button></figcaption>
</figure>`;}

let cleanup=()=>{};
export function enhanceFamily(){
 cleanup();
 const figure=document.querySelector('[data-family]');
 if(!figure)return;
 const viewport=figure.querySelector('.family-viewport'),image=figure.querySelector('.family-zoom img');
 const mobile=matchMedia('(max-width:600px)'),reduce=matchMedia('(prefers-reduced-motion:reduce)');
 let overview=false,initialised=false,frame=0;
 const controls=[...figure.querySelectorAll('[data-family-step]')];
 function sync(){
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{
   const max=Math.max(0,viewport.scrollWidth-viewport.clientWidth),x=viewport.scrollLeft;
   controls[0].disabled=x<=1||!max;controls[1].disabled=x>=max-1||!max;
   figure.querySelector('[data-family-position]').textContent=!max?'Full lineup':x<=1?'Left':x>=max-1?'Right':'Centre';
   const indicator=figure.querySelector('.family-view-window');
   indicator.style.width=(viewport.clientWidth/viewport.scrollWidth*100)+'%';
   indicator.style.left=(x/viewport.scrollWidth*100)+'%';
  });
 }
 function layout(){
  if(mobile.matches&&!overview&&!initialised&&viewport.scrollWidth>viewport.clientWidth){viewport.scrollLeft=(viewport.scrollWidth-viewport.clientWidth)/2;initialised=true;}
  if(!mobile.matches){viewport.scrollLeft=0;initialised=false;}
  viewport.tabIndex=mobile.matches&&!overview?0:-1;
  sync();
 }
 function move(direction){viewport.scrollBy({left:direction*viewport.clientWidth*.8,behavior:reduce.matches?'instant':'smooth'});}
 function click(event){
  const mode=event.target.closest('[data-family-mode]'),step=event.target.closest('[data-family-step]');
  if(mode){overview=mode.dataset.familyMode==='all';figure.classList.toggle('family-is-overview',overview);figure.querySelectorAll('[data-family-mode]').forEach(el=>el.setAttribute('aria-pressed',String(el===mode)));initialised=false;layout();}
  if(step)move(Number(step.dataset.familyStep));
 }
 function key(event){
  if(!mobile.matches||overview)return;
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();move(event.key==='ArrowLeft'?-1:1);}
  if(event.key==='Home'||event.key==='End'){event.preventDefault();viewport.scrollTo({left:event.key==='Home'?0:viewport.scrollWidth,behavior:reduce.matches?'instant':'smooth'});}
 }
 figure.addEventListener('click',click);viewport.addEventListener('scroll',sync,{passive:true});viewport.addEventListener('keydown',key);image.addEventListener('load',layout);mobile.addEventListener('change',layout);
 const observer=new ResizeObserver(layout);observer.observe(viewport);layout();
 cleanup=()=>{cancelAnimationFrame(frame);observer.disconnect();figure.removeEventListener('click',click);viewport.removeEventListener('scroll',sync);viewport.removeEventListener('keydown',key);image.removeEventListener('load',layout);mobile.removeEventListener('change',layout);};
}
