/** The game screen. It reads only viewFor(), and every move goes through the engine's apply(). */
import '@fontsource-variable/vazirmatn';
import { safeBotCommand } from './engine/bot';
import { AMULET_SET, CALL_LIMIT, RANK, ROUNDS, hasDrawAbility } from './engine/cards';
import { apply, newGame } from './engine/game';
import { RuleError, type CardId, type Command, type GameEvent, type GameState } from './engine/types';
import { viewFor, type CardView, type GameView } from './engine/view';
import { setSoundEnabled, sfx } from './sound';

const ME = 0;
const SAVE_KEY = 'silver-game-v1';
const fa = (n: number | string) => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d] as string);
/* word for word what is printed on each card */
const TEXT: Record<number, string> = {
  0: 'وقتی «رو» است: اگر (۰) دیگری در هر یک از دهکده‌ها «رو» باشد، بلافاصله دورِ بازی به پایان می‌رسد.',
  1: 'وقتی «رو» است: ۱ کارت از ستون کارت‌ها کشیده و «رو» کنید.',
  2: 'وقتی «رو» است: در نوبت‌تان، نگاهی به یکی از کارت‌های «رو-نشده»ی خود بیندازید.',
  3: 'وقتی «رو» است: این کارت و ۱ کارت دیگر را از شرّ رُقبا حفظ کنید.',
  4: 'وقتی «رو» است: ۱ کارت اضافی از ستون کارت‌ها بِکشید.',
  5: 'یکی از کارت‌های خود را «رو» کنید.',
  6: 'یکی از کارت‌های خود یا یکی از رُقبا را «رو» کنید.',
  7: 'نگاهی به ۱ یا ۲ کارتِ خود بیندازید.',
  8: 'نگاهی به یکی از کارت‌های یکی از رُقبا بیندازید.',
  9: 'نگاهی به یکی از کارت‌های خود یا یکی از رُقبا بیندازید.',
  10: 'یکی از کارت‌های ستون کارت‌های سوخته را برای خود بردارید.',
  11: 'نگاهی به کارت بالاییِ ستون کارت‌ها انداخته و آن را با یکی از کارت‌های یکی از دهکده‌ها تعویض کنید.',
  12: 'یکی از کارت‌های یکی از رُقبا را دزدیده و یکی از کارت‌های خود را به او بدهید. می‌توانید کارت جدید را نگاه کنید.',
  13: 'در هنگام سوزانده شدن (مُعاوضه): این کارت «هم‌ارزِ» ۱ کارت دیگر می‌شود.',
};
const TRIGGER: Record<number, string> = {
  0: 'همیشه فعال',
  1: 'همیشه فعال',
  2: 'رو در دهکده',
  3: 'رو در دهکده',
  4: 'رو در دهکده',
  5: 'با سوزاندن',
  6: 'با سوزاندن',
  7: 'با سوزاندن',
  8: 'با سوزاندن',
  9: 'با سوزاندن',
  10: 'با سوزاندن',
  11: 'با سوزاندن',
  12: 'با سوزاندن',
  13: 'در معاوضه',
};
const nameOf = (rank: number) => AMULET_SET.find(d => d.rank === rank)?.name ?? '';
const countOf = (rank: number) => AMULET_SET.find(d => d.rank === rank)?.count ?? 0;
const label = (rank: number) => `${nameOf(rank)} (${fa(rank)})`;
const AMULET = '<img src="art/amulet.png" alt="طلسم">';
const draw = (inner: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const ICON = {
  home: draw('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h4.5v-6h4v6h4.5V10"/>'),
  sheet: draw('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
  help: draw('<path d="M8.5 9a3.5 3.5 0 1 1 5.6 2.8c-1.3 1-2.1 1.7-2.1 3.2"/><path d="M12 19.2v.1" stroke-width="2.8"/>'),
  call: draw('<path d="M12 3c5 0 9 3.4 9 7.7s-4 7.7-9 7.7c-1 0-2-.1-2.9-.4L4 21l1.2-4.6C3.800 15 3 13 3 10.700 3 6.400 7 3 12 3Z"/><path d="M12 7v4.500M12 14.500v.1"/>'),
  swap: draw('<path d="M8 20V5M3.500 9.500 8 5l4.500 4.500"/><path d="M16 4v15M11.500 14.500 16 19l4.500-4.500"/>'),
  ability: draw('<path d="M12 2.500 14.300 9.700 21.500 12l-7.200 2.300L12 21.500l-2.300-7.200L2.500 12l7.200-2.300L12 2.500Z"/>'),
  shield: draw('<path d="M12 3 4.500 5.500v6c0 4.700 3 8 7.500 9.500 4.500-1.500 7.500-4.800 7.500-9.500v-6L12 3Z"/><path d="M12 3v18M4.500 11.500h15"/>'),
  eye: draw('<path d="M1.500 12S5.500 5 12 5s10.500 7 10.500 7-4 7-10.500 7S1.500 12 1.500 12Z"/><circle cx="12" cy="12" r="3.200"/>'),
  check: draw('<path d="m4.500 12.500 5 5L19.500 6.500"/>'),
  flame: draw('<path d="M8.500 14.500A2.500 2.500 0 0 0 11 12c0-1.400-.5-2-1-3-1.100-2.100-.2-4.100 2-6 .5 2.500 2 4.900 4 6.500s3 3.500 3 5.500a7 7 0 1 1-14 0c0-1.200.4-2.300 1-3a2.500 2.500 0 0 0 2.500 3Z"/>'),
  back: draw('<path d="M15 14l5-5-5-5"/><path d="M20 9H9.500A5.500 5.500 0 0 0 4 14.500 5.500 5.500 0 0 0 9.500 20H13"/>'),
  more: draw('<rect x="3" y="6" width="11" height="15" rx="1.500"/><path d="M18.500 4v7M15 7.500h7"/>'),
  star: draw('<path d="M12 2.800l2.900 5.900 6.500.9-4.700 4.600 1.100 6.500L12 17.700l-5.800 3 1.100-6.500-4.700-4.600 6.500-.9L12 2.800Z" fill="currentColor"/>'),
  crown: draw('<path d="M3 17.5 4.8 7.5l4.7 4L12 5.5l2.5 6 4.7-4 1.8 10H3Z" fill="currentColor"/><path d="M4 20h16"/>'),
  resume: draw('<path d="M20 12a8 8 0 1 1-2.500-5.800"/><path d="M20.500 3v4.500H16"/><path d="m10 8.500 5.500 3.500-5.500 3.500v-7Z" fill="currentColor"/>'),
  gear: draw('<path d="M12.200 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.700l-.4.300a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.700.700l-.2.400a2 2 0 0 0 .700 2.700l.2.100a2 2 0 0 1 1 1.700v.5a2 2 0 0 1-1 1.700l-.2.100a2 2 0 0 0-.700 2.700l.2.400a2 2 0 0 0 2.700.700l.2-.1a2 2 0 0 1 2 0l.4.300a2 2 0 0 1 1 1.700V20a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.700l.4-.3a2 2 0 0 1 2 0l.2.100a2 2 0 0 0 2.700-.700l.2-.4a2 2 0 0 0-.700-2.700l-.2-.1a2 2 0 0 1-1-1.700v-.5a2 2 0 0 1 1-1.700l.2-.1a2 2 0 0 0 .700-2.700l-.2-.4a2 2 0 0 0-2.700-.700l-.2.100a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.700V4a2 2 0 0 0-2-2Z"/><circle cx="12" cy="12" r="3"/>'),
  play: draw('<path d="M8 5.500v13l10.500-6.500L8 5.500Z" fill="currentColor"/>'),
  cards: draw('<rect x="8" y="3" width="12" height="16" rx="1.500"/><path d="M5 6.500v12A2.500 2.500 0 0 0 7.500 21H15"/>'),
  install: draw('<path d="M12 3v12M7 10.500l5 5 5-5"/><path d="M4 20.500h16"/>'),
  close: draw('<path d="M6 6l12 12M18 6 6 18"/>'),
  undo: draw('<path d="M3 12a9 9 0 1 0 9-9 9.750 9.750 0 0 0-6.740 2.740L3 8"/><path d="M3 3v5h5"/>'),
  skip: draw('<path d="M17 5v14L8 12l9-7Z"/><path d="M6 5v14"/>'),
  /* in a right-to-left screen, going back points right */
  goBack: draw('<path d="M4 12h15"/><path d="m13 6 6 6-6 6"/>'),
  sidebar: draw('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>'),
  panelClose: draw('<path d="m14 6-6 6 6 6"/>'),
};
/* short foreign names, easy to say and to tell apart */
const RIVAL_NAMES = ['لئو', 'نینا', 'مکس'];
/* each seat keeps one colour, on its avatar and in the turn order */
const SEAT = ['#8fd3ff', '#ff9e9e', '#ffd36b', '#9be8a8'];

type Side = { kind: 'empath' } | { kind: 'guard'; guard: CardId } | { kind: 'amulet' };
/* only the actions possible now are shown, always in this order, so each one is found in the same place */
const MAIN_ORDER = ['done', 'skip', 'eye', 'burn', 'ability', 'move', 'more', 'call', 'back', 'undo'] as const;
const SIDE_ORDER = ['empath', 'guard', 'amulet'] as const;
type Slot = typeof MAIN_ORDER[number] | typeof SIDE_ORDER[number];
const SHORTCUT: Partial<Record<Slot, string>> = {
  done: 'Enter',
  move: 'Enter',
  eye: 'Enter',
  ability: 'A',
  burn: 'B',
  call: 'C',
  undo: 'Z',
  back: 'Z',
  skip: 'S',
  more: 'M',
  empath: 'E',
  guard: 'G',
  amulet: 'T',
};
interface Btn { slot: Slot; label: string; icon?: keyof typeof ICON; kind?: 'burn' | 'ok'; off?: boolean; fn: () => void }
interface Controls {
  prompt: string;
  /** the second line; without it the line explains the card in hand */
  wait?: boolean;
  can?: (id: CardId, owner: number) => boolean;
  tap?: (id: CardId, owner: number) => void;
  buttons?: Btn[];
  deck?: () => void;
  discard?: () => void;
  row?: (id: CardId) => void;
  hand?: (id: CardId) => void;
  sideTools?: boolean;
  spot?: (index: number) => void;
  end?: (side: 'start' | 'end') => void;
}

let game: GameState | null = null;
let gameId = 0;
/* choices on the start screen survive closing the app */
const PREFS_KEY = 'silver-prefs-v1';
const SPEEDS = { slow: 1.5, normal: 1, fast: 0.5 } as const;
type Speed = keyof typeof SPEEDS;
const prefs: { rivals: number; speed: Speed; buzz: boolean; sound: boolean; panel: boolean } = (() => {
  const defaultPanel = typeof window !== 'undefined' ? window.innerWidth >= 1140 : true;
  const base = { rivals: 1, speed: 'normal' as Speed, buzz: true, sound: true, panel: defaultPanel };
  try {
    const got = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<typeof base>;
    return {
      rivals: [1, 2, 3].includes(got.rivals ?? 0) ? (got.rivals as number) : base.rivals,
      speed: got.speed && got.speed in SPEEDS ? got.speed : base.speed,
      buzz: typeof got.buzz === 'boolean' ? got.buzz : base.buzz,
      sound: typeof got.sound === 'boolean' ? got.sound : base.sound,
      panel: typeof got.panel === 'boolean' ? got.panel : base.panel,
    };
  } catch { return base; }
})();
setSoundEnabled(prefs.sound);
function savePrefs(): void {
  setSoundEnabled(prefs.sound);
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* private mode: they just reset next time */ }
}
/** how long a rival's step stays on screen */
const pace = (ms: number) => Math.round(ms * SPEEDS[prefs.speed]);
let installEvent: (Event & { prompt: () => void }) | null = null;
const U = {
  sel: new Set<CardId>(),
  peek: new Map<CardId, number>(),
  reveal: new Map<CardId, number>(),
  /** cards a rival just touched, with a word saying what it did to them */
  pulse: new Map<CardId, string>(),
  mark: new Set<CardId>(),
  eye: new Set<CardId>(),
  arrow: null as { from: CardId; to: CardId } | null,
  verb: '',
  busy: '',
  side: null as Side | null,
  stolen: null as CardId | null,
  focus: null as CardId | null,
  sheet: null as 'score' | 'help' | 'settings' | 'newGame' | null,
  helpTab: 'cards' as 'cards' | 'rules',
  /** cards in the player's last set that did not match (0: none), so the next step can say why */
  setMiss: 0,
  guardNext: 0,
  note: '',
  log: [] as string[],
  /** what the player did this turn, one group per move, so an undo can drop the last one */
  mine: [] as string[][],
  /** side tools shown at some point this turn: a used one stays as a resting button, so the others keep their place */
  sideShown: new Map<Slot, Btn>(),
  /** shown for a moment after the player's turn ends on its own */
  doneMsg: '',
  zoom: null as number | null,
};

/* ---------- saving: a game survives closing the app ---------- */
function save(): void {
  try {
    /* cards still waiting for «دیدم» are saved too, or closing the app would lose them */
    if (game && game.phase !== 'gameEnd') localStorage.setItem(SAVE_KEY, JSON.stringify({ game, log: U.log.slice(-60), peek: [...U.peek] }));
    else localStorage.removeItem(SAVE_KEY);
  } catch { /* private mode: the game still works, it just is not saved */ }
}
interface Saved { game: GameState; log: string[]; peek?: [CardId, number][] }
/** A save from an older version that this one cannot read is dropped, instead of breaking the game. */
function saved(): Saved | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Saved;
    viewFor(data.game, ME);
    if (!Array.isArray(data.log) || data.game.players.length < 2) throw new Error('old save');
    return data;
  } catch {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* nothing to clean */ }
    return null;
  }
}

