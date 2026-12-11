# TwinCaret

TwinCaret is a collaborative code editor built with Rust and JavaScript. Create a session, use the share button to copy its link, and open it in a second browser. Everyone can type at the same time and see each other's cursors. Only the session creator can copy the code. See [Content protection](#content-protection).

## Running TwinCaret

Run these Docker Compose targets from the project root to start the frontend and API together or separately.

| Command | Starts | Default URL |
| --- | --- | --- |
| `make frontend` | Frontend | [localhost:8080](http://localhost:8080) |
| `make backend` | Rust API and Redis | [localhost:8081/api/health](http://localhost:8081/api/health) |
| `make up` or `make` | All services | [localhost:8080](http://localhost:8080) |

On a single machine, you can start the services in either order. The home page is available as soon as the frontend starts. Creating a session requires a running API. If the `app` container from an earlier version still occupies port 8080, stop it before starting the frontend.

### Running the frontend and API on separate machines

On the API host, run `make backend`. On the frontend host, set the API URL to an address the frontend container can reach.

```sh
make frontend BACKEND_URL=https://api.example.com
```

Replace the example URL with your own, such as `http://10.0.0.12:8081` on a private network. Include the scheme, host, and port if needed. The frontend adds the `/api` path. To reuse this setting, put `BACKEND_URL` in a `.env` file next to `compose.yaml`.

When you update both services, deploy the API first. A newer frontend connected to an older API treats every participant as a guest. Sessions created before the API update have no creator, so everyone joins them as a guest until they expire.

Caddy serves the frontend build and forwards `/api/*` requests to `BACKEND_URL`, including WebSocket connections. The container reads the backend URL at startup. Session links use the same domain the visitor opened. If you run an HTTPS proxy in front of the frontend, configure it to forward WebSocket connections. [Caddy reverse proxy documentation](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)

`make logs` follows the service logs on the current machine. `make down` stops the services. Stopping Redis ends the temporary sessions.

### Developing without Docker

You need Rust 1.94+, Node.js 22.12+, and Redis 7+. Run each of the following in a separate terminal from the project root.

**Redis**

```sh
redis-server --bind 127.0.0.1 --port 6380 --save "" --appendonly no
```

**API**

```sh
LISTEN_ADDR=127.0.0.1:8081 REDIS_URL=redis://127.0.0.1:6380 cargo run -p twincaret
```

**Frontend with hot reload**

```sh
npm --prefix web install
npm --prefix web run dev
```

Open [localhost:5173](http://localhost:5173). By default, Vite forwards API requests to `http://127.0.0.1:8081`. To use a different server, run `BACKEND_URL=https://api.example.com npm --prefix web run dev`.

## Session lifecycle

- The server keeps the session alive while anyone is connected. The link stays valid for 30 minutes after the last participant leaves. Restarting the dedicated Redis instance clears all sessions.
- If the network connection drops, the tab keeps your edits in memory. When the connection returns, the client and server exchange any edits they missed. Reloading the tab before it syncs discards the unsynced draft.
- If the session expires while your tab is open, you can keep editing. The creator can also create a new session link with the current text.

## Content protection

The browser that creates a session is its creator. The API stores a creator key in the `twincaret_creator` cookie. The cookie is `HttpOnly`, lasts 30 days, and is sent only with that session's API requests. Every tab in the same browser profile is the creator. Anyone who opens the link in another browser or a private window, or after clearing cookies, joins as a guest. A browser that blocks cookies never becomes the creator.

Guests edit and paste like everyone else, with the following restrictions:

- The page blocks copying, cutting, and dragging text, the context menu, and the print and save shortcuts. Printed pages show a notice instead of the code.
- The code is covered while the browser window is out of focus. It is also covered after Command and Shift on macOS, Windows and Shift on Windows, or Print Screen, until the next key press, click, or pointer movement. Print Screen also clears the clipboard.
- A watermark shows the guest's participant label, the start of the session identifier, and the current date and time. The creator sees the same label next to the guest's cursor.
- Only the creator can move the text of an expired session into a new one.

These measures deter copying but cannot prevent it. Browsers do not let a page block screenshots, screen recording, or screen sharing. A guest can still photograph the screen, start a recording before switching to the editor, use a capture tool without these shortcuts, or read the text with developer tools. On Windows, the system handles Print Screen before the page sees it, so the capture may already be saved.

## Project structure

The server builds as a single Rust binary. Its entry point, `server/src/main.rs`, reads the configuration and connects the session service to its adapters.

| Server directory | What it handles |
| --- | --- |
| [sessions](server/src/sessions/) | Session creation, the room registry, membership, update broadcasts, and cache rules. This directory defines the [storage interface](server/src/sessions/store.rs). |
| [collaboration](server/src/collaboration/) | Yrs document operations, synchronization commands, and the presence message format. |
| [adapters](server/src/adapters/) | HTTP routes, WebSocket connections, and the Redis storage implementation. |

On the client, the [entry point](web/src/app/main.jsx) selects the route. The session page and editor load when someone opens a document link.

| Client directory | What it handles |
| --- | --- |
| [pages](web/src/pages/) | The home and session pages. Each page's styles live alongside it. |
| [features/sessions](web/src/features/sessions/) | Creating sessions over HTTP, connecting the open tab, and moving its draft to a new session link. |
| [features/collaboration](web/src/features/collaboration/) | The Yjs replica, participant presence, the network protocol, and reconnection. |
| [features/editor](web/src/features/editor/) | The CodeMirror component, its extensions, and its styles. |
| [features/protection](web/src/features/protection/) | Guest restrictions, the capture cover, and the watermark around the editor. |
| [ui](web/src/ui/) | Components shared across pages. |

## Build and test

```sh
cargo test --workspace
cargo build -p twincaret
npm --prefix web install
npm --prefix web run build
(cd web && npx playwright install chromium)
npm --prefix web test
```

The suites in `web/tests/` are organized into `unit/`, `integration/`, and `e2e/`. To run one suite, use `npm --prefix web run test:unit`, `npm --prefix web run test:integration`, or `npm --prefix web run test:e2e`.

Integration tests start their own Redis and API processes on the loopback interface. Browser tests also serve the frontend build with Vite Preview on a separate port. To use a system installation of Chromium, set `CHROMIUM_PATH` to its executable. The tests use a shorter `SESSION_TTL_SECONDS` value. The application default is 1800 seconds.
