# Kalahub

Kalahub is a mobile-first service discovery app for finding and contacting skilled local professionals.

## Features

- Interactive OpenStreetMap with skill-specific professional markers
- Location permission flow to center discovery around the current device
- Search and skill-category filtering
- Searchable directory of 145 curated skills across 14 fields
- Red-highlighted referral, live-tracking and six-month certificate pathways
- Individual vector icons for craft, repair, technical and creative skills
- Professional save list, profile details and work-request flow
- Manual service-area search, current-location selection and full repair-address entry
- Direct-to-professional payment choices (cash or the professional's Razorpay link)
- Referral and payment dashboard previews
- Editable profile details, saved addresses, help and privacy settings
- Persistent light/dark theme preference on web and mobile
- Continuous GPS updates with an accepted-job location-sharing relay
- Professional and administrator workspaces
- Responsive app navigation and warm white/yellow visual identity
- Updated Kalahub leaf-and-K logo for web, Android and iOS

## Run locally

```powershell
npm install
npm run dev
```

This starts the Vite app and Node.js live-location relay. Open the URL shown by Vite, normally `http://localhost:5173`.

## Firebase and Supabase setup

The website and mobile app start on a Firebase-authenticated login screen. Copy the matching example environment file, then add only public client values:

- Web: copy `.env.example` to `.env`.
- Mobile: copy `mobile/.env.example` to `mobile/.env`.
- Add Firebase web config values and the Google OAuth client IDs for the platforms you support.
- Add the Supabase project URL and anon/public key.
- In Supabase Auth, enable Firebase as a third-party auth provider and configure the Firebase project.
- Apply the SQL files in `supabase/migrations/` to the Supabase project.

Do not put a Supabase service-role key, database password, or Firebase service-account JSON in a browser/mobile environment file. The public worker-location view exposes only verified worker location/display fields. Worker location updates are restricted by the `update_worker_location` database function.

## Native Android and iOS app

The Expo React Native app lives in `mobile/`. To run it in Expo Go on a simulator or phone, stop any existing `npm run dev` process first, then run:

```powershell
npm run dev:mobile
```

For a physical phone, set `EXPO_PUBLIC_API_URL` in `mobile/.env` to the computer's LAN address, for example `http://192.168.1.20:4174`. Keep the phone and computer on the same Wi-Fi network and allow Node.js through the local firewall. `dev:mobile` binds the prototype relay to the local network; use it only on a trusted network. If you also want the website while the mobile relay is running, start `npm run dev:web` in another terminal.

Android standalone builds need a Google Maps Android API key. Set `GOOGLE_MAPS_ANDROID_API_KEY` before building; restrict the key to this app's Android package and signing certificate. iOS uses Apple Maps. See [mobile/README.md](./mobile/README.md) for Expo Go and build details.

## Live location

The customer can opt into continuous GPS updates from the Explore map. After accepting the demo request, the professional must verify the customer's fresh, 4-digit job start code before starting work or GPS sharing. This one-time code expires after 15 minutes and is limited to five attempts; the customer can issue a replacement. The separate private tracking code is created for the accepted job, and the customer enters it in Requests to see the professional moving on the map. Customers can separately opt in to sharing their own location during that tracking session.

Location permission is requested by the browser or device OS. Geolocation requires HTTPS in production (localhost is allowed during development). The relay keeps sessions in memory for up to two hours and does not persist coordinates.

## Profile and appearance

Profile details and saved addresses are stored locally on the current device; they are not backed by a user account or synchronized between devices. The mobile app uses Expo SecureStore for these preferences, while the website uses browser storage. Dark mode is available from the profile screen and is saved locally. Support email drafts are addressed to [kalahub09@gmail.com](mailto:kalahub09@gmail.com) and are sent only by the user's email app; Kalahub does not receive or store the message.

The [privacy notice](./public/privacy.html) describes what this prototype stores and shares.

## Repair requests, payments and referrals

The web request flow sends the four booking fields (work description, preferred date, budget range and repair location) to the local in-memory work-request API. The professional receiver workspace polls that API and can accept or decline the request. Restarting the Node server clears these requests; this is not a persistent or authenticated booking system. The mobile request flow remains a local preview. Neither app accepts payments, uploads completion photos, or issues/redeems referral discounts. The displayed referral code is a demo code, not a trackable invite. Customers can choose cash on delivery or direct payment through a professional's hosted Razorpay link; Kalahub does not collect or hold funds.

Supabase schema foundations are in `supabase/migrations/`, but they have not been applied and the apps are not connected to them. The web and mobile demos generate a fresh 4-digit start code locally for the accepted demo job; it expires after 15 minutes and is limited to five attempts, but is not server-verified. The job-verification migration provides separate, per-job start and completion codes; only hashes are stored, and the codes are expiring and attempt-limited. Integrate the apps with authenticated server endpoints before using verification for real jobs. The existing temporary GPS tracking code is a separate bearer credential and is not an OTP. Before treating any of these features as live, configure Supabase Auth and the app client, provision and verify worker accounts, connect booking and payment status updates, wire photo uploads and confirmation/disputes, and test the migrations and scheduled auto-confirmation in a non-production project. Worker-reported Razorpay payments are not independently verified.

Location search uses OpenStreetMap's public Nominatim service. The professional listings are demo data centered around Tiruppur, so choosing another location can correctly return no nearby professionals; this is not worldwide provider coverage.

**Prototype security note:** the tracking code is a bearer secret; anyone who has it can join that session. This project has no account authentication or persisted booking authorization. Before using it with real customers, add authenticated job-participant checks and deploy the API behind HTTPS/WSS.

## Production build

```powershell
npm run build
npm run preview
```

Map tiles are loaded from OpenStreetMap. Attribution is shown on the map.

## Mobile store testing

The Expo project includes EAS profiles for an internal Android APK and Android App Bundle/iOS TestFlight builds. Follow [mobile/README.md](./mobile/README.md) to link an EAS project and create those builds. A Play Console account, Apple Developer account, signing credentials, restricted Google Maps Android key, and a hosted privacy-notice URL are still required. Store testing builds do not make the prototype booking, referral, payment, certificate or photo flows live.
