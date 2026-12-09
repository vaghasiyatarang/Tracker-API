# Employee Working Hours Tracker — NestJS Backend

Multi-company backend for tracking employee working hours (clock in / clock out).
Built with NestJS, MongoDB (Mongoose), JWT authentication and Swagger.

## Setup

```bash
npm install
cp .env.example .env      # then edit the values
npm run start:dev
```

- API base URL: `http://localhost:3000/api`
- Swagger docs: `http://localhost:3000/docs`
- Health check: `GET /api/health`

### Environment variables (`.env.example`)

| Variable | Purpose |
|---|---|
| `PORT` | Server port (default 3000) |
| `NODE_ENV` | `development` / `production` / `test` |
| `MONGODB_URI` | MongoDB connection string. **Must be a replica set** (see below) |
| `JWT_SECRET` | Secret for signing tokens. At least 32 characters in production |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `1d` |
| `CORS_ORIGINS` | Comma-separated frontend URLs allowed to call the API |
| `SWAGGER_ENABLED` | `false` hides `/docs` |

The app refuses to start if `MONGODB_URI` or `JWT_SECRET` is missing.

### MongoDB must be a replica set

Company registration and employee signup use database transactions, and MongoDB only supports
transactions on a replica set. MongoDB Atlas works out of the box. For local development:

```bash
mongod --dbpath ./data --replSet rs0
mongosh --eval "rs.initiate()"
# MONGODB_URI=mongodb://localhost:27017/tracker?replicaSet=rs0
```

### Existing data (migration)

Users and attendance created before this version have no `companyId`. Edit the company name/email at the top of
`migrations/001-add-company-to-existing-data.js`, then run once:

```bash
mongosh "<MONGODB_URI>" migrations/001-add-company-to-existing-data.js
```

Users without a company cannot log in until this is done. Indexes are created automatically by Mongoose on startup.

## Commands

```bash
npm run start:dev    # development with reload
npm run build        # production build
npm run start:prod   # run the build (node dist/main)
npm run typecheck    # TypeScript check
npm run lint         # oxlint
npm test             # unit tests
npm run test:e2e     # end-to-end tests (needs MONGODB_URI_TEST, a replica set)
```

## Known limitations
- **Email ownership is not verified.** Signup trusts that whoever knows an invited email can register it. Adding email
  verification needs an email service (SMTP/provider), which is not included.
- Work belongs to the date of clock-in; a session that crosses midnight is counted on the day it started.
- Sessions are not closed automatically if an employee forgets to clock out.
- One email can belong to only one account (and so one company).
