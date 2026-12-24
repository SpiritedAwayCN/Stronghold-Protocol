// SP_E2E=1 CHROME_PATH=... node --test test/ui/reg-shop.e2e.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHROME, hasChrome } from '../e2e/client.mjs';

test('regulation shop without theme files keeps labels, badges and bonds inside their cards',
  { skip: process.env.SP_E2E !== '1' || !hasChrome(), timeout: 60000 }, async () => {
    const { startServer } = await import('../../server/index.js');
    const puppeteer = (await import('puppeteer-core')).default;
    const server = await startServer({ port: 0, host: '127.0.0.1', quiet: true, studio: false, assetIndex: false });
    let browser;
    try {
      browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(server.url + '/dev/game-mock.html?shot=1&render=fallback&phase=PREP&version=regulation');
      await page.waitForFunction(() => !!globalThis.__MOCK__);
      await page.evaluate(async () => {
        const { data } = await import('/js/data.js');
        const values = { local: { groups: {} } };
        for (const name of ['config', 'stages', 'chess', 'items', 'bonds', 'garrisons', 'effects', 'backups']) {
          values[name] = await (await fetch('/data/versions/act3autochess-v3_1_1/' + name + '.json')).json();
        }
        data.setContent({ id: 'act3autochess@V3_1_1', values });
        globalThis.__MOCK__.mutate(({ priv }) => {
          Object.assign(priv, { funds: 999, board: [], temp: [], hand: [] });
          // Two bonds, three bonds, long Chinese and Latin names, long equipment name.
          priv.shop.slots = ['chess_char_1_09_a', 'chess_char_5_08_a', 'chess_char_5_14_a', 'chess_char_2_09_a', 'chess_item_3_14_e_a']
            .map(id => ({ id, kind: id.startsWith('chess_item') ? 'item' : 'chess', price: 3, basePrice: 3, sold: false }));
        });
      });
      await page.waitForFunction(() => document.querySelector('.shopbar--reg')?.textContent.includes('伊比利亚骨刺刀'));
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of [[844, 390], [1920, 1080]]) {
        await page.setViewport({ width, height });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const checks = await page.$$eval('.shopbar--reg .scard--plain', cards => cards.map(card => {
          const rect = card.getBoundingClientRect();
          const box = selector => card.querySelector(selector).getBoundingClientRect();
          const title = card.querySelector('.scard__name');
          const name = title.getBoundingClientRect();
          const rows = [...card.querySelectorAll('.scard__bond')];
          const top = box('.scard__tierbox');
          const price = box('.scard__cost');
          const bounds = [...card.querySelectorAll('.scard__tierbox, .scard__cost, .scard__name, .scard__itemart, .scard__bond, .bglyph')];
          return {
            inside: bounds.every(n => {
              const b = n.getBoundingClientRect();
              return b.width > 0 && b.height > 0 && b.top >= rect.top && b.bottom <= rect.bottom && b.left >= rect.left && b.right <= rect.right;
            }),
            distinct: top.right <= price.left && top.bottom < name.top && price.bottom < name.top &&
              rows.every(n => n.getBoundingClientRect().bottom <= name.top && n.getBoundingClientRect().top > top.bottom),
            fits: title.scrollWidth <= title.clientWidth && rows.every(n => n.lastElementChild.scrollWidth <= n.lastElementChild.clientWidth),
            count: rows.length,
          };
        }));
        assert.deepEqual(checks.map(x => x.count), [2, 3, 2, 2, 0]);
        assert.ok(checks.every(x => x.inside && x.distinct && x.fits), width + ' ' + JSON.stringify(checks));
      }
      await page.click('.scard--plain[data-shop-slot="1"]');
      await page.waitForSelector('.scard--plain .scard__confirm');
      assert.ok(await page.$eval('.scard--plain.is-armed', card =>
        card.querySelector('.scard__confirm').getBoundingClientRect().bottom <= card.querySelector('.scard__bonds').getBoundingClientRect().top));
      assert.deepEqual(errors, []);
    } finally {
      try { await browser?.close(); } finally { await server.close(); }
    }
  });
