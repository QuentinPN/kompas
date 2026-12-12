import { describe, expect, it } from 'vitest';
import { effectReference, formatEffectText } from './effect_text';

// Modèles copiés de DofusDB `/effects` (description `fr`).
describe('formatEffectText', () => {
  it.each([
    ['#1{{~1~2 à }}#2 dommages Eau', [15, 17, 0], '15 à 17 dommages Eau'],
    ['-#1{{~1~2 à -}}#2 PA', [3, 5, 0], '-3 à -5 PA'],
    ['-#1{{~1~2 à -}}#2 PA', [2, 0, 0], '-2 PA'],
    ['#1{~1~2 à }#2 PM', [1, 0, 0], '1 PM'],
  ])('renders %s with %j as a range only when the max exceeds the min', (tpl, params, text) => {
    expect(formatEffectText(tpl, params)).toBe(text);
  });

  it.each([
    ['Repousse de #1 case{{~ps}}', [1, 0, 0], 'Repousse de 1 case'],
    ['Repousse de #1 case{{~ps}}', [3, 0, 0], 'Repousse de 3 cases'],
    ['#1 : +#3 lancer{{~ps}} par tour', ['Aiguille', 0, 2], 'Aiguille : +2 lancers par tour'],
  ])('pluralizes %s after the last number shown (%j)', (tpl, params, text) => {
    expect(formatEffectText(tpl, params)).toBe(text);
  });

  it('keeps a ~z block only when the referenced number is zero', () => {
    expect(formatEffectText('#1 PA{{~z (gratuit)}}', [0, 0, 0])).toBe('PA (gratuit)');
    expect(formatEffectText('#1 PA{{~z (gratuit)}}', [2, 0, 0])).toBe('2 PA');
  });

  it('puts a resolved name in place of its parameter', () => {
    expect(formatEffectText('Invoque : #1', ['Synchro', 2, 0])).toBe('Invoque : Synchro');
  });

  it('drops an unresolved reference with its label instead of showing the id slot', () => {
    expect(formatEffectText('#1 : +#3 dégâts de base', ['', 0, 6])).toBe('+6 dégâts de base');
  });

  it('removes sprites, markup, unknown blocks and parameters it has no value for', () => {
    const text = formatEffectText(
      '#2 dommages Air pour #1 <sprite name="PA"> PA utilisé <b>#4</b>{{~xs}}',
      [1, 12, 0],
    );
    expect(text).toBe('12 dommages Air pour 1 PA utilisé');
  });

  it('spells out the turn sprite', () => {
    expect(formatEffectText('#1 : relance fixée à #3 <sprite name="tour">', ['Glas', 0, 2])).toBe(
      'Glas : relance fixée à 2 tours',
    );
  });
});

describe('effectReference', () => {
  it.each([
    ['#1 : +#3 dégâts de base', { param: 1, kind: 'spell' }],
    ["Enlève l'état #3", { param: 3, kind: 'state' }],
    ['Invoque : #1', { param: 1, kind: 'monster' }],
    ["Tue la cible et remplace par l'invocation : #1", { param: 1, kind: 'monster' }],
    ['Enlève les effets du sort #2', { param: 2, from: 3, kind: 'spell' }],
    ['#1{{~1~2 à }}#2 dommages Eau', null],
  ])('reads what %s points to', (tpl, ref) => {
    expect(effectReference(tpl)).toEqual(ref);
  });
});
