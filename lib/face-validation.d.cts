export function validDescriptor(v: unknown): v is number[];
export function challengeValid(ch: any,b: any,user: string,now?: number): boolean;

export function verifyPin(pin: unknown, credential: unknown): boolean;

export function decodeTemplate(template: unknown,key: Buffer,aad: Buffer): number[] | null;