/* ---------- waiting, and skipping a wait by tapping ---------- */
const ABORT = 'game-left';
let skipNow: (() => void) | null = null;
function wait(ms: number): Promise<void> {
  const id = gameId;
  return new Promise((res, rej) => {
    const done = () => { skipNow = null; if (id === gameId) res(); else rej(ABORT); };
    const timer = setTimeout(done, ms);
    skipNow = () => { clearTimeout(timer); done(); };
  });
}
const quietly = (work: Promise<void>) => work.catch(e => { if (e !== ABORT) throw e; });

/* ---------- sound cues for engine events ---------- */
function playSounds(player: number, cmd: Command, events: GameEvent[], state: GameState): void {
  if (cmd.type === 'undo' || cmd.type === 'returnCard') { sfx.flip(); return; }
  if (cmd.type === 'peek') { if (player === ME) sfx.flip(); return; }
  for (let i = 0; i < events.length; i++) {
    const e = events[i] as GameEvent;
    switch (e.type) {
      case 'gameEnded':
        if (e.winner === ME) sfx.win(); else sfx.roundEnd();
        return;
      case 'roundEnded': {
        const scores = state.result?.scores ?? [];
        const best = Math.min(...scores);
        if (scores[ME] === best) sfx.win(); else sfx.roundEnd();
        return;
      }
      case 'called': sfx.callVote(); return;
      case 'amulet': sfx.amulet(); return;
      case 'guarded': sfx.guard(); return;
      case 'revealedSet':
        if (e.matched) sfx.setMatch(); else sfx.setMiss();
        return;
      case 'swapped': sfx.magic(); return;
      case 'flipped': sfx.flip(); return;
      case 'looked': sfx.magic(); return;
      case 'drew':
      case 'took': sfx.draw(); return;
      case 'burned': {
        const nextEv = events[i + 1];
        if (nextEv?.type === 'placed' && cmd.type !== 'burn') sfx.place();
        else if (cmd.type === 'burn' && cmd.useAbility) sfx.magic();
        else sfx.burn();
        return;
      }
      case 'placed': sfx.place(); return;
      case 'saw':
        if (player === ME && cmd.type === 'empathPeek') { sfx.flip(); return; }
        break;
    }
  }
}

/* ---------- moves ---------- */
const view = (): GameView => viewFor(game as GameState, ME);
const nameIn = (i: number) => game?.players[i]?.name ?? '';
/** One move in words, without who made it ('' when it is not worth telling).
 *  The player's own moves are said to them ("کشیدی"), the rivals' about them ("کشید"). */
function describe(e: GameEvent, you: boolean): string {
  const s = game as GameState;
  const r = (id: CardId) => s.cards[id]?.rank ?? 0;
  const v = (verb: string) => (you ? verb + 'ی' : verb);
  switch (e.type) {
    case 'drew': return 'از دسته ' + v('کشید');
    case 'took': return label(r(e.card)) + ' را ' + v('برداشت');
    case 'burned': return label(r(e.card)) + ' را ' + v('سوزاند');
    case 'revealedSet': return e.matched ? 'ست هم‌عدد ' + v('سوزاند') : 'ست ناهم‌عدد رو ' + v('کرد');
    case 'penalty': return 'یک کارت جریمه ' + v('گرفت');
    case 'flipped': return label(r(e.card)) + ' را رو ' + v('کرد');
    case 'looked': return 'به یک کارت نگاه ' + v('کرد');
    case 'swapped': return 'دو کارت را جابه‌جا ' + v('کرد');
    case 'guarded': return e.target ? 'محافظ ' + v('گذاشت') : 'محافظ را ' + v('برداشت');
    case 'amulet': return 'طلسم ' + v('گذاشت');
    case 'called': return 'سرشماری ' + v('کرد');
    default: return '';
  }
}
function dispatch(player: number, cmd: Command): GameEvent[] {
  const prevRound = game?.round ?? 1;
  const r = apply(game as GameState, player, cmd);
  game = r.state;
  const mine = new Set(game.players[ME]?.village ?? []);
  if (player === ME) {
    /* clear rivals' touch markers only when the player actually acts, not when opening help/history */
    if (cmd.type !== 'peek' && cmd.type !== 'nextRound') {
      U.pulse.clear();
      U.mark.clear();
    }
    if (cmd.type === 'undo') U.mine.pop();
    else U.mine.push([]);
  }
  playSounds(player, cmd, r.events, game);
  r.events.forEach((e, k) => {
    const you = (e as { player?: number }).player === ME;
    let text = describe(e, you);
    const nextEv = r.events[k + 1];
    /* a single swap burns the old card and places the new one: say it as one swap */
    if (e.type === 'burned' && nextEv?.type === 'placed' && cmd.type !== 'burn') {
      text = label(game?.cards[e.card]?.rank ?? 0) + ' را با کارت جدید عوض ' + (you ? 'کردی' : 'کرد');
    }
    /* witch giving top card to a rival: combine swapped + burned into one clear sentence */
    if (cmd.type === 'witchGive') {
      if (e.type === 'swapped' && nextEv?.type === 'burned') {
        text = label(game?.cards[nextEv.card]?.rank ?? 0) + ' را با کارت بالای دسته عوض ' + (you ? 'کردی' : 'کرد');
      } else if (e.type === 'burned') {
        text = '';
      }
    }
    if (text) U.log.push(nameIn((e as { player: number }).player) + ': ' + text);
    if (e.type === 'roundEnded') {
      U.log.push(`پایان دور ${fa(prevRound)}`);
      U.mark.clear();
      U.pulse.clear();
      U.mine = [];
    }
    if (text && player === ME && cmd.type !== 'undo') U.mine[U.mine.length - 1]?.push(text);
    if (e.type === 'turnEnded' && e.player === ME) U.sideShown.clear();
    if (e.type === 'roundEnded') U.sideShown.clear();
    if (e.type === 'saw' && e.to === ME && !r.state.turn.hand.includes(e.card)) U.peek.set(e.card, e.rank);
    if (e.type === 'revealedSet' && player === ME) U.setMiss = e.matched ? 0 : e.cards.length;
    if (player === ME) return;
    const touched: [CardId, string][] = e.type === 'flipped' ? [[e.card, 'رو شد']] : e.type === 'looked' ? [[e.card, 'دیدش']] : e.type === 'swapped' ? [[e.a, 'جابه‌جا'], [e.b, 'جابه‌جا']] : [];
    touched.forEach(([id, what]) => { U.pulse.set(id, what); if (mine.has(id)) U.mark.add(id); });
    if (e.type === 'placed') U.pulse.set(e.card, 'جدید');
  });
  save();
  return r.events;
}
const sideOpen = (v: GameView): boolean => {
  const own = v.players[ME]?.village ?? [];
  if (v.empathLeft > 0 && own.some(c => !c.faceUp && v.amulet.on !== c.id)) return true;
  if (own.some(c => c.faceUp && c.rank === RANK.bodyguard && v.amulet.on !== c.id)) return true;
  return v.amulet.holder === ME && v.amulet.usable && !v.amulet.on;
};
/** What happens after any human move: finish the turn if nothing is left, then let rivals play. */
function settle(): void {
  U.sel.clear();
  U.side = null;
  U.stolen = null;
  U.focus = null;
  if (game && !U.peek.size && game.phase === 'turn' && game.current === ME && game.turn.step === 'confirm') {
    const v = view();
    if (!v.canUndo && !sideOpen(v)) dispatch(ME, { type: 'confirm' });
  }
  if (game && !U.peek.size && game.phase === 'turn' && game.current !== ME) void quietly(runRivals());
  render();
}
function showNote(msg: string): void {
  U.note = msg;
  const shown = U.note;
  setTimeout(() => { if (U.note === shown) { U.note = ''; render(); } }, 4000);
}
function act(cmd: Command): void {
  try {
    dispatch(ME, cmd);
    U.note = '';
  } catch (e) {
    if (!(e instanceof RuleError)) throw e;
    sfx.error();
    showNote(e.message);
  }
  settle();
}
async function exchange(card: CardId, targets: CardId[]): Promise<void> {
  if (targets.length > 1) await showSet(targets);
  act({ type: 'exchange', card, targets });
}
async function showSet(targets: CardId[]): Promise<void> {
  const s = game as GameState;
  sfx.flip();
  targets.forEach(id => U.reveal.set(id, s.cards[id]?.rank ?? 0));
  U.busy = 'کارت‌ها رو می‌شوند…';
  render();
  await wait(1200);
  U.busy = '';
  U.reveal.clear();
}

