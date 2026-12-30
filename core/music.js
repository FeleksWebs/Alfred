'use strict';
// Where the music comes from: YouTube in the browser (the normal way) or Spotify. Pure: nothing is opened here.
const PLACES = [['youtube', 'YouTube in the browser'], ['spotify', 'Spotify']];
const KIND = 'jazz|rock|pop|metal|classical|techno|house|trance|lo-?fi|hip hop|rap|reggae|blues|country|folk|soul|funk|disco|piano|guitar|ambient|chill|chillout|relaxing|study|workout|gym|k-?pop|electronic|dance|drum (?:and|n|&) bass|dnb|d&b|dubstep|indie|punk|opera|bossa nova|synthwave|focus|sleep|80s|90s';
const BROWSERS = ['firefox', 'chrome', 'msedge', 'brave', 'opera'];
const polite = t => String(t || '').toLowerCase().replace(/[.!?]+$/, '').replace(/^(?:alfred,? )?(?:please |can you |could you |would you )*(?:please )?/, '').replace(/,? (?:please|for me|alfred|now)$/, '').trim();

/** "play some jazz", "put on some music" -> { what }; "use Spotify for music", "I use YouTube for music" -> { place }; else null */
function ask(text) {
  const q = polite(text); let m;
  if (/\b(?:not|don't|dont|never|stop)\b/.test(q)) { m = q.match(/^i (?:do not|don't|dont|never) use (?:spotify|youtube)(?: for (?:my )?music)?,?\s+(?:but (?:i use |use )?|i use |use )(?:firefox |chrome )?(youtube|spotify)\b/); return m ? { place: m[1] } : null; }
  if ((m = q.match(/^(?:i (?:always )?(?:use|listen on)|use|play) (?:firefox )?(youtube|spotify)(?: in firefox)? for (?:my |the |playing )?music$/) || q.match(/^(?:(?:play|get) my music|my music (?:is|comes)) (?:on|from|in) (youtube|spotify)$/))) return { place: m[1] };
  if (/^(?:play|put on|start)(?: me)?(?: some| my| a bit of| the)? (?:music|songs?|tunes?)$|^put(?: me)? (?:some|a bit of) (?:music|songs?|tunes?)(?: on)?$|^put(?: me)?(?: some| my| a bit of| the)? (?:music|songs?|tunes?) on$/.test(q)) return { what: '' };
  const any = `(?:(?!(?:the|my|a|an|this|that) (?:music|songs?|beats|tunes?)(?: on)?$)(?:[a-z0-9&'-]+ ){1,4}(?:music|songs?|beats|tunes?))`;
  if ((m = q.match(new RegExp(`^(?:play|put on)(?: me)?(?: some| a bit of)? ((?:[a-z0-9&'-]+ ){0,3}(?:${KIND})(?: music| songs?| beats| tunes?)?|${any})$`))) || (m = q.match(new RegExp(`^put(?: me)?(?: some| a bit of)? ((?:[a-z0-9&'-]+ ){0,3}(?:${KIND})(?: music| songs?| beats| tunes?)?|${any}) on$`))) || (m = q.match(new RegExp(`^put(?: me)?(?: some| a bit of)? (${any})$`)))) return { what: m[1] };
  if ((m = q.match(/^(?:play|put on)(?: me)?(?: my| the| a)? ((?:[a-z0-9&'-]+ ){1,3})playlist$|^put(?: me)?(?: my| the| a)? ((?:[a-z0-9&'-]+ ){1,3})playlist(?: on)?$/))) return { what: (m[1] || m[2]) + 'playlist' };
  return null;
}
const page = what => what ? `https://www.youtube.com/results?search_query=${encodeURIComponent(/\b(?:music|songs?|beats|tunes?|mix|playlist)\b/.test(what) ? what : what + ' music')}` : 'https://www.youtube.com/';
/** The browser window that shows YouTube, one with a video open first */
function window(list) { const l = list.filter(w => BROWSERS.includes(w.app) && /\byoutube\b/i.test(w.title)); return l.find(w => playing(w.title)) || l[0] || null; }
/** "Some song - YouTube - Firefox": a video is open, not only the first page or a search */
const playing = title => { const t = String(title || '').replace(/^\(\d+\)\s*/, ''); return /^\S.* [-\u2013\u2014] YouTube\b/i.test(t) && !/^(?:youtube|home|history|subscriptions|library) [-\u2013\u2014]/i.test(t); };
/** Is this open YouTube video already the kind of music he asked for? */
function same(title, what) {
  if (!playing(title)) return false;
  const words = String(what || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w.length > 1 && !/^(?:music|songs?|beats|tunes?|mix|playlist|some|the|my|of)$/.test(w));
  if (!words.length) return true;
  const hay = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  return words.every(w => hay.includes(w) || hay.replace(/ /g, '').includes(w));
}
/** The search for long videos (over 20 minutes) */
const long = what => `https://www.youtube.com/results?search_query=${encodeURIComponent(!what ? 'music mix' : /\b(?:music|songs?|beats|tunes?|mix|playlist)\b/.test(what) ? what : what + ' music')}&sp=EgIYAg%253D%253D&hl=en`;
const secs = t => { const m = String(t || '').match(/^\d+(?::\d\d){1,2}$/); return m ? m[0].split(':').reduce((a, x) => a * 60 + +x, 0) : 0; };
const count = t => { const m = String(t || '').replace(/,/g, '').match(/^([\d.]+)\s*([KMB])?/i); return m ? Math.round(m[1] * ({ k: 1e3, m: 1e6, b: 1e9 }[(m[2] || '').toLowerCase()] || 1)) : 0; };
/** The videos in the page of results: [{ id, title, secs, views }] */
function videos(html) {
  const m = String(html || '').match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/); if (!m) return []; let d; try { d = JSON.parse(m[1]); } catch { return []; }
  const out = [], seen = new Set(), look = x => { if (!x || typeof x !== 'object') return; const v = x.videoRenderer; if (v && /^[\w-]{11}$/.test(v.videoId) && !seen.has(v.videoId)) { seen.add(v.videoId); out.push({ id: v.videoId, title: (v.title?.runs || []).map(r => r.text).join('') || v.title?.simpleText || '', secs: secs(v.lengthText?.simpleText), views: count(v.viewCountText?.simpleText) }); } for (const k in x) look(x[k]); };
  look(d); return out;
}
/** Long (half an hour or more) with the most viewers; not one of the last ones he had */
function best(list, last = []) { const l = list.filter(v => v.secs >= 1800 && v.views > 0).sort((a, b) => b.views - a.views); return l.find(v => !last.includes(v.id)) || l[0] || null; }
const watch = id => `https://www.youtube.com/watch?v=${id}`;
const lasts = v => { const h = Math.round(v.secs / 3600); return v.secs < 5400 ? `${Math.round(v.secs / 60)} minutes` : `about ${h} hours`; };
module.exports = { long, videos, best, watch, lasts, ask, page, window, playing, same, PLACES };
