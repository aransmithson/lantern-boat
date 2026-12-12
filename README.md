# Sông Hoa — River of Blossoms

A meditative, moonlit Three.js exploration game set in an infinite procedurally generated flooded blossom forest. Glide through misty night waters in a traditional Vietnamese wooden sampan (`thuyền`), awaken submerged river shrines (`miếu nước`) to release rising sky lanterns (`đèn trời`), and drift to a soft procedural Vietnamese *Đàn Tranh*, *Sáo Trúc*, and *Đàn Bầu* looping score.

## Play Online
- **Cloudflare Pages**: https://lantern-boat.pages.dev
- **GitHub Pages**: https://aransmithson.github.io/lantern-boat/

## Controls
- **Desktop**: `W/S` (or `↑/↓`) punt forward/back, `A/D` (or `←/→`) steer, `Space` gently check drift, `Drag / Scroll` orbit & zoom, `C` cycle camera, `L` toggle bow lantern, `M` toggle sound, `P` hide UI, `Esc` settings & controls.
- **Mobile (portrait or landscape)**: Use the left thumbstick to punt and steer. Drag the water to orbit the camera, or pinch to zoom. Open the **Fish log** beside **Settings**. The round **Send cormorant** button appears at the bottom right when fish are nearby.

## Cormorant Fishing

Follow the drifting lantern to the first shrine. Fish there wait until your first launch; after that, the school lasts 60 seconds, just like other new fishing spots. Watch for rings on the water and the bird leaning toward a school, then press `F` or tap **Send cormorant** while you're nearby. The shrine stays lit after the school disperses, but you'll need to find another site to fish again.

Reeds and clusters of lily pads mark shallows where fish like climbing perch and gouramis turn up more often. Every species can still appear in open water, which offers a broader mix.

The cormorant circles above the trees, picks a different patch of open water, and dives. It swims back, hops aboard, and drops the fish into the basket. The fisherman keeps the first of each species and releases duplicates. Released fish still count toward weight records. The **Fish log** shows which species you've found, your personal bests, and your full catch history.

Select a caught species or a history entry to inspect its 3D model and read the fisherman's line. Some hunts bring back a treasure instead of a fish. Scattered river ruins are marked by warm lanterns and give the bird better odds of finding treasure, though it can still bring back fish. The **Treasure book** shows rarity and the current odds for each item; undiscovered treasures become easier to find as the book fills. Inspect discoveries for their 3D models and lore. Completing the fish collection, treasure collection, and both together unlocks separate closing lines.

The fisherman voices discoveries and endings; the soundtrack softens while he speaks. Journeys save automatically in your browser, including your position and visited locations. **Continue Journey** resumes where you left off. **New Waters** starts a different river without clearing either collection.

## Contact Form

Create a [Formspree form](https://help.formspree.io/articles/building-your-form/building-an-html-form/) and verify the notification recipient in its dashboard. Copy only the form ID (the part after `/f/`) into `data-form-id` in [about.html](./about.html), then rebuild and deploy. Do not put the recipient address or an API key in the site. With no form ID, visitors can save a draft but cannot send it.

## Local Development
```bash
npm install
npm run dev
```