/* ---------- rivals ---------- */
let rivalsRunning = false;
async function runRivals(): Promise<void> {
  if (rivalsRunning) return;
  rivalsRunning = true;
  try {
    /* a turn that ended by itself still says what happened before the rivals move */
    const did = U.mine.flat();
    U.mine = [];
    if (did.length) {
      U.doneMsg = did.join('، ');
      render();
      await wait(1000);
      U.doneMsg = '';
    }
    while (game && game.phase === 'turn' && game.current !== ME) {
      await rivalMove(game.current, safeBotCommand(game, game.current, Math.random));
    }
  } finally {
    rivalsRunning = false;
  }
  U.verb = '';
  U.arrow = null;
  /* a gentle chime & buzz say the rivals are done and it is the player's turn */
  if (game?.phase === 'turn' && game.current === ME) {
    sfx.yourTurn();
    if (prefs.buzz) {
      try { navigator.vibrate?.(30); } catch { /* not every phone can */ }
    }
  }
  settle();
}
async function rivalMove(p: number, cmd: Command): Promise<void> {
  const s = game as GameState;
  const beat = async (verb: string, ms = 1400) => { U.verb = verb; render(); await wait(pace(ms)); };
  const go = () => { dispatch(p, cmd); };
  const aim = async (from: CardId, to: CardId, verb: string) => { U.arrow = { from, to }; await beat(verb); U.arrow = null; };
  switch (cmd.type) {
    case 'draw': go(); await beat('کشید'); return;
    case 'drawMore': go(); await beat('یکی دیگر کشید'); return;
    case 'takeDiscard': case 'takeRow': go(); await beat('برداشت'); return;
    case 'exchange':
      await aim(cmd.card, cmd.targets[0] as CardId, 'عوض می‌کند');
      if (cmd.targets.length > 1) await showSet(cmd.targets);
      go();
      await beat('عوض کرد', 1000);
      return;
    case 'burn':
      sfx.flip();
      U.reveal.set(cmd.card, s.cards[cmd.card]?.rank ?? 0);
      await beat('می‌سوزاند');
      U.reveal.clear();
      go();
      await beat('سوزاند', 900);
      return;
    case 'target': {
      const pending = s.turn.pending;
      if (pending === RANK.robber) {
        await aim(cmd.cards[1] as CardId, cmd.cards[0] as CardId, 'می‌دزدد');
        go();
        await beat('دزدید');
      } else if (pending === RANK.master) {
        go();
        await beat('برداشت');
      } else {
        U.eye = new Set(cmd.cards);
        await beat(pending === RANK.exposer || pending === RANK.revealer ? 'رو می‌کند' : 'نگاه می‌کند');
        U.eye = new Set();
        go();
        await beat(pending === RANK.exposer || pending === RANK.revealer ? 'رو کرد' : 'نگاه کرد', 900);
      }
      return;
    }
    case 'witchGive':
      await aim(s.turn.hand[0] as CardId, cmd.target, 'عوض می‌کند');
      go();
      await beat('عوض کرد', 1000);
      return;
    case 'empathPeek':
      U.eye = new Set([cmd.card]);
      await beat('نگاه می‌کند');
      U.eye = new Set();
      go();
      return;
    case 'guard': go(); U.pulse.set(cmd.target ?? cmd.guard, 'محافظ'); await beat('محافظ گذاشت'); return;
    case 'placeAmulet': go(); U.pulse.set(cmd.card, 'طلسم'); await beat('طلسم گذاشت'); return;
    case 'call': go(); await beat('سرشماری کرد'); return;
    case 'confirm': go(); U.verb = ''; render(); await wait(pace(450)); return;
    default: go();
  }
}

/* ---------- starting ---------- */
function startGame(rivals: number): void {
  gameId++;
  hoverRank = null;
  U.sheet = null;
  U.log = [];
  U.sideShown.clear();
  U.mine = [];
  U.doneMsg = '';
  U.guardNext = 0;
  U.setMiss = 0;
  U.mark.clear();
  U.pulse.clear();
  const names = ['تو', ...RIVAL_NAMES.slice(0, rivals)];
  game = newGame(names, Math.floor(Math.random() * 2 ** 31));
  rivalsPeek();
  sfx.deal();
  save();
  render();
}
function rivalsPeek(): void {
  const s = game as GameState;
  s.players.forEach((_p, i) => {
    if (i !== ME && !s.peeked[i]) dispatch(i, safeBotCommand(game as GameState, i, Math.random));
  });
}
function leave(): void {
  sfx.tap();
  gameId++;
  hoverRank = null;
  game = null;
  U.sel.clear(); U.peek.clear(); U.reveal.clear(); U.mark.clear(); U.pulse.clear(); U.eye.clear();
  U.side = null; U.sheet = null; U.sideShown.clear(); U.mine = []; U.doneMsg = ''; U.zoom = null; U.note = ''; U.busy = ''; U.verb = ''; U.arrow = null;
  render();
}
function resume(data: Saved): void {
  sfx.tap();
  gameId++;
  U.sheet = null;
  game = data.game;
  U.log = data.log;
  U.peek = new Map(Array.isArray(data.peek) ? data.peek : []);
  settle();
}

/* ---------- what the player can do right now ---------- */
function controls(v: GameView): Controls {
  if (U.busy) return { prompt: U.busy, wait: true };
  if (v.phase !== 'peek' && v.phase !== 'turn') return { prompt: '' };
  const own = v.players[ME]?.village ?? [];
  if (U.peek.size) {
    const first = v.phase === 'peek' || (game?.turn.step === 'start' && v.current !== ME) || (U.peek.size === 2 && !game?.turn.source);
    return {
      prompt: first ? 'به خاطر بسپار' : 'فقط تو می‌بینی',
      buttons: [{ slot: 'done', icon: 'eye', label: 'دیدم', kind: 'ok', fn: () => { sfx.tap(); U.peek.clear(); save(); settle(); } }],
    };
  }
  if (v.phase === 'peek') {
    const left = 2 - U.sel.size;
    return {
      prompt: left === 2 ? 'دو کارت از دهکده‌ات ببین' : 'یک کارت دیگر انتخاب کن',
      can: (_id, o) => o === ME,
      tap: id => {
        if (U.sel.has(id)) { U.sel.delete(id); sfx.deselect(); } else if (U.sel.size < 2) { U.sel.add(id); sfx.select(); }
        if (U.sel.size === 2) {
          const [a, b] = [...U.sel] as [CardId, CardId];
          U.sel.clear();
          dispatch(ME, { type: 'peek', cards: [a, b] });
        }
        render();
      },
    };
  }
  if (v.current !== ME) return { prompt: 'نوبت ' + nameIn(v.current), wait: true };
  if (U.side) return sideControls(v);

  const free = (id: CardId) => v.amulet.on !== id;
  const toggle = (id: CardId) => {
    if (U.sel.has(id)) { U.sel.delete(id); sfx.deselect(); } else { U.sel.add(id); sfx.select(); }
    render();
  };
  const selected = () => own.filter(c => U.sel.has(c.id)).map(c => c.id);

  switch (v.step) {
    case 'start': {
      const canCall = own.length <= CALL_LIMIT && v.caller === null;
      return {
        prompt: v.caller !== null ? 'نوبت آخر: کارت بکش' : 'کارت بکش',
        sideTools: true,
        deck: v.deckCount ? () => act({ type: 'draw' }) : undefined,
        discard: v.discard.length && own.some(c => free(c.id)) ? () => act({ type: 'takeDiscard' }) : undefined,
        row: id => act({ type: 'takeRow', card: id }),
        buttons: canCall ? [{ slot: 'call', icon: 'call', label: 'سرشماری', off: v.sideUsed, fn: () => act({ type: 'call' }) }] : [],
      };
    }
    case 'decide': {
      const hand = v.hand;
      const focus = hand.find(c => c.id === U.focus) ?? (hand[0] as CardView);
      const n = U.sel.size;
      const fromPile = v.canReturn;
      const buttons: Btn[] = [];
      const burnable = !fromPile || game?.turn.source === 'row';
      const power = burnable && focus.rank !== null && hasDrawAbility(focus.rank);
      /* once village cards are picked, swap becomes the gold primary move */
      buttons.push({ slot: 'move', icon: 'swap', label: 'معاوضه', kind: n > 0 ? 'ok' : undefined, off: !n, fn: () => void quietly(exchange(focus.id, selected())) });
      /* while village cards are chosen the other moves rest instead of leaving, so no button slides under the finger */
      const off = n > 0;
      if (burnable) {
        if (power) buttons.push({ slot: 'ability', icon: 'ability', label: 'توانایی', off, fn: () => act({ type: 'burn', card: focus.id, useAbility: true }) });
        buttons.push({ slot: 'burn', icon: 'flame', label: power ? 'فقط سوزاندن' : 'سوزاندن', kind: 'burn', off, fn: () => act({ type: 'burn', card: focus.id, useAbility: false }) });
      }
      if (game?.turn.source === 'deck' && hand.length <= v.rascalExtra && v.deckCount) buttons.push({ slot: 'more', icon: 'more', label: 'کارت بیشتر', off, fn: () => act({ type: 'drawMore' }) });
      if (fromPile) buttons.push({ slot: 'back', icon: 'back', label: 'برگرداندن', off, fn: () => act({ type: 'returnCard' }) });
      const text = TEXT[focus.rank ?? -1] ?? '';
      let prompt: string;
      if (n > 1) prompt = setPrompt(n);
      else if (n === 1) prompt = 'معاوضه را بزن';
      else if (hand.length > 1) prompt = 'یکی را نگه دار';
      /* the card's own text comes first: the buttons below already say what can be done with it */
      else if (burnable) prompt = text || 'بسوزان یا معاوضه کن';
      /* a card from the burned pile is only swapped, so its ability is not offered */
      else prompt = 'با یک کارت دهکده‌ات معاوضه کن';
      return {
        prompt,
        sideTools: true,
        buttons,
        can: (id, o) => o === ME && free(id),
        tap: toggle,
        hand: id => {
          if (focus.id === id && focus.rank !== null) {
            sfx.tap();
            U.zoom = focus.rank;
          } else {
            sfx.select();
            U.focus = id;
          }
          render();
        },
      };
    }
    case 'placeSpot': return { prompt: 'کارت جدید کجا بنشیند؟', spot: i => act({ type: 'placeSpot', index: i }) };
    case 'placeEnd': {
      const end = (side: 'start' | 'end') => act({ type: 'placeEnd', side });
      if (game?.turn.placing?.unseen) {
        return { prompt: 'کارت جریمه: کدام سر دهکده؟', sideTools: true, end };
      }
      return {
        prompt: U.setMiss ? 'ست هم‌عدد نبود: کدام سر دهکده؟' : 'به کدام سر دهکده برود؟',
        sideTools: true,
        end,
      };
    }
    case 'witch': {
      const top = v.hand[0] as CardView;
      const n = U.sel.size;
      return {
        prompt: n > 1 ? setPrompt(n) : n === 1 ? 'معاوضه را بزن' : 'با کارت حریف یا خودت عوض کن',
        sideTools: true,
        can: (id, o) => (o === ME ? free(id) : v.witchTargets.includes(id)),
        tap: (id, o) => { if (o === ME) toggle(id); else act({ type: 'witchGive', target: id }); },
        buttons: [{ slot: 'move', icon: 'swap', label: 'معاوضه', kind: n > 0 ? 'ok' : undefined, off: !n, fn: () => void quietly(exchange(top.id, selected())) }],
      };
    }
    /* the empath, bodyguard and amulet work at any moment of the turn */
    case 'ability': return { ...abilityControls(v), sideTools: true };
    case 'confirm': default: {
      const buttons: Btn[] = [{ slot: 'done', icon: 'check', label: 'تمام', kind: 'ok', fn: () => { sfx.tap(); U.mine = []; act({ type: 'confirm' }); } }];
      if (v.canUndo) buttons.push({ slot: 'undo', icon: 'undo', label: 'پس گرفتن', fn: () => act({ type: 'undo' }) });
      /* the turn only waits here when something is still possible: name it */
      const own = v.players[ME]?.village ?? [];
      const still = [
        v.canUndo ? 'پس گرفتن' : '',
        v.empathLeft > 0 && own.some(c => !c.faceUp && v.amulet.on !== c.id) ? 'افسون‌گر' : '',
        own.some(c => c.faceUp && c.rank === RANK.bodyguard && v.amulet.on !== c.id) ? 'محافظ' : '',
        v.amulet.holder === ME && v.amulet.usable && !v.amulet.on ? 'طلسم' : '',
      ].filter(Boolean);
      return { prompt: still.length ? `${still.join('، ')} یا تمام؟` : 'نوبتت تمام شد؟', sideTools: true, buttons };
    }
  }
}
/* choosing several cards means a set, which costs a card (or penalty at 3+) when the numbers differ */
const setPrompt = (n: number) => (n >= 3 ? `ست ${fa(n)} کارتی: ناهم‌عدد باشد کارت جریمه می‌گیری!` : `ست ${fa(n)} کارتی: همه باید هم‌عدد باشند`);
function abilityControls(v: GameView): Controls {
  const r = v.pending as number;
  const back: Btn[] = [{ slot: 'skip', icon: 'skip', label: 'رد کردن', fn: () => { sfx.tap(); act({ type: 'skipAbility' }); } }];
  if (v.canUndo) back.push({ slot: 'undo', icon: 'undo', label: 'پس گرفتن', fn: () => act({ type: 'undo' }) });
  const allowed = (id: CardId) => v.candidates.includes(id);
  const one = (prompt: string): Controls => ({ prompt, can: allowed, tap: id => act({ type: 'target', cards: [id] }), buttons: back });
  switch (r) {
    case RANK.exposer: return one('یک کارت خودت را رو کن');
    case RANK.revealer: return one('یک کارت را رو کن');
    case RANK.apprenticeSeer: return one('یک کارت حریف را ببین');
    case RANK.seer: return one('یک کارت را ببین');
    case RANK.beholder: {
      const n = U.sel.size;
      return {
        prompt: n === 0 ? 'تا ۲ کارت خودت را ببین' : n === 1 ? 'یکی دیگر انتخاب کن یا دیدن را بزن' : 'دیدن را بزن',
        can: id => allowed(id) && (n < 2 || U.sel.has(id)),
        tap: id => { if (U.sel.has(id)) { U.sel.delete(id); sfx.deselect(); } else { U.sel.add(id); sfx.select(); } render(); },
        buttons: n ? [{ slot: 'eye', icon: 'eye', label: 'دیدن', kind: 'ok', fn: () => act({ type: 'target', cards: [...U.sel] }) }] : back,
      };
    }
    case RANK.master:
      return { prompt: 'یک کارت بردار', can: () => false, buttons: back };
    case RANK.robber: {
      if (!U.stolen) return { prompt: 'کارت حریف را انتخاب کن', can: allowed, tap: id => { sfx.select(); U.stolen = id; U.sel = new Set([id]); render(); }, buttons: back };
      const stolen = U.stolen;
      return {
        prompt: 'کارت خودت را بده',
        can: (id, o) => o === ME && v.amulet.on !== id,
        tap: id => act({ type: 'target', cards: [stolen, id] }),
        buttons: [{ slot: 'back', icon: 'goBack', label: 'برگشت', fn: () => { sfx.tap(); U.stolen = null; U.sel.clear(); render(); } }],
      };
    }
    default: return { prompt: '', buttons: back };
  }
}
function sideControls(v: GameView): Controls {
  const side = U.side as Side;
  const back = () => { sfx.tap(); U.side = null; render(); };
  const own = v.players[ME]?.village ?? [];
  const backBtn: Btn = { slot: 'back', icon: 'goBack', label: 'برگشت', fn: back };
  const keep = (cmd: Command) => {
    const sel = new Set(U.sel);
    const focus = U.focus;
    try {
      dispatch(ME, cmd);
      U.note = '';
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      sfx.error();
      showNote(e.message);
    }
    /* never leave a newly amuleted card stuck in the swap selection */
    if (game?.amulet.on) sel.delete(game.amulet.on);
    U.side = null;
    U.sel = sel;
    U.focus = focus;
    render();
  };
  if (side.kind === 'empath') {
    return { prompt: 'یک کارت خودت را ببین', can: (id, o) => o === ME && !own.find(c => c.id === id)?.faceUp && v.amulet.on !== id, tap: id => keep({ type: 'empathPeek', card: id }), buttons: [backBtn] };
  }
  if (side.kind === 'amulet') {
    const linked = (id: CardId) => own.some(c => c.guarding === id) || !!own.find(c => c.id === id)?.guarding;
    return { prompt: 'یک کارت را با طلسم قفل کن', can: (id, o) => o === ME && !linked(id), tap: id => keep({ type: 'placeAmulet', card: id }), buttons: [backBtn] };
  }
  const g = side.guard;
  const buttons: Btn[] = [backBtn];
  if (own.find(c => c.id === g)?.guarding) buttons.unshift({ slot: 'guard', icon: 'shield', label: 'برداشتن', kind: 'burn', fn: () => keep({ type: 'guard', guard: g, target: null }) });
  return {
    prompt: 'یک کارت را حفظ کن',
    can: (id, o) => {
      if (o !== ME || id === g || v.amulet.on === id) return false;
      if (own.find(c => c.id === id)?.guarding) return false;
      const other = own.find(c => c.guarding === id);
      return !other || other.id === g;
    },
    tap: id => keep({ type: 'guard', guard: g, target: id }),
    buttons,
  };
}

