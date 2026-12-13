export function verify(payload: string|null, digest: string|null, seal: string|null, key: string|undefined): boolean;
export function pdf(payload: string, digest: string, url: string, profile?: Partial<Record<"cpf"|"cargo"|"setor"|"unidade",string|null>>,report?:object): Buffer;
