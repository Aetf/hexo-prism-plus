'use strict';

const test = require('ava');
const { getHexo } = require('./helpers');

const pathFn = require('path');
const fs = require('fs/promises');
const { tmpdir } = require('os');

const config = {
    highlight: { enable: false },
    prism: { enable: false },
    code_dir: 'test_code',
    prism_plus: { enable: true },
};

const included = 'int main() {\n    return 0;\n}\n';
const block = '```python\nprint(1)\n```';

// One site: a block repeated on a page, a block shared between pages, the same block with other
// options, and a file included twice.
const pages = {
    '_posts/a.md': [
        block,
        block,
        '```python\nprint(2)\n```',
        '{% includecode main.cpp clike %}',
        '{% includecode main.cpp clike %}',
    ].join('\n\n'),
    '_posts/b.md': block,
    'about/index.md': '```python lineno=true\nprint(1)\n```',
};

/**
 * Render every page of the site in a fresh checkout and hexo, in the given order, and return
 * the code block ids of each page in the order they appear on it.
 */
async function renderSite(order) {
    const td = await fs.mkdtemp(pathFn.join(tmpdir(), 'hexo-prism-plus-'));
    try {
        const hexo = await getHexo(td, config);
        await hexo.loadPlugin(require.resolve('../src'));
        await fs.mkdir(pathFn.join(hexo.source_dir, 'test_code'), { recursive: true });
        await fs.writeFile(pathFn.join(hexo.source_dir, 'test_code', 'main.cpp'), included);

        const ids = {};
        for (const source of order) {
            const full_source = pathFn.join(hexo.source_dir, source);
            const rendered = await hexo.post.render(full_source, { source, full_source, content: pages[source] });
            ids[source] = [...rendered.content.matchAll(/<code id="([^"]+)"/g)].map(m => m[1]);
        }
        return ids;
    } finally {
        await fs.rm(td, { recursive: true });
    }
}

test('code block ids do not depend on the order pages render in', async t => {
    const sources = Object.keys(pages);
    const first = await renderSite(sources);
    const second = await renderSite([...sources].reverse());

    t.is(first['_posts/a.md'].length, 5);
    t.deepEqual(second, first);
});

test('code block ids are unique across the pages that list them', async t => {
    const ids = Object.values(await renderSite(Object.keys(pages))).flat();

    t.is(new Set(ids).size, ids.length);
});
