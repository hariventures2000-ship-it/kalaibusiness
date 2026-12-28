# Kalai Driver app (Android and iPhone)

The driver portal (driver.kalaibusiness.com) inside a small native app, so a driver's location keeps
reaching Kalai Travels while they are on duty with the screen locked or Google Maps open.

**Status: set up, not yet built or tested on a phone.** Background tracking must be checked on real
Android and iPhone devices before drivers rely on it (see "Test on real phones").

## Why an app

In a normal browser, a web page stops getting GPS updates when the driver switches apps or locks
the phone. That is the phone's rule, not something the website can change. The app adds the
`@capacitor-community/background-geolocation` plugin:

- **Android:** a foreground service with a permanent notification ("Kalai Driver: on duty") keeps
  location running in the background.
- **iPhone:** iOS background location mode. iOS shows its blue location indicator. iOS can still pause
  or slow updates (for example in Low Power Mode), so tracking is not guaranteed to be continuous.

The app opens the live driver portal. The portal's duty panel detects the plugin and uses it
instead of the browser's location. The duty session, consent, device registration, offline queue and
server checks are the same as on the web.

## What you need

- Node.js 20 or newer
- **Android:** Android Studio (latest), with an Android SDK installed
- **iPhone:** a Mac with Xcode (latest) and an Apple Developer account (paid, for TestFlight and the App Store)
- The driver portal deployed at https://driver.kalaibusiness.com. If it's at another address, change
  `server.url` and `server.allowNavigation` in `capacitor.config.json`.

## Build steps

```sh
cd driver-app
npm install
npx cap add android
npx cap add ios        # on a Mac only
npx cap sync
```

### Android setup (once, after `npx cap add android`)

1. Open `android/app/src/main/AndroidManifest.xml`. Inside `<manifest>`, above `<application>`, add:

   ```xml
   <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
   <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
   <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
   <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
   <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
   <uses-feature android:name="android.hardware.location.gps" android:required="false" />
   ```

2. On Android 13 or newer, the driver must allow notifications. Without that, the "on duty"
   notification may not show. The plugin's README suggests `@capacitor/local-notifications` to ask
   for this permission. Otherwise, tell drivers to allow notifications for Kalai Driver in Settings.
3. Optional: set the notification icon and channel name in `android/app/src/main/res/values/strings.xml`
   (see the plugin's README).
4. `capacitor.config.json` already sets:
   - `android.useLegacyBridge: true`, so updates don't stop after 5 minutes in the background;
   - `CapacitorHttp` and `CapacitorCookies`, so uploads keep working in the background and use the
     driver's sign-in cookie. Android throttles requests from the web view itself.
5. `npx cap open android`, then in Android Studio: **Build > Generate Signed App Bundle**. Keep the
   signing key safe and never commit it.

### iPhone setup (once, after `npx cap add ios`)

1. Open `ios/App/App/Info.plist` and add:

   ```xml
   <key>NSLocationWhenInUseUsageDescription</key>
   <string>Kalai Driver shares your location with Kalai Travels while you are on duty.</string>
   <key>NSLocationAlwaysAndWhenInUseUsageDescription</key>
   <string>Kalai Driver keeps sharing your location while you are on duty, even with the screen locked or another app open. It stops when you end duty.</string>
   <key>UIBackgroundModes</key>
   <array>
     <string>location</string>
   </array>
   ```

2. `npx cap open ios`. In Xcode, set the team and bundle id (`com.kalaibusiness.driver`), then
   **Product > Archive** and upload to TestFlight.
3. Apple reviews apps that use background location strictly. In the review notes, explain that
   drivers turn tracking on themselves with **Start duty**, agree on screen first, see it is on, and
   that it stops when they end duty.

## Test on real phones (before drivers use it)

Run each test with a test driver account and a test booking. Watch the owner portal's **Live tracking** page.

1. Sign in, **Start duty**, agree, and allow location ("Allow all the time" on Android if asked;
   "Always" on iPhone).
2. The persistent notification appears (Android) or the location indicator shows (iPhone).
3. The driver appears on the owner's live map within about a minute.
4. Lock the phone for 15 minutes while moving. The map keeps updating.
5. Open Google Maps navigation for 15 minutes. The map keeps updating.
6. Turn on airplane mode for 5 minutes while moving, then turn it off. The queued positions arrive
   (the route history fills in).
7. Accept a trip: reports become more frequent (every 10 seconds by default).
8. **End duty.** The notification disappears and no more positions arrive.
9. Battery saver / Low Power Mode on. Note how updates change. Some phone makers (Xiaomi, Oppo,
   Vivo, Samsung) stop background apps aggressively. Drivers may need to set Kalai Driver's battery use
   to "Unrestricted" (see https://dontkillmyapp.com).

Record the results. Only after these pass should drivers be told background tracking works.

## Updating

The app shows the live portal, so most changes need only a normal website deploy. Rebuild the app only
when this folder changes: plugin versions, permissions or icons.
