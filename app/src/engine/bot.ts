/**
 * The computer rival. It reads only what a real player could know: face-up cards, its own memory
 * (player.known) and public piles. A hidden card is valued at the deck's average.
 */
import { CALL_LIMIT, RANK, hasDrawAbility } from './cards';
import { abilityCandidates, apply, card, countFaceUp, guardOf } from './game';
import { RuleError, type CardId, type Command, type GameState } from './types';

const UNKNOWN_VALUE = 6.5;

const legal = (s: GameState, me: number, cmd: Command): boolean => {
  try {
    apply(s, me, cmd);
    return true;
  } catch (e) {
    if (e instanceof RuleError) return false;
    throw e;
  }
};
/**
 * The rival's move, checked against the rules. If its plan breaks a rule in some rare spot,
 * it falls back to any legal move, so the game never stops on a rival's turn.
 */
export function safeBotCommand(s: GameState, me: number, rand: () => number): Command {
  const planned = botCommand(s, me, rand);
  if (legal(s, me, planned)) return planned;
  const own = s.players[me]?.village ?? [];
  const free = own.filter(id => s.amulet.on !== id);
  const rivals = s.players.flatMap((p, i) => (i === me ? [] : p.village));
  const held = s.turn.hand[0];
  const pending = s.turn.pending;
  const options = pending === null ? [] : abilityCandidates(s, me, pending);
  const fallbacks: Command[] = [
    { type: 'skipAbility' },
    { type: 'confirm' },
    { type: 'draw' },
    ...s.row.map(id => ({ type: 'takeRow', card: id }) as Command),
    { type: 'takeDiscard' },
    { type: 'call' },
    { type: 'placeEnd', side: 'end' },
    ...(s.turn.placing?.spots ?? []).map(index => ({ type: 'placeSpot', index }) as Command),
    ...(held === undefined ? [] : [
      { type: 'burn', card: held, useAbility: false } as Command,
      ...free.map(id => ({ type: 'exchange', card: held, targets: [id] }) as Command),
      ...rivals.map(id => ({ type: 'witchGive', target: id }) as Command),
    ]),
    ...options.flatMap(id => [{ type: 'target', cards: [id] } as Command, ...free.map(f => ({ type: 'target', cards: [id, f] }) as Command)]),
  ];
  const move = fallbacks.find(cmd => legal(s, me, cmd));
  if (!move) throw new Error('rival has no legal move');
  return move;
}

