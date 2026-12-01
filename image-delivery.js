import {asset} from './catalog.js';
// Netlify delivers resized WebP renditions; source PNGs and transparency remain intact.
const production=()=>typeof location!=='undefined'&&location.hostname.endsWith('.netlify.app');
export function responsiveSet(index){if(!production())return '';const source=asset(index);return [320,640,960,1440].map(w=>`/.netlify/images?url=${encodeURIComponent(source)}&w=${w}&fm=webp&q=90 ${w}w`).join(', ');}
export function campaignSet(name){if(!production())return '';return [480,800,1200,1600].map(w=>`/.netlify/images?url=${encodeURIComponent('/salia-coffee-house-preview/assets/campaign/'+name+'.png')}&w=${w}&fm=webp&q=85 ${w}w`).join(', ');}

export function imageSet(source){if(!production())return '';return [480,800,1200,1600,1920].map(w=>`/.netlify/images?url=${encodeURIComponent(source)}&w=${w}&fm=webp&q=88 ${w}w`).join(', ');}
