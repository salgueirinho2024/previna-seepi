export function validCnpj(value: string | null | undefined) {
  const n = (value ?? "").toUpperCase().replace(/[.\/\-\s]/g, "");
  if (!/^[A-Z0-9]{12}\d{2}$/.test(n) || /^(.)\1{13}$/.test(n)) return false;
  const digit = (s: string) => { const sum = [...s].reduce((a,c,i)=>a+(c.charCodeAt(0)-48)*(2+(s.length-1-i)%8),0); return sum%11<2?0:11-sum%11; };
  return digit(n.slice(0,12))===Number(n[12]) && digit(n.slice(0,13))===Number(n[13]);
}
