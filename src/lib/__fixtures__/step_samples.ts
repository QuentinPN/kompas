// Extraits synthétiques reproduisant le balisage de `web_text` renvoyé par l'API des guides.
// Le balisage est conservé tel quel (attributs non standard compris) ; tout le contenu est inventé.

/** Bloc de quête avec position inline, étiquettes d'entités et liste de cases à cocher (3 cases). */
export const QUEST_STEP_HTML =
  '<p><span style="color: rgb(250, 0, 0);">Objectifs :</span> Faire le tour du village.</p>' +
  '<div data-type="quest-block" class="quest-block" title="Quête de test" questid="1" questname="Quête de test" status="in_progress">' +
  '<p><span style="color: rgb(98, 172, 255);">Allez en </span>[-5,-30] et parlez au personnage ' +
  '<span data-type="custom-tag" data-id="11" class="tag-quest" id="1" type="quest" name="Quête de test" imageurl="https://example.com/images/quest.png" dofusdbid="11">' +
  '<img src="https://example.com/images/quest.png" alt="quest"><span>Quête de test</span></span>.</p></div>' +
  '<ul data-type="taskList">' +
  '<li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>Vaincre le ' +
  '<span data-type="custom-tag" data-id="12" class="tag-monster" id="2" type="monster" name="Monstre de test" imageurl="https://example.com/images/monster.png" dofusdbid="12">' +
  '<img src="https://example.com/images/monster.png" alt="monster"><span>Monstre de test</span></span></p></div></li>' +
  '<li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>Rejoindre [3,-2]</p></div></li>' +
  '<li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>Parler au personnage</p></div></li>' +
  '</ul>';

/** Lien vers une étape d'un autre guide : `stepnumber` est l'index 1-based dans ce guide. */
export const GUIDE_LINK_OTHER_HTML =
  '<p><span data-type="guide-step" class="guide-step" guideid="2" stepid="87" stepnumber="78" guidename="Guide de test" label="" baseurl="https://example.com">' +
  '<img src="https://example.com/images/guides.png" alt="GuideStep">Guide de test</span></p>';

/** `guideid="0"` : lien vers une étape du guide courant (étape 1 = `stepid` réel du guide mappé). */
export const GUIDE_LINK_SELF_HTML =
  '<p><span data-type="guide-step" class="guide-step" guideid="0" stepid="9001" stepnumber="1" label="Sommaire de test" baseurl="https://example.com">' +
  '<img src="https://example.com/images/guides.png" alt="GuideStep">Sommaire de test</span></p>';

/** Lien historique : `stepid="0"` accompagne toujours `stepnumber="1"`. */
export const GUIDE_LINK_LEGACY_HTML =
  '<p><span data-type="guide-step" class="guide-step" guideid="1074" stepid="0" stepnumber="1" guidename="Guide ancien" label="Guide ancien" baseurl="https://example.com">' +
  '<img src="https://example.com/images/guides.png" alt="GuideStep">Guide ancien</span></p>';

/** Lien externe tel que produit par l'éditeur (`target`/`rel` fournis par le serveur). */
export const EXTERNAL_LINK_HTML =
  '<p>Par exemple sur le site : <a target="_blank" rel="noopener noreferrer nofollow" href="https://example.com/page?level=1">https://example.com/page?level=1</a>.</p>';

/** Images centrées et dimensionnées par classe `img-*`, plus une image sans classe. */
export const IMAGES_HTML =
  '<p style="text-align: center;">Guide rédigé par auteur-test.</p>' +
  '<img src="https://example.com/images/large.png" class="img-large">' +
  '<img src="https://example.com/images/small.webp" class="img-small">' +
  '<img src="https://example.com/images/plain.webp">';
