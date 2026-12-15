import createHyphenator from 'hyphen/hyphen.js';
import de from 'hyphen/patterns/de-1996.js';
import en from 'hyphen/patterns/en-us.js';
import es from 'hyphen/patterns/es.js';
import fr from 'hyphen/patterns/fr.js';
import pl from 'hyphen/patterns/pl.js';
import pt from 'hyphen/patterns/pt.js';

const patterns: Record<string,unknown[]> = { de,en,es,fr,pl,pt };
const dictionaries = new Map<string,(word:string)=>string>();
function hyphenate(lang:string, word:string) {
  const pattern = patterns[lang];
  if (!pattern) return word;
  if (!dictionaries.has(lang)) dictionaries.set(lang,createHyphenator(pattern,{hyphenChar:soft}));
  return dictionaries.get(lang)!(word);
}
const soft = '\u00ad';
const graphemes = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined,{granularity:'grapheme'}) : null;

function* clusters(text: string) {
  if (graphemes) {
    for (const part of graphemes.segment(text)) yield part.segment;
  } else {
    for (const part of text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) yield part[0];
  }
}

// lv_intentions.cpp: a 236 × 146 label area, centered at (120,144), aligned at the top.
// Reserve a small inset for glyph rounding differences between the browser and LVGL.
export function lineWidth(row: number, rectangular=false): number {
  if(rectangular) return 236 - 6;
  const top = 71 + 18 * row;
  if (top + 18 > 217) return 198; // Further rows can be scrolled into the middle.
  const dy = Math.max(Math.abs(top - 120),Math.abs(top + 18 - 120));
  return Math.floor(2 * Math.sqrt(118 ** 2 - dy ** 2)) - 6;
}

type Break = { end: number; next: number; suffix: string };
type Path = { start: number; cost: number; line: string; previous?: Path };

function opportunities(text: string, lang: string, strength: number): Break[] {
  const cuts: Break[] = [];
  const min = strength < 25 ? 4 : strength < 65 ? 3 : 2;
  for (const token of text.matchAll(/[^ ]+/gu)) {
    const word = token[0];
    const start = token.index!;
    // Keep links, identifiers, apostrophes, punctuation and nonbreaking spaces intact.
    const letters = word.match(/^\p{P}*(\p{L}+)\p{P}*$/u)?.[1];
    if (strength && letters && letters.length >= 2 * min && letters.length <= 128) {
      const parts = hyphenate(lang,letters).split(soft);
      let offset = 0;
      for (const part of parts.slice(0,-1)) {
        offset += part.length;
        if (offset < min || letters.length - offset < min) continue;
        const end = start + word.indexOf(letters) + offset;
        cuts.push({end,next:end,suffix:'-'});
      }
    }
    const end = start + word.length;
    cuts.push({end,next:Math.min(text.length,end+1),suffix:''});
  }
  return cuts;
}

// Consider competing line endings rather than filling each line greedily. Keep only the
// cheapest way to reach each offset, and bound the work on unusually long imports.
export function suggest(text: string, lang: string, aggression: number, measure: (line:string)=>number, rectangular=false): string {
  const strength = Math.max(0,Math.min(100,aggression));
  const result: string[] = [];
  const widths = new Map<string,number>();
  function width(s:string) {
    if (!widths.has(s)) widths.set(s,measure(s));
    return widths.get(s)!;
  }
  for (const paragraph of text.replace(/\r\n?/g,'\n').split('\n')) {
    const source = paragraph.replace(/[ \t]+/g,' ').replace(/^ | $/g,'');
    if (!source) { result.push(''); continue; }
    const cuts = opportunities(source,lang,strength);
    let paths: Path[] = [{start:0,cost:0,line:''}];
    let best: Path | undefined;
    for (let row=result.length; paths.length; row++) {
      const limit = lineWidth(row,rectangular);
      const next = new Map<number,Path>();
      for (const previous of paths) {
        const {start} = previous;
        let low = 0, high = cuts.length;
        while (low < high) {
          const mid = (low + high) >>> 1;
          if (cuts[mid]!.end <= start) low = mid+1; else high = mid;
        }
        let fits = false;
        function add(line:string,at:number,penalty:number) {
          const last = at === source.length;
          const empty = Math.max(0,1-width(line)/limit);
          const raggedness = last ? Math.max(0,empty-.6)**2 * 130 : empty**2 * 100;
          const cost = previous.cost + 14 + raggedness + penalty;
          if (best && cost >= best.cost) return;
          const path = {start:at,cost,line,previous};
          if (last) best = path;
          else if ((next.get(at)?.cost ?? Infinity) > cost) next.set(at,path);
        }
        for (let i=low;i<cuts.length;i++) {
          const cut = cuts[i]!;
          const line = source.slice(start,cut.end) + cut.suffix;
          if (width(line) > limit) break;
          fits = true;
          let penalty = cut.suffix ? 36 - strength*.32 : 0;
          if (cut.suffix && previous.line.endsWith('-')) penalty += 18;
          if (lang==='pl' && /(?:^| )[aiouwz]$/i.test(line)) penalty += 65;
          if (/^[,.;:!?»]/u.test(source[cut.next] ?? '')) penalty += 80;
          add(line,cut.next,penalty);
        }
        if (!fits) {
          // No legal break fits (e.g. a long URL). Never drop a character or split an emoji.
          let line = '';
          for (const segment of clusters(source.slice(start))) {
            if (line && width(line+segment) > limit) break;
            line += segment;
          }
          const end = start + line.length;
          add(line,end + (source[end]===' ' ? 1 : 0),100);
        }
      }
      paths = [...next.values()].sort((a,b)=>a.cost-b.cost).slice(0,16);
    }
    const lines: string[] = [];
    for (let p = best; p?.previous; p=p.previous) lines.push(p.line);
    result.push(...lines.reverse());
  }
  return result.join('\n');
}
