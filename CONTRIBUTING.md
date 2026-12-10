# Contributing

Thanks for your interest in contributing to Trashy Neighbors!

## Before you start

- Check existing issues and pull requests before starting substantial work.
- For a bug, include steps to reproduce it, expected behavior, actual behavior, and relevant platform/device details.
- For a feature, describe the use case and proposed behavior in an issue before making a large change.
- Never commit `.env`, credentials, private keys, or other secrets. Use `.env.example` to document required public configuration.

## Development setup

Follow the setup steps in [README.md](./README.md). In brief:

```sh
npm install
cp .env.example .env
npx expo start
```

On Windows PowerShell, copy the example with:

```powershell
Copy-Item .env.example .env
```

Add your own Supabase URL and anon/publishable key to `.env` if the work needs Supabase. Never use a `service_role` key in the client app.

## Making changes

- Keep changes focused and preserve existing behavior unless the issue calls for a behavior change.
- Add or update screens in `src/app/`; keep reusable components, hooks, and service code outside the route directory.
- Use Expo Router for navigation and Expo-compatible packages for native functionality.
- Follow the existing TypeScript, formatting, and component patterns.
- Do not hand-edit generated `ios/` or `android/` directories. Configure native behavior through Expo app config or config plugins.
- Update relevant documentation when setup or behavior changes.

## Validation

Before submitting, run:

```sh
npm run lint
npx tsc --noEmit
```

If you cannot run a check, note that in your pull request. Include steps to manually verify behavior on affected platforms. The project does not currently have an automated test script.

## Pull requests

- Use a clear, descriptive title and explain the problem and solution.
- Link related issues.
- Include screenshots or a short recording for visible UI changes, where practical.
- List the checks you ran and any known limitations.
- Keep each pull request focused; avoid bundling unrelated cleanup.

By submitting a contribution, you agree that it is provided under the project's Apache License 2.0.
