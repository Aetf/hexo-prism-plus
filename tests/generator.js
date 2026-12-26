'use strict';

const test = require('ava');
const { getHexo } = require('./helpers');

const pathFn = require('path');
const fs = require('fs/promises');
const { tmpdir } = require('os');

const config = {
    highlight: { enable: false },
    prism: { enable: false },
    prism_plus: { enable: true },
};

const block = lang => '```' + lang + '\nx\n```\n';

// cpp extends c, which extends clike; c and javascript share clike, and markup is shared between
// a post and a page. Each page brings a language that no other file does.
const files = {
    '_posts/a.md': block('javascript'),
    '_posts/b.md': block('cpp') + block('python'),
    '_posts/c.md': block('c'),
    'about/index.md': block('markup') + block('sql'),
    'links/index.md': block('php') + block('bash'),
};

/**
 * Generate the site in a fresh hexo that loads its files in the given order, and return its
 * prism bundle.
 */
async function buildBundle(order) {
    const td = await fs.mkdtemp(pathFn.join(tmpdir(), 'hexo-prism-plus-'));
    try {
        const hexo = await getHexo(td, config);
        // hexo renders no markdown by itself, and would copy each file as it is
        hexo.extend.renderer.register('md', 'html', data => data.text, true);
        await hexo.loadPlugin(require.resolve('../src'));
        for (const source of order) {
            const file = pathFn.join(hexo.source_dir, source);
            await fs.mkdir(pathFn.dirname(file), { recursive: true });
            await fs.writeFile(file, files[source]);
            await hexo.load();
        }

        const chunks = [];
        for await (const chunk of hexo.route.get('assets/prism-bundle.js')) {
            chunks.push(Buffer.from(chunk));
        }
        return Buffer.concat(chunks).toString();
    } finally {
        await fs.rm(td, { recursive: true });
    }
}

const languages = bundle => [...bundle.matchAll(/^\/\* components\/prism-(.+)\.min\.js \*\/$/gm)].map(m => m[1]);

test('the prism bundle does not depend on the order files load in', async t => {
    const sources = Object.keys(files);
    const first = await buildBundle(sources);
    const second = await buildBundle([...sources].reverse());

    t.is(second, first);
});

test('a language the prism bundle holds for several files comes once, after those it extends', async t => {
    const langs = languages(await buildBundle(Object.keys(files)));

    t.is(new Set(langs).size, langs.length);
    for (const [base, extended] of [['clike', 'javascript'], ['clike', 'c'], ['c', 'cpp'], ['markup', 'php']]) {
        t.true(langs.includes(base));
        t.true(langs.indexOf(base) < langs.indexOf(extended), `${base} before ${extended}`);
    }
});
