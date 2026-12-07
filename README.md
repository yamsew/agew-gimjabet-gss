# Agew Gimjabet General Secondary School Website

Bilingual school website for Agew Gimjabet General Secondary School.

## Demo backend foundation

The backend is a Node.js + Express API intended to run separately from the GitHub Pages frontend. PostgreSQL stores only a fictitious demonstration result at this stage.

### Local setup

1. Install Node.js 20 or later and PostgreSQL.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set `DATABASE_URL`.
4. Set `JWT_SECRET` to a random secret of at least 32 characters.
5. Start the API with `npm start`.
6. Check `http://localhost:3000/api/health`.

### Environment variables

- `DATABASE_URL`: PostgreSQL connection string.
- `DATABASE_SSL`: set to `true` only when the database provider requires SSL.
- `JWT_SECRET`: random secret used to sign admin sessions.
- `ADMIN_USERNAME`: admin username, configured in the hosting dashboard.
- `ADMIN_PASSWORD_HASH`: bcrypt hash of the admin password, configured in the hosting dashboard. Never commit a password or hash.
- `ALLOWED_ORIGINS`: comma-separated allowed browser origins.

Generate a bcrypt hash locally with:

```bash
node -e "const b=require('bcryptjs'); b.hash(process.argv[1],12).then(console.log)" "YOUR-LOCAL-PASSWORD"
```

Do not send passwords, hashes, database URLs, or secret values in chat or commit them to GitHub.

### API routes

- `GET /api/health`: API and database health.
- `GET /api/demo/results/AGSS-101`: returns the fictitious demo result.
- `POST /api/admin/login`: admin login, available after environment variables are configured.
- `POST /api/admin/logout`: clears the admin cookie.
- `GET /api/admin/overview`: protected demo overview.
- `POST /api/registrations`: deliberately disabled in demo mode.

### Render deployment outline

Create a Web Service connected to this repository. Use the repository root as the Root Directory, `npm install` as the Build Command, and `npm start` as the Start Command. Add the environment variables in Render's dashboard; do not add secrets to GitHub. Attach a PostgreSQL database and copy its internal connection string into `DATABASE_URL`. Set `DATABASE_SSL` according to the database provider's current connection instructions.

The frontend is hosted separately on GitHub Pages. The browser API URL still needs to be configured and connected before the live forms or admin interface can use this backend.

## Privacy and demo limitations

All records in this stage are fictitious. Public registration is disabled. Do not enter real student names, phone numbers, ages, grades, passwords, or examination results. Activate real student accounts or publish real results only after the school has formally authorized the system and appropriate privacy, access-control, and safeguarding procedures are in place.
