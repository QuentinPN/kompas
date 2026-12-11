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
  'almanax.today': "Aujourd'hui",
  'almanax.upcoming': 'Jours suivants',
  'almanax.offering': 'Offrande',
  'almanax.npc': 'PNJ : {name}',
  'almanax.quantity': '×{count}',
  'almanax.loading': "Chargement de l'Almanax",
  'almanax.error': "Impossible de charger l'Almanax.",
  'almanax.retry': 'Réessayer',
  'hunt.windowTitle': 'Kompas - Chasse au trésor',
  'hunt.title': 'Chasse au trésor',
  'hunt.explain':
    "Ouvre l'outil de chasse au trésor de DofusDB dans une fenêtre à part, que tu peux garder à côté du jeu. Sa position et sa taille sont mémorisées.",
  'hunt.open': 'Ouvrir la chasse au trésor',
  'hunt.error': "Impossible d'ouvrir la fenêtre de chasse.",
  'view.reader.hint': 'Le lecteur de guide arrive bientôt.',
  'reader.home': 'Retour à l’accueil',
  'reader.library': 'Ouvrir un guide',
  'reader.tabs': 'Guides ouverts',
  'reader.closeTab': 'Fermer l’onglet',
  'reader.menu.close': 'Fermer',
  'reader.menu.closeOthers': 'Fermer les autres onglets',
  'reader.menu.detach': 'Ouvrir dans une nouvelle fenêtre',
  'reader.menu.duplicate': 'Dupliquer l’onglet',
  'reader.empty': 'Aucun guide ouvert.',
  'reader.openLibrary': 'Ouvrir la bibliothèque',
  'reader.devGuideId': 'ID du guide',
  'reader.devOpen': 'Ouvrir',
  'reader.loading': 'Chargement du guide…',
  'reader.missing': 'Ce guide n’est pas téléchargé.',
  'reader.missingDetached': 'Remettez l’onglet dans la fenêtre principale pour le télécharger.',
  'reader.download': 'Télécharger',
  'reader.downloading': 'Téléchargement…',
  'reader.downloadFailed': 'Téléchargement impossible.',
  'reader.noSteps': 'Ce guide ne contient aucune étape.',
  'reader.step': 'Étape {n} / {m}',
  'reader.stepToast': 'Étape {n} / {m}',
  'reader.progress': 'Progression dans le guide',
  'reader.previous': 'Préc.',
  'reader.next': 'Suiv.',
  'reader.previousStep': 'Étape précédente',
  'reader.nextStep': 'Étape suivante',
  'reader.copyPosition': 'Copier la position {text}',
  'reader.copied': '{text} copié',
  'reader.copyFailed': 'Copie impossible',
  'reader.controlled': '● contrôlé',
  'reader.controlledHint': 'Les boutons latéraux et les raccourcis agissent sur ce guide',
  'reader.attach': 'Remettre dans la fenêtre principale',
  'reader.questStart': 'Début',
  'reader.questInProgress': 'En cours',
  'reader.questEnd': 'Fin',
  'reader.guideFallback': 'Guide #{id}',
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
