// Unit tests for js/rules.js. Run: node tests/rules.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = {};
vm.createContext(ctx);
const src = ['config.js', 'rules.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n');
vm.runInContext(src + '\nthis.CONFIG = CONFIG; this.Rules = Rules; this.DuelRules = DuelRules;', ctx);
const { Rules } = ctx;

const mk = (choices) => choices.split('').map((c, i) => ({ id: i, choice: c === 'R' ? 'red' : c === 'B' ? 'black' : null }));
const ids = (a) => a.map((p) => p.id).join(',');
let fails = 0;
function check(name, choices, expect, round = 1) {
  const r = Rules.resolveRound(mk(choices), { round });
  const got = { reason: r.reason, winners: ids(r.winners), lose: ids(r.lose), stay: ids(r.stay) };
  const ok = Object.keys(expect).every((k) => got[k] === expect[k]);
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `\n   expected ${JSON.stringify(expect)}\n   got      ${JSON.stringify(got)}`}`);
}

// R = red, B = black, - = no pick (counts as black)
check('one red of 10 wins',              'BBBRBBBBBB', { reason: 'solo', winners: '3', lose: '' });
check('no pick counts as black',         '---R------', { reason: 'solo', winners: '3' });
check('two reds of 10 fall',             'RBBBBBBBBR', { reason: 'crowd', lose: '0,9', winners: '' });
check('everyone red: all stay',          'RRRRRRRRRR', { reason: 'allRed', lose: '', winners: '', stay: '0,1,2,3,4,5,6,7,8,9' });
check('no reds: all stay',               'BBBBBBBBBB', { reason: 'noRed', lose: '', winners: '' });
check('reds fall leaving 2: tie',        'RRRBB',      { reason: 'tie', lose: '0,1,2', winners: '3,4' });
check('reds fall leaving 1: last wins',  'RRB',        { reason: 'lastStanding', lose: '0,1', winners: '2' });
check('2 left, both black: tie',         'BB',         { reason: 'tie', winners: '0,1' });
check('2 left, both red: tie',           'RR',         { reason: 'tie', winners: '0,1' });
check('2 left, one red: solo win',       'RB',         { reason: 'solo', winners: '0' });
check('round limit: survivors split',    'BBBBB',      { reason: 'timeLimit', winners: '0,1,2,3,4' }, ctx.CONFIG.maxRounds);

const s = Rules.share(100, [1, 2]);
if (s !== 50) { fails++; console.log('FAIL share 100/2 =', s); } else console.log('PASS split $100 between 2 = $50');
if (Rules.share(100, [1, 2, 3]) !== 33.33) { fails++; console.log('FAIL share 100/3'); } else console.log('PASS split $100 between 3 = $33.33');

// ----- duel -----
const { DuelRules } = ctx;
const P = (n) => Array.from({ length: n }, (_, i) => ({ id: i }));
function duel(name, n, picks, expect) {
  const alive = P(n);
  const r = DuelRules.resolveTurn(alive, new Map(Object.entries(picks).map(([k, v]) => [+k, v])));
  const got = { outcome: r.outcome, out: ids(r.out), standing: ids(r.standing) };
  const ok = Object.keys(expect).every((k) => got[k] === expect[k]);
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'} duel: ${name}${ok ? '' : `\n   expected ${JSON.stringify(expect)}\n   got      ${JSON.stringify(got)}`}`);
}
duel('picked players are knocked out', 6, { 0: 1, 1: 2, 2: 1, 3: 4, 4: 3, 5: 1 }, { out: '1,2,3,4', standing: '0,5', outcome: 'roundWin' });
duel('3+ standing means another turn', 6, { 0: 1, 1: 2, 2: 1 }, { out: '1,2', standing: '0,3,4,5', outcome: 'continue' });
duel('1 standing wins the round', 3, { 0: 1, 1: 2, 2: 1 }, { out: '1,2', standing: '0', outcome: 'roundWin' });
duel('everyone knocked out: void, replay', 3, { 0: 1, 1: 2, 2: 0 }, { out: '0,1,2', outcome: 'void' });
duel('no picks: nobody out', 4, {}, { out: '', outcome: 'continue' });
duel('picking yourself does nothing', 3, { 0: 0, 1: 0 }, { out: '0', standing: '1,2', outcome: 'roundWin' });
const players = [{ duelWins: 3 }, { duelWins: 2 }, { duelWins: 3 }];
const w = DuelRules.matchWinners(players);
if (w.length !== 2) { fails++; console.log('FAIL duel: two players at 3 stars both win'); } else console.log('PASS duel: two players at 3 stars both win (split)');

console.log(fails ? `${fails} FAILED` : 'All rules tests passed');
process.exit(fails ? 1 : 0);
