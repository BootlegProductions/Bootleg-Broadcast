# Scene artwork

The 2026-12-22 WebP alternatives below are derived from the existing Bootleg Broadcast PNG files, without AI-generated artwork, cropping or resizing. PNG sources remain unchanged for native installations, older clients, and future edits.

| Original / WebP | Dimensions | Original bytes | WebP bytes |
|---|---:|---:|---:|
| background/december-desktop | 1920 × 1080 | 4791367 | 370660 |
| background/december-tablet | 1086 × 1448 | 2280940 | 197448 |
| background/december-mobile | 941 × 1672 | 2331364 | 198648 |
| crt angle/crt angle | 1258 × 1154 | 1203252 | 167680 |
| crt/crt-front | 666 × 488 | 299074 | 22532 |

The conversion uses WebP quality 82, method 6; transparent frame images preserve their original alpha channels exactly (verified after decoding).

## Existing artwork masters

- CRT TV (Canva design DAHbdkpzcKM, square 5000 × 5000): original frame artwork source.
- Background Desktop (DAHIMT3qHH8, 1920 × 1080): room artwork master.
- christmas Background Desktop (DAHYsTrMm_U, 1920 × 1080): seasonal room master.
- reference Background Desktop (DAHYsXpJ_rc, 1920 × 1080): editable room reference.

## Candidate for a future woodgrain TV theme (not currently included)

- [Old Telefunken television set, pic1.JPG](https://commons.wikimedia.org/wiki/File:Old_Telefunken_television_set,_pic1.JPG), Alf van Beem, marked CC0 by the photographer. Museum photograph, 4608 × 3456. Review geometry, remove surroundings and screen before using as a future frame.
- [Old television set.png](https://commons.wikimedia.org/wiki/File:Old_television_set.png), uploaded by Rfc1394 and dedicated to the public domain. Only 287 × 339, so preferable as a thumbnail/reference; avoid stretching to desktop resolution.

Neither candidate is used in the current theme. Do not add film cover images without checking the cover artwork permissions separately from the video's status.

## Updated desktop rooms

- `background/desktop-room.webp` and `background/december-desktop-room.webp` are Oliver's supplied 1920 × 1080 room artwork, converted to WebP at quality 87 without resizing.
- Both contain the floating shelf and VCR in the same positions. Their clickable targets follow source pixels in `movie-shelf.js`. Existing portrait and October images remain unchanged.
- The previous desktop PNG masters and their optimised copies remain available as historical sources; the temporary tablet-cabinet crop is no longer used.
- `december-room-lights.mp4` and `desktop-room-flicker.mp4` are silent, reduced-frame-rate loops of the original animations (the regular flicker uses a 30-second excerpt) from the supplied asset pack. They play behind the TV on desktop only when eligible; the still artwork remains the fallback. The original ZIP is preserved privately.
