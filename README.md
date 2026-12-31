# Bighead Studio

You are the CEO of a record label. Eight producers sit at their desks making
beats. Walk the floor in first person, listen in, sign the hits, send back the
misses, yell at them on your mic, slap the slow ones and crash out on the bad
ones with whatever is on the weapon wall.

The producers are real Claude agents. Each one has a name, a lane and a
personality. They write every drum hit, 808 note and melody themselves, and
when you talk to them they answer back out loud, in character, and rework the
beat.

## Start it

1. Install Node.js (free) from https://nodejs.org if you do not have it.
2. Mac: double click `start.command`. Windows: double click `start.bat`.
   Or in a terminal, from this folder:

```bash
node server.js
```

3. The game opens at http://localhost:4747. Use Chrome or Edge. Voice does not
   work in Safari or Firefox.

Nothing else to install.

## Real AI producers

If Claude Code is installed and logged in on the computer, the producers run on
your own Claude login. Nothing to configure.

1. Install Claude Code: https://claude.com/claude-code
2. Open a terminal, type `claude` once and log in.
3. Start Bighead Studio. The top right corner says "Claude agents live".

If Claude Code is not there, the studio still works. It falls back to a built
in beat generator and canned replies, and the corner says "Backup generator".

## Talking to them (the mic)

Walk up to a producer and hold V. Talk. Let go. What you said shows on screen,
goes to that producer's Claude agent, and a few seconds later they answer out
loud in their own voice. If you asked for a change, or just told them it was
trash, they go rework the beat.

* The first time, Chrome asks to use the microphone. Click Allow.
* Hold V while looking at nobody and you talk to whoever is closest. From the
  lobby, with nobody nearby, you address the whole floor and everybody
  reworks their beat.
* The music ducks while you talk and while they answer, so the stream hears
  both sides.
* They remember the conversation. Keep going at one and they get defensive,
  beg, clap back or rage quit, depending on who they are and their morale.
* F opens a text box if you would rather type.
* N turns the producer voices off and on.

## Controls