/* ---------- drawing ---------- */
const root = document.getElementById('root') as HTMLElement;
let reg: (() => void)[] = [];
const rb = (fn: () => void) => reg.push(fn) - 1;

/** ghost: a copy shown somewhere else (big in the middle), so it must not take part in the glide */
function cardEl(c: CardView, opts: { act?: number; go?: boolean; extra?: string; ghost?: boolean; where?: string } = {}): string {
  const rank = U.peek.get(c.id) ?? U.reveal.get(c.id) ?? c.rank;
  const visible = rank !== null;
  const cls = ['card', visible ? 'face' : 'back'];
  if (U.sel.has(c.id)) cls.push('sel');
  if (U.mark.has(c.id)) cls.push('marked');
  if (U.pulse.has(c.id)) cls.push('pulse');
  if (U.peek.has(c.id)) cls.push('peek');
  if (U.side?.kind === 'guard' && U.side.guard === c.id) cls.push('active-guard');
  if (opts.go) cls.push('go');
  if (opts.extra) cls.push(opts.extra);
  const aria = (opts.where ? opts.where + ': ' : '') + (visible ? `${nameOf(rank)}، عدد ${fa(rank)}` : 'کارت پشت‌ورو') + (U.sel.has(c.id) ? '، انتخاب‌شده' : '');
  const eye = U.eye.has(c.id) ? `<span class="eye">${ICON.eye}</span>` : '';
  const what = !opts.ghost && U.pulse.get(c.id);
  const tag = what ? `<span class="touched">${what}</span>` : '';
  const faceLayers = visible
    ? `<span class="fallback" aria-hidden="true"><b>${fa(rank)}</b><em>${nameOf(rank)}</em></span><span class="art" style="background-image:url(art/c${rank}.jpg)" aria-hidden="true"></span><span class="pip">${fa(rank)}</span><span class="nm">${nameOf(rank)}</span>`
    : '';
  const inner = faceLayers + eye + tag;
  /* a face-up card with nothing to do opens big, so its picture and text can be read */
  let action = ` data-act="${opts.act}"`;
  if (opts.act === undefined) {
    if (visible) { action = ` data-zoom="${rank}"`; cls.push('idle'); } else action = ' disabled';
  }
  const id = opts.ghost ? '' : ` data-cid="${c.id}" data-face="${visible ? 1 : 0}"`;
  const rankAttr = visible ? ` data-rank="${rank}"` : '';
  return `<button type="button" class="${cls.join(' ')}"${id}${rankAttr}${action} aria-label="${aria}">${inner}</button>`;
}
function villageEl(v: GameView, owner: number, m: Controls): { html: string; count: number } {
  const row = v.players[owner]?.village ?? [];
  const items: string[] = [];
  const gap = (fn: () => void) => `<div class="slot"><button type="button" class="gap" data-act="${rb(fn)}">اینجا</button></div>`;
  const small = owner !== ME;
  row.forEach((c, i) => {
    if (owner === ME && m.spot && v.spots.includes(i)) {
      const spot = m.spot;
      items.push(gap(() => spot(i)));
      return;
    }
    if (c.guarding) return;
    const able = !!m.can?.(c.id, owner);
    const tap = m.tap;
    const where = `${owner === ME ? 'دهکده‌ی تو' : `دهکده‌ی ${nameIn(owner)}`}، کارت ${fa(i + 1)}`;
    let html = cardEl(c, { act: able && tap ? rb(() => tap(c.id, owner)) : undefined, extra: small ? 'mini-card' : '', where });
    if (v.amulet.on === c.id) html += `<span class="seal">${AMULET}</span>`;
    const g = row.find(x => x.guarding === c.id);
    let gAble = false;
    if (g) {
      gAble = !!m.can?.(g.id, owner);
      html += `<span class="guard">${cardEl(g, { act: gAble && tap ? rb(() => tap(g.id, owner)) : undefined, extra: 'mini-card', where: where + '، محافظ' })}</span>`;
    }
    const dim = !!m.can && !able && !gAble && !(U.side?.kind === 'guard' && (c.id === U.side.guard || g?.id === U.side.guard));
    items.push(`<div class="slot${dim ? ' dim' : ''}">${html}</div>`);
  });
  if (owner === ME && m.end) {
    const end = m.end;
    items.unshift(gap(() => end('start')));
    items.push(gap(() => end('end')));
  }
  return { html: items.join(''), count: items.length };
}
const columns = (count: number) => Math.max(5, count);
/* the amulet waiting to be used carries its name, and a tap says what it does */
const amuletToken = (v: GameView, i: number) => {
  if (v.amulet.holder !== i || !v.amulet.usable || v.amulet.on) return '';
  const say = i === ME ? 'طلسم مال توست: روی یک کارتت بگذار تا تا آخر دور قفل شود.' : `${nameIn(i)} طلسم دارد و می‌تواند یک کارتش را قفل کند.`;
  return `<button type="button" class="amulet-token" aria-label="طلسم" data-act="${rb(() => { sfx.tap(); showNote(say); render(); })}">${AMULET}<small>طلسم</small></button>`;
};
const round = (icon: string) => `<span class="ring">${icon}</span>`;

