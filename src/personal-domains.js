// Curated seed list, not a measured usage ranking. Exact domain matching only.
export const personalDomains = Object.freeze({
  korea: Object.freeze(['naver.com','daum.net','hanmail.net','nate.com','kakao.com','korea.com','dreamwiz.com','empas.com','paran.com','hanmir.com']),
  global: Object.freeze(['gmail.com','outlook.com','hotmail.com','yahoo.com','icloud.com','aol.com','live.com','proton.me','protonmail.com','gmx.com'])
});
const known=new Set([...personalDomains.korea,...personalDomains.global]);
export function isPersonalEmail(value){const s=String(value??'').trim().toLowerCase();const d=s.includes('@')?s.slice(s.lastIndexOf('@')+1):s;return known.has(d);}
