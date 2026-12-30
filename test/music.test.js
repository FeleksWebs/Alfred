'use strict';
const test = require('node:test'), assert = require('node:assert'), M = require('../core/music');
test('what he asks for', () => {
  for (const [t, what] of [['play some music', ''], ['Alfred, put on some music please', ''], ['play some jazz', 'jazz'], ['play me some relaxing piano music', 'relaxing piano music'], ['put on some lofi beats', 'lofi beats']]) assert.deepStrictEqual(M.ask(t), { what }, t);
  for (const [t, place] of [['use Spotify for music', 'spotify'], ['I use YouTube for music', 'youtube'], ["I don't use Spotify for music, I use Firefox YouTube", 'youtube']]) assert.deepStrictEqual(M.ask(t), { place }, t);
  for (const t of ['play chess', "don't play music", 'play the recording', 'what music do I like', 'put on the kettle', 'play the last email', 'I like jazz', 'play a game']) assert.strictEqual(M.ask(t), null, t);
});
test('the page and the window', () => {
  assert.match(M.page('jazz'), /search_query=jazz%20music$/); assert.match(M.page('piano music'), /=piano%20music$/); assert.equal(M.page(''), 'https://www.youtube.com/');
  const l = [{ app: 'notepad', title: 'youtube ideas' }, { app: 'firefox', title: 'YouTube \u2014 Mozilla Firefox' }, { app: 'firefox', title: '(3) Rain on a roof - YouTube \u2014 Mozilla Firefox' }];
  assert.equal(M.window(l), l[2]); assert.equal(M.window(l.slice(0, 2)), l[1]); assert.equal(M.window(l.slice(0, 1)), null);
});

test('a long video with many viewers', () => {
  const v = (videoId, title, len, views) => ({ videoRenderer: { videoId, title: { runs: [{ text: title }] }, lengthText: { simpleText: len }, viewCountText: { simpleText: views } } });
  const html = `<script>var ytInitialData = ${JSON.stringify({ a: [{ b: v('aaaaaaaaaaa', 'Short', '4:10', '90,000,000 views') }, v('bbbbbbbbbbb', 'Long; one', '3:02:11', '12,345,678 views'), v('ccccccccccc', 'Longer', '10:00:00', '1.2M views'), { videoRenderer: { videoId: 'ddddddddddd', title: {}, viewCountText: { simpleText: '900 watching' } } }] })};</script>`;
  const l = M.videos(html); assert.equal(l.length, 4); assert.equal(M.best(l).id, 'bbbbbbbbbbb'); assert.equal(M.best(l, ['bbbbbbbbbbb']).id, 'ccccccccccc');
  assert.equal(M.lasts(l[1]), 'about 3 hours'); assert.deepStrictEqual(M.videos('nothing'), []); assert.equal(M.best([]), null);
  assert.deepStrictEqual(M.ask('play jazz music'), { what: 'jazz music' }); assert.deepStrictEqual(M.ask('play some dnb'), { what: 'dnb' });
});
