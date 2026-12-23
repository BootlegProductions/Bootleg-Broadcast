# Bootleg Broadcast
An interactive CRT television built for GitHub Pages. Start at [the live TV](https://bootlegproductions.github.io/Bootleg-Broadcast/) or read the [dated changelog](CHANGELOG.md).

## Optional live audience count
The main TV stays static; [the separately deployed presence counter](presence-worker/README.md) reports approximate simultaneous watching tabs. This is not a historical visitor total. It needs a configured endpoint and defaults to off.

## Video shelf: local tape and DVD menus

The live timetable and the video shelf are independent. A tape or disc starts at the beginning (or a selected chapter). The TV/AV / Eject control, changing channels, and the end of playback return to the broadcast.

### Fit scans to a spine

Open the shelf, search for the title, and expand **Fit a scanned VHS sleeve** below the cases. Choose the film and a local image scan. Start with Wrap only, Wrap + tape (for scans with the cartridge attached) or Spine only. Adjust Spine centre, Spine width, Trim top and Trim bottom to isolate the spine itself. Select **Apply spine** for the current visit or **Save crop** to retain a PNG. Real cover-art files may have different proportions; the centre strip is only an initial approximation. No scan is uploaded.

### Local DVD menus

Web video files cannot execute a physical DVD's VIDEO_TS navigation, IFO commands, encrypted VOB playback, or commercial disc features. Instead, the cabinet accepts a browser-compatible export of a disc: MP4/WebM files, an optional original menu image and chapter/extra mappings. Files stay in this browser tab and are not uploaded.

1. Open the shelf and select **+ MY DVD**.
2. Select the main film and any exported extras (MP4/WebM), plus an optional menu PNG/JPG.
3. For exact file order and chapter titles, save the following example as `disc.json`. Update the filenames and times to match your own disc exports, then select it together with the files.

```json
{
  "title": "My film",
  "film": "film.mp4",
  "menuImage": "menu.png",
  "chapters": [
    {"title": "Opening", "start": 0},
    {"title": "Chapter two", "start": 120}
  ],
  "extras": [
    {"title": "Behind the scenes", "file": "extras.mp4"}
  ]
}
```

Chapter times are in seconds. A menu image and every referenced video must be selected locally. Missing extras are omitted; missing chapters and unsupported audio/subtitle features are disabled rather than pretending to work. The menu is a functional web recreation, not native DVD navigation. Use only material you have permission to play.

### Refresh the catalogue after updates

From the repository root, run `python tools/build_movie_shelf_index.py` after updating source-library.json or the seasonal film appointments/December overrides. Commit the generated movie-shelf-index.js. This is a compact title, duration and source-count index; source URLs stay in the existing catalogue, and the separate approved playback list remains in movie-shelf-catalogue.js.
