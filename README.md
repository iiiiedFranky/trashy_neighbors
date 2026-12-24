# Trashy Neighbors

Trashy Neighbors helps neighboring households consolidate, add, or combine waste materials by category according to available space in their bins. It is a cross-platform app built with Expo, React Native, and Expo Router, and configured to connect to Supabase.

## Requirements

- Node.js and npm
- A Supabase project for features that use the Supabase client
- For native development, the relevant Android or iOS development environment, or a compatible development build

See the [Expo environment setup guide](https://docs.expo.dev/versions/v58.0.0/get-started/set-up-your-environment/) for platform-specific requirements.

## Getting started

1. Clone the repository and enter the project directory.
2. Install dependencies:

   ```sh
   npm install
   ```

3. Create a local environment file from the example:

   ```sh
   cp .env.example .env
   ```

   In Windows PowerShell, use `Copy-Item .env.example .env`.

4. Replace the placeholder values in `.env` with your Supabase project URL and anon/publishable key. These variables are read by the Supabase client:

   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`

   Never put a Supabase `service_role` key or other secret in an `EXPO_PUBLIC_` variable. Expo includes public environment variables in the client app. Do not commit `.env`.

5. Start Expo:

   ```sh
   npx expo start
   ```

   Use the Expo CLI prompts to open the app on a device, simulator, or web browser. Platform-specific shortcuts are also available:

   ```sh
   npm run android
   npm run ios
   npm run web
   ```

## GPS location and future identity verification

The profile setup flow requires a confirmed email and a saved one-time GPS location. Enable email
confirmation in Supabase Auth so unconfirmed users cannot sign in and continue. With the user's
foreground location permission, the app records the device's current coordinates, reported
accuracy, and capture time in the authenticated user's `account_locations` row. Row-level security
lets users access only their own coordinates. The app does not show precise coordinates to other
neighbors.

GPS indicates the device's location at the time of capture; it does not verify a person's identity
or prove that they live at that address. The location check is not a substitute for identity or
residence verification. The identity and residence status UI is disabled for now. Do not enable
identity- or residence-dependent features based only on email confirmation and GPS.

The Stripe Identity implementation remains in the codebase but its UI is disabled until a future
release. It is intended to use Stripe-hosted document and selfie verification. Government ID and
selfie images are not stored in Supabase.

Before testing GPS location capture:

1. Apply `supabase/migrations/20261212000000_account_gps_locations.sql` to enable private GPS
   location storage.
2. Confirm email verification is enabled in the Supabase Auth settings.
3. Apply `supabase/migrations/20261214000000_neighbor_profile_preferences.sql` to enable private
   radius and bin preference storage.
4. Apply `supabase/migrations/20261218000000_neighbor_profile_pickup_schedule.sql` to enable
   weekly pickup-day, pickup-time, and pickup-frequency storage.
5. Apply `supabase/migrations/20261218010000_neighbor_profile_bin_availability.sql` to enable the
   Home screen availability control.
6. Apply `supabase/migrations/20261218220000_neighbor_profile_individual_bin_availability.sql` to
   store availability separately for each bin type.
7. Apply `supabase/migrations/20261220124600_neighbor_profile_needs_space.sql` to store needs-space
   status separately from availability.
8. Apply `supabase/migrations/20261220131700_neighbor_profile_bin_colors.sql` to store each bin
   type's selected color.
9. Apply `supabase/migrations/20261223150000_neighbor_bin_capacity.sql` to store offered bag
   capacity and provide privacy-preserving nearby bin counts.
10. Apply `supabase/migrations/20261223193000_neighbor_bin_bag_totals.sql` to total the standard
    kitchen-bag capacity offered by neighbors for each bin type.
11. Apply `supabase/migrations/20261224100000_neighbor_dropoff_availability.sql` to store weekly
    drop-off days and hours and provide privacy-preserving nearby availability.
12. Apply `supabase/migrations/20261224120000_neighbor_daily_dropoff_windows.sql` to store an
    independent drop-off window for each selected day.
13. Apply `supabase/migrations/20261224200000_bin_space_matching.sql` to enable display names,
    need-space bag counts, and the `match_bin_space` function.

After confirming email and saving GPS location, users continue to profile preferences. They can
choose a search radius from 0.05 to 0.25 miles in 0.05-mile increments, select accessible bin types,
choose accepted and prohibited materials from the catalog, and select pickup days and times. For
each bin selected on a pickup day, choose a frequency (every week, every other week, or once a
month). The profile can be saved after at least one bin has an accepted item and each selected
pickup day has at least one bin type and a valid time, with a frequency selected for each bin. The
weekly pickup section also lets users choose a preset color for each bin type; these colors are
saved to the profile and used on the Home screen and calendar. The neighborhood diagram is
illustrative only; it does not display actual nearby homes.
After setup, the Home screen shows trash, yard waste, and recycling bins with mutually exclusive
availability and needs-space switches. Turning one on turns the other off; each bin shows an
“All set” check when both switches are off. The switches start off; any previous all-bins
availability setting is migrated to all three individual bins. A navigable monthly pickup calendar
shows bin images on scheduled dates. For
every-other-week pickups, profile preferences choose whether the first collection is in the first
or second matching weekday occurrence; once-a-month pickups use the first matching weekday.
The Home screen asks users to confirm each bin-status selection. For every bin type, it shows the
total standard kitchen trash-bag capacity offered by neighbors within the saved search radius.
When the user selects “Has Space,” they can enter how many standard kitchen trash bags could fit
in that bin and press Update to save it; their reported capacity is included in the radius total.
Nearby totals are aggregate only; individual neighbors and precise locations are not exposed.
In profile preferences, users can choose the days and an independent start/end time window for
each day that neighbors may drop off bags, in 15-minute increments. Applying the daily-window
migration preserves each previously selected day's existing shared window. The Home screen groups
matching drop-off windows from nearby neighbors who are currently offering bin space. These
aggregates do not reveal names or exact locations.

The Stripe UI is intentionally disabled. To prepare the future Stripe flow:

1. Enable Stripe Identity for your Stripe account and configure
   document verification with matching-selfie checks.
2. Set `STRIPE_SECRET_KEY` and `STRIPE_IDENTITY_WEBHOOK_SECRET` as Supabase Edge Function secrets.
   Never add either value to `.env`, the app bundle, or an `EXPO_PUBLIC_` variable.
3. Apply `supabase/migrations/20261210000000_identity_verifications.sql` and deploy the three Edge Functions in
   `supabase/functions/`.
4. Configure Stripe to send `identity.verification_session.verified` and
   `identity.verification_session.requires_input` events to the deployed
   `stripe-identity-webhook` function.
5. In Supabase Vault, create secrets named `trashy_neighbors_project_url` and
   `trashy_neighbors_edge_secret_key` containing your project URL and a Supabase secret API key.
   Then run `supabase/setup_identity_redaction_cron.sql` to schedule cleanup hourly.

The webhook starts Stripe data redaction after a completed or failed check. The scheduled job
expires unfinished sessions after 36 hours and requests redaction. Stripe documents that redaction
can take up to four days; monitor webhook and scheduled-job failures to keep the seven-day deletion
target. Identity verification is kept separate from residence verification: Stripe address checks
are invite-only, so the app does not mark a residence as verified based on an ID check alone. Do
not enable listings or address disclosure based only on the identity status.

## Project structure

- `src/app/` — Expo Router screens and layouts
- `src/components/` — shared UI components
- `src/hooks/` — shared hooks
- `lib/` — service integrations, including Supabase
- `supabase/` — database migrations and Edge Functions

## Checks

Run lint and TypeScript checks before submitting changes:

```sh
npm run lint
npx tsc --noEmit
```

There is currently no test script configured in `package.json`.

## Contributing

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening an issue or pull request.

## License

Original project work is distributed under the Apache License 2.0; see [LICENSE](./LICENSE). The repository also contains Expo starter material that remains under its original MIT license; see [NOTICE](./NOTICE).
