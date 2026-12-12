# Sông Hoa — River of Blossoms

A meditative, moonlit Three.js exploration game set in an infinite procedurally generated flooded blossom forest. Glide through misty night waters in a traditional Vietnamese wooden sampan (`thuyền`), awaken submerged river shrines (`miếu nước`) to release rising sky lanterns (`đèn trời`), and drift to a soft procedural Vietnamese *Đàn Tranh*, *Sáo Trúc*, and *Đàn Bầu* looping score.

## Play Online
- **Cloudflare Pages**: https://lantern-boat.pages.dev
- **GitHub Pages**: https://aransmithson.github.io/lantern-boat/

## Controls
- **Desktop**: `W/S` (or `↑/↓`) punt forward/back, `A/D` (or `←/→`) steer, `Space` gently check drift, `Drag / Scroll` orbit & zoom, `C` cycle camera, `L` toggle bow lantern, `M` toggle sound, `P` hide UI, `Esc` settings & controls.
- **Mobile (portrait or landscape)**: Use the left thumbstick to punt and steer. Drag the water to orbit the camera, or pinch to zoom. Fishing and the catch book are on the right; camera, sound, and **New Waters** are in **Settings**. Rotate your phone at any time without restarting the journey.

## Cormorant Fishing

Glide close to an unlit river shrine to awaken it. Fish gather near the shrine for 60 seconds; press `F` or tap **Send cormorant** while you're nearby. The bow lantern lights the boat and does not attract fish. When the school disperses, look for another shrine.

The cormorant leaves its stern perch, circles above the trees, dives and swims back with its catch. It hops aboard and drops the fish into the basket before returning to its perch. Every landed fish is recorded in the **Catch book**, saved in your browser.

## Local Development
```bash
npm install
npm run dev
```