export function botCommand(s: GameState, me: number, rand: () => number): Command {
  const self = s.players[me];
  if (!self) throw new Error('unknown player');
  const pick = <T,>(items: T[]): T => items[Math.floor(rand() * items.length)] as T;
  const knowsCard = (id: CardId) => card(s, id).faceUp || self.known.includes(id);
  const value = (id: CardId) => (knowsCard(id) ? card(s, id).rank : UNKNOWN_VALUE);
  const open = () => self.village.filter(id => s.amulet.on !== id);
  const byValue = (ids: CardId[]) => [...ids].sort((a, b) => value(a) - value(b));
  const worst = () => byValue(open()).at(-1);
  const linked = (id: CardId) => card(s, id).guarding !== null || guardOf(s, id) !== null;
  const unseenOwn = () => self.village.filter(id => !knowsCard(id) && s.amulet.on !== id);
  const faceUpVillagers = s.players.reduce((n, _p, i) => n + countFaceUp(s, i, RANK.villager), 0);
  const myEst = self.village.reduce((n, id) => n + value(id), 0);
  const rivalEsts = s.players.flatMap((p, i) => (i === me ? [] : [p.village.reduce((n, id) => n + value(id), 0)]));
  const bestRivalEst = rivalEsts.length ? Math.min(...rivalEsts) : 99;
  const amAhead = (delta = 0) => myEst + delta + 1 < bestRivalEst;

  /* a known pair, doppelganger combo, or larger set lowers the score and shortens the village */
  const bestSet = (): CardId[] | null => {
    const groups = new Map<number, CardId[]>();
    const doppels: CardId[] = [];
    for (const id of open()) {
      if (!knowsCard(id)) continue;
      const r = card(s, id).rank;
      if (r === RANK.doppelganger) doppels.push(id);
      else groups.set(r, [...(groups.get(r) ?? []), id]);
    }
    const candidates: CardId[][] = [];
    for (const [, g] of groups.entries()) {
      if (g.length > 1 || doppels.length > 0) candidates.push([...g, ...doppels]);
    }
    if (doppels.length > 1) candidates.push([...doppels]);
    if (!candidates.length) return null;
    const score = (ids: CardId[]) => ids.reduce((n, id) => n + card(s, id).rank, 0) + (ids.length - 1) * 1.5;
    candidates.sort((a, b) => score(b) - score(a));
    return candidates[0] ?? null;
  };

  /** Extra value of bringing a card FACE-UP into our village (from discard, row, or master). */
  const faceUpBonus = (r: number, delta: number): number => {
    if (r === RANK.villager && faceUpVillagers === 1) return amAhead(delta) ? 10 : -100;
    if (r === RANK.empath && unseenOwn().length > 0) return 2.5;
    if (r === RANK.rascal && s.deck.length >= 6) return 2.5;
    if (r === RANK.bodyguard && self.village.some(id => knowsCard(id) && card(s, id).rank <= 3)) return 1.5;
    return 0;
  };

  /** Best score gain from exchanging a card of rank `r` into our village. */
  const exchangeGain = (r: number, faceUp: boolean): { gain: number; targets: CardId[] } => {
    const w = worst();
    const set = bestSet();
    let best = { gain: -99, targets: [] as CardId[] };
    if (w) {
      const raw = value(w) - r;
      const eff = raw + (faceUp ? faceUpBonus(r, -raw) : 0);
      best = { gain: eff, targets: [w] };
    }
    if (set) {
      const setSum = set.reduce((n, id) => n + value(id), 0);
      const raw = setSum - r;
      /* never burn a cheap set for a worse card, even with village-shrink bonus */
      if (raw >= 1) {
        const shrinkBonus = (set.length - 1) * 1.2 + (self.village.length - set.length + 1 <= CALL_LIMIT ? 1 : 0);
        const eff = raw + shrinkBonus + (faceUp ? faceUpBonus(r, -raw) : 0);
        if (eff > best.gain) best = { gain: eff, targets: set };
      }
    }
    return best;
  };

  /** How valuable burning a card for its ability would be right now. */
  const burnUtility = (r: number): number => {
    if (!hasDrawAbility(r)) return 0;
    const cands = abilityCandidates(s, me, r);
    if (!cands.length) return 0;
    const w = worst();
    switch (r) {
      case RANK.beholder: return unseenOwn().length >= 2 ? 4.5 : unseenOwn().length === 1 ? 2.5 : 0;
      case RANK.seer: return unseenOwn().length > 0 ? 3.5 : 1.5;
      case RANK.apprenticeSeer: return cands.some(id => !knowsCard(id)) ? 1.5 : 0;
      case RANK.robber: {
        const steal = byValue(cands)[0];
        return steal && w ? Math.max(0, value(w) - value(steal) - 0.5) : 0;
      }
      case RANK.master: {
        const bestDisc = Math.max(...cands.map(id => exchangeGain(card(s, id).rank, true).gain));
        return Math.max(0, bestDisc - 0.5);
      }
      case RANK.witch: return 2.5;
      case RANK.exposer:
        return cands.some(id => knowsCard(id) && goodOwnFlip(card(s, id).rank)) ? 3 : 0;
      case RANK.revealer:
        return cands.some(id => self.village.includes(id) && knowsCard(id) && goodOwnFlip(card(s, id).rank)) ? 3 : 1;
      default: return 0;
    }
  };

  const goodOwnFlip = (r: number): boolean => {
    if (r === RANK.villager) return faceUpVillagers === 1 ? amAhead(0) : false;
    if (r === RANK.empath) return unseenOwn().length > 0;
    if (r === RANK.rascal) return s.deck.length >= 6;
    if (r === RANK.bodyguard) return self.village.some(id => knowsCard(id) && card(s, id).rank <= 4);
    return false;
  };

  if (s.phase === 'peek') {
    const shuffled = [...self.village].sort(() => rand() - 0.5);
    return { type: 'peek', cards: [shuffled[0] as CardId, shuffled[1] as CardId] };
  }

  switch (s.turn.step) {
    case 'start': {
      const allKnown = self.village.every(knowsCard);
      const unknownCount = self.village.filter(id => !knowsCard(id)).length;
      const shouldCall =
        (allKnown && (myEst <= 7 || myEst + 5 <= bestRivalEst || (s.deck.length <= 6 && myEst <= 11 && myEst + 2 <= bestRivalEst))) ||
        (unknownCount === 1 && self.village.length <= 3 && myEst + 8 <= bestRivalEst);
      if (s.caller === null && !s.turn.sideUsed && self.village.length <= CALL_LIMIT && shouldCall) {
        return { type: 'call' };
      }
      if (s.amulet.holder === me && s.amulet.usable && !s.amulet.on) {
        const limit = s.caller !== null || s.deck.length <= 8 ? 4 : s.deck.length <= 16 ? 3 : 2;
        const free = byValue(self.village.filter(id => knowsCard(id) && !linked(id) && card(s, id).rank <= limit))[0];
        if (free) return { type: 'placeAmulet', card: free };
      }
      const guard = self.village.find(id => card(s, id).faceUp && card(s, id).rank === RANK.bodyguard && !card(s, id).guarding && s.amulet.on !== id);
      if (guard) {
        const target = byValue(self.village.filter(id => id !== guard && knowsCard(id) && !linked(id) && s.amulet.on !== id))[0];
        if (target && card(s, target).rank <= 5) return { type: 'guard', guard, target };
      }
      if (s.turn.empathUsed < countFaceUp(s, me, RANK.empath)) {
        const unseen = unseenOwn()[0];
        if (unseen) return { type: 'empathPeek', card: unseen };
      }
      const top = s.discard.at(-1);
      const topScore = top && open().length ? exchangeGain(card(s, top).rank, true).gain : -99;
      let bestRowId: CardId | null = null;
      let bestRowScore = -99;
      for (const id of s.row) {
        const r = card(s, id).rank;
        const sc = Math.max(exchangeGain(r, true).gain, burnUtility(r));
        if (sc > bestRowScore) { bestRowScore = sc; bestRowId = id; }
      }
      if (bestRowId && bestRowScore >= 3.5 && bestRowScore >= topScore) return { type: 'takeRow', card: bestRowId };
      if (top && topScore >= 4) return { type: 'takeDiscard' };
      if (bestRowId && bestRowScore >= 3) return { type: 'takeRow', card: bestRowId };
      if (s.deck.length) return { type: 'draw' };
      if (s.row[0]) return { type: 'takeRow', card: bestRowId ?? s.row[0] };
      return { type: 'takeDiscard' };
    }
    case 'decide': {
      const hand = s.turn.hand;
      if (s.turn.source === 'deck' && hand.length <= countFaceUp(s, me, RANK.rascal) && s.deck.length) {
        const bestInHand = Math.min(...hand.map(id => card(s, id).rank));
        if (bestInHand > 2) return { type: 'drawMore' };
      }
      const faceUp = s.turn.source !== 'deck';
      let bestEx: { card: CardId; gain: number; targets: CardId[] } | null = null;
      for (const id of hand) {
        const res = exchangeGain(card(s, id).rank, faceUp);
        if (res.targets.length && (!bestEx || res.gain > bestEx.gain)) {
          bestEx = { card: id, gain: res.gain, targets: res.targets };
        }
      }
      if (s.turn.source === 'discard' && bestEx) return { type: 'exchange', card: bestEx.card, targets: bestEx.targets };
      /* pick best burn option if we don't have a strong exchange */
      let bestBurn = hand[0] as CardId;
      let bestBurnUtil = -1;
      for (const id of hand) {
        const u = burnUtility(card(s, id).rank);
        if (u > bestBurnUtil) { bestBurnUtil = u; bestBurn = id; }
      }
      if (bestEx && bestEx.gain >= 2 && bestEx.gain >= bestBurnUtil) {
        return { type: 'exchange', card: bestEx.card, targets: bestEx.targets };
      }
      return { type: 'burn', card: bestBurn, useAbility: hasDrawAbility(card(s, bestBurn).rank) && bestBurnUtil > 0 };
    }
    case 'placeSpot':
      return { type: 'placeSpot', index: s.turn.placing?.spots[0] ?? 0 };
    case 'placeEnd':
      return { type: 'placeEnd', side: 'end' };
    case 'witch': {
      const top = s.turn.hand[0] as CardId;
      const topRank = card(s, top).rank;
      const ownEx = exchangeGain(topRank, false);
      if (ownEx.targets.length && ownEx.gain >= 2) return { type: 'exchange', card: top, targets: ownEx.targets };
      const rivals = abilityCandidates(s, me, RANK.robber);
      if (rivals.length) {
        /* sabotage the rival with a low card; avoid upgrading a rival's high card if top is low */
        const sorted = byValue(rivals);
        const target = topRank >= 6 ? sorted[0] : (sorted.find(id => value(id) <= topRank) ?? sorted[0]);
        return { type: 'witchGive', target: target as CardId };
      }
      const w = worst();
      return { type: 'exchange', card: top, targets: ownEx.targets.length ? ownEx.targets : [w ?? (self.village[0] as CardId)] };
    }
    case 'ability': {
      const r = s.turn.pending as number;
      const options = abilityCandidates(s, me, r);
      const skip: Command = { type: 'skipAbility' };
      if (r === RANK.exposer) {
        const good = options.filter(id => knowsCard(id) && goodOwnFlip(card(s, id).rank));
        const best = byValue(good)[0];
        return best !== undefined ? { type: 'target', cards: [best] } : skip;
      }
      if (r === RANK.beholder) {
        const unseen = options.filter(id => !knowsCard(id)).slice(0, 2);
        return unseen.length ? { type: 'target', cards: unseen } : skip;
      }
      if (r === RANK.seer) {
        const ownUnseen = options.filter(id => self.village.includes(id) && !knowsCard(id));
        if (ownUnseen[0]) return { type: 'target', cards: [ownUnseen[0]] };
        const rivalUnseen = options.filter(id => !self.village.includes(id) && !knowsCard(id));
        return rivalUnseen.length ? { type: 'target', cards: [pick(rivalUnseen)] } : skip;
      }
      if (r === RANK.apprenticeSeer) {
        const rivalUnseen = options.filter(id => !knowsCard(id));
        return rivalUnseen.length ? { type: 'target', cards: [pick(rivalUnseen)] } : skip;
      }
      if (r === RANK.revealer) {
        const ownGood = options.filter(id => self.village.includes(id) && knowsCard(id) && goodOwnFlip(card(s, id).rank));
        if (ownGood[0]) return { type: 'target', cards: [ownGood[0]] };
        if (faceUpVillagers === 1 && amAhead(0)) {
          const rivalZero = options.find(id => !self.village.includes(id) && knowsCard(id) && card(s, id).rank === RANK.villager);
          if (rivalZero) return { type: 'target', cards: [rivalZero] };
        }
        /* flip a rival card, avoiding any known rival power card or losing villager */
        const rivals = options.filter(id => {
          if (self.village.includes(id)) return false;
          if (!knowsCard(id)) return true;
          const rr = card(s, id).rank;
          if (rr === RANK.villager && faceUpVillagers === 1 && !amAhead(0)) return false;
          return rr >= 5;
        });
        return rivals.length ? { type: 'target', cards: [pick(rivals)] } : skip;
      }
      if (r === RANK.master) {
        let bestId: CardId | null = null;
        let bestGain = -99;
        for (const id of options) {
          const g = exchangeGain(card(s, id).rank, true).gain;
          if (g > bestGain) { bestGain = g; bestId = id; }
        }
        return bestId !== null && bestGain >= 3 ? { type: 'target', cards: [bestId] } : skip;
      }
      if (r === RANK.robber) {
        const w = worst();
        const steal = byValue(options)[0];
        return steal !== undefined && w && value(w) - value(steal) >= 1.5 ? { type: 'target', cards: [steal, w] } : skip;
      }
      return skip;
    }
    case 'confirm':
    default:
      return { type: 'confirm' };
  }
}
