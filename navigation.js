import {responsiveSet,campaignSet,imageSet} from './image-delivery.js';
import {categories,products,asset} from './catalog.js';
import {collections,visibleCollections,visibleCategories,belongs} from './commerce-core.js';

const paths={
 star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
 heart:'<path d="M20.6 5.4a5 5 0 0 0-7.1 0L12 6.9l-1.5-1.5a5 5 0 0 0-7.1 7.1L12 21l8.6-8.5a5 5 0 0 0 0-7.1Z"/>',
 refine:'<path d="M3 6h18M3 12h18M3 18h18"/><circle cx="8" cy="6" r="2" fill="var(--cream)"/><circle cx="16" cy="12" r="2" fill="var(--cream)"/><circle cx="10" cy="18" r="2" fill="var(--cream)"/>',
 cup:'<path d="M4 8h12v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8ZM16 9h2a3 3 0 1 1 0 6h-2M3 22h16M7 2v3M12 2v3"/>',
 gift:'<path d="M3 9h18v4H3zM5 13v8h14v-8M12 9v12"/><path d="M12 9C4 9 4 2 8 3c3 1 4 6 4 6Zm0 0c8 0 8-7 4-6-3 1-4 6-4 6Z"/>',
 leaf:'<path d="M20 3C4 2 1 12 7 18s16-1 13-15ZM5 21 16 8"/>',
 moon:'<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/>',
 grind:'<path d="M7 3h10v5H7zM5 8h14l-3 6H8L5 8ZM8 14v7h8v-7M17 4h4"/>',
 blend:'<ellipse cx="8" cy="12" rx="5" ry="8"/><ellipse cx="16" cy="12" rx="5" ry="8"/><path d="M8 4v16M16 4v16"/>',
 kettle:'<path d="M7 9h9l3 11H4L7 9ZM8 9V6h7v3M16 12l5-3v7h-3M9 3h5"/>',
 shirt:'<path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4c-1 4-7 4-8 0Z"/>',
 bag:'<path d="M6 3h12l-1 4 2 14H5L7 7 6 3Z M7 7h10 M8 11h8 M9 15h6"/>',
 drip:'<path d="M5 9h14l-3 8H8L5 9Z M8 17v3h8v-3 M3 10v5h4 M21 10v5h-4 M10 3v3 M14 2v4"/>',
 capsule:'<path d="M7 6h10l2 14H5L7 6Z M4 20h16"/><ellipse cx="12" cy="6" rx="6" ry="3"/>',
 discovery:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',
 bean:'<ellipse cx="12" cy="12" rx="7" ry="10" transform="rotate(35 12 12)"/><path d="M17 4C7 8 17 15 7 20"/>',
 book:'<path d="M12 5C8 2 4 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-2-10 1Zm0 0v16"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18 M5 6h14 M5 18h14"/>',
 arrow:'<path d="M5 12h14 M14 7l5 5-5 5"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'
};
export const symbol=name=>`<svg class="menu-symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.bean}</svg>`;
const icons=['drip','bag','capsule','discovery','cup','leaf'];
const collectionCards=()=>visibleCategories.map((c,i)=>`<a class="shop-category" href="/salia-coffee-house-preview/collections/${c.id}"><span class="category-symbol">${symbol(icons[i])}</span><span><strong>${c.name}</strong><small>${c.image===null?'Coming soon':products.filter(p=>belongs(p,c.id)).length+' coffees to explore'}</small></span>${symbol('arrow')}</a>`).join('');
const feature=(title,copy,img,href)=>`<a class="nav-feature" href="${href}"><span class="eyebrow">THE SALIA EDIT</span><img src="${asset(img)}" srcset="${responsiveSet(img)}" sizes="(max-width: 600px) 85vw, (max-width: 1000px) 50vw, 40vw" alt="SALIA ${title}"><span><strong>${title}</strong><small>${copy}</small></span>${symbol('arrow')}</a>`;
export function navigationMenu(kind='shop',tab='collections'){
 if(kind==='craft')return `<div class="shop-menu-heading"><div><p class="eyebrow">COFFEE KNOWLEDGE</p><h2>A little closer to your cup.</h2></div></div><div class="nav-editorial"><a href="/salia-coffee-house-preview/knowledge-center/products">${symbol('book')}<strong>Know your coffee</strong><small>Roasts, tasting notes and every supplied label.</small>${symbol('arrow')}</a></div>`;
 if(kind==='learn')return `<div class="shop-menu-heading"><div><p class="eyebrow">EXPLORE SALIA</p><h2>Good coffee starts with curiosity.</h2></div></div><div class="learn-menu">${[['Find your coffee','/quiz','discovery'],['Coffee knowledge','/knowledge-center/products','bean'],['FAQs','/faqs','book'],['Delivery & returns','/pages/delivery','globe'],['Contact','/contact','globe']].map(([n,l,i])=>`<a href="${l}">${symbol(i)}<span>${n}</span>${symbol('arrow')}</a>`).join('')}</div>`;
 if(kind==='export')return `<div class="shop-menu-heading"><div><p class="eyebrow">EXPORT & WHOLESALE</p><h2>Your coffee. Your business.</h2></div>${symbol('globe')}</div><div class="nav-editorial"><a href="/salia-coffee-house-preview/export">${symbol('bag')}<strong>Explore the catalogue</strong><small>Browse SALIA coffee for your business.</small>${symbol('arrow')}</a><a href="/salia-coffee-house-preview/export#export-quote-form">${symbol('globe')}<strong>Prepare an enquiry</strong><small>Share your product and shipping requirements.</small>${symbol('arrow')}</a></div>`;
 return `<div class="shop-menu-heading"><div><p class="eyebrow">FIND YOUR DAILY RITUAL</p><h2>There's a SALIA for your moment.</h2></div><a class="menu-view-all" href="/salia-coffee-house-preview/collections/all">Shop all coffee ${symbol('arrow')}</a></div><div class="shop-menu-layout"><div class="shop-menu-main"><div class="menu-tabs" role="group" aria-label="Browse coffee by"><button data-menu-tab="collections" aria-pressed="${tab==='collections'}" class="${tab==='collections'?'active':''}">${symbol('grid')} By format</button><button data-menu-tab="flavours" aria-pressed="${tab==='flavours'}" class="${tab==='flavours'?'active':''}">${symbol('bean')} By flavour</button></div><div class="shop-category-grid">${tab==='collections'?collectionCards():[['Classic Espresso','Rich & bold'],['Kenyan AA','Bright & fruity'],['Vanilla','Smooth & familiar'],['Caramel','A little sweetness']].map(([n,d])=>`<a class="shop-category" href="/salia-coffee-house-preview/collections/all?flavour=${encodeURIComponent(n)}"><span class="category-symbol">${symbol('bean')}</span><span><strong>${n}</strong><small>${d}</small></span>${symbol('arrow')}</a>`).join('')}</div><nav class="nav-collection-pills" aria-label="Explore SALIA collections">${visibleCollections.filter(c=>!categories.some(x=>x.id===c.id)&&c.id!=='all').map(c=>`<a href="/salia-coffee-house-preview/collections/${c.id}">${symbol(c.icon)}<span>${c.name}</span></a>`).join('')}</nav><a class="menu-discovery" href="/salia-coffee-house-preview/quiz">${symbol('discovery')}<span>Not sure where to begin? <strong>Find your coffee</strong></span>${symbol('arrow')}</a></div><a class="nav-brand-campaign" href="/salia-coffee-house-preview/collections/all"><img src="/salia-coffee-house-preview/assets/brand-v3/coffee-campaign.png" srcset="${imageSet('/salia-coffee-house-preview/assets/brand-v3/coffee-campaign.png')}" sizes="(max-width:800px) 85vw, 260px" alt="" loading="lazy"><div><img class="campaign-logo" src="/salia-coffee-house-preview/assets/salia-logo.svg" alt="SALIA Coffee House"><strong>A richer<br><em>everyday.</em></strong><span>Discover your coffee ↗</span></div><img class="campaign-pack" src="${asset(17)}" srcset="${responsiveSet(17)}" sizes="200px" alt="SALIA Mount Kenya specialty coffee" loading="lazy"></a></div><div class="menu-utility-links"><a href="/salia-coffee-house-preview/our-story">Our Story</a><a href="/salia-coffee-house-preview/contact">Contact</a></div><div class="menu-bottom"><span>Find your format. A richer everyday.</span><a href="/salia-coffee-house-preview/export">${symbol('globe')} Green Coffee ${symbol('arrow')}</a></div>`;
}
export function registerNavigation(){
 const header=document.querySelector('.header'),panel=document.querySelector('#shop-menu');
 let active=null,tab='collections',closeTimer;
 const position=()=>{const nav=header.querySelector?.('.nav');if(nav&&header.style)header.style.setProperty('--menu-top',Math.max(0,nav.getBoundingClientRect().bottom-header.getBoundingClientRect().top-1)+'px');};
 if(typeof ResizeObserver!=='undefined'){const nav=header.querySelector('.nav');if(nav)new ResizeObserver(position).observe(nav);}
 const triggers=()=>[...header.querySelectorAll('[data-x="nav-menu"]')];
 const render=()=>{panel.innerHTML=navigationMenu(active?.dataset.menu,tab)+`<div class="mobile-menu-links"><a href="/salia-coffee-house-preview/knowledge-center/products">Coffee knowledge ${symbol('arrow')}</a><a href="/salia-coffee-house-preview/faqs">FAQs ${symbol('arrow')}</a><a href="/salia-coffee-house-preview/account">Account ${symbol('arrow')}</a></div>`;};
 function close(restore=false){clearTimeout(closeTimer);panel.hidden=true;triggers().forEach(b=>b.setAttribute('aria-expanded','false'));if(restore)active?.focus();active=null;}
 function open(b){clearTimeout(closeTimer);position();if(active===b&&!panel.hidden)return;active=b;render();panel.hidden=false;triggers().forEach(x=>x.setAttribute('aria-expanded',String(x===b)));}
 const deferClose=()=>{clearTimeout(closeTimer);closeTimer=setTimeout(()=>{if(!header.matches(':hover')&&!header.contains(document.activeElement))close();},360);};
 header.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;clearTimeout(closeTimer);const b=e.target.closest('[data-x="nav-menu"]');if(b)open(b);});
 header.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!header.contains(e.relatedTarget))deferClose();});
 header.addEventListener('focusin',e=>{clearTimeout(closeTimer);if(e.target.closest('.nav')&&!e.target.closest('[data-x="nav-menu"]'))close();});
 header.addEventListener('focusout',()=>{setTimeout(()=>{if(!header.contains(document.activeElement)&&!header.matches(':hover'))close();},0);});
 header.addEventListener('click',e=>{const b=e.target.closest('[data-x="nav-menu"]');if(b){if(b.tagName==='A')return;if(e.detail>0&&matchMedia('(hover:hover)').matches&&active===b&&!panel.hidden){open(b);return;}if(active===b&&!panel.hidden)close();else open(b);return;}const t=e.target.closest('[data-menu-tab]');if(t){e.stopPropagation();tab=t.dataset.menuTab;render();panel.querySelector(`[data-menu-tab="${tab}"]`)?.focus();}else if(e.target.closest('a'))close();});
 header.addEventListener('keydown',e=>{const b=e.target.closest('[data-x="nav-menu"]');if(b&&e.key==='ArrowDown'){e.preventDefault();open(b);panel.querySelector('a,button')?.focus();}if(e.key==='Escape'){e.preventDefault();close(true);}});
 document.addEventListener('click',e=>{if(!header.contains(e.target))close();});
 document.addEventListener('salia:render',()=>close());
}
