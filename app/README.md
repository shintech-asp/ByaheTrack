# BiyaheTrack: Phase 1 prototype

React (Vite, TypeScript) app wrapped with Capacitor for Android. All data is mock data and vehicles are simulated. There is no backend. See `../SPEC.md` for the feature list and phases.

## Run in the browser
```bash
npm install
cp .env.example .env.local   # optional: add your Mapbox public token (pk...)
npm run dev
```
Without a token the app shows a simple schematic map instead of Mapbox.

## Run on the Android emulator
Needs Android Studio (SDK, emulator). Gradle must use a supported JDK, so point `JAVA_HOME` at Android Studio's bundled one:
```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
npm run android:run        # builds, syncs and installs on the running emulator or device
```
Or open the `android/` folder in Android Studio and press Run. After changing the web code, run `npm run android:sync` first.

## Demo notes
- Use the role picker in the top bar (Commuter, Driver, Operator, Contributor, Moderator).
- Vehicles move about 4x faster than real life. `v-j3` loses signal on purpose to show the stale (30 s) and hidden (90 s) states.
- Operator "Burol TODA" is pending, to show the locked roster. Use the demo button to simulate verification.
- Demo invite code for the driver Join screen is shown on that screen.
- "Reset demo data" in the footer clears saved changes.
- Filipino strings are a first draft and should be reviewed by a native speaker.
