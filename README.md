Trigger Rally Online Edition
============================

http://triggerrally.com

Current status
--------------

The game currently runs fully client-side.  
No MongoDB or server setup is required to run the game.  
Tracks and runs are stored locally (IndexedDB).  
Tracks and runs can be shared via JSON files.  
Online features are not currently available.  
  
Run with a static file server (examples: `npx serve .` or `python -m http.server`)

Android debug build
-------------------

The Capacitor Android wrapper uses `server/public/` as its bundled web app.
To build a debug APK locally, install Node.js 22, Java 21, and the Android SDK,
then run:

```sh
npm ci
npm run android:add
npm run android:sync
npm run android:debug
```

GitHub Actions also builds the debug APK on pushes, pull requests, and manual
dispatches. Download `TriggerRally-debug-apk` from the run's **Artifacts** section.
The generated APK is debug-signed and intended for testing, not Play Store
publication.

Code structure
--------------

Trigger Rally uses JavaScript on both the client and server.

All code now lives under [server/](https://github.com/CodeArtemis/TriggerRally/tree/v3/server).  
Client-only code is in [server/public/scripts/](https://github.com/CodeArtemis/TriggerRally/tree/v3/server/public/scripts)  
Shared code is in [server/shared/](https://github.com/CodeArtemis/TriggerRally/tree/v3/server/shared)  


On the server, we use the node.js module system ('require').  
Run `server/build/build.sh` to build production-mode JS bundles.

Copyright & License
-------------------

Copyright (c) 2012-2013 [Code Artemis](https://github.com/CodeArtemis) unless otherwise attributed.

See [LICENSE.md](LICENSE.md).

Legacy server setup
-------------------

Install MongoDB
```sh
cd server
npm i -g babel-cli
npm i
npm start
```
