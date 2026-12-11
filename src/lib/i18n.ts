const fr = {
  'app.title': 'Kompas',
  'titlebar.pin': 'Garder la fenêtre au premier plan',
  'titlebar.unpin': 'Ne plus garder la fenêtre au premier plan',
  'titlebar.minimize': 'Réduire',
  'titlebar.close': 'Fermer',
  'nav.label': 'Navigation principale',
  'nav.guides': 'Guides',
  'nav.almanax': 'Almanax',
  'nav.hunt': 'Chasse',
  'nav.settings': 'Réglages',
  'view.guides.hint': 'La bibliothèque de guides arrive bientôt.',
  'view.almanax.hint': "L'Almanax du jour et des jours suivants arrive bientôt.",
  'view.hunt.hint': 'L’outil de chasse au trésor arrive bientôt.',
  'view.settings.hint': 'Les réglages arrivent bientôt.',
  'view.reader.hint': 'Le lecteur de guide arrive bientôt.',
} as const;

export type MessageKey = keyof typeof fr;

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Fabrique un `t` sur un dictionnaire : `{nom}` est remplacé par `vars.nom`, une clé inconnue est renvoyée telle quelle. */
export function createTranslate(dictionary: Readonly<Record<string, string>>): Translate {
  return (key, vars) => {
    const template = dictionary[key];
    if (template === undefined) return key;
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) => {
      const value = vars[name];
      return value === undefined ? match : String(value);
    });
  };
}

export const t: Translate = createTranslate(fr);
