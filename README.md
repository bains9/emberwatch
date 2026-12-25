# Emberwatch

A small living world that keeps going whether or not you look. Five realms fight over a stained-glass map. You are the Warden of the one keep between them and the Waste. One real hour is a day there, so a real day is a month and twelve real days are a year.

**[Play it in your browser](https://bains9.github.io/emberwatch/)**, or run it on your own computer.

![The map as a stained-glass window, with a letter waiting for an answer beside it](docs/emberwatch.png)

## In your browser

The website keeps your world in your own browser and sends it nowhere. There are two speeds: the slow world described here, which goes on while you're away, and a quick one, where ten seconds is a day and time waits while the page is hidden or shut. Save a copy now and then, since clearing the browser's data takes the world with it.

## On your own computer

Here nothing clears your world, and a wall screen can show it. Nothing to install but [Node](https://nodejs.org) (made and tested on Node 24). Download or clone this folder, and in it:

```
node server.mjs
```

Then open http://localhost:4870. Your own world is made the first time. The world lives in `data/world.json`, with three rotating copies beside it. If the PC is off, the missed days are played out when it starts again. `node server.mjs --new` puts the world away, without deleting it, and begins another.

## How it plays

- **Ravens** bring letters, two or three on most days. An unanswered one is taken as the answer shown under it.
- **Quests** are rolled on 2d10 plus the party's skill. Two tens always succeed and two ones always fail. The best companion counts in full, the others for half.
- **The keep** is built up with coin. Friendly realms (+40 regard) stand with you.
- **The Long Night** comes once a year, on 13 Longnight. Three watches are rolled and two must hold. It is harder with each one a Warden holds, so every Warden falls in the end. How many can you hold? The next Warden starts fresh, and finds the stones, the chronicle and the names on the stair.
- **Away for a while?** Leave the keys with the steward (The keep, at the bottom).

## On the wall

```powershell
node server.mjs --lan
```

This opens it to the home network and prints three addresses, each with a key. The window and beacon key can only look; the play key can give orders. Windows may ask whether to let Node through the firewall: private networks only. The keys are in `data/keys.json`; delete that file for new ones. Traffic is plain HTTP, so keep it to the home network.

**Home Assistant dashboard:** add a Webpage card with the window address. This works when the dashboard itself is opened over `http://`; a browser refuses it inside an `https://` page.

**Home Assistant sensor:** Emberwatch never holds a Home Assistant token and never controls anything. Home Assistant can read the beacon, and what it does with that is up to you:

```yaml
rest:
  - resource: http://THIS-PC:4870/api/beacon
    headers:
      x-ember-key: THE-LOOK-KEY
    scan_interval: 300
    sensor:
      - name: Emberwatch beacon
        value_template: "{{ value_json.state }}"
        json_attributes: [ravens, quests_waiting, companions_home, wars, days_to_long_night, hold_percent]
```

`state` is `calm`, `war`, `raven`, `long-night` or `out`. A lamp that glows amber on `raven` is a good first automation.

## Working on it

- `npm test` runs the rules over 80 five-year worlds, the server's doors, and the website's way of keeping a world.
- `node test/balance.mjs` shows how worlds go over many seeds, for tuning.
- `node test/old-world.mjs 21 545 4000` makes a well-worn test world in `data/try`. Run the server on it with `EMBERWATCH_DATA=data/try`, `EMBERWATCH_DAY_MS=4000` and another `PORT`. It never touches the real one.
- `?hour=22` on either page shows it by the light of that hour.

- `npm run site` makes the website in `site` from the same files. Every push to `main` is tested and then published by `.github/workflows/site.yml`.

To take a world from the website to your own computer, save a copy there and put it in `data/world.json` while the server is stopped.

`public/engine` is the rules, with no clock and no screen in it. `public/js/browser.js` keeps the website's world and `server.mjs` keeps the one on a PC, both through `public/engine/keeper.js`. `public/js/glass.js` draws the window.

## Fonts

Grenze Gotisch and Alegreya Sans, both under the SIL Open Font License. Their licences are beside them in `public/fonts`.
