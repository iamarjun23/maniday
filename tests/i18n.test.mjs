// npm test  (Node 23.6+ runs the TypeScript module directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tr, href, switchLocale, accent, plainText, localePaths } from '../src/shared/lib/i18n.ts';

test('Kannada falls back to English when blank', () => {
  assert.equal(tr({ en: 'Home', kn: 'ಮುಖಪುಟ' }, 'kn'), 'ಮುಖಪುಟ');
  assert.equal(tr({ en: 'Home', kn: '  ' }, 'kn'), 'Home');
  assert.equal(tr({ en: 'Home' }, 'kn'), 'Home');
  assert.equal(tr({ en: 'Home', kn: 'ಮುಖಪುಟ' }, 'en'), 'Home');
  assert.equal(tr(undefined, 'en'), '');
  assert.equal(tr('plain', 'kn'), 'plain');
});

test('internal links get /kn on Kannada pages; others are left alone', () => {
  assert.equal(href('/', 'kn'), '/kn');
  assert.equal(href('/contact?service=walls', 'kn'), '/kn/contact?service=walls');
  assert.equal(href('/services', 'en'), '/services');
  assert.equal(href('https://wa.me/91', 'kn'), 'https://wa.me/91');
  assert.equal(href('//cdn.example.com/x', 'kn'), '//cdn.example.com/x');
  assert.equal(href('#courses', 'kn'), '#courses');
});

test('language switch maps a page to its twin', () => {
  assert.equal(switchLocale('/services', 'kn'), '/kn/services');
  assert.equal(switchLocale('/kn/services', 'en'), '/services');
  assert.equal(switchLocale('/kn', 'en'), '/');
  assert.equal(switchLocale('/', 'kn'), '/kn');
  assert.equal(switchLocale('/knowledge', 'en'), '/knowledge');
});

test('asterisks become gold italics, everything else is escaped', () => {
  assert.equal(accent('Your *plot.*'), 'Your <em>plot.</em>');
  assert.equal(accent('Line one\nline *two*'), 'Line one<br>line <em>two</em>');
  assert.equal(accent('<script>alert(1)</script> & *"x"*'), '&lt;script&gt;alert(1)&lt;/script&gt; &amp; <em>&quot;x&quot;</em>');
  assert.equal(accent('a * b'), 'a * b');
  assert.equal(plainText('The Site-Ready *Engineer*'), 'The Site-Ready Engineer');
});

test('word split numbers the words across the accent', () => {
  const html = accent('Built *with* care', { words: true });
  assert.equal((html.match(/class="w"/g) || []).length, 3);
  assert.match(html, /--wi:2/);
  assert.match(html, /<em><span class="w" style="--wi:1"><span>with<\/span><\/span><\/em>/);
});

test('Kannada pages exist only when switched on', () => {
  assert.deepEqual(localePaths(false).map(p => p.props.locale), ['en']);
  assert.deepEqual(localePaths(true).map(p => p.params.locale), [undefined, 'kn']);
});
