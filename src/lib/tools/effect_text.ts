// Texte d'un effet de sort à partir du modèle de description DofusDB (« #1{{~1~2 à }}#2 dommages
// Eau ») : texte brut, jamais de HTML.
//
// - `#1`, `#2`, `#3` : paramètres de l'effet (jet minimal, jet maximal, valeur fixe), ou un nom
//   déjà résolu (sort, état, invocation). Un paramètre absent (0, chaîne vide) disparaît.
// - Dans un modèle à plage (`~1~2`), `#2` n'est affiché que s'il dépasse `#1` : `[2, 0]` donne
//   « 2 PA », pas « 2 à 0 PA ».
// - `{{~… texte}}` : texte affiché si toutes les conditions tiennent. `~n` : paramètre n affiché ;
//   `~p` : pluriel (dernier nombre affiché > 1) ; `~z` : dernier nombre affiché nul. Une condition
//   inconnue écarte le bloc. Les accolades simples (`{~ps}`) sont acceptées aussi.
// - `<sprite name="tour">` devient « tour(s) » ; toute autre balise est retirée, comme un `#n` sans
//   paramètre.

export type EffectParam = number | string;

/**
 * Paramètre `param` qui désigne une autre donnée DofusDB, à remplacer par son nom avant le rendu.
 * L'id se lit dans le paramètre `from` (par défaut `param` lui-même).
 */
export type EffectReference = {
  param: 1 | 2 | 3;
  from?: 1 | 2 | 3;
  kind: 'spell' | 'state' | 'monster';
};

/**
 * Ce que désigne un paramètre du modèle : « #1 : +#3 dégâts de base », « Enlève les effets du sort
 * #2 » (id dans la valeur fixe), « État #3 », « Invoque : #1 », « … l'invocation : #1 ».
 */
export function effectReference(template: string): EffectReference | null {
  if (/^\s*#1\s*:/.test(template)) return { param: 1, kind: 'spell' };
  if (/\bsort\s+#2/i.test(template) && !template.includes('#1')) {
    return { param: 2, from: 3, kind: 'spell' };
  }
  if (/(?:^|\P{L})état\s+#3/iu.test(template)) return { param: 3, kind: 'state' };
  if (/(?:^\s*invoque|invocation)\s*:\s*#1/i.test(template)) return { param: 1, kind: 'monster' };
  return null;
}

const TOKEN = /\{\{([^}]*)\}\}|\{(~[^}]*)\}|#(\d)|<\s*sprite\s+name="([^"]*)"[^>]*>|<[^>]*>/g;

export function formatEffectText(template: string, params: readonly EffectParam[]): string {
  const isRange = /~1~2/.test(template);
  const param = (n: number): EffectParam | undefined => params[n - 1];
  const shown = (n: number): boolean => {
    const value = param(n);
    if (typeof value === 'string') return value !== '';
    if (typeof value !== 'number' || value === 0) return false;
    const min = param(1);
    return !(n === 2 && isRange && typeof min === 'number' && value <= min);
  };

  // Dernier nombre affiché avant la position courante : gouverne `~p`, `~z` et « tour(s) ».
  let amount: number | null = null;
  // Dernière valeur numérique brute rencontrée, affichée ou non : `~z` doit voir un 0 masqué.
  let raw: number | null = null;
  const conditional = (block: string): string => {
    const match = /^((?:~[^~])+)(.*)$/s.exec(block);
    if (!match) return '';
    const [, conditions = '', text = ''] = match;
    for (const condition of conditions.match(/~[^~]/g) ?? []) {
      const kind = condition[1] ?? '';
      if (/\d/.test(kind)) {
        if (!shown(Number(kind))) return '';
      } else if (kind === 'p') {
        if (amount === null || Math.abs(amount) <= 1) return '';
      } else if (kind === 'z') {
        if (raw !== 0) return '';
      } else return '';
    }
    return text;
  };

  const text = template.replace(/ /g, ' ').replace(TOKEN, (_, double, single, digit, sprite) => {
    if (double !== undefined || single !== undefined) return conditional(double ?? single);
    if (digit !== undefined) {
      const n = Number(digit);
      const value = param(n);
      if (typeof value === 'number') raw = value;
      if (!shown(n)) return '';
      if (typeof value === 'number') amount = value;
      return String(value);
    }
    if (sprite === 'tour') return amount !== null && Math.abs(amount) > 1 ? 'tours' : 'tour';
    return '';
  });

  return text.replace(/\s+/g, ' ').replace(/^[\s:]+|[\s:]+$/g, '');
}
