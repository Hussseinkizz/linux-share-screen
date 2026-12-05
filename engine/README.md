# Engine patch provenance

The bundled `relay-engine` is a build of
[vercel-labs/screen-relay](https://github.com/vercel-labs/screen-relay)
(Apache-2.0) with local modifications, pinned to upstream commit
`47719f1`.

Changes in `engine/patch/` (copied over the pinned checkout by
`scripts/bootstrap-engine.sh`):

- `Makefile`, adds the two ext-image-copy-capture protocol XMLs.
- `src/engine/backends/linux/wayland/protocols/ext-image-capture-source-v1.xml`,
  `ext-image-copy-capture-v1.xml`, vendored from wayland-protocols; the
  source XML drops the unused foreign-toplevel manager interface.
- `src/engine/backends/linux/wayland/wayland.hpp`, `wayland.cpp`, bind the
  ext image-capture source and image-copy-capture managers.
- `src/engine/backends/linux/wayland/capture.cpp`, new `ExtCaptureSource`
  (ext-image-copy-capture backend, shm path), accepts ABGR/XBGR shm formats
  with an R↔B swap on damaged regions, and selects the backend when
  wlr-screencopy is unavailable (COSMIC).
- `src/engine/server/audio.hpp`, `audio.cpp` - new monitor capture through a
  bundled parec child process, fixed 48 kHz stereo s16le, 20 ms chunks.
- `src/engine/server/server.hpp`, `server.cpp`, `wire.hpp`, `wire.cpp` - the
  `/audio` WebSocket, audio sinks with bounded queues, and routing.
- `src/engine/server/config.hpp`, `config.cpp`, `main.cpp` - `--audio`,
  `--audio-tool`, `--audio-device` and capture startup.
- `src/engine/backends/linux/wayland/input.cpp`, virtual pointer is
  optional; pointer jobs no-op with a stderr notice when the compositor
  offers no virtual-pointer protocol.
- `src/engine/server/config.hpp`, `config.cpp`, `server.hpp`, `server.cpp` -
  new `--share-code NNNN` flag: the engine serves `/share` (the code entry
  page from the viewer dir) and `GET /share/resolve?code=NNNN`, which hands
  the session token to a visitor presenting the right code, with a per-IP
  rate limit (8 attempts per minute) and an Origin check.
- `src/protocol/index.ts`, allows the viewer's `/audio` socket target.
- `viewer/main.ts`, desktop audio playback with a mute control, and a larger
  adaptive jitter buffer (100 ms startup hold, 150 ms cap) for smoother
  playback over jittery Wi-Fi.

Rebuild:

```sh
bun scripts/bootstrap-engine.sh      # clones pinned upstream + applies patch
# prints the checkout path; then:
bun run resources                     # builds viewer + copies relay-engine
```

Not patched: the X11 backend, encoder, and capture wire protocol. The viewer
is built from the same checkout with the changes above.

Licenses: screen-relay is Apache-2.0, see `THIRD-PARTY.md`.