| Key | What it does |
| --- | --- |
| W A S D | Walk |
| Shift | Run |
| Mouse | Look around |
| E | Inspect the beat of the producer you are looking at, or take a weapon off the wall |
| Hold V | Talk on your mic |
| F | Type to them instead |
| Click or Space | Slap, or use the weapon in your hand |
| 0 | Back to fists |
| 1 2 3 4 | Rubber chicken, baseball bat, frying pan, pink slip blaster (grab each from the wall first) |
| B | Keep the producer, scrap the beat, make them start a different one |
| X then Y | Fire the polite way |
| Tab | Roster and the vault of signed beats |
| M | Mute the desk speakers |
| N | Mute producer voices |
| P | Graphics: high or fast |
| K | Pay when a producer asks (raise, counter offer, strike) |
| 5 | Air horn, once you buy it |
| L on a beat sheet | Play the beat for the whole floor |
| T on a beat sheet | Save a full song version (takes about half a minute) |
| [ | Clip recorder on or off |
| C | Save the last moments as a clip |
| H | Change your skin tone |
| Esc | Free the mouse |

On the beat sheet: Space plays, A signs it, R sends it back, hold V to talk,
F types notes, G saves MIDI, W saves a WAV, E goes back to the floor.

## How the floor works

* You start in the lobby. The weapon wall (the Crash Out Kit) is on your left
  and the door to the studio floor is straight ahead.
* A green light on a desk means cooking. Gold means a beat is ready and the
  producer turns around and waves you over.
* Walk near a desk and you hear that beat out of their speakers. While they
  are still working you only hear the parts that are done so far: drums
  first, then the 808, then the melody.
* Slap a producer who is still cooking and they rush it out.
* The rubber chicken is a slap with a squeak. The bat, the pan and the
  blaster send them flying out of the chair, which fires them. The blaster
  works from across the room.
* Point a weapon at somebody and they get nervous.
* Morale drops when you slap, yell or send beats back. At zero they quit.
* Fire somebody and everyone else on the floor gets nervous and speeds up.
  A new hire drops into the empty desk a few seconds later.
* New hires ride the elevator up and walk to their desk.
* The Human Resources board in the lobby keeps score.

## The CEO office

The door at the end of the neon wall in the lobby leads to your office. Things
you can use in there, and around the building, by looking at them and pressing E:

* **The tin on your desk.** Pop a zyn. One or two and you move a little
  faster. Three and the room spins for a while.
* **The arcade machine.** A real game of pong against the machine, first to 5.
  W and S or the mouse to move, E to walk away.
* **The gold speaker.** Plays the beats you signed, one after another.
* **The vending machine in the lobby.** Cheese puffs, with crumbs.

## Money, the store and the album run

Every beat you sign pays the label. Firing costs severance, and knocking someone out costs legal fees. The laptop on your desk in the CEO office is the store: gear that makes everyone cook faster, a pizza party, an air horn, a solid gold bat and disco lights. From the same laptop you can start an **album run** (10 minutes to sign 6 beats, with a grade, a tracklist card and one tape file with every track) or pull up a **stream recap card** to save and post.

## Goals and the rival label

The first goal is 6 signed beats, and every goal after that is 10 more. Each goal pays a bonus. Nobody tries to poach your producers until the first goal is done. Halfway through each later goal the boss of Graveyard Shift Records walks in for a short cut scene (Enter skips it), and poaching picks up after that.

## Things that happen on their own

Every few minutes something comes up: a rival label tries to poach a producer, someone asks for a raise, a rapper shows up wanting a certain style (the next signed beat in that style pays double), or the fire alarm makes everyone rush. Fire three people inside four minutes and the floor goes on strike. Press K to pay when there is a price on the banner, or wait it out and take the consequences.

Producers remember what you did to them and to the people around them, and they bring it up when you talk. Each one also has a rival on the floor they love to trash.

## Around the studio floor

* **Water station** on the bar by the door, and the cooler on the wall: press E to fill a cup and drink. Water also calms the room down after too many zyns.
* **Lounge couches** in the middle of the floor: press E to sit, look around with the mouse, and press E on the tin on the table for a zyn. Move to get up.
* **Typing instead of talking:** press F on a producer, type, press Enter. The game says your line out loud in a computer voice and the producer answers. Hold V still works for the real mic.

## Two modes: AI producers and fan mode

Press Tab and pick one under "Who is at the desks".

- **AI producers:** the normal game. Claude agents make the beats. Use it for testing, solo play and regular segments.
- **Fan mode:** the staff steps out and a live room opens. Desks stay empty until fans join through the join link and send in their own beats (free, or paid seats).

Switching back brings the staff back exactly as they were, with their beats, mood and memory. A fan still at a desk stays until judged.

## Viewer beats

Viewers can send Bighead their own beats (MP3 or WAV, bounced from FL Studio or anything else) however he likes, for example Discord or email. To bring them into the game:

1. Press Tab and click **Import beat files**, or drag the files onto the game window.
2. Name files like `viewername - beat title.mp3` so the producer gets the right name.
3. Each file becomes a viewer sitting at a desk with their beat ready. Click **Start viewer round** to send the staff home and fill the desks with viewers at once.

Sign it, send it home, or fire them like anyone else. The Tab screen keeps a scoreboard of every viewer and what happened to them. Imported files live in memory only, so they are gone after a reload.

## Live room: viewers join from their own browser

1. Press Tab and click **Open live room**. You get a five character room code and a join link. Put the link in chat.
2. A viewer opens the link, types a producer name and beat title, picks their MP3 or WAV (up to 20 MB) and sends it. The file goes straight from their browser to the game.
3. They take the next open desk. Their page tells them when they are seated and what the verdict was.

The room lives in the open game tab. Reloading the game closes it, so open a new room and share the new link. Needs internet. The connection is set up through the free public PeerJS service; files are not stored anywhere.

### What the fan sees

Once let in, the fan's page turns into a 3D seat in the studio. They get a walk in cut scene to their desk, then sit with their own monitor in front of them. They can drag to look around and see the other fans, and they see Bighead (with a very big head) walking the floor wherever he really is in the game. They have no mic. They type short lines, or tap quick ones, and the text shows over their head in Bighead's game. Hits land on their screen. If Bighead signs their beat they keep the desk and can send another one. If he sends them home or fires them, they get a verdict screen.

All fan text, producer names and beat titles go through a strict filter (`public/shared/clean.js`). Anything vulgar, including disguised spellings, shows as `****`.

### Reviewing a fan's beat

Walk up to the desk and press E. A fan's file never plays by itself: press PLAY (or Space). You can pause and resume, jump back to the start, skip 10 seconds either way (arrow keys), scrub, click the waveform to jump, and set the volume. The song plays once.

### YouTube links

A fan can paste a YouTube link in place of a file. It plays as video on the review screen with the same controls, using YouTube's own embedded player. Videos whose owner blocks embedding will not play.

### Paid seats

On the Tab screen, type a **Seat price** and paste a **Payment link** (a Stripe payment link, PayPal.me, Cash App or similar that belongs to you). Viewers then see the price and a pay button before they can send, and type the name or email they paid with. Each one waits at the door on the Tab screen until you or a mod checks the payment and clicks **Paid, let in** or **Turn away**. The game does not take or verify money itself. Set the price to 0 to make seats free again.

### The queue and the mod page

The Tab screen shows three lists under Viewer beats: who is **at the door** waiting on payment, who is **in line for a desk** (in order), and the **verdicts** so far.

To let a mod run the door, click **Copy mod link** on the Tab screen and send it to them privately. Their page shows the same lists live and has the Paid, let in and Turn away buttons, so they can check PayPal while the stream goes on. Anyone with that link can let people in, and it stops working when the room closes.

## Office toys

The intercom on your desk calls any producer into your office to stand in front of the desk. Yell at them, hit them, then look at them and press R to send them back to work. The hoop by the door is for shooting around: press E at the rack to pick up a ball, aim the crosshair at the rim or the red square, and click to shoot.

## Twitch chat

Press Tab, type your channel name at the bottom and press Connect. No login and no key, it only reads chat. Once it is live:

* `!hire` puts a viewer in the hiring line. The next empty desk goes to them under their name.
* `!sign` or `!fire` while you have a beat sheet open counts as a vote, shown on the sheet.

You can also start the game with `?twitch=yourchannel` on the end of the address.

## Clips

Press [ to turn on the clip recorder. It records the game picture and sound in the background and keeps only the last half minute or so. Press C and that moment lands in your Downloads folder as a video file. It is off until you turn it on because it costs some frame rate.

## Your plaques

The plaques come from one file, `public/plaques.js`. Open it in any text
editor to change titles, artists and the award line, or to add more. The first
five hang in the office and the rest go up on the studio floor. Each plaque
draws its own cover tile. To show a real cover, put a picture you have the
rights to use in `public/covers` and write its file name on that plaque's
`image` line.

## Getting beats into GarageBand, FL Studio or Logic

Every beat you sign is saved in the `vault` folder as a MIDI file. Drag the
`.mid` file into GarageBand (or any music app) and each part lands on its own
track: drums, 808, melody and chords. Swap in your own sounds from there.

You can also press G on any beat sheet for the MIDI, or W for a WAV of exactly
what you heard in the game.

## Options

```bash
node server.js --no-ai
```
Skips Claude and uses the backup generator.

```bash
node server.js --fresh
```
Starts over with a brand new roster.

```bash
WORK_SECONDS=40 node server.js
```
How long a beat takes to cook. The default is 75 seconds.

```bash
BEAT_MODEL=sonnet node server.js
```
Which Claude model the producers use. The default is haiku, which is fast.
Sonnet writes better beats and funnier comebacks but is slower.

Change the name on the wall by opening
`http://localhost:4747/?label=YOUR LABEL NAME` once.

## Streaming it

* Add the browser window as a Window Capture in OBS, and capture desktop
  audio so chat hears the beats and the producers talking back.
* Press F11 in the browser for full screen.
* Graphics start in fast mode, which runs smoothly on a laptop. P switches to
  high (glow and a sharper picture). If the frame rate drops, the game steps
  itself back down.
* Wear headphones, or the mic will pick the beats up while you hold V.

## Putting it on a website

The `public` folder also runs with no server at all. Upload just that folder
to any static host (GitHub Pages, Netlify) and it plays in the browser with the
backup generator and canned replies, so there is no AI bill for visitors.

## Accounts (optional, for the public site)

The `backend` folder is a small accounts server for the public site. It is not needed to play from this folder.

It keeps fan accounts (email and password), the studio owner's live room, and who is in line. With it on, only the owner's account can open a live session, fans sign in once and are remembered for 90 days, each fan's record (signed, sent home, fired) follows them, and a reload of the owner's game tab brings the same room back while fans reconnect on their own.

It has nothing to install: Node 24 with its built in web server and SQLite. Settings are environment variables: `ADMIN_EMAILS` (who may run sessions), `DATA_DIR` (where the database file lives, on a persistent volume), and `ALLOWED_ORIGINS`. The site finds the server through `LIVE_API` in `public/account.js`. Payments are still checked by hand.
