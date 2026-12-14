# Kalahub mobile

Kalahub's Android and iOS app is built with Expo and React Native. The existing Vite website remains available separately.

## Run on a device or simulator

1. Stop any running root `npm run dev` process so the mobile relay can use port `4174`.
2. For a physical phone, create `mobile/.env` with the computer's reachable LAN address:

   ```dotenv
   EXPO_PUBLIC_API_URL=http://192.168.1.20:4174
   ```

   Replace the example address with the computer's local IPv4 address. Keep the phone and computer on the same trusted Wi-Fi network and allow Node.js through the firewall. Android emulator and iOS simulator use platform defaults.

3. From the repository root, start the relay and Expo:

   ```powershell
   npm run dev:mobile
   ```

4. Open the QR code with Expo Go, or press `a`/`i` in the Expo terminal to launch an available emulator. The app requests foreground location permission when you choose to locate yourself or share GPS.

To keep the website open too, start `npm run dev:web` in a separate terminal. Both apps then use the same live-location relay.

## Build an installable app

- The app uses the stable package and bundle ID `com.kalahub.app`. Keep it unchanged after publishing.
- Configure `GOOGLE_MAPS_ANDROID_API_KEY` in the EAS build environment. Restrict it to this Android package and the release signing certificate; Android maps will not load without a valid key.
- Run `npx eas-cli login` and `npx eas-cli build:configure` once to link this app to your EAS account.
- For an Android installable preview APK, run `npx eas-cli build --profile preview --platform android`.
- For store testing, run `npx eas-cli build --profile store-testing --platform android` for a Play Console internal-testing AAB, or `npx eas-cli build --profile store-testing --platform ios` for a TestFlight-ready build.
- Upload the Android AAB to the Play Console internal testing track. Submit the iOS build to App Store Connect and enable TestFlight testing.

Store testing requires EAS credentials, a Google Play developer account, an Apple Developer account for TestFlight, and a public privacy-policy URL. The policy draft is at `../public/privacy.html`; host it on the production domain, add the URL as the EAS environment variable `EXPO_PUBLIC_PRIVACY_POLICY_URL`, and enter it in both store listings. Do not commit API keys, signing credentials or `.env` files.

## Profile, photos and appearance

The profile screen supports camera/gallery profile photos, editing personal details, managing saved addresses and professionals, help, privacy information, and a persistent dark-mode switch. Preferences and the profile-photo URI are stored locally with Expo SecureStore; selected image files remain in the device cache. These features are not linked to an account or synchronized between devices. Support email drafts are addressed to [kalahub09@gmail.com](mailto:kalahub09@gmail.com) and sent only through the user's email app.

## Prototype limitations

The mobile app provides service-area selection, native preferred-date selection, repair-address entry, cash/online payment choices, and referral/payment dashboard previews. After a professional accepts the demo job, the customer sees a fresh 4-digit start code; the professional must verify it before starting work or sharing live location. The code is generated securely on-device, expires after 15 minutes, and allows up to five attempts, but remains local demo state and is not server-verified. Completion-photo capture, customer confirmation, and 1–5 star reviews are also local demo previews only: photos and ratings are not uploaded, saved as a provider review, or shared across devices. The displayed referral code is not trackable and does not issue a real discount. The Supabase migrations in `../supabase/migrations/` are unapplied backend foundations. They include separate, one-time start and completion codes scoped to each job. Real use requires Auth, database, private Storage, `pg_cron`, worker provisioning, app integration, and end-to-end testing. Online payments are direct to workers and are not independently verified by Kalahub.

The mobile screens use demo professionals and a demo accepted job; accounts, persisted bookings, and admin tools are not yet connected. Location search uses device geocoding, but provider data is currently centered around Tiruppur. Live tracking reuses the root Node relay, whose short-lived codes are bearer secrets. Do not deploy it for real users until booking-participant authentication and HTTPS/WSS are in place.

The skills directory is a curated catalogue, not literally every occupation worldwide; live provider availability depends on verified local listings. The six-month experience-certificate pathway is informational only until verified work records and an issuing/review process are connected. Internal store builds are suitable for interface testing, not real bookings or production release.
