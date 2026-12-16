import { P, R } from './fixture.mjs';
export function neon(){ return { query: async (q) => q.includes('bd_people') ? P : R } }
