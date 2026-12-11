import { describe, expect, it } from 'vitest';
import { EXTERNAL_LINK_HTML, IMAGES_HTML, QUEST_STEP_HTML } from './__fixtures__/step_samples';
import { sanitizeStepHtml } from './sanitize';
import { addQuestTitles } from './step_dom';

function parse(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

describe("sanitizeStepHtml : sources d'images", () => {
  it('ne garde que les src http(s)', () => {
    const root = parse(
      sanitizeStepHtml('<img src="data:image/png;base64,AAA"><img src="https://x.test/a.png">'),
    );
    const imgs = root.querySelectorAll('img');
    expect(imgs[0]?.hasAttribute('src')).toBe(false);
    expect(imgs[1]?.getAttribute('src')).toBe('https://x.test/a.png');
  });
});

describe('sanitizeStepHtml : contenu hostile', () => {
  const hostile: [string, string][] = [
    ['balise script', '<p>a</p><script>window.pwn = 1</script>'],
    ['gestionnaire onerror', '<img src="https://x.test/a.png" onerror="window.pwn = 1">'],
    ['href javascript:', '<a href="javascript:window.pwn=1">x</a>'],
    ['href data:', '<a href="data:text/html,<script>1</script>">x</a>'],
    ['iframe', '<iframe src="https://evil.test"></iframe><p>ok</p>'],
    ['svg avec script', '<svg><script>window.pwn=1</script></svg>'],
    ['balise style', '<style>body{display:none}</style><p>ok</p>'],
    ['formulaire', '<form action="https://evil.test"><button>go</button></form>'],
  ];

  it.each(hostile)('retire %s', (_name, html) => {
    const out = sanitizeStepHtml(html);
    const root = parse(out);
    expect(root.querySelector('script, iframe, svg, style, form, button')).toBeNull();
    for (const el of root.querySelectorAll('*')) {
      expect([...el.attributes].filter((a) => a.name.startsWith('on'))).toEqual([]);
      expect(el.getAttribute('href') ?? '').not.toMatch(/^(javascript|data):/i);
    }
    expect(out).not.toContain('pwn');
  });

  it("retire un champ de saisie qui n'est pas une case à cocher, sans décaler les autres", () => {
    const out = sanitizeStepHtml(
      '<input type="text" value="x"><input type="checkbox"><input type="CHECKBOX"><input>',
    );
    expect(parse(out).querySelectorAll('input')).toHaveLength(2);
  });

  it('ne garde que color, background-color et text-align dans style', () => {
    const out = sanitizeStepHtml(
      '<p style="color: rgb(250, 0, 0); position: fixed; background-color: url(https://x.test/a.png); text-align: center">a</p>',
    );
    const p = parse(out).querySelector('p');
    expect(p?.getAttribute('style')).toBe('color: rgb(250, 0, 0); text-align: center');
  });

  it("retire l'attribut style quand plus aucune déclaration n'est sûre", () => {
    const out = sanitizeStepHtml('<p style="position: fixed; color: expression(alert(1))">a</p>');
    expect(parse(out).querySelector('p')?.hasAttribute('style')).toBe(false);
  });

  it("ne garde que les classes de l'application, pas celles qui détourneraient son interface", () => {
    const out = sanitizeStepHtml('<div class="fixed inset-0 quest-block z-50">a</div>');
    expect(parse(out).querySelector('div')?.className).toBe('quest-block');
  });

  it('ne garde que les liens http(s)', () => {
    const out = sanitizeStepHtml(
      '<a href="https://a.test/x">a</a><a href="ftp://a.test/x">b</a><a href="/relatif">c</a>',
    );
    const hrefs = [...parse(out).querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['https://a.test/x', null, null]);
  });
});

describe('sanitizeStepHtml : balisage réel du serveur', () => {
  it("conserve classes, cases à cocher, couleurs et images d'une étape de quête", () => {
    const root = parse(sanitizeStepHtml(QUEST_STEP_HTML));
    expect(root.querySelector('div.quest-block')).not.toBeNull();
    expect(root.querySelector('span.tag-quest')).not.toBeNull();
    expect(root.querySelector('span.tag-monster img')?.getAttribute('src')).toBe(
      'https://example.com/images/monster.png',
    );
    expect(root.querySelectorAll('input[type="checkbox"]')).toHaveLength(3);
    expect(root.querySelector('span[style]')?.getAttribute('style')).toBe('color: rgb(250, 0, 0)');
  });

  it('conserve les classes de taille des images', () => {
    const root = parse(sanitizeStepHtml(IMAGES_HTML));
    expect([...root.querySelectorAll('img')].map((i) => i.className)).toEqual([
      'img-large',
      'img-small',
      '',
    ]);
    expect(root.querySelector('p')?.getAttribute('style')).toBe('text-align: center');
  });

  it('garde le lien externe et le texte du lien', () => {
    const a = parse(sanitizeStepHtml(EXTERNAL_LINK_HTML)).querySelector('a');
    expect(a?.getAttribute('href')).toBe('https://example.com/page?level=1');
    expect(a?.textContent).toContain('example.com');
  });
});

describe('sanitizeStepHtml : titre des blocs de quête', () => {
  it('garde le nom et le statut de la quête pour afficher son titre', () => {
    const block = parse(sanitizeStepHtml(QUEST_STEP_HTML)).querySelector('.quest-block');
    expect(block?.getAttribute('data-quest-name')).toBe('Quête de test');
    expect(block?.getAttribute('data-quest-status')).toBe('in_progress');
  });

  it('rend un nom de quête hostile comme du texte', () => {
    const name = '<img src=x onerror=window.pwn=1><b>x</b>';
    const block = document.createElement('div');
    block.innerHTML = sanitizeStepHtml(
      `<div class="quest-block" questname="${name.replaceAll('"', '&quot;')}"><p>ok</p></div>`,
    );
    addQuestTitles(block, (status) => status);
    expect(block.querySelector('.quest-title')?.textContent).toBe(name);
    expect(block.querySelector('.quest-title')?.children).toHaveLength(1);
    expect(block.querySelector('img, b')).toBeNull();
  });

  it('ignore un statut inconnu et ces attributs hors bloc de quête', () => {
    const root = parse(
      sanitizeStepHtml(
        '<div class="quest-block" questname="Q" status="x"></div>' +
          '<p questname="Q" status="end" data-quest-name="Z"></p>',
      ),
    );
    expect(root.querySelector('.quest-block')?.hasAttribute('data-quest-status')).toBe(false);
    expect(root.querySelector('p')?.attributes).toHaveLength(0);
  });
});
