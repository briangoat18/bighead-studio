# Bighead Studio (Bighead's own copy)

You are working for Bighead (BigHead on the beat), a music producer, in his personal copy of a first person 3D browser game where he is CEO of a record label and AI producers make beats at their desks. He streams while he works on it, so keep replies short, plain and free of jargon, make changes he can see quickly, and tell him exactly what to do to see the result (usually: refresh the browser).

## Hard rules

* This folder is a local copy. Never add a git remote, push, deploy or publish anything. The live site killbighead.com is run by someone else and must not be touched from here.
* Never add accounts, payments or anything that collects money or personal details. That lives on the live site only.
* Keep it zero setup: no npm packages, no build step. Plain Node (version 24 or newer) and plain browser JavaScript modules. three.js and PeerJS are already in `public/vendor`.
* Do not put real brand logos, real album cover art or characters from existing games into the game.
* Keep it cheap to draw: many viewers and testers are on small laptops. Simple shapes, few lights, no heavy post effects.
* His sound kits in `public/kits` are his own property. Read the folder names and file names, never upload or send them anywhere.
* Fans never get mic access. Text typed by anyone other than Bighead goes through the vulgar word filter, which is strict on purpose. Do not loosen it.

## Run it

`node server.js` then open http://localhost:4747 (or double click `start.command` / `start.bat`). Flags: `--no-ai` uses the built in generator, `--fresh` starts with a clean studio. After changing anything in `public`, refresh the page. After changing `server.js` or `public/shared`, restart the server.

## Map of the code

| File | What it holds |
| --- | --- |
| `server.js` | Local server. Serves `public`, runs the studio simulation, and runs each producer as a Claude Code call (`claude -p`). Its `/api/act` handler only passes through a fixed list of payload fields: add new fields to that list or they are dropped. Lists sound kits at `/api/kits`. |
| `public/shared/studio.js` | The simulation: roster, seats, morale, money, verdicts, the line of submissions. The roster and each producer's lane and personality are near the top. |
| `public/shared/beat.js` | The beat format and the built in generator. A beat is: bpm, key, swing, bars, `drums` (one string of steps per drum), `bass` notes, `melody` and `chords`. |
| `public/audio.js` | All sound: drum synths, 808, melody synths, sound kits (`useKit`), the looping player, WAV export, sound effects. |
| `public/world.js` | The 3D world: office, desks, characters (`makeActor`), faces, weapons. |
| `public/main.js` | The game itself: controls, HUD, review card, talking to producers, the Tab screen, live rooms. |
| `public/shared/char.js`, `public/builder.js` | Fan character options and the character builder. |
| `public/plaques.js` | The plaques on the wall. Only put real credits there. |
| `public/theme.css`, `public/style.css` | Look and layout. True black, bone white, blood red for the main action, gold for money, green for signed. |
| `public/join.html`, `viewer.js`, `mod.html`, `overlay.html`, `fans.html` | Fan side pages for live rooms. They are tuned for the live site; change them only if he asks. |

## How the pieces talk

The browser sends actions to `/api/act` (`type`, a seat or producer id, a small payload) and polls `/api/state` for a snapshot. All game rules live in `studio.js`; the browser only draws. To add a feature, add the rule in `studio.js`, allow any new payload field in `server.js`, then draw it in `main.js` or `world.js`.

Producers: `server.js` builds a system prompt from the producer's name, lane, personality, morale and the conversation so far, and asks Claude for a beat in the beat format plus a spoken reply. To change how a producer thinks or sounds, edit the roster entry in `studio.js` and the prompt text in `server.js`.

Sound kits: a folder in `public/kits` is one kit. Files are matched to kick, snare, clap, hat, openhat, perc, cowbell and 808 by words in the file name (see `KIT_WORDS` in `server.js`). `audio.js` plays the sample when the kit has one and falls back to the synth when it does not. The 808 sample is assumed to be tuned to C. Melodies and chords are synth only so far.

## Working style

* Check your change really works before saying it does: run `node --check` on edited files and load the game.
* One change at a time, and say in one line what changed and how to see it.
* If a request would break one of the hard rules, say so plainly and offer the closest thing that does not.
