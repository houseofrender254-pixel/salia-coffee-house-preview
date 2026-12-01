// Validate both cached and live data from the existing Exchange Rate API provider.
export function validateRates(payload,now=Date.now()){
 const updated=payload?.time_last_update_unix*1000;
 if(payload?.result!=='success'||payload.base_code!=='USD'||!Number.isFinite(updated)||updated<=0||now-updated>72*3600000||updated>now+3600000||!payload.rates||payload.rates.USD!==1)return null;
 const supported=Intl.supportedValuesOf?.('currency');
 const rates=Object.fromEntries(Object.entries(payload.rates).filter(([code,rate])=>/^[A-Z]{3}$/.test(code)&&(!supported||supported.includes(code))&&Number.isFinite(rate)&&rate>0));
 return {rates,updated};
}
export function freshCachedRates(payload,now=Date.now()){
 return Number.isFinite(payload?.fetched)&&payload.fetched<=now&&now-payload.fetched<24*3600000?validateRates(payload,now):null;
}
