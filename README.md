# Linux Screen Share

A simple app to share any Linux device screen to a smart TV or any browser over
the network, local or remote, easily.

![Linux Screen Share window](assets/screenshot.png)

Press one button, copy the link or scan the QR code, and the screen is live on
the other device. No accounts, no setup wizard, and no package manager or
command line knowledge required. The app carries its own streaming engine,
viewer, local sharing proxy, and tunnel client.

## Quick start

```sh
curl -fsSL https://raw.githubusercontent.com/Hussseinkizz/linux-share-screen/main/install.sh | sh
```

The script downloads the latest AppImage, verifies its SHA-256 checksum,
installs it for the current user, and adds a desktop entry. Pin a version with
`LSS_VERSION=1.2.0`, or remove it later with `./install.sh --uninstall`.

Prefer a package manager or the archive installer? See Install below.

## What it does

- Shares the real desktop on Wayland (COSMIC, Sway, Hyprland) and X11.
- Works on the home network or over the internet through a Cloudflare tunnel.
  Internet mode gets a valid HTTPS address, so TV browsers connect without
  certificate warnings.
- Home network mode gives a short numeric address such as
  `https://192.168.1.20:8137/482913` that opens the full token link for you, so
  a TV remote or phone keyboard is practical.
- Keeps the access token stable between sessions. A single button rotates it;
  the home-network short code is fresh each start.
- Streams 1080p at up to 60 frames per second with adaptive bitrate.
- Shares desktop audio with a Sound on and Sound off control in the viewer.
- Shows one small window with one primary action.
- A Preview tab shows a still frame of what is being shared, updated every
  second.
- Optional named Cloudflare tunnel for a stable hostname instead of a random
  quick tunnel address.

## Install

### Debian and Ubuntu (.deb)

Download `screen-share_<version>_amd64.deb` and open it in the software
center, or run:

```sh
sudo apt install ./screen-share_<version>_amd64.deb
```

APT installs the required libraries automatically, including WebKitGTK. The
app then appears in the application menu as Linux Screen Share.

### AppImage

1. Download `Linux-Screen-Share-x86_64.AppImage` from the releases page.
2. `chmod +x Linux-Screen-Share-x86_64.AppImage`
3. Run it, or double click it.

The AppImage uses the WebKitGTK libraries already present on the system. If
the app does not start, install them with the commands further down. Some
distributions ship FUSE 3 only, in which case run:

```sh
./Linux-Screen-Share-x86_64.AppImage --appimage-extract-and-run
```

### Installer archive

Download `stable-linux-x64-ScreenShare-Setup.tar.gz`, extract it, and run
`./installer`. The app installs to `~/.local/share` and adds a desktop
shortcut. No administrator rights are needed.

### If the app does not start

The app needs GTK 3 and WebKitGTK 4.1. Both are present on current desktop
installs. To add them manually:

```sh
# Debian, Ubuntu, Pop!_OS
sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0

# Fedora
sudo dnf install webkit2gtk4.1 gtk3

# Arch, Manjaro
sudo pacman -S webkit2gtk-4.1 gtk3

# openSUSE
sudo zypper install libwebkit2gtk-4_1-0 gtk3
```

Home network mode also uses `openssl` to create a local certificate. Mainstream
distributions include it.

The sharing engine ships with its own copies of libwebsockets, x264, and
OpenSSL, so no system packages are needed for it. If an old release reports
`libwebsockets.so.19: cannot open shared object file`, update the app.

## Use

1. Open Screen Share.
2. Choose a mode:
   - Internet: works on any network, including TVs. Recommended. A new link
     can take up to a minute before other devices resolve it.
   - Home network: direct connection on the same Wi-Fi. The other device
     shows a certificate warning once.
3. Press Share my screen.
4. On the other device, open the address shown in the app (it ends in
   `/share`) and type the 4-digit code, or scan the QR code — the code is
   filled in for you. There is no token in the link.
5. Open the Preview tab to check the frame locally.