function toolsEl(v: GameView, m: Controls): string {
  const by = new Map<Slot, Btn>();
  (m.buttons ?? []).forEach(b => by.set(b.slot, b));
  /* the side tools work at any moment of the turn and stay apart, at the far end */
  if (m.sideTools) {
    const own = v.players[ME]?.village ?? [];
    if (!by.has('empath') && v.empathLeft > 0 && own.some(c => !c.faceUp && v.amulet.on !== c.id)) by.set('empath', { slot: 'empath', icon: 'eye', label: `افسون‌گر ${fa(v.empathLeft)}`, fn: () => { sfx.tap(); U.side = { kind: 'empath' }; render(); } });
    const guards = own.filter(c => c.faceUp && c.rank === RANK.bodyguard && v.amulet.on !== c.id);
    /* with several bodyguards, each tap moves on to the next one */
    if (!by.has('guard') && guards.length) by.set('guard', { slot: 'guard', icon: 'shield', label: 'محافظ', fn: () => { sfx.tap(); const g = guards[U.guardNext++ % guards.length] as CardView; U.side = { kind: 'guard', guard: g.id }; render(); } });
    if (!by.has('amulet') && v.amulet.holder === ME && v.amulet.usable && !v.amulet.on) by.set('amulet', { slot: 'amulet', label: 'طلسم', fn: () => { sfx.tap(); U.side = { kind: 'amulet' }; render(); } });
  }
  const one = (b: Btn) => {
    const art = b.slot === 'amulet' ? AMULET : ICON[b.icon ?? 'check'];
    const cls = `tool ${b.kind ?? ''}${b.slot === 'amulet' ? ' art' : ''}${b.off ? ' off' : ''}`;
    const key = SHORTCUT[b.slot];
    const hint = key && !b.off ? `<kbd class="kbd-hint" aria-hidden="true">${key}</kbd>` : '';
    return `<button type="button" class="${cls}" data-slot="${b.slot}"${b.off ? ' disabled' : ` data-act="${rb(b.fn)}"`}>${round(art)}<small>${b.label}</small>${hint}</button>`;
  };
  if (m.sideTools) {
    SIDE_ORDER.forEach(k => {
      const b = by.get(k);
      if (b) U.sideShown.set(k, b);
      else if (U.sideShown.has(k)) by.set(k, { ...(U.sideShown.get(k) as Btn), off: true });
    });
  }
  const main = MAIN_ORDER.flatMap(k => (by.has(k) ? [one(by.get(k) as Btn)] : []));
  const side = SIDE_ORDER.flatMap(k => (by.has(k) ? [one(by.get(k) as Btn)] : []));
  return main.join('') + (main.length && side.length ? '<span class="tools-sep" aria-hidden="true"></span>' : '') + side.join('');
}
/* one short line: players do not stop to read explanations */
function messageEl(v: GameView, m: Controls): string {
  let main = m.prompt;
  if (U.doneMsg) main = 'نوبتت تمام شد';
  else if (v.phase === 'turn' && v.current !== ME && U.verb) main = `${nameIn(v.current)} ${U.verb}`;
  return `<div class="message"><b>${main}</b></div>`;
}
/* desktop seating around the table: clockwise from the player at the bottom */
function seatOf(idx: number, rivalCount: number): string {
  if (rivalCount === 1) return 'seat-top';
  if (rivalCount === 2) return idx === 1 ? 'seat-left' : 'seat-right';
  return idx === 1 ? 'seat-left' : idx === 2 ? 'seat-top' : 'seat-right';
}
let hoverRank: number | null = null;
function defaultInspectRank(v: GameView): number | null {
  if (U.peek.size) {
    const first = U.peek.values().next();
    return first.done ? null : first.value;
  }
  if (v.current === ME && v.hand.length) {
    const focus = v.hand.find(c => c.id === U.focus) ?? v.hand[0];
    return focus?.rank ?? null;
  }
  return null;
}
function inspectorHtml(rank: number | null): string {
  if (rank !== null) {
    return `<div class="insp-card">
      <button type="button" class="insp-art" data-zoom="${rank}" aria-label="${nameOf(rank)} بزرگ" style="background-image:url(art/c${rank}.jpg)"></button>
      <div class="insp-body">
        <div class="insp-head"><strong>${label(rank)}</strong><span class="tag-meta">${TRIGGER[rank] ?? ''}</span></div>
        <p>${TEXT[rank] ?? ''}</p>
        <small>${fa(countOf(rank))} کارت در دسته • کلیک برای بزرگ‌نمایی</small>
      </div>
    </div>`;
  }
  return `<div class="insp-empty"><span aria-hidden="true">${ICON.cards}</span><div><b>جزئیات کارت</b><p>نشانگر را روی هر کارتِ رو ببر تا توضیح و قدرتش را ببینی.</p><small>کلیک راست روی هر کارتِ رو آن را بزرگ می‌کند.</small></div></div>`;
}
function updateInspector(): void {
  const box = root.querySelector<HTMLElement>('#card-inspector');
  if (!box || !game) return;
  const rank = hoverRank ?? defaultInspectRank(view());
  const key = String(rank);
  if (box.dataset.shown === key) return;
  box.dataset.shown = key;
  box.innerHTML = inspectorHtml(rank);
}
function togglePanel(): void {
  prefs.panel = !prefs.panel;
  savePrefs();
  sfx.tap();
  render();
}
function drawerScoreEl(v: GameView): string {
  const hasRounds = v.players.some(p => p.scores.length > 0);
  const low = hasRounds ? Math.min(...v.players.map(p => p.total)) : -1;
  const rows = v.players.map((p, i) => {
    const on = v.phase === 'turn' && v.current === i;
    const best = hasRounds && p.total === low;
    const amulet = v.amulet.holder === i && v.amulet.usable ? `<span class="mini-amulet" title="دارنده‌ی طلسم">${AMULET}</span>` : '';
    const caller = v.caller === i ? '<span class="mini-call">سرشماری</span>' : '';
    const count = `${fa(p.village.length)} کارت`;
    const total = hasRounds ? `<b class="d-score">${fa(p.total)}</b>` : '<b class="d-score muted">—</b>';
    return `<li class="d-player${on ? ' on' : ''}${best ? ' best' : ''}">
      <span class="d-name"><i style="--c:${SEAT[i]}"></i><span>${p.name}</span>${amulet}${caller}</span>
      <span class="d-meta"><small>${count}</small>${total}</span>
    </li>`;
  }).join('');
  const roundsTable = hasRounds ? `<div class="drawer-rounds">${scoreTable(v)}</div>` : '';
  return `<ul class="d-players">${rows}</ul>${roundsTable}`;
}
function sideDrawerEl(v: GameView): string {
  const inspRank = hoverRank ?? defaultInspectRank(v);
  const history = U.log.length ? historyEl(v) : '<p class="drawer-empty">بازی شروع شد؛ حرکت‌ها اینجا ثبت می‌شوند.</p>';
  return `<aside class="side-drawer${prefs.panel ? ' open' : ''}" aria-label="پنل امتیاز و تاریخچه"${prefs.panel ? '' : ' aria-hidden="true" inert'}>
    <div class="drawer-head">
      <h2>میز و تاریخچه</h2>
      <button type="button" class="drawer-close" aria-label="بستن پنل" title="بستن پنل (P)" data-act="${rb(togglePanel)}">${ICON.panelClose}</button>
    </div>
    <div class="drawer-section inspector-box">
      <div id="card-inspector" class="inspector" data-shown="${String(inspRank)}">${inspectorHtml(inspRank)}</div>
    </div>
    <div class="drawer-section score-box">
      <div class="drawer-subhead"><h3>بازیکنان و امتیاز</h3><small>کمتر بهتر است</small></div>
      ${drawerScoreEl(v)}
    </div>
    <div class="drawer-section history-box">
      <div class="drawer-subhead"><h3>تاریخچه</h3><small>تازه‌ترین بالا</small></div>
      <div class="drawer-logs">${history}</div>
    </div>
  </aside>`;
}
function gameEl(): string {
  const v = view();
  const m = controls(v);
  const rivalCount = v.players.length - 1;
  const rivals = v.players.map((p, i) => {
    if (i === ME) return '';
    const on = v.phase === 'turn' && v.current === i;
    const row = villageEl(v, i, m);
    const called = v.caller === i ? '<span class="called">سرشماری کرد</span>' : '';
    const score = p.scores.length ? `<b><span class="sr-only">امتیاز </span>${fa(p.total)}</b>` : '';
    const seat = seatOf(i, rivalCount);
    return `<section class="rival-panel ${seat}${on ? ' on' : ''}" aria-label="${p.name}"><span class="rival-tag" aria-hidden="true"><i class="seat-dot" style="--c:${SEAT[i]}"></i>${p.name}${score}</span><div class="cards-row-rival${m.can ? ' pick' : ''}" style="--n:${columns(row.count)}">${row.html}</div>${amuletToken(v, i)}${called}</section>`;
  }).join('');
  const pile = v.discard.slice(-2);
  const deckBtn = v.deckCount
    ? `${v.deckCount > 2 ? '<div class="deck-stack-card deck-under-2"></div>' : ''}${v.deckCount > 1 ? '<div class="deck-stack-card deck-under-1"></div>' : ''}<button type="button" class="card back deck-top${m.deck ? ' go' : ''}" data-deck="1"${m.deck ? ` data-act="${rb(m.deck)}"` : ' disabled'} aria-label="دسته، ${fa(v.deckCount)} کارت"></button><span class="deck-count" aria-hidden="true">${fa(v.deckCount)}</span>`
    : '<span class="emptypile"></span>';
  const discBtn = pile.length
    ? pile.map((c, i) => {
      const isTop = i === pile.length - 1;
      return cardEl(c, { act: isTop && m.discard ? rb(m.discard) : undefined, go: isTop && !!m.discard, extra: isTop ? 'discard-card' : 'discard-under', where: 'ستون سوخته' });
    }).join('')
    : '<span class="emptypile"></span>';
  const rowFn = m.row;
  const row = v.row.length ? `<div class="squires">${v.row.map(c => `<div class="sq">${cardEl(c, { act: rowFn ? rb(() => rowFn(c.id)) : undefined, go: !!rowFn, where: 'کنار دسته' })}</div>`).join('')}</div>` : '';
  const piles = `<div class="piles${v.row.length ? ' has-squires' : ''}">${row}<div class="pile">${deckBtn}</div><div class="pile">${discBtn}</div></div>`;
  let stage = '';
  let stageKey = '';
  if (v.hand.length) {
    stageKey = 'hand:' + v.hand.map(c => c.id).join(',');
    if (v.current !== ME) {
      stage = `<div class="stage watch" data-stage="${stageKey}"><div class="hand">${v.hand.map(c => cardEl(c)).join('')}</div></div>`;
    } else {
      const focus = v.hand.find(c => c.id === U.focus) ?? (v.hand[0] as CardView);
      const handFn = m.hand;
      const cards = v.hand.map(c => cardEl(c, { act: handFn && v.hand.length > 1 ? rb(() => handFn(c.id)) : undefined, go: v.hand.length > 1 && c === focus })).join('');
      stage = `<div class="stage" data-stage="${stageKey}"><div class="hand${v.hand.length > 1 ? ' many' : ''}">${cards}</div></div>`;
    }
  }
  /* the card waiting for a place stays in sight, so it is clear what goes where */
  const placing = v.current === ME && (v.step === 'placeEnd' || v.step === 'placeSpot') ? game?.turn.placing : null;
  if (placing) {
    stageKey = 'place:' + placing.card;
    const pc: CardView = { id: placing.card, rank: placing.unseen ? null : (game as GameState).cards[placing.card]?.rank ?? null, faceUp: false, guarding: null };
    stage = `<div class="stage" data-stage="${stageKey}"><div class="hand">${cardEl(pc)}</div></div>`;
  }
  /* a card just looked at is also shown big in the middle, where it can be read */
  if (U.peek.size) {
    const at = new Map<CardId, number>();
    v.players.forEach(p => p.village.forEach((c, i) => at.set(c.id, i)));
    const ordered = [...U.peek].sort(([a], [b]) => (at.get(a) ?? 0) - (at.get(b) ?? 0));
    stageKey = 'peek:' + ordered.map(([id]) => id).join(',');
    const seen = ordered.map(([id, rank]) => cardEl({ id, rank, faceUp: false, guarding: null }, { ghost: true })).join('');
    stage = `<div class="stage" data-stage="${stageKey}"><div class="hand${U.peek.size > 1 ? ' many' : ''}">${seen}</div></div>`;
  }
  const mine = villageEl(v, ME, m);
  const myPlayer = v.players[ME];
  const myScore = myPlayer && myPlayer.scores.length ? `<span class="my-score" aria-label="امتیاز تو ${fa(myPlayer.total)}">امتیاز تو<b>${fa(myPlayer.total)}</b></span>` : '';
  const myDeskTag = `<span class="my-tag desk-only" aria-hidden="true"><i class="seat-dot" style="--c:${SEAT[ME]}"></i>دهکده‌ی تو${myPlayer && myPlayer.scores.length ? `<b>${fa(myPlayer.total)}</b>` : ''}</span>`;
  const note = U.note ? `<button type="button" class="note" data-act="${rb(() => { sfx.tap(); U.note = ''; render(); })}">${U.note}</button>` : '';
  const skip = v.current !== ME && v.phase === 'turn' ? ` data-act="${rb(() => skipNow?.())}"` : '';
  const topBtn = (icon: string, labelText: string, shortText: string, fn: () => void, extra = '') =>
    `<button type="button" class="round-btn${extra ? ' ' + extra : ''}" aria-label="${labelText}" data-act="${rb(() => { sfx.tap(); fn(); })}">${round(icon)}<small class="desk-label">${shortText}</small></button>`;
  const panelBtn = `<button type="button" class="round-btn desk-only panel-toggle${prefs.panel ? ' active' : ''}" aria-label="پنل امتیاز و تاریخچه" aria-pressed="${prefs.panel}" title="پنل بازی (P)" data-act="${rb(togglePanel)}">${round(ICON.sidebar)}<small class="desk-label">پنل</small></button>`;
  return `<div class="game${amuletToken(v, ME) ? ' has-amulet' : ''}${prefs.panel ? ' panel-open' : ''}">
    <div class="play-area">
      <header class="top-bar">
        ${topBtn(ICON.home, 'خانه', 'خانه', leave)}
        ${topBtn(ICON.sheet, 'امتیاز و تاریخچه', 'امتیاز', () => { U.sheet = 'score'; render(); }, 'mobile-only-btn')}
        <div class="round-title"><h1>دور ${fa(v.round)}<span class="sr-only"> از ${fa(ROUNDS)}</span></h1><span class="round-pips" aria-hidden="true">${Array.from({ length: ROUNDS }, (_, i) => `<i class="${i < v.round - 1 ? 'done' : i === v.round - 1 ? 'now' : ''}"></i>`).join('')}</span></div>
        ${topBtn(ICON.help, 'راهنمای کارت‌ها و قوانین', 'راهنما', () => { U.sheet = 'help'; render(); })}
        ${topBtn(ICON.gear, 'تنظیمات', 'تنظیمات', () => { U.sheet = 'settings'; render(); })}
        ${panelBtn}
      </header>
      <div class="table-stage rivals-${rivalCount}">
        <div class="rivals${rivalCount > 1 ? ' many' : ''}">${rivals}</div>
        <main class="center-table"${skip}>${piles}${stage}${note}</main>
      </div>
      ${messageEl(v, m)}
      <section class="village-section${v.phase === 'turn' && v.current === ME ? ' on' : ''}" aria-label="دهکده‌ی تو">${myScore}${myDeskTag}${amuletToken(v, ME)}${v.caller === ME ? '<span class="called">سرشماری کردی</span>' : ''}
        <div class="cards-row-player${m.can ? ' pick' : ''}" style="--n:${columns(mine.count)}">${mine.html}</div></section>
      <nav class="tools" aria-label="کارها">${toolsEl(v, m)}</nav>
    </div>
    ${sideDrawerEl(v)}
    ${sheetEl(v)}
    ${zoomEl()}
  </div>`;
}
function zoomEl(): string {
  if (U.zoom === null) return '';
  const r = U.zoom;
  return `<div class="zoom" role="dialog" aria-modal="true" aria-label="${nameOf(r)}" tabindex="-1" data-act="${rb(() => { sfx.tap(); U.zoom = null; render(); })}"><span class="zoom-card" style="background-image:url(art/c${r}.jpg)"></span><div class="zoom-info"><p><strong>${label(r)}</strong><span class="zoom-meta"><span class="tag-meta">${TRIGGER[r] ?? ''}</span><span class="zoom-cnt">${fa(countOf(r))} کارت در دسته</span></span>${TEXT[r] ?? ''}</p><small>برای بستن بزن یا Esc را فشار بده</small></div></div>`;
}
/** A dialog. A closable one also closes with Escape or a tap outside it. */
function panel(title: string, body: string, closable = true, extra = ''): string {
  const close = closable ? `<button type="button" class="panel-close" aria-label="بستن" data-act="${rb(closeSheet)}">${ICON.close}</button>` : '';
  return `<div class="sheet${extra ? ' ' + extra : ''}"${closable ? ' data-close="1"' : ''}><div class="panel" role="dialog" aria-modal="true" aria-labelledby="panel-title" tabindex="-1">${close}<h2 id="panel-title">${title}</h2>${body}</div></div>`;
}
function closeSheet(): void {
  sfx.tap();
  U.sheet = null;
  render();
}
function seg<T>(items: [T, string][], now: T, set: (x: T) => void): string {
  return `<div class="seg">${items.map(([x, t]) => `<button type="button" class="${now === x ? 'on' : ''}" aria-pressed="${now === x}" data-act="${rb(() => { sfx.tap(); set(x); render(); })}">${t}</button>`).join('')}</div>`;
}
function settingsPanel(): string {
  const setPref = <K extends keyof typeof prefs>(k: K) => (val: typeof prefs[K]) => { prefs[k] = val; savePrefs(); };
  return panel('تنظیمات', `<div class="lab">صدا</div>${seg([[true, 'روشن'], [false, 'خاموش']], prefs.sound, setPref('sound'))}
    <div class="lab">سرعت حرکت رقیب‌ها</div>${seg<Speed>([['slow', 'آرام'], ['normal', 'معمولی'], ['fast', 'سریع']], prefs.speed, setPref('speed'))}
    <div class="mobile-only-pref"><div class="lab">لرزش گوشی وقتی نوبت تو می‌شود</div>${seg([[true, 'روشن'], [false, 'خاموش']], prefs.buzz, setPref('buzz'))}</div>
    <div class="lab">تعداد رقیب در بازی جدید</div>${seg([[1, '۱ رقیب'], [2, '۲ رقیب'], [3, '۳ رقیب']], prefs.rivals, setPref('rivals'))}
    <p class="mobile-only-pref">وسط نوبت رقیب‌ها هم می‌توانی روی میز بزنی تا سریع‌تر جلو بروند.</p>
    <p class="desk-only">وسط نوبت رقیب‌ها روی میز کلیک کن یا <b>Space</b> بزن تا سریع‌تر جلو بروند. با کلید <b>P</b> پنل کناری باز و بسته می‌شود.</p>`);
}
function helpPanel(): string {
  const tabs = seg<'cards' | 'rules'>([['cards', 'کارت‌ها'], ['rules', 'قوانین بازی']], U.helpTab, x => {
    U.helpTab = x;
    const p = root.querySelector('.panel');
    if (p) p.scrollTop = 0;
  });
  if (U.helpTab === 'rules') {
    const body = `${tabs}<div class="rules-list">
      <div class="rule-card"><h3>هدف بازی</h3><p>بازی ۴ دور دارد و هر کارت به اندازه‌ی عددش امتیاز منفی دارد. در پایان دور چهارم، کسی که <b>کمترین جمع امتیاز</b> را داشته باشد برنده است.</p></div>
      <div class="rule-card"><h3>شروع هر دور</h3><p>هر بازیکن ۵ کارت پشت‌ورو می‌گیرد و مخفیانه ۲ کارت خودش را می‌بیند و به خاطر می‌سپارد.</p></div>
      <div class="rule-card"><h3>در نوبت خودت یکی از این سه کار را بکن</h3><ul><li><b>کشیدن از دسته:</b> کارت را ببین؛ یا بسوزان (و اگر ۵ تا ۱۲ است از توانایی‌اش استفاده کن)، یا با یک یا چند کارت دهکده‌ات پشت‌ورو معاوضه کن.</li><li><b>برداشتن از ستون سوخته:</b> فقط کارت رویی. حتماً باید معاوضه شود و <b>رو</b> در دهکده می‌ماند (توانایی سوزاندن ندارد).</li><li><b>سرشماری:</b> فقط با ۴ کارت یا کمتر. همه یک نوبت آخر دارند و بعد دور تمام می‌شود.</li></ul></div>
      <div class="rule-card"><h3>معاوضه‌ی چند کارت (ست هم‌عدد)</h3><p>می‌توانی چند کارت هم‌عدد را با هم با یک کارت جدید عوض کنی تا دهکده‌ات کوچک‌تر شود. اگر هم‌عدد نباشند، همه پشت‌ورو سر جایشان برمی‌گردند و کارت جدید به سرِ دهکده اضافه می‌شود؛ اگر ۳ کارت یا بیشتر بودند، <b>یک کارت جریمه</b> هم از دسته اضافه می‌شود.</p></div>
      <div class="rule-card"><h3>امتیاز سرشماری و طلسم</h3><p>اگر سرشماری کنی و کمترین مجموع (یا مساوی با کمترین) باشی، امتیاز این دورت <b>۰</b> می‌شود و برای دور بعد <b>طلسم نقره‌ای</b> می‌گیری (یک کارتت را تا آخر دور قفل می‌کند). اگر کسی کمتر از تو باشد، <b>۱۰ امتیاز جریمه</b> می‌گیری.</p></div>
      <div class="rule-card"><h3>پایان ناگهانی دور</h3><p>اگر هر دو <b>دهاتی (۰)</b> در دهکده‌ها رو باشند، یا کارت‌های دسته و کنار آن تمام شوند، دور فوراً تمام می‌شود.</p></div>
      <div class="rule-card desk-only span-all"><h3>کلیدهای میانبر (لپ‌تاپ)</h3><ul class="shortcuts-list"><li><b>D / Space</b> کشیدن از دسته یا رد کردن انیمیشن رقیب</li><li><b>F</b> برداشتن از ستون سوخته</li><li><b>۱ تا ۸</b> انتخاب کارت‌های دهکده‌ی خودت</li><li><b>Enter</b> تأیید کار اصلی (معاوضه، تمام، دیدم)</li><li><b>A</b> استفاده از توانایی کارت</li><li><b>B</b> سوزاندن کارت</li><li><b>C</b> سرشماری</li><li><b>Z</b> پس گرفتن یا برگرداندن</li><li><b>E / G / T</b> افسون‌گر / محافظ / طلسم</li><li><b>P</b> باز و بسته کردن پنل کناری</li><li><b>کلیک راست</b> بزرگ‌نمایی هر کارتِ رو</li><li><b>Esc</b> لغو انتخاب یا بستن پنجره</li></ul></div>
    </div>`;
    return panel('راهنما', body, true, 'wide-sheet');
  }
  const cards = AMULET_SET.map(d => `<div class="row-help"><button type="button" class="thumb" data-zoom="${d.rank}" aria-label="${d.name} بزرگ" style="background-image:url(art/c${d.rank}.jpg)"></button><p><strong>${label(d.rank)}</strong><span class="tag-meta">${TRIGGER[d.rank] ?? ''}</span><small>${fa(d.count)} کارت</small>${TEXT[d.rank]}</p></div>`).join('');
  return panel('راهنما', `${tabs}<div class="cards-help-grid">${cards}</div>`, true, 'wide-sheet');
}
function scoreTable(v: GameView): string {
  const rounds = Math.max(...v.players.map(p => p.scores.length));
  const low = Math.min(...v.players.map(p => p.total));
  const head = `<tr><th>بازیکن</th>${Array.from({ length: rounds }, (_, i) => `<th>دور ${fa(i + 1)}</th>`).join('')}<th>جمع کل</th></tr>`;
  const rows = v.players.map((p, i) => `<tr${p.total === low ? ' class="best"' : ''}><td><i style="--c:${SEAT[i]}"></i>${p.name}</td>${p.scores.map(s => `<td>${fa(s)}</td>`).join('')}<td><b>${fa(p.total)}</b></td></tr>`).join('');
  return `<table class="score">${head}${rows}</table>`;
}
/** Why the round ended, what the call did and who starts next, in plain natural Persian. */
function resultText(v: GameView): string {
  const r = v.result;
  if (!r) return '';
  const name = (i: number) => v.players[i]?.name ?? '';
  const lines = [{ vote: 'دور با سرشماری تمام شد.', villager: 'دور تمام شد، چون هر دو دهاتی رو شدند.', deck: 'دور تمام شد، چون کارت‌های دسته تمام شد.' }[r.reason]];
  if (r.caller !== null) {
    if (r.caller === ME) {
      lines.push(r.callerWon
        ? 'تو سرشماری کردی و کمترین مجموع را داشتی، پس امتیاز این دورت ۰ شد.'
        : 'تو سرشماری کردی ولی کمترین مجموع را نداشتی، پس ۱۰ امتیاز جریمه اضافه شد.');
    } else {
      lines.push(r.callerWon
        ? `${name(r.caller)} سرشماری کرد و کمترین مجموع را داشت، پس امتیازش ۰ شد.`
        : `${name(r.caller)} سرشماری کرد ولی کمترین مجموع را نداشت، پس ۱۰ امتیاز جریمه اضافه شد.`);
    }
  }
  if (v.round < ROUNDS) {
    const holder = v.amulet.holder ?? 0;
    if (holder === ME) {
      lines.push(`تو دور بعد را شروع می‌کنی${v.amulet.usable ? ' و طلسم فعال داری' : ''}.`);
    } else {
      lines.push(`${name(holder)} دور بعد را شروع می‌کند${v.amulet.usable ? ' و طلسم فعال دارد' : ''}.`);
    }
  }
  return lines.map(l => `<p>${l}</p>`).join('');
}
/** The log, newest first: one block per turn, one move per line, card numbers as small badges. */
function historyEl(v: GameView): string {
  const groups: { who: number; texts: string[] }[] = [];
  for (const line of U.log) {
    const who = v.players.findIndex(p => line.startsWith(p.name + ': '));
    const text = who < 0 ? line : line.slice((v.players[who]?.name.length ?? 0) + 2);
    const last = groups[groups.length - 1];
    if (last && last.who === who && who >= 0) last.texts.push(text);
    else groups.push({ who, texts: [text] });
  }
  const moves = (texts: string[]) => texts.flatMap(t => t.split('، ')).map(t => `<li>${t.replace(/ \(([۰-۹]+)\)/g, ' <span class="num">$1</span>')}</li>`).join('');
  return `<ul class="logs">${groups.reverse().map(g => (g.who < 0
    ? `<li class="sep">${g.texts.join('، ')}</li>`
    : `<li class="turn${g.who === ME ? ' me' : ''}" style="--c:${SEAT[g.who]}"><b>${nameIn(g.who)}</b><ul>${moves(g.texts)}</ul></li>`)).join('')}</ul>`;
}
function sheetEl(v: GameView): string {
  if (v.phase === 'gameEnd') {
    const won = v.winner === ME;
    const title = won ? 'تو بردی!' : `${v.players[v.winner ?? 0]?.name} برد`;
    const again = () => { prefs.rivals = v.players.length - 1; startGame(prefs.rivals); };
    const badge = won ? `<div class="win-badge" aria-hidden="true">${ICON.crown}</div>` : '';
    const sparkles = won ? `<div class="sparkles" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>` : '';
    return panel(title, `${sparkles}${badge}<p>برنده کسی است که در پایان ${fa(ROUNDS)} دور کمترین جمع امتیاز را دارد.</p>${scoreTable(v)}
      <button type="button" class="game-btn primary" data-act="${rb(again)}">یک بازی دیگر</button>
      <button type="button" class="game-btn" data-act="${rb(leave)}">صفحه‌ی اول</button>`, false, won ? 'won' : '');
  }
  if (v.phase === 'roundEnd') {
    const r = v.result;
    const best = Math.min(...(r?.scores ?? [0]));
    const rows = v.players.map((p, i) => {
      const score = r?.scores[i] ?? 0;
      const sum = r?.sums[i] ?? 0;
      const note = sum !== score ? `<small>مجموع کارت‌ها ${fa(sum)}</small>` : '';
      const callTag = r?.caller === i ? (r.callerWon ? ' <em>سرشماری موفق</em>' : ' <em class="pen">جریمه ۱۰+</em>') : (score === best ? ' <em>کمترین</em>' : '');
      const cards = p.village.map(c => `<div class="slot">${cardEl(c, { extra: 'mini-card' })}</div>`).join('');
      return `<div class="res${score === best ? ' best' : ''}"><header><span><i style="--c:${SEAT[i]}"></i>${p.name}${callTag}</span><span><b>${fa(score)}</b> امتیاز ${note}</span></header><div class="res-cards">${cards}</div></div>`;
    }).join('');
    const next = () => {
      U.guardNext = 0;
      U.setMiss = 0;
      dispatch(ME, { type: 'nextRound' });
      if (game?.phase === 'peek') {
        rivalsPeek();
        sfx.deal();
      }
      settle();
    };
    return panel(`پایان دور ${fa(v.round)} از ${fa(ROUNDS)}`, `${resultText(v)}<div class="res-grid">${rows}</div><h3>جدول امتیاز <small>(کمتر بهتر است)</small></h3>${scoreTable(v)}<button type="button" class="game-btn primary" data-act="${rb(next)}">${v.round >= ROUNDS ? 'دیدن برنده' : 'دور بعد'}</button>`, false, 'wide-sheet');
  }
  if (v.step === 'ability' && v.pending === RANK.master && v.current === ME && !U.side) {
    /* sort lowest rank first so the best picks stand out immediately */
    const pile = v.discard
      .filter(c => v.candidates.includes(c.id))
      .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
    const back = `<div class="dialog-actions"><button type="button" class="game-btn" data-act="${rb(() => { sfx.tap(); act({ type: 'skipAbility' }); })}">هیچ کارتی برنمی‌دارم</button>${v.canUndo ? `<button type="button" class="game-btn" data-act="${rb(() => act({ type: 'undo' }))}">پس گرفتن حرکت</button>` : ''}</div>`;
    return panel(`ستون سوخته (${fa(pile.length)})`, `<p>یک کارت بردار تا رو در دهکده‌ات معاوضه شود (از کمترین عدد مرتب شده).</p><div class="grid pick">${pile.map(c => cardEl(c, { act: rb(() => act({ type: 'target', cards: [c.id] })) })).join('')}</div>${back}`, false, 'wide-sheet');
  }
  if (U.sheet === 'score') {
    const scores = v.players.some(p => p.scores.length) ? scoreTable(v) : '<p>هنوز هیچ دوری تمام نشده است. امتیاز کمتر بهتر است.</p>';
    const history = U.log.length ? `<h3>تاریخچه <small>(تازه‌ترین بالا)</small></h3>${historyEl(v)}` : '';
    return panel('امتیازها', scores + history);
  }
  if (U.sheet === 'help') return helpPanel();
  if (U.sheet === 'settings') return settingsPanel();
  return '';
}
function startEl(): string {
  const fan = [13, 10, 0, 12, 9].map(r => `<span style="background-image:url(art/c${r}.jpg)"></span>`).join('');
  const data = saved();
  const big = (icon: string, text: string, fn: () => void, note: string, gold: boolean) => `<button type="button" class="round-btn big${gold ? ' gold' : ''}" data-act="${rb(fn)}">${round(icon)}<small>${text}</small>${note ? `<span class="note-under">${note}</span>` : ''}</button>`;
  /* a half-played game is never thrown away without asking */
  const fresh = () => { if (data) { sfx.tap(); U.sheet = 'newGame'; render(); } else startGame(prefs.rivals); };
  const small = (icon: string, text: string, fn: () => void) => `<button type="button" class="round-btn" data-act="${rb(() => { sfx.tap(); fn(); })}">${round(icon)}<small>${text}</small></button>`;
  const open = (name: 'settings' | 'help') => () => { U.sheet = name; render(); };
  const install = installEvent ? small(ICON.install, 'نصب', () => { installEvent?.prompt(); installEvent = null; render(); }) : '';
  const where = (g: GameState) => (g.phase === 'roundEnd' ? `پایان دور ${fa(g.round)}` : `دور ${fa(g.round)} از ${fa(ROUNDS)}`);
  let sheet = '';
  if (U.sheet === 'help') sheet = helpPanel();
  if (U.sheet === 'settings') sheet = settingsPanel();
  if (U.sheet === 'newGame' && data) {
    const g = data.game;
    sheet = panel('بازی جدید؟', `<p>یک بازی نیمه‌کاره داری (${where(g)}، ${fa(g.players.length - 1)} رقیب). اگر بازی جدید شروع کنی، آن بازی پاک می‌شود و برنمی‌گردد.</p>
      <button type="button" class="game-btn primary" data-act="${rb(() => resume(data))}">ادامه‌ی همان بازی</button>
      <button type="button" class="game-btn danger" data-act="${rb(() => startGame(prefs.rivals))}">پاکش کن، بازی جدید (${fa(prefs.rivals)} رقیب)</button>`);
  }
  const deskRivals = `<div class="desk-rivals desk-only" aria-label="تعداد رقیب در بازی جدید">${seg([[1, '۱ رقیب'], [2, '۲ رقیب'], [3, '۳ رقیب']], prefs.rivals, n => { prefs.rivals = n; savePrefs(); })}</div>`;
  return `<div class="start">
    <div class="logo"><h1>سیلور</h1><p>طلسم</p></div>
    ${deskRivals}
    <div class="hero" aria-hidden="true"><div class="fan">${fan}</div></div>
    <div class="main-actions${data ? '' : ' one'}">${data ? big(ICON.resume, 'ادامه', () => resume(data), where(data.game), true) : ''}${big(ICON.play, 'بازی جدید', fresh, `${fa(prefs.rivals)} رقیب`, !data)}</div>
    <nav class="home-tools">${small(ICON.gear, 'تنظیمات', open('settings'))}${small(ICON.cards, 'راهنما', open('help'))}${install}</nav>
    ${sheet}${zoomEl()}</div>`;
}

