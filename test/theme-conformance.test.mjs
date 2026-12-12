import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('root and docs publishing sources stay identical',()=>{
  for(const path of ['index.html','site.css','site.js','sitemap.xml']) assert.equal(read(path),read('docs/'+path),path);
});

test('the canonical Skunkworks design system loads before product styles',()=>{
  const page=read('index.html');
  const tokens=page.indexOf('brand.skunkworks.africa/tokens.css');
  const components=page.indexOf('brand.skunkworks.africa/components.css');
  const product=page.indexOf('href="/site.css"');
  assert.ok(tokens>0 && components>tokens && product>components);
  for(const token of ['var(--sk-bg)','var(--sk-text)','var(--sk-border)','var(--sk-action)']) assert.ok(read('site.css').includes(token),token);
});

test('the product shell has accessible global navigation and a learning route',()=>{
  const page=read('index.html');
  assert.match(page,/aria-label="Primary"/);
  assert.match(page,/href="\/learn\/"/);
  assert.match(page,/href="#main"/);
  assert.match(page,/data-theme-toggle/);
});

test('responsive and reduced-motion behavior are present',()=>{
  const css=read('site.css');
  assert.match(css,/@media\(max-width:780px\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css,/overflow:auto/);
});

test('theme preference remains explicit and optional',()=>{
  const script=read('site.js');
  assert.match(script,/localStorage\.getItem\('sk-theme'\)/);
  assert.match(script,/root\.dataset\.theme/);
  assert.doesNotMatch(script,/matchMedia/);
});

test('capability claims distinguish live reads from preview work',()=>{
  const page=read('index.html');
  assert.match(page,/Available now/);
  assert.match(page,/Prototype/);
  assert.match(page,/No production Azure changes/);
});
