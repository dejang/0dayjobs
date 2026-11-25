import accountant from './people/accountant.svg?raw';
import analyst from './people/analyst.svg?raw';
import anyone from './people/anyone.svg?raw';
import chemist from './people/chemist.svg?raw';
import cleaner from './people/cleaner.svg?raw';
import cook from './people/cook.svg?raw';
import courier from './people/courier.svg?raw';
import electrician from './people/electrician.svg?raw';
import engineer from './people/engineer.svg?raw';
import farmer from './people/farmer.svg?raw';
import grocer from './people/grocer.svg?raw';
import mechanic from './people/mechanic.svg?raw';
import musician from './people/musician.svg?raw';
import nurse from './people/nurse.svg?raw';
import teacher from './people/teacher.svg?raw';
import waiter from './people/waiter.svg?raw';
import welder from './people/welder.svg?raw';

export interface Trade {
  id: string;
  name: string;
  artwork: string;
  stems: readonly string[];
  hints: readonly string[];
}

export const ANYONE: Trade = { id: 'anyone', name: 'any work at all', artwork: anyone, stems: ['any'], hints: [] };

export const TRADES: readonly Trade[] = [
  { id: 'accountant', name: 'accountant', artwork: accountant, stems: ['account', 'bookkeep', 'financ', 'audit', 'payroll', 'tax', 'admin', 'secretar', 'recruit', 'lawyer', 'barrister', 'solicitor', 'paralegal', 'insur', 'manager', 'sales'], hints: ['office', 'legal', 'bank', 'human', 'business'] },
  { id: 'nurse', name: 'nurse', artwork: nurse, stems: ['nurs', 'care', 'carer', 'caregiv', 'doctor', 'medic', 'paramedic', 'midwi', 'dentist', 'dental', 'therap', 'physio', 'vet', 'veterin', 'surgeon'], hints: ['health', 'hospital', 'ward', 'clinic'] },
  { id: 'courier', name: 'courier', artwork: courier, stems: ['courier', 'driv', 'deliver', 'truck', 'taxi', 'postal', 'postman', 'postwoman', 'picker', 'packer', 'forklift', 'warehous'], hints: ['logistic', 'post', 'parcel', 'transport'] },
  { id: 'teacher', name: 'teacher', artwork: teacher, stems: ['teach', 'tutor', 'lectur', 'educat', 'nursery', 'librar', 'translat', 'writ', 'editor', 'journal', 'professor', 'trainer', 'career'], hints: ['school', 'university', 'college'] },
  { id: 'welder', name: 'welder', artwork: welder, stems: ['weld', 'fabricat', 'smith', 'blacksmith', 'foundry', 'machinist', 'production'], hints: ['metal', 'steel', 'factory'] },
  { id: 'analyst', name: 'data analyst', artwork: analyst, stems: ['data', 'analy', 'software', 'develop', 'program', 'frontend', 'backend', 'devops', 'design', 'product', 'marketing', 'cybersecur', 'reliab'], hints: ['comput', 'web', 'tech', 'support', 'security', 'digital'] },
  { id: 'cook', name: 'cook', artwork: cook, stems: ['cook', 'chef', 'baker', 'butcher', 'pastry', 'patissier', 'cater'], hints: ['kitchen', 'food'] },
  { id: 'electrician', name: 'electrician', artwork: electrician, stems: ['electri', 'build', 'builder', 'construct', 'plumb', 'carpent', 'joiner', 'roof', 'paint', 'install', 'bricklay', 'scaffold', 'plaster'], hints: ['solar', 'site', 'house'] },
  { id: 'cleaner', name: 'cleaner', artwork: cleaner, stems: ['clean', 'housekeep', 'janitor', 'caretak', 'laundr', 'porter'], hints: [] },
  { id: 'mechanic', name: 'mechanic', artwork: mechanic, stems: ['mechanic', 'mainten', 'technician', 'repair', 'fitter'], hints: ['garage', 'car', 'auto', 'bicycle', 'bus'] },
  { id: 'chemist', name: 'lab technician', artwork: chemist, stems: ['chemi', 'scien', 'research', 'biolog', 'pharma', 'physicist', 'lab'], hints: ['laborator', 'quality'] },
  { id: 'farmer', name: 'farmer', artwork: farmer, stems: ['farm', 'garden', 'landscap', 'forest', 'horticult', 'harvest', 'florist'], hints: ['agricult', 'orchard'] },
  { id: 'waiter', name: 'waiter', artwork: waiter, stems: ['wait', 'barista', 'bartend', 'bar', 'barkeep', 'host', 'reception'], hints: ['restaurant', 'hotel', 'hospitality', 'cafe'] },
  { id: 'engineer', name: 'civil engineer', artwork: engineer, stems: ['civil', 'architect', 'survey', 'planner', 'structur'], hints: ['engineer', 'bridge', 'project'] },
  { id: 'grocer', name: 'shop assistant', artwork: grocer, stems: ['groc', 'retail', 'cashier', 'seller', 'shopkeep'], hints: ['shop', 'store', 'supermarket', 'market', 'till', 'customer'] },
  { id: 'musician', name: 'musician', artwork: musician, stems: ['music', 'guitar', 'sing', 'artist', 'actor', 'actress', 'danc', 'photograph', 'film', 'theatre', 'theater'], hints: ['sound', 'video', 'game', 'art'] },
  ANYONE,
];

/** Matches typed work text to a trade in the row, or null until enough letters are typed. */
export function matchTrade(work: string, shortest = 3): Trade | null {
  const words = work
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');

  const longest = (stemsOf: (trade: Trade) => readonly string[]): Trade | null => {
    const found = words.flatMap((word) =>
      TRADES.flatMap((trade) =>
        stemsOf(trade)
          .filter((stem) => (stem.length > shortest ? word.startsWith(stem) : word === stem))
          .map((stem) => ({ trade, length: stem.length })),
      ),
    );
    return found.reduce<(typeof found)[number] | null>((best, each) => (best === null || each.length > best.length ? each : best), null)?.trade ?? null;
  };

  const whole = longest(({ stems }) => stems) ?? longest(({ hints }) => hints);
  if (whole) return whole;

  const last = words.at(-1) ?? '';
  if (last.length >= shortest && work === work.trimEnd()) {
    const found = TRADES.flatMap((trade) => [...trade.stems, ...trade.hints].filter((stem) => stem.startsWith(last)).map((stem) => ({ trade, length: stem.length })));
    const beginning = found.reduce<(typeof found)[number] | null>((best, each) => (best === null || each.length < best.length ? each : best), null)?.trade ?? null;
    if (beginning) return beginning;
  }

  return words.some((word) => word.length >= shortest) ? ANYONE : null;
}
