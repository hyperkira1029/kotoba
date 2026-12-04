// The phone's own voices (free, work offline once installed in iOS settings).
import { db } from './store.js';

const LANG = { ja: ['ja-JP', 'ja'], zh: ['zh-CN', 'zh'] };
let voices = [];
function refresh() { try { voices = speechSynthesis.getVoices() || []; } catch (e) { voices = []; } }
if (typeof speechSynthesis !== 'undefined') { refresh(); speechSynthesis.onvoiceschanged = refresh; }

function pick(lang) {
  if (!voices.length) refresh();
  const [full, short] = LANG[lang];
  const list = voices.filter((v) => v.lang.replace('_', '-') === full);
  const any = list.length ? list : voices.filter((v) => v.lang.toLowerCase().startsWith(short) && !/TW|HK/i.test(v.lang));
  // prefer the better quality voices iOS offers ("Enhanced" / "Premium")
  return any.find((v) => /premium|enhanced|ปรับปรุง/i.test(v.name)) || any[0] || null;
}

export const supported = () => typeof speechSynthesis !== 'undefined';
export const hasVoice = (lang) => supported() && !!pick(lang);

export function speak(text, lang, slow = false) {
  if (!supported()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LANG[lang][0];
  const v = pick(lang); if (v) u.voice = v;
  u.rate = (db().rate || 0.9) * (slow ? 0.6 : 1);
  speechSynthesis.speak(u);
}
