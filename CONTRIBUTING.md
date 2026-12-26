# Contributing to StockPulse

Thanks for helping improve StockPulse. This project is a multi-tenant inventory SaaS; keep changes focused, tested, and safe for other organizations.

## Development setup

1. Install Node 22+ and PostgreSQL 16+.
2. Copy the local env examples and set a real `JWT_SECRET` (32+ characters). If you use Google sign-in, also set `GOOGLE_CLIENT_ID` and add `http://localhost:5173` to that OAuth client's authorized JavaScript origins.
3. Apply `schema.sql` or run the migrations, then sign up for a workspace in the app. There are no demo accounts.
4. Run the API and frontend locally:

   ```bash
   npm --prefix server run dev
   npm --prefix web run dev
   ```

5. Run the checks before opening a pull request:

   ```bash
   npm --prefix server run build
   npm --prefix server test
   npm --prefix web run build
   ```

## Changes

- Keep pull requests scoped to one problem.
- Add or update tests for API behavior, tenant isolation, stock integrity, or CSV handling.
- Update `README.md`, `CHANGELOG.md`, and affected docs when behavior or setup changes.
- Do not commit `.env` files, real secrets, database passwords, or webhook credentials.
- Use clear commit messages, for example `fix(products): validate negative stock adjustments`.

## Daily activity

The repository includes a daily maintenance heartbeat. Run:

```bash
./scripts/daily-commit.sh
```

It runs backend tests and the frontend build, then appends a dated entry to `CHANGELOG.md` and commits it. For hosted automation, a GitHub Actions schedule can run the same checks and commit the heartbeat with `github-actions[bot]`.

The heartbeat records verification status. It is not a substitute for meaningful feature work or a fake commit history.

## Pull requests

- Open an issue for large changes or architecture decisions first.
- Make sure the branch is up to date with `main`.
- Describe the user-visible change and how it was verified.
- Confirm cross-tenant access still returns 404 and stock cannot go negative.
- Keep the diff reviewable; avoid mixing formatting-only changes with behavior changes.

## Code of conduct

Be direct, respectful, and practical. Harassment or personal attacks are not acceptable in issues, pull requests, or discussions.
