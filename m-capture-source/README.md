# M Capture
Screen recorder for Windows 10/11 (64-bit).

## Run and build (on Windows, Node.js 20)
    npm install
    npm start
    npm run dist      # installer appears in dist/
No Node? Upload these files to a GitHub repository, open Actions, and download the M-Capture-Setup artifact.

## Architecture
main.js (files, capture source, FFmpeg), preload.js (restricted IPC), app.js (recorder and UI).
Recordings stream to WebM on disk, then convert to MP4. The WebM is deleted only after conversion succeeds.

## Not yet included
Custom area, webcam and overlay, rename, search, sort options, storage space display.
Plain JavaScript and a JSON settings file are used instead of React, TypeScript, Vite and SQLite.
The installer is unsigned, so Windows SmartScreen may warn.

## Test on Windows before release
Screen and window capture, both audio sources, pause and timer, MP4 playback, settings after restart, install and uninstall.
