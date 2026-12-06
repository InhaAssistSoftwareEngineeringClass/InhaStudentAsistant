# Accounts setup (Supabase + Inha Google sign-in)

Accounts are optional for students: everything else in InhaAssist works without one. Signing in
with an Inha Google account (…@inha.edu) adds:

- **Board:** posts with up to 3 photos, the author's profile (name, major, country, languages),
  editing and deleting your own posts, replies, and reports (3 reports hide a post).
- **Sync:** My classes, assignments and exams, attendance, saved places and friends' timetables
  follow you to every phone and laptop you sign in on. Grades (GPA calculator) are never synced.
- **Privacy:** a notice with a tick box before signing in (what is kept, why, until when), the
  privacy page `privacy.html`, and **Delete my account** (photos first, then the account; the
  database removes the profile, posts, replies, reports and synced data with it).

It runs on a free [Supabase](https://supabase.com) project that the team owns. Until
`data/cloud-config.js` has the project's address, accounts stay off and the board keeps using
the Google Sheet (docs/BOARD_SETUP.md).

Why Google sign-in and not email links: Inha's student mail runs on Google Workspace, and
Supabase's built-in email sender only delivers to the project's own team members (sending to
students would need a paid or separately configured mail service).

## 1. Create the Supabase project (5 min)

1. Go to supabase.com → **Start your project** → **Continue with GitHub** (one team member's account).
2. **New project**: name `inhaassist`, region **Northeast Asia (Seoul)**, plan **Free**.
   Let Supabase generate the database password and keep it in a password manager (the app does
   not need it).
3. Wait until the project is ready, then open **SQL Editor** → **New query**, paste all of
   `tools/supabase-schema.sql` and press **Run**. It creates the tables, the rules and the
   `post-photos` storage bucket. It is safe to run again after changes.
4. Team admins (can delete any post or reply): in the SQL Editor run
   `insert into public.admins (email) values ('your.name@inha.edu');` for each member.

5. **Authentication → Sign In / Providers → Email**: turn **off** (the app signs in with Google
   only; the database also refuses Inha addresses that were not confirmed by Google).

Free projects pause after a week with no use: open the app (or the dashboard) before a demo.

**Team 10's project:** `inhaassist` in organization *ISE4133 Team 10* (Seoul),
`https://iztestrkubyatrizlnyj.supabase.co`, owned through Tuymurod17's GitHub sign-in. The Google
client is *InhaAssist web* in the Google Cloud project *My First Project* of the team Google
account; the consent screen is *In production* with the privacy page `privacy.html`.

## 2. Google sign-in (10 min, with the team's Google account)

In the Google Cloud console (console.cloud.google.com):

1. Create a project `InhaAssist`.
2. **Google Auth Platform → Branding**: app name `InhaAssist`, support email = the team address,
   home page `https://inhaassistsoftwareengineeringclass.github.io/InhaStudentAsistant/`, privacy policy
   `https://inhaassistsoftwareengineeringclass.github.io/InhaStudentAsistant/privacy.html`, **Authorized domains**:
   `inhaassistsoftwareengineeringclass.github.io` and `<project-ref>.supabase.co` (plain `supabase.co` is refused).
3. **Audience**: User type **External**, then **Publish app** (status *In production*). Only the
   basic scopes (email, profile) are used, so Google does not need to review the app, and any
   Inha student can sign in.
4. **Clients → Create client** → **Web application**, name `InhaAssist web`:
   - Authorized JavaScript origins: `https://inhaassistsoftwareengineeringclass.github.io` and `http://localhost:8000`
   - Authorized redirect URIs: `https://<project-ref>.supabase.co/auth/v1/callback`
     (copy it from Supabase → Authentication → Sign In / Providers → Google → *Callback URL*)
5. Copy the **Client ID** and the **Client secret**. Google shows the secret only once; if it is
   lost, open the client → ⓘ → **Add secret**.

In Supabase:

6. **Authentication → Sign In / Providers → Google**: turn it on, paste the Client ID and the
   Client secret, **Save**. (The secret stays in Supabase; it never goes into the app.)
7. **Authentication → URL Configuration**:
   - Site URL: `https://inhaassistsoftwareengineeringclass.github.io/InhaStudentAsistant/`
   - Redirect URLs: `https://inhaassistsoftwareengineeringclass.github.io/InhaStudentAsistant/**` and `http://localhost:8000/**`

## 3. Connect the app

1. Supabase → **Project Settings → API Keys** (or **Connect**): copy the **Project URL** and the
   **publishable** key (`sb_publishable_…`, or the legacy `anon` key).
2. Put them in `data/cloud-config.js`:
   ```js
   window.INHA_CLOUD = { url: "https://<project-ref>.supabase.co", key: "sb_publishable_…", domains: ["inha.edu", "inha.ac.kr"] };
   ```
   This key is public by design; the rules in `tools/supabase-schema.sql` protect the data.
   Never put the `service_role` / secret key in the app.
3. Commit and push. Open the app → ⚙ → **Sign in with Inha Google**.

## How it is protected

The database checks every request, whatever the app sends (tested by `test/db/run.sh`):

| Who | Can |
|---|---|
| Everyone | read posts, replies and the names on them |
| Signed in with Google with an Inha account (`@inha.edu`, `@inha.ac.kr`) | write their own profile; post and reply (after adding a name); upload photos into their own folder |
| The author | edit or delete their own posts and replies, and their own photo files |
| Any signed-in user | report a post once; 3 reports hide it |
| Each user | read and write only their own synced data |
| Team admins (`public.admins`) | delete any post or reply |
| Every account | at most 10 posts, 50 replies and 30 photos in 24 hours (against spam) |

Other Google accounts can sign in at Google but are signed out by the app with a message, and
the database refuses their writes anyway. The libraries the app loads from CDNs (Leaflet, the
Supabase client, the QR code maker) carry integrity hashes: if a CDN ever served a changed file,
the browser would refuse it (the map then falls back to the offline sketch). Keep 2-step
verification on the GitHub account that signs in to Supabase and on the team Google account. Photos are shrunk on the phone to 1280 px (about
150–300 KB) before upload; the bucket accepts only JPEG, PNG and WebP up to 3 MB.

**Moderation:** Supabase → Table Editor → `posts` (or `replies`): delete a row to remove it.
Reported posts: table `reports`.

## If something goes wrong

| Message | Fix |
|---|---|
| Google: `redirect_uri_mismatch` | The redirect URI in Google must be exactly `https://<project-ref>.supabase.co/auth/v1/callback` |
| Google: "Access blocked … admin" | Inha's Google Workspace blocks unverified apps for students: ask the university IT office (정보통신처) to allow the app, or add the Google Auth Platform verification |
| Back in the app but not signed in | The app address is missing from Supabase → URL Configuration → Redirect URLs |
| "… is not an Inha account" | Sign in with the …@inha.edu Google account |
| "Could not load the board" | The project is paused (free plan, a week without use): open the Supabase dashboard and **Restore** |
