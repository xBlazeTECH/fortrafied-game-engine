/**
 * Spelling check for content packs, with one wrinkle no ordinary spellchecker
 * handles: in a phishing game, some of the misspellings are the content.
 *
 * So the packs are split into two zones:
 *
 *   the game's voice   prompt, explanation, hint, vocabulary, pack metadata.
 *                      Fortra is talking. A typo here is always a bug, and
 *                      cannot be suppressed.
 *
 *   the artifact       artifact.payload — the email, the text message, the
 *                      spreadsheet. Someone else is talking, and that someone
 *                      may well be a careless criminal. A misspelling here is
 *                      allowed, but only if the round declares it:
 *
 *                          "lint": {
 *                            "intentionalTypos": ["sucessfully", "Recieved"],
 *                            "note": "why they are there"
 *                          }
 *
 * That block is the JSON equivalent of [sic]: it marks the mistake as quoted
 * rather than committed, and it puts the claim in the diff where a reviewer
 * sees it. `lint` is inert — the engine and the pack validator both ignore it.
 *
 * A declaration that no longer matches anything in the round is also an error,
 * so the [sic] cannot outlive the typo it was excusing.
 *
 * The word list below is deliberately a list of *wrong* spellings rather than a
 * dictionary of right ones. A dictionary would either be a dependency or a
 * megabyte in the repo, and would flag every hostname, product and surname in
 * the packs. This catches the mistakes people actually make, costs nothing, and
 * behaves identically on a laptop and in CI.
 */
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = {
  reset: '[0m', red: '[31m', green: '[32m',
  yellow: '[33m', dim: '[2m', bold: '[1m',
};

/** wrong → right. Lower case; matching is case-insensitive. */
const MISSPELLINGS = {
  acccount: 'account', acount: 'account', adress: 'address', allready: 'already',
  alot: 'a lot', apparant: 'apparent', arguement: 'argument', athenticate: 'authenticate',
  atttachment: 'attachment', auhtorised: 'authorised', avaliable: 'available',
  begining: 'beginning', beleive: 'believe', buisness: 'business',
  calender: 'calendar', cancelation: 'cancellation', catagory: 'category',
  cerificate: 'certificate', comitted: 'committed', comming: 'coming',
  compatable: 'compatible', completly: 'completely', comunication: 'communication',
  conatct: 'contact', confirmaton: 'confirmation', creditials: 'credentials',
  credentail: 'credential', decrypion: 'decryption', definately: 'definitely',
  dependant: 'dependent', diffrent: 'different', dissapear: 'disappear',
  documnet: 'document', embarass: 'embarrass', enviroment: 'environment',
  existance: 'existence', experiance: 'experience', familar: 'familiar',
  finaly: 'finally', foward: 'forward', garantee: 'guarantee', goverment: 'government',
  grammer: 'grammar', harrassment: 'harassment', immediatly: 'immediately',
  independant: 'independent', inconvienience: 'inconvenience', infomation: 'information',
  informations: 'information', inital: 'initial', instal: 'install',
  irregardless: 'regardless', maintainance: 'maintenance', managment: 'management',
  neccessary: 'necessary', necesary: 'necessary', noticable: 'noticeable',
  occassion: 'occasion', occured: 'occurred', occurance: 'occurrence',
  paticular: 'particular', payement: 'payment', pasword: 'password',
  passwrod: 'password', peice: 'piece', percieve: 'perceive', perfom: 'perform',
  permision: 'permission', persistant: 'persistent', personel: 'personnel',
  poeple: 'people', posession: 'possession', priviledge: 'privilege',
  proccess: 'process', proceedure: 'procedure', profesional: 'professional',
  publically: 'publicly', recieve: 'receive', recieved: 'received',
  recomend: 'recommend', refered: 'referred', relevent: 'relevant',
  reponse: 'response', responce: 'response', restriced: 'restricted',
  secruity: 'security', seperate: 'separate', seperated: 'separate',
  sincerly: 'sincerely', succesful: 'successful', sucessful: 'successful',
  sucessfully: 'successfully', succesfully: 'successfully', supress: 'suppress',
  suspicous: 'suspicious', teh: 'the', temperary: 'temporary', thier: 'their',
  tommorow: 'tomorrow', transfered: 'transferred', unfortunatly: 'unfortunately',
  untill: 'until', usualy: 'usually', varification: 'verification',
  verfy: 'verify', wich: 'which', wierd: 'weird', writting: 'writing',
  yeilds: 'yields', youre: "you're",
};

