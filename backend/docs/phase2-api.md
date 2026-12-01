# Phase 2 API for the React frontend

Use the existing `VITE_API_BASE_URL` setting, which defaults to `/api` through the Vite proxy. The Express server defaults to port 3000. Use JSON for request bodies and send the login or registration response's `token` on each protected request.

```js
const api = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const login = await fetch(`${api}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
const result = await login.json();
if (!login.ok) throw new Error(result.error);
const { token } = result;
const response = await fetch(`${api}/auth/me`, {
  headers: { Authorization: `Bearer ${token}` },
});
if (!response.ok) throw new Error((await response.json()).error);
const user = await response.json();
```

Use the user's role to choose the workspace. If a protected call returns `401`, clear the session and ask the user to sign in again. The API issues short-lived access tokens. Logout clears the token on the client. For protected JSON writes, send both `Authorization: Bearer <token>` and `Content-Type: application/json`.

## Demonstration accounts

Run `NODE_ENV=development npm run seed:demo` in `backend/` after applying the migration to your local development database. The accounts are separate from the employers in the original listing seed.

| Role | Email | Password |
|---|---|---|
| Employer | `employer@demo.example` | `DemoEmployer!2026` |
| Applicant | `applicant@demo.example` | `DemoApplicant!2026` |

Sign in as the demo employer and create a posting. Switch to the demo applicant, apply, then switch back to the employer to set the status. Sign in as the applicant again to see the notification.

## Authentication

| Method and path | Access | JSON body | Success |
|---|---|---|---|
| `POST /api/auth/register` | Public | `name`, `email`, `password`, `role`, and `company_name` for employers | `201` with `{ user, token }` |
| `POST /api/auth/login` | Public | `email`, `password` | `200` with `{ user, token }` |
| `GET /api/auth/me` | Signed in | None | `200` with the user object |

Register with `role` set to `applicant` or `employer`. Emails are trimmed and compared case-insensitively. Registration passwords must be at least eight characters and no more than 72 UTF-8 bytes.

Example register request and response.

```json
{"name":"Sam Chen","email":"sam@example.com","password":"ExamplePass!2026","role":"employer","company_name":"Example Studio"}
```

```json
{"user":{"id":12,"name":"Sam Chen","email":"sam@example.com","role":"employer","company_name":"Example Studio"},"token":"<signed JWT>"}
```

Example login body.

```json
{"email":"sam@example.com","password":"ExamplePass!2026"}
```

## Jobs

| Method and path | Access | JSON body | Success |
|---|---|---|---|
| `GET /api/jobs/mine` | Employer | None | `200` with an array of the employer's active, closed, and filled postings that have not been removed |
| `POST /api/jobs` | Employer | Required title, description, location, and job type. Optional requirements, salaries, and status. | `201` with the created posting |
| `PATCH /api/jobs/:id` | Owning employer | One or more fields from the create body | `200` with the updated posting |
| `DELETE /api/jobs/:id` | Owning employer | None | `204` with an empty body |

`job_type` accepts `Full-time`, `Part-time`, `Contract`, `Internship`, or `Temporary`. Job status accepts `open` (the default), `closed`, or `filled`. `requirements` is optional multiline text. Salaries accept numbers or decimal strings with up to two fractional digits. Send `null` or an empty string to clear a salary. Salary responses use PostgreSQL decimal strings. The server assigns `employer_id` from the token.

Example create body and response. A PATCH can send only `{"status":"closed"}`.

```json
{"title":"Junior Developer","description":"Maintain web applications.","location":"Remote","job_type":"Full-time","requirements":"JavaScript\nPostgreSQL","min_salary":50000,"max_salary":70000}
```

```json
{"id":24,"employer_id":12,"title":"Junior Developer","description":"Maintain web applications.","location":"Remote","job_type":"Full-time","requirements":"JavaScript\nPostgreSQL","min_salary":"50000.00","max_salary":"70000.00","status":"open","created_at":"2026-11-30T18:00:00.000Z","updated_at":"2026-11-30T18:00:00.000Z"}
```

`GET /api/jobs`, `GET /api/jobs/search`, and `GET /api/jobs/:id` remain public. They return the existing job fields plus `requirements`. The detail endpoint also returns `status` so applicants can see when a posting is closed or filled. Public search is open-only. The public catalog includes closed and filled postings. Removed jobs disappear from public and employer job lists. The employer job list includes the company's display fields and status. A removed job's applications remain accessible to its employer and to each applicant through their respective histories.

## Applications

| Method and path | Access | JSON body | Success |
|---|---|---|---|
| `POST /api/jobs/:id/applications` | Applicant | Optional `cover_letter` string, up to 10,000 characters | `201` with the new application |
| `GET /api/applications/mine` | Applicant | None | `200` with the applicant's history |
| `GET /api/jobs/:id/applications` | Owning employer | None | `200` with the applications, including applicant names |
| `PATCH /api/applications/:id/status` | Owning employer | `{"status":"offer"}` | `200` with the application and updated status |

Example submission body and response.

```json
{"cover_letter":"I would like to apply for this position."}
```

```json
{"id":31,"job_id":24,"applicant_id":13,"cover_letter":"I would like to apply for this position.","status":"applied","applied_at":"2026-11-30T18:10:00.000Z"}
```

Example applicant history response.

```json
[{"id":31,"job_id":24,"cover_letter":"I would like to apply for this position.","status":"offer","applied_at":"2026-11-30T18:10:00.000Z","job_title":"Junior Developer","job_removed":false,"employer":"Example Studio"}]
```

Employer application review returns an array of submission objects with `applicant_name` and `job_title`. The status response returns a submission object with `job_title` and the new `status`. Status values are `applied`, `offer`, and `denied`. Submitting sets `applied`. An employer change creates one notification. Repeating the same status returns success and creates zero additional notifications. When `job_removed` is true, show the history record without linking to the public job detail.

## Profile and notifications

| Method and path | Access | JSON body | Success |
|---|---|---|---|
| `GET /api/profile` | Signed in | None | `200` with the user's profile |
| `PATCH /api/profile` | Signed in | `bio` up to 2,000 characters and/or `profile_picture_url` up to 2,048 characters | `200` with the updated profile |
| `GET /api/notifications` | Signed in | None | `200` with the user's notifications, newest first |
| `PATCH /api/notifications/:id/read` | Notification recipient | None | `200` with the notification and `is_read: true` |

Use an HTTP(S) image URL. Set either profile field to `null` to clear it. Example profile patch and response.

```json
{"bio":"CS312 student","profile_picture_url":"https://images.example.com/sam.png"}
```

```json
{"id":12,"name":"Sam Chen","email":"sam@example.com","role":"employer","company_name":"Example Studio","bio":"CS312 student","profile_picture_url":"https://images.example.com/sam.png"}
```

Example notification list. The mark-read response returns the updated notification object without the derived `job_title` field, so merge its `is_read` value into the existing list item.

```json
[{"id":41,"application_id":31,"application_status":"offer","message":"Your application for Junior Developer is now offer.","is_read":false,"created_at":"2026-11-30T18:20:00.000Z","job_title":"Junior Developer"}]
```

## Errors

| HTTP status | Meaning and example |
|---|---|
| `400 Bad Request` | Invalid body, field, status, or ID. Example `{"error":"Invalid job fields"}`. |
| `401 Unauthorized` | Missing, invalid, or expired bearer token, or incorrect login credentials. Example `{"error":"Invalid email or password"}`. |
| `403 Forbidden` | Signed in with the wrong role. Example `{"error":"Forbidden"}`. |
| `404 Not Found` | The resource is missing or outside the caller's ownership. Applying to a removed job also returns this status. Example `{"error":"Job not found"}`. |
| `409 Conflict` | Email already registered, duplicate application, or a posting is closed or filled. Example `{"error":"You already applied for this job"}`. |
| `413 Content Too Large` | JSON exceeded Express's default body limit. Example `{"error":"Request body too large"}`. |
| `500 Internal Server Error` | Unexpected database or server issue. Example `{"error":"Internal server error"}`. |

## React integration

- Employer sign-up submits the company name as `company_name`. The auth provider keeps the access token in session storage and restores account identity with `GET /auth/me`.
- The employer dashboard reads `GET /jobs/mine` and submits the existing requirements textarea as multiline text.
- The profile form saves biography and an HTTP(S) picture URL. The former skills field and direct image uploads have no persistence endpoint. Applications support an optional cover letter. Resume uploads have no endpoint.
- Applications and notifications use live data. The notifications list and header count refresh on navigation and after marking a notification as read.
