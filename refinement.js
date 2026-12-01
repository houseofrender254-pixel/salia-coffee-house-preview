import {enhanceFamily} from './hero-family.js';
// Progressive enhancement: content stays visible without motion or observers.
let revealObserver;
function enhance(){
 enhanceFamily();
 revealObserver?.disconnect();
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 if(!('IntersectionObserver' in window))return;
 revealObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('editorial-arrived');revealObserver.unobserve(entry.target);}},{threshold:.08});
 document.querySelectorAll('.editorial-reveal').forEach(el=>revealObserver.observe(el));
}
document.addEventListener('salia:render',enhance);
document.addEventListener('click',event=>{
 if(!event.target.closest('[data-family-zoom]'))return;
 const dialog=document.querySelector('#lightbox'),image=document.querySelector('#zoom-image');
 dialog.classList.add('family-lightbox');
 image.src='/salia-coffee-house-preview/assets/brand-v6/family-1409.webp';
 image.alt='Complete original SALIA product family photograph';
 document.querySelector('#zoom-caption').textContent='Original SALIA composition · scroll to inspect the complete family at source resolution';
 dialog.showModal();
 dialog.scrollLeft=0;
 dialog.addEventListener('close',()=>dialog.classList.remove('family-lightbox'),{once:true});
});
enhance();
