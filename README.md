# 📀 Rspin

A horizontal timeline of rock records, from Elvis Presley's first LP (1956) to today, and the records its owner has and
wants. The site is private: it opens only with its owner's key. Scroll, drag or use the arrow keys to travel through the
years. The covers turn as they pass, Cover Flow style. Click a record to read a
short note about it, play it with the Spotify player and open its page on Discogs.

You can filter by scene, by the band's country, by name, and, once you connect Spotify, show only the artists from
your liked songs. Click an artist's name to see all their studio albums. The Galaxy view links similar records, and the
Genres view ranks the genres with the most records (or the most liked ones) and explores one: its records, the genres
around it, and its popular albums that are not on the timeline yet.

The Records view has three parts:
- **Shelf:** the owner's Discogs collection in Cover Flow (the vinyl or the CD sliding out of its cover, covers up to
  2,000 px), as spines or as a grid, with a letter bar to jump along it, a record for tonight with its link to today
  (a birthday, a song about Monday or midnight, the cover's color, a fact), rolled again with the dice, others to play
  after it, the records whose birthday is this week and what Discogs thinks the shelf is worth. The owner's stars on a
  record are Discogs' own. Owned records carry a small vinyl or CD on their cover everywhere.
- **Hunt:** the records you want, picked from your liked songs or found on Spotify as you type, each with a search on
  Discogs (sellers in France), Leboncoin, Momox, Vinted and Fnac, Discogs' lowest price worldwide, and a priority from
  one to five stars. Two sleeves mean it is wanted on vinyl and on CD. The owner's buy plan groups the cheapest copies
  found by shop, with totals, from a dated check of the shops.
- **Discover:** the records to get next: the ones that go with the records you gave 4 or 5 stars on Discogs (with your
  hunt while nothing has stars), or with any record you search for, in rows or on a map, then the albums you miss by
  the artists you love most. The first row has the best rated ones by Discogs' members, and a menu sorts every row by
  rating or year.

An album's page and the map's cards show what Discogs' members give a record, and how many voted.

While the site is open, any record in their Discogs collection or wantlist that the timeline lacks is added
to it, with its first year and genres from Discogs.

On phones the views are on a dock at the bottom. A slider (a button on phones) makes the covers larger. The round
colour button changes the look: a small music machine, a hi-fi, a blue record sleeve, a listening room, or plain
colours and fonts.

![The timeline around 1979](docs/screenshots/timeline.webp)

| An album | The galaxy | A genre | Records |
| --- | --- | --- | --- |
| ![NEU!'s first album, with its note, genres and Spotify player](docs/screenshots/album.webp) | ![Every record on rings by year, similar records close together](docs/screenshots/galaxy.webp) | ![The krautrock page of the Genres view](docs/screenshots/genres.webp) | ![Wished records with similar ones around them](docs/screenshots/wishlist.webp) |

## How it works

[How it works](docs/how-it-works.md): the parts and the services they ask (Discogs, Spotify, MusicBrainz, Deezer), what
happens when something changes or is down, and how each part is updated.

## Run it

```bash
npm install
npm run dev
```

`npm run dev` serves the site and its API on http://127.0.0.1:5190 (Spotify does not accept `localhost` as a login
address), with the variables of `.env.local` (`vercel env pull .env.local`). It reads and writes the live store.
`npm test` checks the wishlist against a fake Discogs account, never the real one.

## Environment variables

| Name | Used by | What |
| --- | --- | --- |
| `VITE_SPOTIFY_CLIENT_ID` | page | Spotify app client ID, for the login button |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | API, data scripts | Spotify app access for search and album details |
| `LASTFM_API_KEY` | API, data scripts | Last.fm tags (scene and genres). A key needs Last.fm Pro since December 2026 |
| `DISCOGS_TOKEN` | API | The owner's personal key (Discogs, Settings, Developers), for their wishlist, the records they own and used prices. Optional |
| `OWNER_KEY` | API | Any long random string (`openssl rand -hex 24`): the key that opens the site |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | API, seed script | Added by Vercel when the Upstash Redis store is connected |

For the login, add `http://127.0.0.1:5190/` and the deployed address (with the trailing slash) to the Spotify app's
Redirect URIs. Spotify apps in development mode only accept the owner and the users added in "User Management".

## Keyboard

| Key | Action |
| --- | --- |
| Left / Right | Move along the timeline, or to the previous / next album when one is open |
| Page Up / Page Down | Move by a screen |
| Home / End | Jump to the start / end |
| / | Search |
| Esc | Close the album, or turn the lights back on |

## The hand-picked catalog

`scripts/catalog.txt` holds the hand-picked albums, one per line as `year | artist | title | scene | note`. Optional
extra columns: `q:<text>` changes the Spotify search, `id:<album id>` picks an exact Spotify album, `c:<XX>` sets the
country. To load it into Redis (Python 3, standard library only):

```bash
SPOTIFY_ENV_FILE=<file with SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET> npm run data
```

`scripts/build_data.py` fetches each album from Spotify and MusicBrainz (answers cached in `scripts/.cache/`), then
`scripts/seed_redis.py` adds or updates the catalog albums in Redis and removes the ones that left the catalog.
Albums added from the site are left alone. Last, `scripts/build_tags.py` gives every album without tags
its Last.fm tags (the env file must also hold `LASTFM_API_KEY`). `scripts/suggest_albums.py` lists popular albums
missing from the catalog, scene by scene, from Last.fm listeners.

`scripts/build_matches.py` writes `src/matches.json`, the musicians' birthdays (Wikidata) and the covers' main colors for
the record for tonight. Run it again now and then, for the albums added since.

Which tags count as genres (and which spellings are the same genre) is decided in the page, in `src/genres.ts`, so
it changes without touching the data.

Scenes (the colors) are defined in `src/scenes.ts`, the era bands in `src/eras.ts`, the themes in `src/themes.ts`.
