# Bighead Studio: your own copy

This folder is the whole game. It runs on your computer, it is yours to change, and nothing you do here can touch killbighead.com. The live site is a separate copy that only Brian can update.

## What each one is for

| | This folder (your copy) | killbighead.com (the live site) |
| --- | --- | --- |
| Use it for | The stream segment: you, the AI producers, your Claude building things live | Fan submissions after the segment |
| Who changes it | You and your Claude | Brian |
| AI producers | Yes, they run on your Claude login | No, the site uses the built in generator |
| Your sound kits | Yes | No |
| Fan accounts, paid seats, leaderboard | No | Yes |

So the flow on stream is: play and build in your copy, then tell chat to go to killbighead.com, open the site yourself, log in, and open a room there for submissions.

## Start the game

1. Install Node.js (free): https://nodejs.org
2. Mac: double click `start.command`. Windows: double click `start.bat`.
3. The game opens at http://localhost:4747. Use Chrome or Edge so the mic works.

## Turn on the real AI producers

1. Install Claude Code: https://claude.com/claude-code
2. Open a terminal, type `claude` once and log in with your own account.
3. Start the game again. The top right corner says "AI producers live".

Each producer is its own Claude agent. They write every drum hit, 808 and melody, and when you hold V and talk, they answer out loud and rework the beat. Without Claude Code the game still runs on a built in generator.

## Change the game with your Claude

1. Open the Claude desktop app (or type `claude` in a terminal) and point it at this folder.
2. Tell it what you want in plain words. Some things to try on stream:
   * "Add a new producer named Dex who only makes plugg beats and talks back a lot."
   * "Make the baseball bat send them flying across the room."
   * "Put a gold chain on my character."
   * "Add a new weapon to the wall: a folding chair."
   * "Make the producers scared of me when morale is low."
3. Refresh the game in the browser to see the change. If Claude changed `server.js`, close the game window in the terminal and start it again.

Your Claude reads `CLAUDE.md` in this folder first, so it already knows how the game is put together and what to leave alone.

If something breaks, tell your Claude "that broke it, undo that". Keeping a spare copy of this folder before a big change is a good habit.

## Add your own sound kits

1. Open the `public/kits` folder.
2. Make a folder named after your kit and drop in one shot samples.
3. Name each file with what it is: kick, snare, clap, hat, open hat, perc, cowbell or 808. Example: `BH Kick 03.wav`.
4. Refresh the game, press Tab, and pick your kit under "Sound kit".

Quicker way: press Tab, press "Load your own kit" and pick the sample files. That works on killbighead.com too, for you and for any fan, and lasts until the page is closed.

The producers then build their beats out of your drums and your 808. Tune the 808 sample to C. Melodies and chords still come from the built in synths for now; ask your Claude to add sampled melodies if you want them.

Your kits never leave your computer.

## Keep what they make

Press Tab for the vault. Every signed beat is saved in the `vault` folder as a MIDI file you can drag straight into FL Studio, and you can save WAV loops and full song versions from the beat sheet.

## Good to know

* Everything here stays local. There is no upload step and no link to the live site.
* If you build something in your copy that you want on killbighead.com, send the folder or the idea to Brian and he will move it over.
* The full list of keys and features is in `README.md`.