let lastDealKey = '';
let lastStageKey = '';
let lastLogLen = 0;

/* every card glides from where it was to where it is now, so one move rule animates everything */
function render(): void {
  /* w is the layout width: a card caught in mid-flip must not make the next move start tiny */
  const old = new Map<string, { r: DOMRect; f: string; w: number }>();
  root.querySelectorAll<HTMLElement>('[data-cid]').forEach(el => {
    if (el.closest('.sheet')) return;
    old.set(el.dataset.cid as string, { r: el.getBoundingClientRect(), f: el.dataset.face as string, w: el.offsetWidth });
  });
  const deckEl = root.querySelector<HTMLElement>('[data-deck]');
  const oldDeck = deckEl?.getBoundingClientRect() ?? null;
  const oldDeckWidth = deckEl?.offsetWidth ?? 0;
  const top = root.querySelector('.panel')?.scrollTop ?? 0;
  const drawerTop = root.querySelector('.drawer-logs')?.scrollTop ?? 0;
  const hadGame = !!root.querySelector('.game');
  const hadOpenDrawer = !!root.querySelector('.side-drawer.open');
  const focusKey = keyOf(document.activeElement);
  const hadSheet = !!root.querySelector('.sheet');
  const hadZoom = !!root.querySelector('.zoom');
  const hadDialog = hadSheet || hadZoom;
  reg = [];
  root.innerHTML = game ? gameEl() : startEl();
  const panelEl = root.querySelector('.panel');
  if (panelEl) {
    panelEl.scrollTop = top;
    updateScrollFade(panelEl);
    panelEl.addEventListener('scroll', () => updateScrollFade(panelEl), { passive: true });
  }
  const drawerLogs = root.querySelector('.drawer-logs');
  if (drawerLogs) {
    drawerLogs.scrollTop = U.log.length === lastLogLen ? drawerTop : 0;
  }
  lastLogLen = U.log.length;
  keepFocus(focusKey, hadDialog);
  announce();
  drawArrow();

  const dealKey = game ? `${gameId}:${game.round}` : '';
  const freshDeal = !!dealKey && dealKey !== lastDealKey && game?.phase === 'peek';
  lastDealKey = dealKey;

  const stageEl = root.querySelector<HTMLElement>('.stage');
  const stageKey = stageEl?.dataset.stage ?? '';
  const stageNew = !!stageKey && stageKey !== lastStageKey;
  lastStageKey = stageKey;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  if (hadGame && !hadOpenDrawer) {
    const openDrawer = root.querySelector<HTMLElement>('.side-drawer.open');
    openDrawer?.animate(
      [{ transform: 'translateX(-24px)', opacity: 0.3 }, { transform: 'none', opacity: 1 }],
      { duration: 220, easing: 'cubic-bezier(.2,.85,.25,1)' },
    );
  }

  if (!hadSheet) {
    const sheetOverlay = root.querySelector<HTMLElement>('.sheet');
    if (sheetOverlay) {
      sheetOverlay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
      panelEl?.animate(
        [{ transform: 'translateY(14px) scale(.96)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 220, easing: 'cubic-bezier(.2,.85,.25,1)' },
      );
    }
  }
  if (!hadZoom) {
    const zoomOverlay = root.querySelector<HTMLElement>('.zoom');
    if (zoomOverlay) {
      zoomOverlay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
      zoomOverlay.querySelector<HTMLElement>('.zoom-card')?.animate(
        [{ transform: 'scale(.88)', opacity: 0.4 }, { transform: 'none', opacity: 1 }],
        { duration: 220, easing: 'cubic-bezier(.2,.85,.25,1)' },
      );
    }
  }

  if (stageNew && stageEl) {
    stageEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    stageEl.querySelectorAll<HTMLElement>('.hand .card').forEach((card, i) => {
      card.animate(
        [{ transform: 'translateY(14px) scale(.92)', opacity: 0.2 }, { transform: 'none', opacity: 1 }],
        { duration: 240, delay: i * 45, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' },
      );
    });
  }

  /* on a brand-new round, deal every village card smoothly out from the deck */
  if (freshDeal) {
    const newDeck = root.querySelector<HTMLElement>('[data-deck]');
    const deckRect = newDeck?.getBoundingClientRect();
    if (deckRect) {
      const deckW = newDeck?.offsetWidth ?? 0;
      let idx = 0;
      root.querySelectorAll<HTMLElement>('.cards-row-player [data-cid], .cards-row-rival [data-cid]').forEach(el => {
        const n = el.getBoundingClientRect();
        const dx = deckRect.left + deckRect.width / 2 - n.left - n.width / 2;
        const dy = deckRect.top + deckRect.height / 2 - n.top - n.height / 2;
        const scale = el.offsetWidth && deckW ? deckW / el.offsetWidth : 1;
        el.animate(
          [{ transform: `translate(${dx}px,${dy}px) scale(${scale})`, opacity: 0.4 }, { transform: 'none', opacity: 1 }],
          { duration: 320, delay: Math.min(idx++ * 20, 360), easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' },
        );
      });
    }
    return;
  }

  root.querySelectorAll<HTMLElement>('[data-cid]').forEach(el => {
    if (el.closest('.sheet')) return;
    const o = old.get(el.dataset.cid as string);
    const from = o?.r ?? oldDeck;
    if (!from) return;
    const n = el.getBoundingClientRect();
    const dx = from.left + from.width / 2 - n.left - n.width / 2;
    const dy = from.top + from.height / 2 - n.top - n.height / 2;
    const moved = Math.abs(dx) > 1 || Math.abs(dy) > 1;
    const flip = !!o && o.f !== el.dataset.face;
    if (!moved && !flip) return;
    const scale = el.offsetWidth ? (o?.w ?? oldDeckWidth) / el.offsetWidth : 1;
    el.style.zIndex = '5';
    const flipTransform = flip ? ' perspective(750px) rotateY(90deg)' : '';
    const anim = el.animate(
      [{ transform: `translate(${dx}px,${dy}px) scale(${scale})${flipTransform}` }, { transform: 'none' }],
      { duration: moved ? 350 : 250, easing: 'cubic-bezier(.2,.8,.2,1)' },
    );
    anim.onfinish = () => { el.style.zIndex = ''; };
  });
}
function updateScrollFade(el: Element): void {
  const more = el.scrollHeight - el.clientHeight - el.scrollTop > 8;
  el.classList.toggle('can-scroll', more);
}
/* ---------- keyboard and screen readers: the screen is redrawn after every move ---------- */
/** Something that finds the same button again after a redraw. */
function keyOf(el: Element | null): string | null {
  if (!(el instanceof HTMLElement) || !root.contains(el) || el === root) return null;
  if (el.dataset.cid) return `[data-cid="${el.dataset.cid}"]`;
  return `${el.tagName}|${el.className}|${el.getAttribute('aria-label') ?? ''}|${el.textContent ?? ''}`;
}
function keepFocus(key: string | null, hadDialog: boolean): void {
  const dialog = root.querySelector<HTMLElement>('.zoom') ?? root.querySelector<HTMLElement>('.panel');
  /* behind an open dialog nothing can be reached; a collapsed side panel is also inert */
  root.querySelectorAll<HTMLElement>('.game > *, .start > *').forEach(el => {
    const closedDrawer = el.matches('.side-drawer:not(.open)');
    el.inert = closedDrawer || (!!dialog && !el.contains(dialog) && !el.matches('.sheet, .zoom'));
  });
  if (dialog && !hadDialog) { dialog.focus(); return; }
  if (!key) return;
  let target: HTMLElement | null = null;
  if (key.startsWith('[')) target = root.querySelector<HTMLElement>(key);
  else target = Array.from(root.querySelectorAll<HTMLElement>('button')).find(b => keyOf(b) === key) ?? null;
  if (!target || (target as HTMLButtonElement).disabled || target.inert || target.closest('[inert]')) {
    /* the next thing to do is usually in the tool row */
    const scope = dialog ?? root;
    target = scope.querySelector<HTMLElement>('.tools button:not([disabled])') ?? scope.querySelector<HTMLElement>('button[data-act]');
  }
  target?.focus({ preventScroll: true });
}
let lastSaid = '';
/** The message line is rebuilt each time, so a steady live region outside the redraw reads it out. */
function announce(): void {
  const live = document.getElementById('live');
  const text = (root.querySelector('.message') as HTMLElement | null)?.innerText.replace(/\s+/g, ' ').trim() ?? '';
  if (live && text && text !== lastSaid) { lastSaid = text; live.textContent = text; }
}
/* focus rings show only for keyboard use: after a tap the redraw moves focus, which must not draw a frame */
let tabbing = false;
document.addEventListener('keydown', e => {
  if (e.key === 'Tab' || e.key.startsWith('Arrow')) tabbing = true;
  document.documentElement.classList.add('kbd');
}, true);
document.addEventListener('pointerdown', () => {
  tabbing = false;
  document.documentElement.classList.remove('kbd');
}, true);
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape') {
    if (U.zoom !== null) { sfx.tap(); U.zoom = null; render(); return; }
    if (root.querySelector('.sheet[data-close]')) { closeSheet(); return; }
    if (U.side) { sfx.tap(); U.side = null; render(); return; }
    if (U.sel.size || U.stolen) { sfx.deselect(); U.sel.clear(); U.stolen = null; render(); return; }
    return;
  }
  if (U.zoom !== null || root.querySelector('.sheet')) return;
  if (!game) return;
  const clickSel = (sel: string): boolean => {
    const el = root.querySelector<HTMLButtonElement>(sel);
    if (!el || el.disabled || el.closest('[inert]')) return false;
    el.click();
    return true;
  };
  if (e.code === 'KeyP') { e.preventDefault(); togglePanel(); return; }
  if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) {
    e.preventDefault();
    sfx.tap();
    U.sheet = 'help';
    render();
    return;
  }
  if (e.code === 'Space') {
    if (skipNow) { e.preventDefault(); skipNow(); return; }
    if (!tabbing) {
      if (clickSel('.tools .tool[data-slot="done"]:not([disabled])')) { e.preventDefault(); return; }
      if (clickSel('[data-deck]:not([disabled])')) { e.preventDefault(); return; }
    }
    return;
  }
  if (e.code === 'Enter' && !tabbing) {
    if (clickSel('.tools .tool.ok:not([disabled])')) { e.preventDefault(); return; }
    return;
  }
  const slotMap: Record<string, Slot> = {
    KeyA: 'ability',
    KeyB: 'burn',
    KeyC: 'call',
    KeyE: 'empath',
    KeyG: 'guard',
    KeyM: 'more',
    KeyS: 'skip',
    KeyT: 'amulet',
  };
  const mapped = slotMap[e.code];
  if (mapped) {
    if (clickSel(`.tools .tool[data-slot="${mapped}"]:not([disabled])`)) e.preventDefault();
    return;
  }
  if (e.code === 'KeyZ') {
    if (clickSel('.tools .tool[data-slot="undo"]:not([disabled])') || clickSel('.tools .tool[data-slot="back"]:not([disabled])')) e.preventDefault();
    return;
  }
  if (e.code === 'KeyD') {
    if (clickSel('[data-deck]:not([disabled])')) e.preventDefault();
    return;
  }
  if (e.code === 'KeyF') {
    if (clickSel('.discard-card:not([disabled]):not(.idle)')) e.preventDefault();
    return;
  }
  if (e.code.startsWith('Digit')) {
    const idx = Number(e.code.slice(5)) - 1;
    if (idx >= 0 && idx <= 8) {
      const slots = root.querySelectorAll<HTMLElement>('.cards-row-player > .slot');
      const btn = slots[idx]?.querySelector<HTMLButtonElement>(':scope > .card:not([disabled]), :scope > .gap:not([disabled])');
      if (btn && !btn.classList.contains('idle')) { e.preventDefault(); btn.click(); }
    }
  }
});
function drawArrow(): void {
  if (!U.arrow) return;
  const a = root.querySelector(`[data-cid="${U.arrow.from}"]`);
  const b = root.querySelector(`[data-cid="${U.arrow.to}"]`);
  if (!a || !b) return;
  const o = root.getBoundingClientRect();
  const ra = a.getBoundingClientRect();
  const rc = b.getBoundingClientRect();
  const x1 = ra.left + ra.width / 2 - o.left;
  const y1 = ra.top + ra.height / 2 - o.top;
  const x2 = rc.left + rc.width / 2 - o.left;
  const y2 = rc.top + rc.height / 2 - o.top;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const bend = Math.min(48, dist * 0.22);
  /* curve gently sideways so the arc feels intentional rather than rigid */
  const cx = mx - (dy / dist) * bend;
  const cy = my + (dx / dist) * bend;
  root.insertAdjacentHTML('beforeend', `<svg class="arrow" width="${o.width}" height="${o.height}">
    <defs>
      <linearGradient id="ag" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ffd27a"/><stop offset="100%" stop-color="#ff7a52"/>
      </linearGradient>
      <marker id="tip" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="5.5" markerHeight="5.5" orient="auto">
        <path d="M1 1.5 10.5 6 1 10.5 3.2 6Z" fill="#ff7a52"/>
      </marker>
    </defs>
    <path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="url(#ag)" stroke-width="4" stroke-linecap="round" marker-end="url(#tip)" pathLength="1"/>
  </svg>`);
}
root.addEventListener('click', e => {
  /* a tap on the dark area around a closable dialog closes it */
  if ((e.target as HTMLElement).matches('.sheet[data-close]')) { closeSheet(); return; }
  const z = (e.target as HTMLElement).closest<HTMLElement>('[data-zoom]');
  if (z) {
    sfx.tap();
    U.zoom = Number(z.dataset.zoom);
    render();
    return;
  }
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!b || (b as HTMLButtonElement).disabled) return;
  const fn = reg[Number(b.dataset.act)];
  if (!fn) return;
  fn();
});

