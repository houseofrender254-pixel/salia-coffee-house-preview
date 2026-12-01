// US-dollar labels use the requested symbol; other currencies keep distinct ISO labels.
export function currencyName(code){const normalized=String(code).toUpperCase();return normalized==='USD'?'$':normalized;}
