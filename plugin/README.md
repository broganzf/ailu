# Ailu Plugins

Ailu supports custom JavaScript plugins to extend playback behavior, customize shuffle algorithms, listen to player events, and inject UI styles.

## Installing a Plugin

1. Open **Settings → Plugins**.
2. Click **Add** and select one or more `.js` plugin files (or click **Open Folder** to drop files directly into Ailu's plugins directory).
3. Toggle the plugin on. Ailu will ask for confirmation before running third-party plugins for the first time.

## Plugin Format

Add JSDoc metadata at the top of your `.js` file and optionally return a `{ stop() {} }` cleanup object:

```js
/**
 * @name Now Playing Toast
 * @author YourName
 * @version 1.0.0
 * @description Shows a toast notification whenever the track changes.
 */
const off = Ailu.on('trackchange', (track) => {
  if (track && track.title) {
    Ailu.toast(`Now playing: ${track.title}`);
  }
});

return {
  stop() {
    off();
  }
};
```

## Example Included

- [`better-shuffle.js`](better-shuffle.js) — Registers a custom shuffle provider (`Ailu.setShuffleProvider`) that avoids repeating the same artist back-to-back.
