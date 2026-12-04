# Kotoba — design (approved 2026-12-04)

## Why
The user can read hiragana / katakana and is starting Minna no Nihongo (lesson 1), and is a total beginner in Mandarin.
They want one iPhone web app to study both, also at work where the internet is bad.

## Goals (v0.1)
- iPhone web app (PWA, Add to Home Screen), works fully offline after the first open.
- Light / dark switch (default follows the phone).
- Japanese tab: lessons 1–5 in Minna order (Thai grammar summary, vocabulary, exercises written new — never copied from the book),
  kanji N5 flashcards (~40, spaced review), reading practice (kanji + furigana, tap to hide / show),
  listening (hear a line → choose the reply / the Thai meaning / put the words in order), speed control.
- Chinese tab: pinyin guide, tone drill (hear → pick tone 1–4), syllables → words (~60) → sentences, typed pinyin
  (`ni3` or `nǐ`), feedback says whether the tone or the spelling is wrong.
- Stats + settings: streak, counts, speech speed, voice help, backup export / import.
- All text in Thai, meanings in Thai.

## Non-goals
No server, no accounts, no paid voices, no copying the textbook's text. No HSK lessons yet (next versions add lessons 6–50 / HSK1 lessons).

## Approaches
1. **Plain static PWA (HTML + JS modules, no build) on GitHub Pages** — chosen: offline via service worker, free, easy to extend.
2. Electron like the user's other programs — rejected, does not run on iPhone.
3. claude.ai artifact page — rejected, no offline use.
4. React / Vite — rejected, needs a build step for no gain.

## Decisions
- Voice: the phone's own speech (`speechSynthesis`, ja-JP / zh-CN), free and offline. Japanese is spoken from the kana reading (more accurate than letting the voice guess kanji).
- Furigana notation in data: `{漢字|かんじ}`.
- Progress in `localStorage` (`kotoba.v1`), backup = JSON file.
- Web root = `Source/web/`; publish = push that folder to the `gh-pages` branch of the user's GitHub repo.
- Icon: Adobe-style "Kt", teal #2DD4BF on #032421.
