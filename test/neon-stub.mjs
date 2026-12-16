import { P, R } from './fixture.mjs';
const NAMES = [
  { unique_name: 'David@Rut.4.17-Rev', ustrong: 'H1732', all_names: 'David' },
  { unique_name: 'Bathsheba@2Sa.11.3-Psa', ustrong: 'H1339', all_names: 'Bath-sheba or Bath-shua' },
  { unique_name: 'Solomon@2Sa.5.14-Act', ustrong: 'H8010', all_names: 'Solomon' },
  { unique_name: 'Jesse@Rut.4.17-Rev', ustrong: 'H3448', all_names: 'Jesse' },
  { unique_name: 'Abraham@Gen.11.26-Rev', ustrong: 'H0085', all_names: 'Abraham or Abram' }
];
export function neon(){ return { query: async (q) => q.includes('proper_names') ? NAMES : q.includes('bd_people') ? P : R } }
