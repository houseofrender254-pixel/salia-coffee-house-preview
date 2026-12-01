// Native fullscreen when available; an accessible expanded player in embedded browsers.
export function installFilmExpansion(video,panel,status){
 const frame=video.closest('.cinema-frame'),parent=frame.parentNode,next=frame.nextSibling,button=panel.querySelector('[data-film="fullscreen"]');
 let expanded=false;
 const label=()=>button.setAttribute('aria-label',expanded||document.fullscreenElement===frame?'Exit full screen':'View film full screen');
 const restore=()=>{if(!expanded)return;expanded=false;frame.classList.remove('film-expanded');parent.insertBefore(frame,next);document.body.classList.remove('film-expanded-open');label();};
 const expand=()=>{expanded=true;frame.classList.add('film-expanded');document.body.append(frame);document.body.classList.add('film-expanded-open');status.textContent='Expanded playback. Press Escape or the full-screen control to return.';label();button.focus();};
 button.onclick=async()=>{
  if(expanded){restore();button.focus();return;}
  if(document.fullscreenElement===frame){await document.exitFullscreen();return;}
  try{if(frame.requestFullscreen)await frame.requestFullscreen();}catch{}
  if(document.fullscreenElement!==frame)expand();
 };
 const escape=e=>{if(e.key==='Escape'&&expanded){e.preventDefault();restore();button.focus();}};
 document.addEventListener('keydown',escape);document.addEventListener('fullscreenchange',label);
 return()=>{restore();document.removeEventListener('keydown',escape);document.removeEventListener('fullscreenchange',label);};
}
