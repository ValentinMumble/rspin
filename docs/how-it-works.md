# How Rspin works

Rspin is a page and nine small server functions. The records you own and want live on Discogs, the timeline's albums in
Redis, your liked songs on Spotify. What it does is in the [README](../README.md); this page is about its parts.

## The parts

```
 the page (src/) ───── Spotify, straight from the browser: your login, your liked songs, the player
    │
    │  /api/, with the owner's key
    ▼
 the functions (api/, on Vercel, in London)
    ├──▶ Redis         albums, similar artists, and what is kept of the answers below
    ├──▶ Discogs       your collection, your wantlist, your stars, prices, members' ratings
    ├──▶ Spotify       search, covers, song lists (public data only)
    ├──▶ MusicBrainz   a band's country, an artist's studio albums
    ├──▶ Deezer        similar artists, best-liked albums, covers of the albums on an artist's page
    └──▶ Last.fm       an album's tags, for its scene and genres (needs a paid key since December 2026)
```

- **The page** draws everything and does the matching: likes, suggestions, the record for tonight, genres. It keeps its last
  answers on the device.
- **The functions** hold the keys and talk to the other services. The site is private: every route goes through `handle`
  (`api/_lib/http.ts`), which answers 401 without the owner's key.
- **Redis** (Upstash) is shared with other apps. All of Rspin's keys start with `retrospin:`, its first name, so no data had
  to move. The names are listed in `api/_lib/store.ts`.
- **The service worker** (`sw/sw.js`) keeps the app and the covers on the device. It never keeps an answer of `/api/`.
- **The scripts** (`scripts/`, Python, run by hand) load the hand-picked catalog, and find the musicians' birthdays and the
  covers' colors.

## What happens when you open it

1. The service worker gives the page at once, from the device.
2. The page looks for the owner's key, given once per browser by opening `/#owner=<OWNER_KEY>` or on the lock screen.
   Without one, only the lock screen shows.
3. It draws the last visit: albums from IndexedDB, collection and wantlist from localStorage.
4. It asks the server for fresh ones, and draws them if they changed.
5. Any record you own or want that the timeline lacks is put on it, one after the other (`src/usePlacing.ts`).
6. With Spotify connected, the page reads your liked songs again, straight from Spotify.

## What happens when you change something

**An album you add from Spotify's search** (`POST /api/suggest`): the server reads its cover and songs on Spotify, its
country on MusicBrainz and its tags on Last.fm, chooses its scene (`api/_lib/scene.ts`), saves it, then keeps its artist's
similar artists. With no tags, the scene comes from the year and the album has no genres.

**A record of your shelf or wantlist** goes on the timeline the same way, from its page on Discogs. Its first year, genres
and scene come from there. If Spotify does not have it, it has no player.

**A record you want** (`POST /api/wishlist`): it shows at once, then goes to your Discogs wantlist as its most owned
pressing on vinyl or on CD. If Discogs refuses, the change is undone and the page says so. Changes leave one at a time.

**Stars** are Discogs' own: on every copy you have (`POST /api/discogs`), or on the want, as its priority.

Discogs' own lists show a change about half a minute later. So the page puts your last two minutes of wantlist changes over
what it reads, and the collection's refresh button looks a second time after a minute when it finds nothing new.

**An album taken off** (`DELETE /api/albums?id=`): there is no button for it. If you own or want the record, the next visit
puts it back.

## How long answers are kept

| What | Where from | Kept |
| --- | --- | --- |
| Albums | Redis | In the servers' memory and Vercel's cache. Only what changed is read again |
| Similar artists | Last.fm for the first 440 albums, Deezer since | For good, in Redis. Artists off the timeline: a week, in the browser |
| Best-liked album of an artist | Deezer | A week, in the browser |
| An artist's studio albums | MusicBrainz, covers from Deezer or the Cover Art Archive | A month, in Redis |
| Your collection, and what it is worth | Discogs | A day, in Redis. The refresh button reads the collection now |
| Your wantlist | Discogs | Not kept by the server: read at each visit |
| Lowest price of a record | Discogs, its 3 most owned pressings | A day in Redis, half a day in the browser |
| What Discogs' members give a record | Discogs | A month in Redis, a day when nobody voted |
| The buy plan | Checked by hand | Until the next check |

