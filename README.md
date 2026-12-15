# MediaDesk

**MediaDesk** is a web-based departmental help-desk and ticket management system built for All Saints Cathedral, Nairobi. It gives staff a central place to submit service requests and gives the Media and ICT departments separate workspaces to review, manage and resolve their tickets.

**Live application:** https://media-desk-saint-e7e9.vercel.app  
**Source code:** https://github.com/SaintLT/MediaDesk

## Features

### Ticket management
- Submit service requests to the relevant department.
- Track ticket status from submission through completion.
- Set Low, Medium or High priority.
- Capture required event and due dates.
- Highlight overdue tickets so they are easy to identify.
- View department ticket queues, personal submissions and completed tickets.
- Add supporting attachments and follow ticket activity.

### Department-based access
- Separate Media and ICT administrator workspaces.
- Media administrators can access Media department tickets.
- ICT administrators can access ICT department tickets.
- Normal users can view their own submitted tickets.
- Department access is enforced by PostgreSQL Row Level Security (RLS), not only by frontend navigation.
- Registration is restricted to the organisation's `@allsaintsnairobi.org` email domain.

### Administration and preferences
- Department administrators can manage user accounts and access from Settings.
- Users can update their passwords and appearance preferences.
- Dark and light themes are supported.
- The interface is responsive across desktop and mobile screens.

### Simplified administration
- Ticket handling is managed directly by department administrators; individual ticket assignment is not part of the current workflow.
- Ministries and Deliverable Types configuration screens have been removed from Settings.
- Existing database records for those options have been retained.

## Technology

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| Authentication | Supabase Auth |
| Database | Supabase PostgreSQL |
| Data security | PostgreSQL Row Level Security |
| File storage | Supabase Storage |
| Server-side operations | Supabase Edge Functions |
| Hosting | Vercel |
| Application timezone | Africa/Nairobi |

## Repository structure

The application source is in `mediadesk/`.

```text
MediaDesk/
├── README.md
└── mediadesk/
    ├── src/
    │   ├── components/       Shared UI components
    │   ├── contexts/         Authentication and theme state
    │   ├── lib/              Supabase client and application services
    │   ├── pages/            Application screens
    │   └── types/            TypeScript models
    ├── supabase/
    │   ├── functions/        Supabase Edge Functions
    │   └── migrations/       SQL migration history
    ├── package.json
    └── vercel.json
```

## Run locally

### Requirements
- Node.js 18 or newer
- npm
- A configured Supabase project

### 1. Clone the repository

```bash
git clone https://github.com/SaintLT/MediaDesk.git
cd MediaDesk/mediadesk
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local`.

**Windows PowerShell**
```powershell
Copy-Item .env.example .env.local
```

**macOS / Linux**
```bash
cp .env.example .env.local
```

Set the frontend variables:

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable/anon key |

Only public client credentials belong in frontend variables. Never place a Supabase service-role key or other secret in a `VITE_*` variable, commit it to Git, or expose it in browser code.

### 3. Configure Supabase

MediaDesk depends on its PostgreSQL schema, RLS policies, private Storage bucket and Edge Functions. The SQL files in `mediadesk/supabase/migrations/` document the database migration history.

The live database has evolved alongside the application. Before creating a fresh Supabase project or replaying migrations, review the migration history and confirm the expected schema and policies. Do not blindly apply migrations to an existing production database.

Deploy and configure the required Edge Functions using the Supabase CLI. Keep service-role credentials in server-side Supabase function secrets only. Public registration must remain restricted to the organisation email domain and must not grant administrator privileges.

### 4. Start the development server

```bash
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

## Available commands

Run these from `mediadesk/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run typecheck` | Run the TypeScript type check |
| `npm run build` | Type-check and create the production build |
| `npm run preview` | Preview the production build locally |

Run `npm run build` before deploying changes.

## Deployment

MediaDesk is deployed on Vercel.

For a new Vercel setup:

1. Import the GitHub repository.
2. Set the project root directory to `mediadesk`.
3. Set the build command to `npm run build`.
4. Set the output directory to `dist`.
5. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
6. Configure the Supabase Auth site URL and allowed redirect URLs for the deployment domain.
7. Deploy and test authentication, department access, ticket workflows and file access.

The `vercel.json` file provides SPA routing and response security headers.

## Notifications

The repository includes notification-related backend infrastructure. Production email delivery still requires a verified sender domain and correctly configured email-provider secrets. Do not assume that email notifications are active in a new environment until delivery has been configured and tested.

## Security notes

- PostgreSQL RLS is the enforcement layer for ticket and department data access.
- Media and ICT administrator access must remain department-scoped.
- Normal users must only access their own submitted tickets.
- Public registration must never grant administrator privileges.
- Privileged account operations must remain server-side.
- Keep the Storage bucket private and enforce access through Storage policies.
- Never commit `.env.local`, service-role keys, passwords or production credentials.
- Back up the production database before schema changes or maintenance.

## Development guidelines

- Make changes on the `main` branch unless a different branch is explicitly authorised.
- Preserve the existing authentication, role and department-isolation rules.
- Make database changes through reviewed, version-controlled migrations.
- Test affected requester and administrator workflows.
- Run `npm run typecheck` and `npm run build` before deployment.
- Verify the deployed application after each production release.
