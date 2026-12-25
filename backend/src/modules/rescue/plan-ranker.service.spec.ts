import { parseRanking } from './plan-ranker.service';

describe('parseRanking', () => {
  const ids = ['P1', 'P2'];
  const reply = (...ranking: { planId: string; reason: string }[]) => JSON.stringify({ ranking });

  it('accepts a complete ranking in the order given', () => {
    const ranking = [
      { planId: 'P2', reason: 'Closest truck' },
      { planId: 'P1', reason: 'Slower' },
    ];
    expect(parseRanking(reply(...ranking), ids)).toEqual(ranking);
  });

  it.each([
    ['an invented plan', reply({ planId: 'P1', reason: 'a' }, { planId: 'P9', reason: 'b' })],
    ['a repeated plan', reply({ planId: 'P1', reason: 'a' }, { planId: 'P1', reason: 'b' })],
    ['a missing plan', reply({ planId: 'P1', reason: 'a' })],
    ['an extra plan', reply({ planId: 'P1', reason: 'a' }, { planId: 'P2', reason: 'b' }, { planId: 'P2', reason: 'c' })],
    ['an empty reason', reply({ planId: 'P1', reason: ' ' }, { planId: 'P2', reason: 'b' })],
    ['a missing reason', '{"ranking":[{"planId":"P1"},{"planId":"P2"}]}'],
    ['text that is not JSON', 'I would choose P1'],
    ['JSON of another shape', '{"ranking":"P1"}'],
    ['null', 'null'],
  ])('rejects %s', (_, raw) => {
    expect(parseRanking(raw, ids)).toBeNull();
  });

  it('cuts long reasons to 280 characters', () => {
    expect(parseRanking(reply({ planId: 'P1', reason: 'x'.repeat(500) }), ['P1'])![0].reason).toHaveLength(280);
  });
});
