import { describe, expect, it } from 'vitest';
import { createTranslate } from './i18n';

const t = createTranslate({ step: 'Étape {current} / {total}', plain: 'Bonjour' });

describe('t', () => {
  it('fills {placeholders} from vars, numbers included', () => {
    expect(t('step', { current: 13, total: '156' })).toBe('Étape 13 / 156');
  });

  it('keeps a placeholder untouched when its var is not provided', () => {
    expect(t('step', { current: 1 })).toBe('Étape 1 / {total}');
  });

  it('returns the key itself when it is missing', () => {
    expect(t('does.not.exist', { a: 1 })).toBe('does.not.exist');
  });
});
