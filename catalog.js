export const categories = [
 {id:'coffee-drip-bags',name:'Coffee Drip Bags',folder:'coffee drip bags',eyebrow:'YOUR CUP. ANYWHERE.',description:'A little pause, wherever the day takes you. Explore Classic Espresso, Vanilla and Caramel in single-serve drip bags.',image:10},
 {id:'specialty-coffee',name:'Specialty Coffee',folder:'speacialty coffee',eyebrow:'MAKE TIME FOR TASTE.',description:'From Mount Kenya to the familiar warmth of Vanilla. Explore our collection of 200 g coffee pouches.',image:17},
 {id:'coffee-capsules',name:'Coffee Capsules',folder:'coffee capsule',eyebrow:'A SMALL MOMENT. BEAUTIFULLY MADE.',description:'Classic Espresso, Kenyan AA, Caramel and Vanilla. Discover SALIA coffee in a capsule.',image:3},
 {id:'sample-flavours',name:'Sample Flavours',folder:'sample flavours',eyebrow:'THE DISCOVERY COLLECTION',description:'A space for your next coffee discovery. The sample collection is not available yet.',image:null},
 {id:'ready-to-drink',name:'Ready-to-Drink Coffee',eyebrow:'YOUR COFFEE. READY.',description:'Discover SALIA Black Coffee in the supplied spouted pouch. Final serving volume and availability are awaiting confirmation.',image:20},
 {id:'coffee-infusions',name:'Specialty Coffee Infusions',eyebrow:'ANOTHER SIDE OF COFFEE.',description:'Explore Cascara Tea, an infusion made from dried coffee cherry.',image:21}
];
export const files = [
 'coffee capsule/Classic Espresso Coffee Capsule Packaging-5.png',
 'coffee capsule/Salia Caramel Coffee Capsule Packaging-4.png',
 'coffee capsule/Salia Caramel Coffee Capsules-6.png',
 'coffee capsule/Salia Kenyan AA Coffee Capsules-3.png',
 'coffee capsule/Salia Vanilla Coffee Capsule Elegance-1.png',
 'coffee capsule/Salia Vanilla Coffee Capsules Product Shot-2.png',
 'coffee capsule/SALIA Vanilla Coffee Capsules Studio Shot-7.png',
 'coffee drip bags/Caramel Coffee Drip Bag Still Life-3.png',
 'coffee drip bags/Classic Espresso Drip Bag Coffee Shot-1.png',
 'coffee drip bags/Premium Classic Espresso Drip Coffee Sachet-5.png',
 'coffee drip bags/Salia Classic Espresso Drip Bag-4.png',
 'coffee drip bags/Vanilla Drip Coffee Elegance-2.png',
 'speacialty coffee/Kenyan AA Coffee Pouch Still Life-3.png',
 'speacialty coffee/Premium Caramel Coffee Pouch in Cozy Café Setting-2.png',
 'speacialty coffee/Premium Classic Espresso Coffee Bag-5.png',
 'speacialty coffee/Premium Kenyan AA Coffee Pouch-2.png',
 'speacialty coffee/Premium Kenyan Espresso Coffee Pouch-3.png',
 'speacialty coffee/Premium Mount Kenya Coffee Bag-1.png',
 'speacialty coffee/Premium Vanilla Coffee Bag-4.png',
 'speacialty coffee/Salia Classic Roast Coffee Pouch-4.png'
];
export const originalAsset = i => '/salia-coffee-house-preview/assets/coffee%20products/'+files[i].split('/').map(encodeURIComponent).join('/');
export const asset = i => '/salia-coffee-house-preview/assets/cutouts/product-'+i+'.png';
const variant = (id,label,image,specs,notes) => ({id,label,image,specs,notes});
const product = (id,name,category,flavour,description,variants) => ({id,name,category,flavour,description,variants,price:null,currency:null,available:false});
export const products = [
 product('mount-kenya','Mount Kenya','specialty-coffee','Mount Kenya','Floral, citrus and chocolate notes. A smooth, bright and well-balanced cup.',[
  variant('mount-kenya-200g','200 g pouch',17,{'Weight':'200 g','Roast':'Medium','Origin':'Kenya · Mt. Kenya','Process':'Washed','Altitude':'1,700–2,100 m'},['Floral','Citrus','Chocolate'])]),
 product('classic-espresso-drip','Classic Espresso','coffee-drip-bags','Classic Espresso','Dark chocolate notes with a smooth, full-bodied finish. A single-serve coffee ritual.',[
  variant('espresso-drip-12g','12 g · single serve',10,{'Weight':'12 g','Format':'Single-serve drip bag','Coffee':'100% Arabica'},[]),
  variant('espresso-drip-medium-dark','Medium-dark label',8,{'Roast':'Medium-dark','Origin':'Kenya','Grind':'Ground for drip'},['Dark chocolate','Caramel','Nutty']),
  variant('espresso-drip-dark','Dark-roast label',9,{'Roast':'Dark','Format':'Drip coffee bag','Serving':'1 cup'},['Chocolate','Caramel','Nutty'])]),
 product('kenyan-aa-capsules','Kenyan AA','coffee-capsules','Kenyan AA','Bright and fruity with citrus notes and a clean, vibrant finish.',[
  variant('kenyan-aa-capsules-10','10 coffee capsules',3,{'Pack':'10 coffee capsules','Origin':'Kenya highlands','Coffee':'100% Arabica','Intensity':'10','Compatibility':'Nespresso compatible (as printed)'},['Citrus','Fruity'])]),
 product('vanilla-specialty','Vanilla','specialty-coffee','Vanilla','Smooth vanilla, caramel and cocoa. A rich and smooth flavoured coffee.',[
  variant('vanilla-200g','200 g pouch',18,{'Weight':'200 g','Roast':'Medium','Grind':'Ground coffee','Coffee':'100% Arabica'},['Vanilla','Caramel','Cocoa'])]),
 product('caramel-drip','Caramel','coffee-drip-bags','Caramel','Rich caramel and smooth coffee with a sweet, lingering finish.',[
  variant('caramel-drip-10g','10 g · single serve',7,{'Weight':'10 g','Roast':'Medium','Grind':'Ground coffee','Format':'Single-serve drip bag','Coffee':'100% Arabica'},['Caramel'])]),
 product('vanilla-drip','Vanilla','coffee-drip-bags','Vanilla','Smooth vanilla, caramel and cocoa in a single-serve drip bag.',[
  variant('vanilla-drip','Single-serve drip bag',11,{'Roast':'Medium','Origin':'Kenya','Format':'Drip bag','Coffee':'100% Arabica'},['Vanilla','Caramel','Cocoa'])]),
 product('kenyan-aa-specialty','Kenyan AA','specialty-coffee','Kenyan AA','Explore the supplied Kenyan AA labels: Bright & Fruity and Classic Roast.',[
  variant('kenyan-aa-bright','Bright & Fruity · 200 g',12,{'Weight':'200 g','Roast':'Medium','Process':'Washed','Altitude':'1,600–2,200 m'},['Citrus','Berry','Floral']),
  variant('kenyan-aa-classic','Classic Roast · 200 g',15,{'Weight':'200 g','Roast':'Medium','Origin':'Kenya highlands','Grind':'Ground coffee'},['Bright acidity','Citrus','Brown sugar'])]),
 product('caramel-specialty','Caramel','specialty-coffee','Caramel','Rich caramel and smooth coffee with a sweet, lingering finish.',[
  variant('caramel-200g','200 g pouch',13,{'Weight':'200 g','Grind':'Medium','Coffee':'100% Arabica'},['Caramel'])]),
 product('classic-espresso-specialty','Classic Espresso','specialty-coffee','Classic Espresso','Dark chocolate notes with a smooth, full-bodied finish.',[
  variant('espresso-200g','200 g · whole beans',14,{'Weight':'200 g','Roast':'Medium-dark','Origin':'Kenya','Grind':'Whole beans'},['Dark chocolate','Caramel','Nutty'])]),
 product('kenyan-espresso','Kenyan Espresso Roast','specialty-coffee','Kenyan Espresso','Rich, bold and smooth with chocolate notes and a lasting finish.',[
  variant('kenyan-espresso-200g','200 g pouch',16,{'Weight':'200 g','Roast':'Dark','Coffee':'100% Arabica'},['Chocolate','Caramel','Nutty'])]),
 product('classic-roast','Classic Roast','specialty-coffee','Classic Roast','Rich, smooth and balanced. Chocolate, caramel and roasted nuts.',[
  variant('classic-roast-200g','200 g · ground coffee',19,{'Weight':'200 g','Grind':'Ground coffee','Coffee':'100% Arabica','Origin type':'Single origin'},['Chocolate','Caramel','Roasted nuts'])]),
 product('classic-espresso-capsules','Classic Espresso','coffee-capsules','Classic Espresso','Dark chocolate notes with a smooth, full-bodied finish.',[
  variant('espresso-capsules-10','10 coffee capsules',0,{'Pack':'10 coffee capsules','Roast':'Medium-dark','Coffee':'100% Arabica','Intensity':'10','Compatibility':'Nespresso compatible (as printed)'},['Dark chocolate'])]),
 product('caramel-capsules','Caramel','coffee-capsules','Caramel','Rich caramel sweetness with a smooth, lingering finish.',[
  variant('caramel-capsules-a','Caramel · label 1',1,{'Pack':'10 coffee capsules','Coffee':'100% Arabica','Intensity':'10','Compatibility':'Nespresso compatible (as printed)'},['Caramel']),
  variant('caramel-capsules-b','Caramel · label 2',2,{'Pack':'10 coffee capsules','Coffee':'100% Arabica','Intensity':'10','Compatibility':'Nespresso compatible (as printed)'},['Caramel'])]),
 product('vanilla-capsules','Vanilla','coffee-capsules','Vanilla','Smooth vanilla, caramel and cocoa notes in a rich coffee capsule.',[
  variant('vanilla-capsules-a','Vanilla · label 1',4,{'Pack':'10 coffee capsules','Coffee':'100% Arabica','Origin':'Kenyan coffee beans','Intensity':'10','Compatibility':'Nespresso compatible (as printed)'},['Vanilla','Caramel','Cocoa']),
  variant('vanilla-capsules-b','Vanilla · label 2',5,{'Pack':'10 coffee capsules','Coffee':'100% Arabica','Intensity':'10','Compatibility':'Nespresso compatible (as printed)'},['Vanilla','Caramel','Cocoa']),
  variant('vanilla-capsules-c','Vanilla · label 3',6,{'Pack':'10 coffee capsules','Coffee':'100% Arabica','Intensity':'10','Compatibility':'Nespresso compatible (as printed)'},['Vanilla','Caramel','Cocoa'])])
];
products.push(
 product('rtd-black-coffee','Ready-to-Drink Black Coffee','ready-to-drink','Black Coffee','SALIA Black Coffee in a spouted pouch. Serving volume, ingredients, storage instructions and shelf life will be confirmed before ordering opens.',[variant('rtd-black-coffee-pouch','Spouted pouch',20,{'Format':'Spouted pouch'},[])]),
 product('cascara-tea','Cascara Tea','coffee-infusions','Cascara','Coffee cherry tea with floral, fruity and honey notes printed on the supplied pack.',[variant('cascara-tea-250g','250 g pouch',21,{'Weight':'250 g','Origin':'Kenya · Mt. Kenya','Process':'Natural (dried coffee cherry)','Altitude':'1,700–2,100 m','Origin type':'Single origin','Format':'Coffee cherry tea'},['Floral','Fruity','Honey'])])
);
export function findProducts({category='all',query='',flavour='',sort='featured'}={}) {
 let result=products.filter(p=>(category==='all'||p.category===category)&&(!flavour||p.flavour===flavour));
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 result=result.filter(p=>terms.every(term=>[p.name,p.description,categories.find(c=>c.id===p.category).name,p.flavour,...p.variants.flatMap(v=>[v.label,...v.notes,...Object.values(v.specs)])].join(' ').toLowerCase().includes(term)));
 return sort==='az'?[...result].sort((a,b)=>a.name.localeCompare(b.name)):result;
}
export function normalizeCart(raw) {
 if(!Array.isArray(raw)) return [];
 return raw.flatMap(line=>{if(!line||typeof line!=='object')return [];const p=products.find(p=>p.id===line.product);const v=p?.variants.find(v=>v.id===line.variant);return v&&Number.isInteger(line.quantity)&&line.quantity>0?[{product:p.id,variant:v.id,quantity:Math.min(99,line.quantity)}]:[];});
}
export const checkoutReady = lines => lines.length>0 && lines.every(l=>{const p=products.find(p=>p.id===l.product);return p?.available && Number.isFinite(p.price) && p.price>0 && p.currency;});
