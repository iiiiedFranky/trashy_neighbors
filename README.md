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

## Project structure

- `src/app/` — Expo Router screens and layouts
- `src/components/` — shared UI components
- `src/hooks/` — shared hooks
- `lib/` — service integrations, including Supabase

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