root.addEventListener('pointerover', e => {
  if (e.pointerType === 'touch') return;
  const card = (e.target as HTMLElement).closest<HTMLElement>('[data-rank]');
  if (!card || card.closest('.sheet, .zoom')) return;
  const r = Number(card.dataset.rank);
  if (!Number.isNaN(r) && hoverRank !== r) {
    hoverRank = r;
    updateInspector();
  }
});
root.addEventListener('pointerout', e => {
  if (e.pointerType === 'touch') return;
  const card = (e.target as HTMLElement).closest<HTMLElement>('[data-rank]');
  if (!card) return;
  const next = e.relatedTarget instanceof HTMLElement ? e.relatedTarget.closest<HTMLElement>('[data-rank]') : null;
  if (!next || next.closest('.sheet, .zoom')) {
    hoverRank = null;
    updateInspector();
  }
});
root.addEventListener('focusin', e => {
  const card = (e.target as HTMLElement).closest<HTMLElement>('[data-rank]');
  if (!card || card.closest('.sheet, .zoom, .side-drawer')) return;
  const r = Number(card.dataset.rank);
  if (!Number.isNaN(r) && hoverRank !== r) {
    hoverRank = r;
    updateInspector();
  }
});
root.addEventListener('contextmenu', e => {
  const card = (e.target as HTMLElement).closest<HTMLElement>('[data-rank]');
  if (!card || card.closest('.zoom')) return;
  const r = Number(card.dataset.rank);
  if (Number.isNaN(r)) return;
  e.preventDefault();
  sfx.tap();
  U.zoom = r;
  render();
});

/* ---------- installing and working offline ---------- */
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvent = e as Event & { prompt: () => void };
  if (!game) render();
});
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  void navigator.serviceWorker.register('sw.js').catch(() => { /* the game still runs online */ });
}
render();
/* the pictures load once at the start, so no card or guide picture is black the first time it shows */
const wideScreen = window.matchMedia('(min-width: 880px) and (min-height: 521px)').matches;
const skies = wideScreen ? ['art/sky-start-wide.webp', 'art/sky-table-wide.webp'] : ['art/sky-start.webp', 'art/sky-table.webp'];
const pictures = [...Array.from({ length: 14 }, (_, r) => `art/c${r}.jpg`), 'art/back.jpg', 'art/back-sm.jpg', 'art/amulet.png', ...skies].map(src => {
  const img = new Image();
  img.src = src;
  return img;
});
void pictures;
