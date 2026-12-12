# Sông Hoa — River of Blossoms

A meditative, moonlit Three.js exploration game set in an infinite procedurally generated flooded blossom forest. Glide through misty night waters in a traditional Vietnamese wooden sampan (`thuyền`), awaken submerged river shrines (`miếu nước`) to release rising sky lanterns (`đèn trời`), and drift to a soft procedural Vietnamese *Đàn Tranh*, *Sáo Trúc*, and *Đàn Bầu* looping score.

## Play Online
- **Cloudflare Pages**: https://lantern-boat.pages.dev
- **GitHub Pages**: https://aransmithson.github.io/lantern-boat/

## Controls
- **Desktop**: `W/S` (or `↑/↓`) punt forward/back, `A/D` (or `←/→`) steer, `Space` gently check drift, `Drag / Scroll` orbit & zoom, `C` cycle camera, `L` toggle bow lantern, `M` toggle sound, `P` hide UI, `Esc` settings & controls.
- **Mobile (portrait or landscape)**: Use the left thumbstick to punt and steer. Drag the water to orbit the camera, or pinch to zoom. The **Fish log** is on the right, where **Send cormorant** also appears when fish are nearby. Camera, sound, and **New Waters** are in **Settings**.

## Cormorant Fishing

Glide close to an unlit river shrine to awaken it. Fish gather near the shrine for 60 seconds; press `F` or tap **Send cormorant** while you're nearby. The shrine stays lit after the school disperses, but you'll need to find an unlit shrine to fish again.

The cormorant circles above the trees, picks a different patch of open water, and dives. It swims back, hops aboard, and drops the fish into the basket. The **Fish log** saves individual weights and your heaviest catch of each species in your browser. Catches from older versions remain in the log without a weight.

## Local Development
```bash
npm install
npm run dev
```
