# AlboTech team profiles

Use Node 24. From a fresh checkout run `npm run setup` to install both sets of dependencies and build the app. For local use copy `.env.example` to `.env` if missing. Set `ADMIN_USER_ID`, `ADMIN_PASSWORD` (at least 16 characters), `JWT_SECRET` (at least 32 random bytes), and `MONGODB_URI` including the database name. Never commit `.env`.

## Development

Run `npm run dev` from the project root for Express and Vite together. Open the local URL Vite prints for the public form; append `/admin` for the separate admin portal. The built app is also available at http://127.0.0.1:3100 and the admin portal at http://127.0.0.1:3100/admin. Restart after server or environment changes.

Alternatively run `npm --prefix server run dev` and `npm --prefix client run dev` in two separate terminals. Vite proxies `/api` to Express on `PORT` (3100 by default). Use one approach at a time.

When MONGODB_URI is omitted, development mode temporarily stores up to 60 profiles in memory. When configured but unreachable, check DNS, network access, and Atlas IP access. Some local DNS servers block Node's SRV lookup for `mongodb+srv://` URIs; a standard `mongodb://` replica-set URI with TLS and the Atlas shard hosts is a local workaround. Keep either URI in `.env`, never in source control. Run `node test.mjs` for in-process tests, or `node --env-file=.env test-live.mjs` while the app is running to verify the Vite proxy, MongoDB write and read, admin API, and photo download. The live test removes its own record.

## Deployment

Create one Render **Web Service** from this repository using the **Node** runtime and the repository root. Set the build command to `npm run setup` and the start command to `npm start`. Add `MONGODB_URI`, `ADMIN_USER_ID`, `ADMIN_PASSWORD`, and `JWT_SECRET` as Render environment variables; do not upload `.env`. Use the same values as your local `.env` if you want the same admin login and MongoDB data. In MongoDB Atlas Network Access, allow the Render service's outbound IP ranges so it can connect. Production requires a working database before startup. Render supplies `PORT`, and Express listens on `0.0.0.0` in production.

The public form will be at `https://<your-service>.onrender.com/` and the separate admin portal at `https://<your-service>.onrender.com/admin`. The frontend calls relative `/api` paths, so no localhost URL needs to be changed. After deployment, `https://<your-service>.onrender.com/api/status` should report `"demo":false` and `"available":true`.

The form is public. Submitted profiles and photos are stored in MongoDB's `teamProfiles` collection when MONGODB_URI is set. Admin API requests require a signed JWT that expires after one hour. The admin URL is not linked from the public page. Restrict access at the host if only staff should submit.
