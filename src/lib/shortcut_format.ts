/** Partie de `KeyboardEvent` lue pour fabriquer une combinaison. */
export type KeyEventLike = Pick<
  KeyboardEvent,
  'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'
>;

const MODIFIER_CODES = /^(Control|Alt|Shift|Meta|OS)(Left|Right)$/;

const NAMED_KEYS: Record<string, string> = {
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
};

const PASS_THROUGH =
  /^(Space|Enter|Tab|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Escape|Backquote|Backslash|BracketLeft|BracketRight|Comma|Equal|Minus|Period|Quote|Semicolon|Slash|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal)|F([1-9]|1\d|2[0-4]))$/;

function keyName(code: string): string | null {
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1] as string;
  const digit = /^Digit(\d)$/.exec(code);
  if (digit) return digit[1] as string;
  return NAMED_KEYS[code] ?? (PASS_THROUGH.test(code) ? code : null);
}

/**
 * Combinaison au format accélérateur Tauri (`Ctrl+Alt+Right`) pour un événement `keydown`, ou
 * `null` si la touche seule n'est pas utilisable : modificateur pressé seul, touche inconnue, ou
 * touche sans Ctrl/Alt/Super (Maj seule ne compte pas ; hors F1–F24) qui volerait la frappe de toutes les applications.
 * La touche vient de `code` (position physique), comme l'enregistrement global côté système.
 */
export function comboFromKeyboardEvent(e: KeyEventLike): string | null {
  if (MODIFIER_CODES.test(e.code)) return null;
  const key = keyName(e.code);
  if (!key) return null;
  const modifiers = [
    e.ctrlKey && 'Ctrl',
    e.altKey && 'Alt',
    e.shiftKey && 'Shift',
    e.metaKey && 'Super',
  ].filter((m): m is string => m !== false);
  const isFKey = /^F\d+$/.test(key);
  if (!isFKey && modifiers.every((m) => m === 'Shift')) return null;
  return [...modifiers, key].join('+');
}

/** Action (autre que `action`) qui utilise déjà `combo`, ou `null`. */
export function conflictingAction(
  shortcuts: Record<string, string | null>,
  action: string,
  combo: string,
): string | null {
  return Object.keys(shortcuts).find((a) => a !== action && shortcuts[a] === combo) ?? null;
}