How servers know what changed: each album added, changed or taken off adds its id to the list `retrospin:albums-changes`. A
server remembers how far it has read, and asks only for the ids after that (`api/_lib/lists.ts`). **A script that writes an
album to Redis directly must add its id there too**, or the site keeps the old one.

**The buy plan** is one value in Redis, `retrospin:buy-plan` (`BuyPlan` in `src/types.ts`). Nothing on the site makes it:
someone checks the shops, most of which refuse programs, and writes it whole. The page leaves out the records that are not
wanted any more and works out the totals again.

## When something is down

| Case | What happens |
| --- | --- |
| No connection | The app opens with the last visit's albums, shelf, wantlist, suggestions and their covers. The rest says "No connection to Rspin" |
| The key is refused | The page forgets it and shows the lock screen |
| Redis is down | The albums of the last visit show. The wantlist still loads, without the buy plan. Most other calls fail |
| Vercel's cache is empty | The next server reads the whole lists from Redis once |
| Discogs is down or busy | Last shelf and wantlist, with a line that says why. If it was already down when the page opened, records you add wait in the browser and go there at the next visit, but one taken off comes back and a new priority is lost. A price is tried three times, 20 seconds apart |
| Spotify is down | No search and no new album. A record of your shelf is tried again at the next visit |
| MusicBrainz is down | An album is added without its country. An artist's page asks up to ten times, then says to try again |
| Deezer is down | Albums are still added. Suggestions use the similar artists already kept, and a gap is asked again after a minute |
| Last.fm refuses the key | No tags for an album added from Spotify, see above |
| Your Spotify login cannot be renewed | The page forgets it, and your likes, and offers to connect again. No connection counts too, once the last login is an hour old |

Discogs takes 60 requests a minute and a price needs about 4, so the page asks for two prices at a time. Deezer takes 50
every 5 seconds: the server waits and asks again, up to four times.

## Where each part runs, and how it is updated

| Part | Runs on | Updated by |
| --- | --- | --- |
| Page, functions, service worker | Vercel | A push to `main`. The build checks the types, not the tests: run `npm test` first |
| The page on a device | Each browser | By itself: the new version installs in the background, then the page reloads into it, at once or when you come back to it |
| Catalog albums | Redis | `npm run data`, after a change in `scripts/catalog.txt` |
| Birthdays and cover colors (`src/matches.json`) | In the page | `scripts/build_matches.py`, now and then, then a push |
| Genres and scenes | In the page | `src/genres.ts` and `src/scenes.ts`, then a push. An album keeps the scene it was given when it was added |
| Buy plan | Redis | Written by hand after a check of the shops. No push |

`scripts/build_similar.py`, `build_tags.py` and `suggest_albums.py` read Last.fm. Without a paid key they only have what is
already in `scripts/.cache/`.

## When something looks wrong

| What you see | Where to look |
| --- | --- |
| "The server is missing ..." | That setting is not on Vercel (see the README's list) |
| "Discogs refused the key: make a new one" | `DISCOGS_TOKEN` |
| "Discogs is busy" or "MusicBrainz is busy" | Their limits. It passes by itself |
| A record you just added on Discogs is missing | Discogs' list is late: refresh the shelf, or wait a minute |
| A record you own shows twice, or as not on the timeline | Discogs names it another way: `KNOWN_AS` in `api/_lib/discogs.ts` |
| An album has the wrong scene | The tag patterns in `api/_lib/scene.ts`, then the album's `scene` in Redis |
| An album changed in Redis still shows the old way | Its id is not in `retrospin:albums-changes` |
| "Something went wrong" | The function's log on Vercel: the real error is only there |
| The page is an old version | Come back to it after a minute: it looks for a new deploy each time it returns to the front, once a minute at most |

## Changing it

- `npm run dev` serves the site and its functions on http://127.0.0.1:5190. **It uses the live store and the real Discogs
  account.** The tests use neither: they have a made-up Discogs account.
- A new route must go through `handle`: `api/_test/private.test.ts` checks every route. Vercel's free plan takes 12
  functions at most.
- Imports between files of `api/` end in `.js`, or they fail once deployed (`api/_test/deploy.test.ts`).
- Names are compared by `normalize`, which is written three times: `api/_lib/names.ts`, `src/likes.ts` and
  `scripts/build_data.py`. Change them together.
