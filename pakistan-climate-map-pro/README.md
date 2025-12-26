# Pakistan Climate Venture Map (MLV)

React + Vite + Mapbox GL + deck.gl.

## Local run
```bash
npm install
cp .env.example .env
# edit .env and set VITE_MAPBOX_TOKEN
npm run dev
```

## Vercel (no drama)
- Import the repo
- Project Settings → Environment Variables:
  - Key: VITE_MAPBOX_TOKEN
  - Value: your Mapbox public token (pk...)
- Redeploy


### Pakistan boundary
This demo embeds a simplified Pakistan outline directly in `src/InteractiveClimateMap.jsx` (for plug-and-play). Swap it with an official GeoJSON later if needed.
