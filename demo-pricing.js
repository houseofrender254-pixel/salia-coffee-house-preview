import {products} from './catalog.js';
export const demoDefaults=Object.fromEntries(products.flatMap(p=>p.variants.map(v=>[v.id,({'specialty-coffee':1800,'coffee-drip-bags':250,'coffee-capsules':1200,'ready-to-drink':500,'coffee-infusions':2000})[p.category]??1000])));
export function readDemoPrices(){try{const saved=JSON.parse(localStorage.getItem('salia-demo-prices-v2')||'{}');return Object.fromEntries(Object.entries(demoDefaults).map(([id,value])=>[id,Number.isInteger(saved[id])&&saved[id]>=0&&saved[id]<=1000000?saved[id]:value]));}catch{return {...demoDefaults};}}
export const demoAmount=id=>readDemoPrices()[id];
export const demoMoney=value=>'$'+new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value/100);
export function saveDemoPrices(values){const clean={};for(const id of Object.keys(demoDefaults)){const n=Number(values[id]);if(!Number.isInteger(n)||n<0||n>1000000)throw Error('Enter valid prices between $0 and $10,000.');clean[id]=n;}localStorage.setItem('salia-demo-prices-v2',JSON.stringify(clean));return clean;}
