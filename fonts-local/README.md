# Your own fonts

Halo uses SF Pro when it finds it here, and Inter when it does not. Git ignores
everything in this folder except this file.

1. Download SF Pro (and New York, optional) from https://developer.apple.com/fonts/
2. Open the .dmg and the .pkg inside it with 7-Zip.
3. Put these files in this folder:
   - `SF-Pro.ttf`: the interface font
   - `NewYork.ttf`: serif accents (optional)
4. Run `npm run dev` again.
