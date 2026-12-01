// The supplied film is the root presentation; the catalogue and former hero remain reusable.
export function cinematicHome(){return `<section class="cinematic-home" aria-label="SALIA Coffee House brand film"><img class="cinematic-poster" src="/salia-coffee-house-preview/assets/approved-v7/teaser-poster.jpg" width="1280" height="720" alt="SALIA Coffee House — A richer everyday" fetchpriority="high"><video id="homepage-film" autoplay muted loop playsinline preload="none" disablepictureinpicture disableremoteplayback aria-label="SALIA Coffee House brand film, playing without sound"></video><button type="button" class="film-sound" aria-controls="homepage-film" aria-pressed="false">Turn sound on</button></section>`;}

export function mountCinematicHome(video,environment={}){
 if(!video)return ()=>{};
 const doc=environment.document||document, motion=environment.motion||matchMedia('(prefers-reduced-motion: reduce)');
 let disposed=false,loaded=false,attempt=0,sound=false;
 const button=video.parentElement?.querySelector('.film-sound');
 const soundLabel=()=>{if(button){button.textContent=sound?'Mute sound':'Turn sound on';button.setAttribute('aria-pressed',String(sound));}video.setAttribute?.('aria-label',sound?'SALIA Coffee House brand film, sound on':'SALIA Coffee House brand film, sound off');};
 const toggleSound=async()=>{sound=!sound;video.muted=!sound;if(!loaded){video.src='/salia-coffee-house-preview/assets/approved-v7/salia-teaser-web.mp4';video.load();loaded=true;}try{await video.play();video.classList.add('is-playing');}catch{sound=false;video.muted=!sound;}soundLabel();};
 button?.addEventListener('click',toggleSound);
 const poster=()=>{video.classList.remove('is-playing');video.pause();};
 const update=async()=>{
  const current=++attempt;
  if(disposed||motion.matches||doc.hidden){poster();return;}
  if(!loaded){video.src='/salia-coffee-house-preview/assets/approved-v7/salia-teaser-web.mp4';video.load();loaded=true;}
  video.muted=!sound;
  try{await video.play();if(!disposed&&current===attempt&&!motion.matches&&!doc.hidden)video.classList.add('is-playing');else if(disposed||motion.matches||doc.hidden)poster();}catch{if(current===attempt)poster();}
 };
 video.addEventListener('error',poster);
 motion.addEventListener('change',update);doc.addEventListener('visibilitychange',update);update();
 return ()=>{button?.removeEventListener('click',toggleSound);disposed=true;attempt++;poster();video.removeAttribute('src');video.load();video.removeEventListener('error',poster);motion.removeEventListener('change',update);doc.removeEventListener('visibilitychange',update);};
}
