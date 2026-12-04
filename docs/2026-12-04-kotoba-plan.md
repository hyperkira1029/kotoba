# Kotoba v0.1 Implementation Plan

**Goal:** offline iPhone PWA for Japanese (Minna L1–5, kanji N5, reading, listening) and Mandarin (tones → words → sentences, typed pinyin).
**Architecture:** static files in `web/`, ES modules, hash router, no build. Pure logic modules tested with `node --test`.
**Spec:** `docs/2026-12-04-kotoba-design.md`

## Files (web/)
- `index.html`, `manifest.webmanifest`, `sw.js` (precache list + `VERSION`), `icons/`
- `css/app.css` — tokens on `:root`, `[data-theme=dark]`
- `js/app.js` — router `#/jp`, `#/jp/lesson/1`, `#/jp/kanji`, `#/jp/read`, `#/jp/listen/<mode>`, `#/zh`, `#/zh/<stage>`, `#/stats`; theme
- `js/store.js` — `load()`, `save()`, `get(path)`, `logAnswer(ok)`, `exportJson()`, `importJson(text)`
- `js/srs.js` — `grade(card, ok, now) -> card`, `isDue(card, now)`, `pickSession(ids, state, now, nNew, max)`
- `js/pinyin.js` — `toMarks('ni3') -> 'nǐ'`, `check(input, ['ni3','hao3']) -> {ok, spelling, tones:[bool]}`
- `js/furigana.js` — `toRuby(s)`, `toPlain(s)`, `toKana(s)`
- `js/speech.js` — `speak(text, lang)`, `hasVoice(lang)`, rate from store
- `js/quiz.js` — `runQuiz(el, items, {title, onDone})`; item types `choice`, `order`, `pinyin`, `tone`
- `js/jp.js`, `js/zh.js`, `js/stats.js` — screens
- `data/jp-lessons.js`, `data/jp-kanji.js`, `data/jp-reading.js`, `data/jp-listen.js`, `data/zh.js`

## Tasks
1. Scaffold folder, git, icon (tools/make_icon.py), CHANGELOG, CLAUDE.md.
2. Pure modules + tests (`tests/*.test.mjs`): pinyin (marks/numbers/ü/v/neutral, tone vs spelling), furigana, srs.
3. Shell: html, css (light/dark, safe areas, bottom tabs), router, store, speech, sw, manifest.
4. Quiz engine + Japanese screens + data.
5. Chinese screens + data.
6. Stats/settings/backup.
7. Test at iPhone size in a browser (all screens, quizzes, theme, offline cache), fix, commit.

## Review focus
- Pinyin typed with spaces / no spaces / capitals / `v` for ü / neutral tone without number.
- Phone with no Japanese / Chinese voice installed → Thai hint, app still usable.
- First open offline after install → everything cached (precache list complete).
- Corrupt / old backup file on import → refused with a message, current data kept.
- Very long Thai text / small iPhone (375 px) → no horizontal scroll.