Stop sharing with Stop sharing. Closing the app always stops the session.

## Known limitations

- Audio comes from the default output monitor. Bandwidth rises by about
  1.5 Mbps while unmuted. Microphone capture is not available yet.
- Mouse control is not available on COSMIC. Typing works. The compositor does
  not expose a pointer injection protocol.
- The viewing device needs WebCodecs H.264 support. Most desktop browsers and
  recent Android TVs have it. Some TV browsers do not. An MSE fallback is
  planned.
- Home network mode uses a self signed certificate. Some TV browsers refuse to
  continue past the warning. Internet mode avoids this.
- The home-network short address is a bearer code. Anyone on the same network
  who learns it can watch; Stop sharing or New link revokes it.
- Internet mode uses a new random `trycloudflare.com` address each session by
  default. A named tunnel gives a stable hostname; see Advanced below.
- A fresh internet link can take up to a minute before DNS resolves on other
  devices. If the page does not load at first, wait and reload.
- One display at a time. Linux x86_64 only.

## Named tunnel (optional)

Quick tunnels get a random address each session. A Cloudflare named tunnel
gives a stable hostname such as `share.example.com`.

1. Create a tunnel and a public hostname in the Cloudflare dashboard.
2. Set the hostname service to `http://127.0.0.1:8137`.
3. Open Advanced in the app, paste the tunnel token and hostname, and Save.

With both fields set, Internet mode uses the named tunnel. Clear both fields
to return to a quick tunnel.

## Requirements

- Linux x86_64 with a GTK 3 and WebKitGTK 4.1 desktop.
- A Wayland or X11 session.
- Internet access for tunnel mode. Home network mode works offline.

## Build from source

Requirements: Bun 1.4 or newer, a C++ toolchain, and the engine build
dependencies.

```sh
git clone https://github.com/Hussseinkizz/linux-share-screen.git
cd linux-share-screen
bun install

# Debian and Ubuntu example
sudo apt install build-essential pkg-config libwebsockets-dev libx264-dev \
  libcap-dev zlib1g-dev libwayland-dev wayland-protocols libxkbcommon-dev \
  libx11-dev libxdamage-dev libxfixes-dev libxtst-dev \
  libgtk-3-dev libwebkit2gtk-4.1-dev pulseaudio-utils dpkg-dev

bun run fetch:cloudflared
bun run fetch:caddy
bun scripts/bootstrap-engine.sh
LSS_SCREEN_RELAY=.engine/screen-relay bun run resources

bun run start
bun run package
```

Checks:

```sh
bun run typecheck
bun run smoke lan
bun run smoke internet
```

### Release

```sh
bun run release 1.0.1
```

The script bumps versions, builds the installer and AppImage, commits, tags,
pushes, and creates the GitHub release with checksums.

Sharing internals are documented in `docs/ARCHITECTURE.md` for contributors.

## Credits

- screen-relay by Vercel Labs (https://github.com/vercel-labs/screen-relay):
  the streaming engine, wire protocol, and web viewer this app builds on. This
  project would not exist without it.
- Electrobun (https://github.com/blackboardsh/electrobun): the desktop
  framework.
- cloudflared (https://github.com/cloudflare/cloudflared): internet mode
  tunnels.
- Caddy (https://caddyserver.com): local sharing proxy and short links.
- Bun (https://bun.sh): runtime and tooling.
- x264 (https://www.videolan.org/developers/x264.html): video encoding.
- The authors of the ext-image-copy-capture protocol and the COSMIC desktop.

Third party licenses are listed in `THIRD-PARTY.md`.

## License

GNU General Public License version 2. See `LICENSE`. The bundled screen-relay
components remain Apache 2.0 and cloudflared remains Apache 2.0. Details are in
`THIRD-PARTY.md`.

## Roadmap

AppImage with bundled WebKit. MSE fallback for TVs. Microphone capture.
Window or application sharing. Virtual desktop mode with mouse control.
Multi monitor picker.