/** Grammar slips that a word list cannot see. Each is a regex plus a fix. */
const PHRASES = [
  [/\byou're (renewal|account|payment|order|subscription|invoice|details)\b/gi, "your $1"],
  [/\byour (welcome|going|being)\b/gi, "you're $1"],
  [/\ban (?=[bcdfgjklmnpqstvwxyz])/g, 'a'],
  [/\b(\d+) (month|year|day|week|hour)'s\b/g, '$1 $2s'],
  [/\bits' /g, "its / it's"],
  [/\bcould of\b|\bwould of\b|\bshould of\b/gi, "could have / would have / should have"],
  [/\b(\w+) \1\b(?<!\ball all\b)/gi, 'repeated word'],
];

/* ===== zones ============================================================= */

/** Walks a round and yields [zone, jsonPath, string] for every prose string. */
function* strings(node, jsonPath, zone) {
  if (typeof node === 'string') {
    yield [zone, jsonPath, node];
  } else if (Array.isArray(node)) {
    for (const [i, v] of node.entries()) yield* strings(v, `${jsonPath}[${i}]`, zone);
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'lint') continue;
      // Everything under artifact.payload is quoted material.
      const next = jsonPath.endsWith('.artifact') && k === 'payload' ? 'artifact' : zone;
      yield* strings(v, jsonPath ? `${jsonPath}.${k}` : k, next);
    }
  }
}

/** Machine text — ids, hostnames, config lines — is not prose. */
function isMachineText(s) {
  if (!/\s/.test(s)) return true;                     // one token: a path, a domain
  if (/^[\s#;/*-]*[A-Za-z_.-]+\s*[:=]/.test(s)) return true; // key: value, key = value
  return false;
}

/**
 * Character ranges inside quotation marks.
 *
 * The game's voice is allowed to reproduce a mistake when it is quoting the
 * artifact — "sucessfully" in an explanation is teaching, not sloppiness. This
 * is the [sic] rule: quoted, and declared on the round, or it is a bug.
 */
function quotedRanges(s) {
  const ranges = [];
  for (const m of s.matchAll(/"[^"]*"|“[^”]*”|'[^']{3,}'/g)) {
    ranges.push([m.index, m.index + m[0].length]);
  }
  return ranges;
}

const inQuotes = (ranges, at, len) =>
  ranges.some(([from, to]) => at >= from && at + len <= to);

/* ===== check ============================================================= */

function checkRound(round, roundPath) {
  const declared = new Map(
    (round.lint?.intentionalTypos ?? []).map((t) => [String(t).toLowerCase(), false]),
  );
  const errors = [];

  for (const [zone, jsonPath, text] of strings(round, roundPath, 'voice')) {
    if (isMachineText(text)) continue;

    const hits = [];
    for (const m of text.matchAll(/[A-Za-z][A-Za-z']*/g)) {
      const fix = MISSPELLINGS[m[0].toLowerCase()];
      if (fix) hits.push([m[0], m.index, `did you mean "${fix}"?`]);
    }
    for (const [re, fix] of PHRASES) {
      for (const m of text.matchAll(re)) {
        hits.push([
          m[0],
          m.index,
          fix === 'repeated word' ? 'repeated word' : `did you mean "${m[0].replace(re, fix)}"?`,
        ]);
      }
    }

    const quoted = hits.length ? quotedRanges(text) : [];

    for (const [found, at, advice] of hits) {
      const key = found.toLowerCase();
      if (declared.has(key)) {
        declared.set(key, true);
        // In the game's own voice a declared mistake must be a quotation.
        if (zone !== 'artifact' && !inQuotes(quoted, at, found.length)) {
          errors.push(
            `${jsonPath}: "${found}" is declared intentional, but here it is unquoted in the game's own voice — quote it, or fix it`,
          );
        }
        continue;
      }
      errors.push(
        zone === 'artifact'
          ? `${jsonPath}: "${found}" — ${advice} If it is deliberate, add it to this round's lint.intentionalTypos`
          : `${jsonPath}: "${found}" — ${advice}`,
      );
    }
  }

  for (const [term, used] of declared) {
    if (!used) errors.push(`${roundPath}.lint.intentionalTypos: "${term}" no longer appears in this round — drop the declaration`);
  }
  return errors;
}

function checkPack(pack, label) {
  const errors = [];
  const meta = { pack: pack.pack, ...pack.game, rounds: undefined };
  for (const [, jsonPath, text] of strings(meta, 'game', 'voice')) {
    if (isMachineText(text)) continue;
    for (const word of text.match(/[A-Za-z][A-Za-z']*/g) ?? []) {
      const fix = MISSPELLINGS[word.toLowerCase()];
      if (fix) errors.push(`${jsonPath}: "${word}" — did you mean "${fix}"?`);
    }
  }
  (pack.game?.rounds ?? []).forEach((round, i) => {
    errors.push(...checkRound(round, `game.rounds[${i}]`));
  });
  return { label, errors };
}

/* ===== run =============================================================== */

async function jsonFilesIn(dir) {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith('.json') && f !== 'manifest.json');
  } catch {
    return [];
  }
}

const targets = [
  ...(await jsonFilesIn(path.join(ROOT, 'content'))).map((f) => ['content', f]),
  ...(await jsonFilesIn(path.join(ROOT, 'public', 'content'))).map((f) => ['public/content', f]),
  ...(await jsonFilesIn(path.join(ROOT, 'content', 'variants'))).map((f) => ['content/variants', f]),
];

console.log(`\n${C.bold}Spellchecking content packs${C.reset}\n`);

let total = 0;
let quoted = 0;
for (const [dir, file] of targets) {
  const raw = await readFile(path.join(ROOT, dir, file), 'utf8');
  const pack = JSON.parse(raw);
  const { errors } = checkPack(pack, `${dir}/${file}`);
  quoted += (pack.game?.rounds ?? []).filter((r) => r.lint?.intentionalTypos?.length).length;
  total += errors.length;

  if (errors.length === 0) {
    console.log(`${C.green}✓${C.reset} ${dir}/${file}`);
  } else {
    console.log(`${C.red}✗${C.reset} ${dir}/${file}`);
    for (const e of errors) console.log(`  ${C.red}error${C.reset}   ${e}`);
  }
}

console.log(
  `\n${C.dim}${quoted} round(s) declare an intentional misspelling.${C.reset}`,
);

if (total > 0) {
  console.log(`\n${C.red}${C.bold}${total} spelling problem(s)${C.reset}`);
  process.exit(1);
}
console.log(`${C.green}${C.bold}No spelling problems${C.reset}\n`);
