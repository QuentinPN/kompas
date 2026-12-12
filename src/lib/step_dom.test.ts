import { describe, expect, it } from 'vitest';
import { GUIDE_LINK_OTHER_HTML, IMAGES_HTML, QUEST_STEP_HTML } from './__fixtures__/step_samples';
import { sanitizeStepHtml } from './sanitize';
import {
  checkboxIndex,
  handleImageError,
  resolveStepClick,
  syncCheckboxes,
  wrapPositions,
} from './step_dom';

function render(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = sanitizeStepHtml(html);
  return root;
}

describe('cases à cocher', () => {
  it("coche selon l'ordre DOM, même si du HTML hostile insère des champs avant elles", () => {
    const root = render(
      '<input type="text"><label><input type="checkbox"></label><input type="password">' +
        '<label><input type="checkbox"></label><label><input type="checkbox"></label>',
    );
    syncCheckboxes(root, [0, 2]);
    const boxes = [...root.querySelectorAll<HTMLInputElement>('input')];
    expect(boxes.map((b) => b.checked)).toEqual([true, false, true]);
    expect(boxes.map((b) => checkboxIndex(root, b))).toEqual([0, 1, 2]);
  });

  it("décoche ce qui n'est plus dans la liste", () => {
    const root = render(QUEST_STEP_HTML);
    syncCheckboxes(root, [0, 1, 2]);
    syncCheckboxes(root, [1]);
    expect([...root.querySelectorAll<HTMLInputElement>('input')].map((b) => b.checked)).toEqual([
      false,
      true,
      false,
    ]);
  });
});

describe('wrapPositions', () => {
  it('transforme chaque [x,y] du texte en puce cliquable portant la position', () => {
    const root = render(QUEST_STEP_HTML);
    wrapPositions(root);
    const chips = [...root.querySelectorAll<HTMLElement>('.pos-chip')];
    expect(chips.map((c) => [c.dataset.x, c.dataset.y, c.textContent])).toEqual([
      ['-5', '-30', '[-5,-30]'],
      ['3', '-2', '[3,-2]'],
    ]);
    expect(root.textContent).toContain('Allez en [-5,-30] et parlez');
  });

  it('laisse intacts les liens et les étiquettes', () => {
    const root = render(
      '<p><a href="https://a.test">[1,2]</a><span class="tag-item">[3,4]</span></p>',
    );
    wrapPositions(root);
    expect(root.querySelector('.pos-chip')).toBeNull();
  });
});

describe('resolveStepClick', () => {
  it('une puce donne sa position', () => {
    const root = render('<p>Aller en [11,-24]</p>');
    wrapPositions(root);
    expect(resolveStepClick(root.querySelector('.pos-chip'))).toEqual({
      kind: 'position',
      pos: { x: 11, y: -24 },
    });
  });

  it("un clic sur l'icône d'un lien de guide ouvre le guide, pas le zoom", () => {
    const root = render(GUIDE_LINK_OTHER_HTML);
    expect(resolveStepClick(root.querySelector('img'))).toEqual({
      kind: 'guide',
      guideId: 2,
      stepId: 87,
      step: 78,
    });
  });

  it('un lien http(s) donne son URL, un autre schéma est refusé', () => {
    const root = document.createElement('div');
    root.innerHTML =
      '<a id="ok" href="https://a.test/p?q=1">a</a><a id="js" href="javascript:window.pwn=1">b</a>' +
      '<a id="file" href="file:///etc/passwd">c</a>';
    expect(resolveStepClick(root.querySelector('#ok'))).toEqual({
      kind: 'external',
      url: 'https://a.test/p?q=1',
    });
    expect(resolveStepClick(root.querySelector('#js'))).toBeNull();
    expect(resolveStepClick(root.querySelector('#file'))).toBeNull();
  });

  it("une image du contenu ouvre le zoom, l'icône d'une étiquette non", () => {
    const root = render(IMAGES_HTML + QUEST_STEP_HTML);
    expect(resolveStepClick(root.querySelector('img.img-large'))).toEqual({
      kind: 'image',
      src: 'https://example.com/images/large.png',
      alt: '',
    });
    expect(resolveStepClick(root.querySelector('.tag-monster img'))).toBeNull();
  });
});

describe('image qui ne charge pas', () => {
  const t = (key: string) => key;
  const SRC = 'https://i.gyazo.com/0a5cd701d47079078cad5f59fe91e700.png';

  function mount(html: string): HTMLElement {
    const root = render(html);
    document.body.append(root);
    return root;
  }

  it('une image de contenu est remplacée sur place par un cadre de même largeur, URL conservée', () => {
    const root = mount(`<p>avant</p><img src="${SRC}" class="img-medium"><p>après</p>`);
    handleImageError(root.querySelector('img')!, t);
    expect(root.querySelector('img')).toBeNull();
    const frame = root.querySelector<HTMLElement>('.broken-image')!;
    expect(frame.previousElementSibling?.textContent).toBe('avant');
    expect(frame.classList.contains('img-medium')).toBe(true);
    // Le lien est un <a> http(s) : le clic passe par le chemin « ouvrir dans le navigateur » existant.
    expect(resolveStepClick(frame.querySelector('a'))).toEqual({ kind: 'external', url: SRC });
  });

  it("« Réessayer » remet l'image à la place du cadre, qui revient si elle échoue encore", () => {
    const root = mount(`<img src="${SRC}" class="img-large">`);
    handleImageError(root.querySelector('img')!, t);
    root.querySelector('button')!.click();
    const img = root.querySelector('img')!;
    expect(root.querySelector('.broken-image')).toBeNull();
    expect(img.getAttribute('src')).toBe(SRC);
    expect(img.classList.contains('img-large')).toBe(true);
    handleImageError(img, t);
    expect(root.querySelector('.broken-image')).not.toBeNull();
  });

  it("l'icône d'une étiquette est masquée sans cadre", () => {
    const root = mount(`<span class="tag-item"><img src="${SRC}"></span>`);
    handleImageError(root.querySelector('img')!, t);
    expect(root.querySelector('.broken-image')).toBeNull();
    expect(root.querySelector('img')!.style.display).toBe('none');
  });

  it("n'offre pas d'ouverture externe pour une URL qui n'est pas http(s)", () => {
    const root = mount('<img src="data:image/png;base64,AAAA" class="img-small">');
    handleImageError(root.querySelector('img')!, t);
    expect(root.querySelector('.broken-image a')).toBeNull();
  });
});
