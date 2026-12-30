#!/usr/bin/env python3
"""Write src/matches.json: the musicians' birthdays and the covers' main colors, for the record for tonight.

    python3 scripts/build_matches.py

Reads the albums from the live site (with OWNER_KEY from .env.local), birthdays from Wikidata (by Spotify artist id, no key), and covers from
Spotify's image server. Needs Pillow. Answers are cached in scripts/.cache/matches.json, so running it again
after adding albums only asks for the new ones. Only covers with one clear color are kept.
"""
import colorsys
import io
import json
import time
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache" / "matches.json"
OUT = HERE.parent / "src" / "matches.json"
AGENT = {"User-Agent": "rspin/0.1 (https://rspin.vumble.dev)"}
BATCH = 40

# Which Wikidata item is each Spotify artist, then the band's members and the people who say they are in it.
# Small questions: one that also asks for the birthdays times out.
ARTISTS = "SELECT ?id ?artist WHERE { VALUES ?id { %s } ?artist wdt:P1902 ?id }"
MEMBERS = [
    "SELECT ?artist ?who WHERE { VALUES ?artist { %s } ?artist wdt:P527 ?who }",
    "SELECT ?artist ?who WHERE { VALUES ?artist { %s } ?who wdt:P463 ?artist }",
]
ENTITIES = "https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels|claims&languages=en|mul&ids="
HUMAN = "Q5"
TO_THE_DAY = 11


def read(url, data=None, timeout=25, headers=AGENT):
    with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=timeout) as answer:
        return answer.read()


def owner_key():
    lines = (HERE.parent / ".env.local").read_text().splitlines()
    return next(line.split("=", 1)[1].strip("\"' ") for line in lines if line.startswith("OWNER_KEY="))


def patient(url, data=None):
    for wait in (5, None):
        try:
            return json.loads(read(url, data))
        except Exception as error:  # busy: a pause, then once more
            if wait is None:
                raise
            print("Wikidata is slow:", error)
            time.sleep(wait)


def ask(query, values):
    """Pairs of values, without the address in front of Wikidata's items."""
    data = urllib.parse.urlencode({"query": query % " ".join(values), "format": "json"}).encode()
    answer = patient("https://query.wikidata.org/sparql", data)
    names = answer["head"]["vars"]
    return [[row[name]["value"].rsplit("/", 1)[-1] for name in names] for row in answer["results"]["bindings"]]


def best(entity, claim):
    """The preferred statements' values, else the normal ones."""
    said = [one for one in entity.get("claims", {}).get(claim, []) if one["mainsnak"]["snaktype"] == "value"]
    preferred = [one for one in said if one["rank"] == "preferred"]
    return [one["mainsnak"]["datavalue"]["value"] for one in preferred or said if one["rank"] != "deprecated"]


def day(entity, claim):
    exact = [time["time"][1:11] for time in best(entity, claim) if time["precision"] == TO_THE_DAY]
    return exact[0] if exact else None


def person_of(entity):
    """[name, born, died or None], None for a band or someone whose birthday isn't known."""
    labels = entity.get("labels", {})
    name = labels.get("en") or labels.get("mul")
    born = day(entity, "P569")
    if not name or not born or all(kind["id"] != HUMAN for kind in best(entity, "P31")):
        return None
    return [name["value"], born, day(entity, "P570")]


def musicians(ids):
    """{artist id: [[name, born, died or None, True when the artist is that person]]}, None when it did not answer."""
    try:
        spotify = {}
        for one, artist in ask(ARTISTS, [f'"{one}"' for one in ids]):
            spotify.setdefault(artist, one)
        artists = [f"wd:{artist}" for artist in spotify]
        pairs = [[artist, artist] for artist in spotify]
        for query in MEMBERS if artists else []:
            pairs += ask(query, artists)
        items = sorted({who for _, who in pairs if who.startswith("Q")})
        people = {}
        for at in range(0, len(items), 50):
            answer = patient(ENTITIES.replace("|", "%7C") + "%7C".join(items[at : at + 50]))
            people.update({who: person_of(entity) for who, entity in answer["entities"].items()})
    except Exception as error:
        print("No answer for", len(ids), "artists:", error)
        return None
    found = {one: [] for one in ids}
    for artist, who in pairs:
        person = people.get(who)
        theirs = found[spotify[artist]]
        if person and all(person[0] != other[0] for other in theirs):
            theirs.append([*person, artist == who])
    return found


def name_of(red, green, blue):
    hue, saturation, light = colorsys.rgb_to_hsv(red / 255, green / 255, blue / 255)
    hue *= 360
    if light < 0.2:
        return "black"
    if saturation < 0.2:
        return "white" if saturation < 0.12 and light > 0.85 else "grey"
    for name, end in (("red", 15), ("orange", 42), ("yellow", 68), ("green", 165), ("blue", 255), ("purple", 295), ("pink", 340)):
        if hue < end:
            return name
    return "red"


def color_of(cover):
    try:
        small = cover.replace("ab67616d00001e02", "ab67616d00004851")
        image = Image.open(io.BytesIO(read(small))).convert("RGB").resize((24, 24))
    except Exception as error:
        print("No color for", cover, error)
        return cover, None
    pixels = image.tobytes()
    names = Counter(name_of(*pixels[at : at + 3]) for at in range(0, len(pixels), 3))
    [(name, count)] = names.most_common(1)
    return cover, name if count * 2 > names.total() else "mixed"


def main():
    private = {**AGENT, "Authorization": f"Bearer {owner_key()}"}
    albums = json.loads(read("https://rspin.vumble.dev/api/albums", headers=private))["albums"]
    known = json.loads(CACHE.read_text()) if CACHE.exists() else {"people": {}, "colors": {}}
    people, colors = known["people"], known["colors"]
    spotify = [(album["id"], album["spotify"]) for album in albums if album["spotify"]]
    ids = sorted({one for _, details in spotify for one in details["artistIds"]} - people.keys())
    with ThreadPoolExecutor(3) as pool:
        for found in pool.map(musicians, [ids[at : at + BATCH] for at in range(0, len(ids), BATCH)]):
            people.update(found or {})
    covers = sorted({details["coverSmall"] for _, details in spotify if details["coverSmall"]} - colors.keys())
    with ThreadPoolExecutor(8) as pool:
        colors.update({cover: color for cover, color in pool.map(color_of, covers) if color})
    CACHE.parent.mkdir(exist_ok=True)
    CACHE.write_text(json.dumps(known))
    born = {one: people[one] for one in sorted(people) if people[one]}
    clear = {key: colors.get(details["coverSmall"]) for key, details in spotify}
    clear = {key: color for key, color in sorted(clear.items()) if color not in (None, "mixed", "grey")}
    OUT.write_text(json.dumps({"born": born, "colors": clear}, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(born)} of {len(people)} artists have birthdays, {sum(map(len, born.values()))} people; {len(clear)} clear covers; {OUT.stat().st_size // 1024} KB")
    print(f"{len(set(ids) - people.keys())} artists not answered: run it again for them")


if __name__ == "__main__":
    main()
