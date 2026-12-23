# Bootleg Broadcast
An interactive CRT television built for GitHub Pages. Start at [the live TV](https://bootlegproductions.github.io/Bootleg-Broadcast/) or read the [dated changelog](CHANGELOG.md).

## Optional live audience count
The main TV stays static; [the separately deployed presence counter](presence-worker/README.md) reports approximate simultaneous watching tabs. This is not a historical visitor total. It needs a configured endpoint and defaults to off.

## Video shelf

Click the room shelf or TV/AV to open the five-spine browser. Search for a title, then click its case to play the existing video source. Use TV/AV, Eject or a channel change to resume the current live programme; the film's end also returns to live TV.

The shelf uses the existing catalogue and seasonal film appointments, including recorded alternate links for the same title. A source held for review in the guide remains held. No additional video sources are introduced. Film and artwork credits reveal the existing source links for the currently filtered titles.

### Maintain the shelf

- Run `python tools/build_movie_shelf_index.py` after updating the source library or seasonal film appointments. Commit the generated `movie-shelf-index.js`.
- `movie-shelf-artwork.js` maps exact titles to scanned sleeves and normalised crop coordinates `[x, y, width, height]`. A missing or broken image uses the paper/rental case styles. Use verified cover scans or original artwork, not a guessed title.
- Where a compatible DVD menu is available, a catalogue record can carry a `disc` object with an optional `menuImage`, `chapters` (title and start in seconds) and `extras` (title and existing video URL). The browser can render those mapped buttons. Native DVD navigation, encryption and unavailable audio/subtitle features cannot run in this web player.
