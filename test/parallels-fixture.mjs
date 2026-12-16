// Rows copied from the STEP Bible tables in Neon (Dec 2026).
const v = (b, c, a, z) => Array.from({ length: z - a + 1 }, (_, i) => `${b}.${c}.${a + i}`);
export const THEO = [
  { event_id: '301', title: 'Anointed by a Sinner Woman', start_date: '28', verses: v('Luke', 7, 36, 50).join(',') },
  { event_id: '393', title: 'Feeding of Five Thousand', start_date: '29', verses: [...v('Matt', 14, 13, 21), ...v('Mark', 6, 30, 44), ...v('Luke', 9, 10, 17), ...v('John', 6, 1, 14)].join(',') },
  { event_id: '424', title: 'Jesus meets Martha and Mary', start_date: '29', verses: v('Luke', 10, 38, 42).join(',') },
  { event_id: '433', title: 'Lazarus Raised from the Dead', start_date: '30', verses: v('John', 11, 1, 46).join(',') },
  { event_id: '441', title: 'Mary Anoints Jesus', start_date: '0030-03-30', verses: v('John', 12, 1, 11).join(',') }
];
export const TIMELINE = [
  { id: 'E_JES18', name: 'Appointment of the Twelve and Sermon on the Mount', refs: 'Matt.5.1-7.29;Mark.3.13-19;Luke.6.12-49' },
  { id: 'E_JES19', name: 'Growing fame; emphasis on repentance', refs: 'Matt.8.1;Matt.8.5-13;Matt.11.2-30;Luke.7.1-50' },
  { id: 'E_JES24', name: 'Lesson on the bread of life', refs: 'Matt.14.13-36;Mark.6.31-56;Luke.9.10-17;John.6.1-71' },
  { id: 'E_JES30', name: 'Private lessons on loving service and prayer', refs: 'Luke.10.1-11.13' },
  { id: 'E_JES36', name: 'Arrived at Bethany', refs: 'John.12.1-8' },
  { id: 'E_JES42', name: 'Jesus teaches and disputes in the temple', refs: 'Matt.21.23-23.39; Mark.11.27-12.44;Luke.19.47-21:4' },
  { id: 'E_JES44', name: 'Jesus anointed at Bethany', refs: 'Matt.26.4-13;Mark.14.1-9' },
  { id: 'E_JES51', name: 'Crucifixion', refs: 'Matt.27.27-56;Mark.15.16-41;Luke.22.26-49;John.19.17-37' }
];
