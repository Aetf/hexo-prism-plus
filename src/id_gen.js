'use strict'

const crypto = require('crypto');

/**
 * The id of a code block, eight hex digits of a digest of the page the block is on, its index,
 * its options and its code.
 *
 * `page` is the page's source path relative to the source directory, so the id does not depend
 * on where the site is checked out. `index` tells apart the blocks of one page that share their
 * options and code: it is the number of such blocks that come before this one on the page (see
 * `nextIndex`). The same input gives the same id on every run, whatever order the pages render
 * in, and two blocks of one page differ in at least one part of the input.
 *
 * @param {string} page
 * @param {number} index
 * @param {string[]} args
 * @param {string} code
 * @returns {string}
 */
module.exports.blockId = (page, index, args, code) => crypto.createHash('sha256')
    .update(JSON.stringify([page, index, args, code]))
    .digest('hex')
    .slice(0, 8);

/**
 * The index of the next block with these options and code in one render of a page, counted in
 * `counts`, which holds one render's blocks and starts empty.
 *
 * @param {Map<string, number>} counts
 * @param {string[]} args
 * @param {string} code
 * @returns {number}
 */
module.exports.nextIndex = (counts, args, code) => {
    const key = JSON.stringify([args, code]);
    const index = counts.get(key) ?? 0;
    counts.set(key, index + 1);
    return index;
}
