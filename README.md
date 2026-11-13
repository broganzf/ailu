> [!NOTE]
> **Domain Note**: The website link (`https://riff.hs.vc`) is kept for reference until the new Ailu web domain is deployed.  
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
  Built with Liquid Glass aesthetics, deep audio engineering, and zero account constraints.
</p>

<p align="center">
  <a href="https://t.me/getailu">
    <img src="https://img.shields.io/badge/Telegram-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white" height="36" alt="Telegram">
  </a>
  &nbsp;
  <a href="https://riff.hs.vc">
    <img src="https://img.shields.io/badge/Legacy_Site-1F2328?style=for-the-badge&logo=open-webui&logoColor=white" height="36" alt="Legacy Website">
  </a>
</p>

---

## Overview

**Ailu** is a high-performance desktop audio and media player for Windows, Linux, and macOS. It unifies playback across **YouTube Music**, **YouTube**, **SoundCloud**, and offline local media files into a hardware-accelerated interface.

### Highlights

* **Unified Search & Playback**: Seamlessly search and stream across multiple streaming engines and local storage.
* **Liquid Glass Interface**: High-framerate acrylic glassmorphism, animated ambient mesh gradients, SF Pro typography, and dynamic cover-art color extraction.
* **Pro Audio Toolkit**: 10-band parametric EQ, pitch & speed scaling, reverb, stereo widener, and distortion DSP processing.
* **Real-time Synced Lyrics**: Word-by-word timed karaoke display with auto-scroll, romanization, and instant translation.
* **Offline Library**: Cache audio, import local playlists, and manage track files with zero account dependencies.
* **Extensible Plugin Engine**: Custom scripting support to inject UI behaviors, custom themes, and new playback algorithms.

---

## Installation & Build

### Prerequisites
* **Node.js** (v22 or higher)
* **npm**

### Development Mode

1. **Clone the repository:**
   ```bash
   git clone https://github.com/broganzf/ailu.git
   cd ailu
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Launch the application:**
   ```bash
   npm start
   ```

---

### Building Packages

To build production executables and installers for your operating system:

```bash
npm run dist
```

Packaged outputs will be located in the `dist/` directory:
* **Linux**: `dist/ailu-<version>-linux-x86_64.AppImage`
* **Windows**: `dist/ailu-setup-<version>.exe`
* **macOS**: `dist/ailu-<version>-mac-<arch>.dmg`

---

## Community & Updates

* **Telegram**: [t.me/getailu](https://t.me/getailu)
* **Author**: brogan
