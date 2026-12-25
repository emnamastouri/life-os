/** A small BibTeX reader: enough for exports from Zotero, Google Scholar, IEEE, ACM, Scopus... */
export interface BibEntry {
  bibkey: string;
  title: string;
  authors: string;
  year: number | null;
  venue: string;
  url: string;
}

const ACCENTS: Record<string, string> = {
  "'": '\u0301',
  '`': '\u0300',
  '^': '\u0302',
  '"': '\u0308',
  '~': '\u0303',
  c: '\u0327',
  v: '\u030c',
};

function cleanLatex(value: string): string {
  return value
    .replace(/\{?\\(['`^"~])\s*\{?\\?([a-zA-Z])\}?\}?/g, (_, accent: string, letter: string) =>
      (letter + ACCENTS[accent]).normalize('NFC'),
    )
    .replace(/\{?\\([cv])\s*\{([a-zA-Z])\}\}?/g, (_, accent: string, letter: string) =>
      (letter + ACCENTS[accent]).normalize('NFC'),
    )
    .replace(/\\(?:textit|textbf|emph|textrm)\b/g, '')
    .replace(/\\([&%$#_])/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/---?/g, '–')
    .replace(/~/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "Curie, Marie and Noether, Emmy" -> "Marie Curie, Emmy Noether" */
function cleanAuthors(value: string): string {
  return cleanLatex(value)
    .split(/\s+and\s+/i)
    .map((name) => {
      const [last, first] = name.split(',').map((part) => part.trim());
      return first ? `${first} ${last}` : name.trim();
    })
    .filter(Boolean)
    .join(', ');
}

function readFields(body: string): Record<string, string> {
  const fields: Record<string, string> = {};
  let i = 0;
  while (i < body.length) {
    const name = /^[\s,]*([a-zA-Z][\w-]*)\s*=\s*/.exec(body.slice(i));
    if (!name) break;
    i += name[0].length;
    let value = '';
    // A value may be several pieces joined with "#".
    for (;;) {
      const open = body[i];
      if (open === '{' || open === '"') {
        let depth = open === '{' ? 1 : 0;
        let j = i + 1;
        for (; j < body.length; j++) {
          const char = body[j];
          if (char === '\\') j++;
          else if (char === '{') depth++;
          else if (char === '}') {
            depth--;
            if (open === '{' && depth === 0) break;
          } else if (char === '"' && open === '"' && depth === 0) break;
        }
        value += body.slice(i + 1, j);
        i = j + 1;
      } else {
        const bare = /^[^,\s#}]*/.exec(body.slice(i))![0];
        value += bare;
        i += bare.length;
      }
      const joined = /^\s*#\s*/.exec(body.slice(i));
      if (!joined) break;
      i += joined[0].length;
    }
    fields[name[1]!.toLowerCase()] ??= value;
  }
  return fields;
}

export function parseBibtex(source: string): BibEntry[] {
  const entries: BibEntry[] = [];
  const start = /@([a-zA-Z]+)\s*\{/g;
  for (let match = start.exec(source); match; match = start.exec(source)) {
    let depth = 1;
    let end = start.lastIndex;
    for (; end < source.length && depth > 0; end++) {
      if (source[end] === '\\') end++;
      else if (source[end] === '{') depth++;
      else if (source[end] === '}') depth--;
    }
    const body = source.slice(start.lastIndex, end - 1);
    start.lastIndex = end;
    if (/^(comment|string|preamble)$/i.test(match[1]!)) continue;

    const comma = body.indexOf(',');
    if (comma < 0) continue;
    const fields = readFields(body.slice(comma + 1));
    const title = cleanLatex(fields.title ?? '');
    if (!title) continue;
    const year = Number(/\d{4}/.exec(fields.year ?? fields.date ?? '')?.[0]);
    const doi = cleanLatex(fields.doi ?? '').replace(/^https?:\/\/(dx\.)?doi\.org\//, '');
    entries.push({
      bibkey: body.slice(0, comma).trim(),
      title,
      authors: cleanAuthors(fields.author ?? ''),
      year: year || null,
      venue: cleanLatex(fields.journal ?? fields.journaltitle ?? fields.booktitle ?? fields.publisher ?? ''),
      url: doi ? `https://doi.org/${doi}` : (fields.url ?? '').trim(),
    });
  }
  return entries;
}

const escapeLatex = (text: string): string => text.replace(/[\\{}]/g, '').replace(/([&%$#_])/g, '\\$1');

/** Write references for LaTeX. Entries without a key get one: "doe2024neuro". */
export function toBibtex(entries: BibEntry[]): string {
  const used = new Set<string>();
  const ascii = (text: string): string =>
    text
      .normalize('NFD')
      .replace(/[^A-Za-z0-9]/g, '')
      .toLowerCase();
  return entries
    .map((entry) => {
      const names = entry.authors
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean);
      const lastName = names[0]?.split(' ').at(-1) ?? '';
      const word = entry.title.split(/[^\p{L}\p{N}]+/u).find((part) => part.length > 3) ?? '';
      const wanted = entry.bibkey || `${ascii(lastName)}${entry.year ?? ''}${ascii(word)}` || 'reference';
      let key = wanted;
      for (let n = 2; used.has(key); n++) key = `${wanted}-${n}`;
      used.add(key);
      const isTalk = /\b(conf|conference|proc|proceedings|symposium|workshop|congress|conférence|actes)\b/i.test(
        entry.venue,
      );
      const doi = /^https?:\/\/(?:dx\.)?doi\.org\/(.+)$/.exec(entry.url)?.[1];
      const fields: [string, string][] = [
        ['title', `{${escapeLatex(entry.title)}}`],
        ['author', escapeLatex(names.join(' and '))],
        [isTalk ? 'booktitle' : 'journal', escapeLatex(entry.venue)],
        ['year', String(entry.year ?? '')],
        // Links are written as they are: escaping them would break them.
        ['doi', doi ?? ''],
        ['url', doi ? '' : entry.url],
      ];
      const lines = fields
        .filter(([, value]) => value && value !== '{}')
        .map(([name, value]) => `  ${name} = {${value}}`);
      return `@${isTalk ? 'inproceedings' : entry.venue ? 'article' : 'misc'}{${key},\n${lines.join(',\n')}\n}`;
    })
    .join('\n\n');
}
