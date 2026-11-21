> [!NOTE]
> Official Telegram: [t.me/getailu](https://t.me/getailu)

<p align="center">
  <img src="banner.png?v=2" alt="Ailu" width="100%">
</p>

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/windows8/windows8-original.svg" width="22" height="22" alt="Windows">&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/apple/apple-original.svg" width="22" height="22" alt="macOS">&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/linux/linux-original.svg" width="22" height="22" alt="Linux">
</p>

<h1 align="center">Ailu</h1>

<p align="center">
  <b>A modern desktop audio suite and media player.</b><br>
  Liquid Glass aesthetics, deep Web Audio DSP, offline-first library, and unified streaming — works immediately with zero account required, with optional Spotify/YouTube sync and upcoming Ailu cloud accounts.
</p>

<p align="center">
  <a href="https://t.me/getailu">
    <img src="https://img.shields.io/badge/Telegram-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white" height="36" alt="Telegram">
  </a>
  &nbsp;
  <a href="https://github.com/broganzf/ailu/releases">
    <img src="https://img.shields.io/badge/Releases-1F2328?style=for-the-badge&logo=github&logoColor=white" height="36" alt="Ailu Releases">
  </a>
</p>

---

## Why Ailu?

Most desktop music players force a trade-off: either a bloated web wrapper tied to a single paid subscription, or an offline-only local player that feels stuck in 2005. **Ailu** bridges both worlds:

* **Zero-Account Out of the Box + Optional Sync**: Start playing immediately from **YouTube Music**, **YouTube**, **SoundCloud**, and your **local audio folders** without signing in. When you want sync, connect Spotify, YouTube, or Last.fm — with an optional Ailu account & sync server on the roadmap.
* **Liquid Glass Interface**: Hardware-accelerated glassmorphism, dynamic cover-art color extraction, Material 3 adaptive palettes, custom CSS themes, and fully bundled offline icons & fonts.
* **Pro Audio DSP Toolkit**: 10-band parametric EQ, pitch & speed scaling, convolution reverb, stereo widener, crossfade, and distortion processing built directly into the audio engine.
* **Real-Time Word-Synced Lyrics**: Karaoke-grade timed lyrics from multiple providers with auto-scroll, RTL language support, romanization, and translation.
* **True Offline Library**: Download/cache tracks, scan local folders, manage playlists, and export encrypted backups locally.
* **Extensible Plugin & Theme Engine**: Add custom JavaScript plugins and live CSS themes with a built-in Monaco editor. See [plugin/README.md](plugin/README.md).

---

## Installation

Download the latest release for your platform from [GitHub Releases](https://github.com/broganzf/ailu/releases).

### Windows
1. Download `ailu-<version>-win-x64.exe` and run the installer.
2. **SmartScreen notice:** Releases are currently unsigned open-source builds. If Windows SmartScreen appears, click **More info** → **Run anyway**.

### macOS (Apple Silicon & Intel)
1. Download `Ailu-<version>-mac-arm64.dmg` (Apple Silicon) or `Ailu-<version>-mac-x64.dmg` (Intel) and drag **Ailu** into `/Applications`.
2. **Gatekeeper notice:** Releases are not yet Apple-notarized. If macOS says *"Ailu.app is damaged and can't be opened"*, run once in Terminal:
   ```bash
   xattr -cr /Applications/Ailu.app
   ```

### Linux
* **AppImage (universal):** Download `ailu-<version>-linux-x86_64.AppImage`, make it executable (`chmod +x ailu-*.AppImage`), and launch. Supports automatic in-place updates.
* **Debian / Ubuntu (`.deb`):** `sudo apt install ./ailu-<version>-linux-x86_64.deb`
* **Fedora / RHEL (`.rpm`):** `sudo dnf install ./ailu-<version>-linux-x86_64.rpm`
* **Nix / NixOS:** Full flake instructions are in [NIX.md](NIX.md):
  ```bash
  nix run github:broganzf/ailu
  ```

---

## Building from Source

### Prerequisites
* **Node.js** (v22 or higher)
* **npm**

### Development Mode

```bash
git clone https://github.com/broganzf/ailu.git
cd ailu
npm install
npm run build
npm start
```

### Production Packages

```bash
npm run dist
```

Packaged outputs are written to `dist/`:
* **Linux**: `dist/ailu-<version>-linux-x86_64.{AppImage,deb,rpm}`
* **Windows**: `dist/ailu-<version>-win-x64.exe`
* **macOS**: `dist/Ailu-<version>-mac-{arm64,x64}.{dmg,zip}`

### Testing & Linting

```bash
npm run lint
npm test
```

---

## Troubleshooting & Logs

* **Open logs folder:** Settings → Diagnostics → Open Logs Folder.
* **Missing `yt-dlp` / `ffmpeg`:** Ailu automatically downloads and manages `yt-dlp` and `ffmpeg` on first run (and updates `yt-dlp` automatically). You can also install them via your system package manager (`brew`, `apt`, `pacman`, `winget`, `nix`).
* **Wayland / Linux GPU issues:** Ailu auto-detects Wayland/Ozone. Pass extra Chromium flags via `AILU_FLAGS` if needed.

---

## Community & Updates

* **Telegram**: [t.me/getailu](https://t.me/getailu)
* **Issues & Feature Requests**: [GitHub Issues](https://github.com/broganzf/ailu/issues)
* **Author**: brogan
