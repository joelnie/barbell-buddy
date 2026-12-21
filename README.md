# Barbell Buddy

**Barbell Buddy** is a mobile-first Progressive Web App (PWA) for tracking gym sets, reps, and weights in real time with your workout crew. Built with **React + TypeScript + Vite + Tailwind CSS + Supabase Realtime**, it deploys directly to **GitHub Pages** and installs to your iPhone or Android home screen.

> See [`PLAN.md`](./PLAN.md) for the complete standalone product specification and architecture plan.

---

## Features

- **Starter Crew & Open Progress**: Comes ready with **Julie** (pink), **Joel** (Admin), **Leevi**, and **Tuomas**, plus support for adding new lifters anytime. Everyone can view historical sessions and strength curves, and partners in the same workout can log sets for one another.
- **100 % suomenkielinen käyttöliittymä & vaihtuvat treenilauseet**:
  - Koko sovellus on suomeksi (`Treeni`, `Historia`, `Kehitys`, `Asetukset`) ja tukee myös aiemmin luotuja englanninkielisiä Supabase-liikerivejä automaattisesti.
  - Aloitusnäkymässä vaihtuu 22 motivoivaa suomenkielistä treenilausetta (mukaan lukien käyttäjän nimellä personoidut tervehdykset).
  - **Tällä viikolla** näyttää pääkäyttäjän treenipäivät maanantaista sunnuntaihin. Rengas merkitsee kuluvaa päivää ja ✓ treenipäivää. Useampi saman päivän treeni lasketaan yhdeksi treenipäiväksi.
- **Starter & Custom Exercises with Dual Vertical Sliders**:
  - **Left Vertical Slider**: **Toistot** (`1`–`20`) with smooth wheel scrolling and `+` / `−` precision steppers.
  - **Right Vertical Slider**: Exercise-tailored discrete weight stops — **Leuanveto** (`Kuminauha`, `Kehonpaino`, `+2.5` to `+30 kg`, never negative weight), **Penkkipunnerrus** (`20`–`120 kg` by `2.5`), **Kyykky** (`20`–`150 kg` by `2.5`), **Maastaveto** (`25`–`180 kg` by `2.5`), **Käsipaino (x2) / Vinopenkki käsipainoilla** (`Paino (x2)`, `8, 9, 10, 12, …, 40 kg`), **Käsipaino (x1)** (`Paino`, `1, 2, …, 10, 12, …, 40 kg`), **Laite / Talja** (`2.5`–`10 kg` by `1.25`, then `12.5`–`120 kg` by `2.5`), and **Ristitalja (kg / puoli)** (`Paino (/ puoli)`, `2.5`–`10 kg` by `1.25`, then `12.5`–`60 kg` by `2.5`).
- **Participant-Scoped Live Sessions, Parallel Workouts & Live Read-Only Inspection**:
  - Sessions are named by date (`YYYY-MM-DD`).
  - Tap **Uusi treeni** and select who is lifting together. Only selected participants can log or edit sets in that session—allowing other lifters to run separate sessions on the very same day—while non-participants can follow ongoing workouts live in read-only mode (**Käynnissä nyt**) inside the **Treeni** tab.
  - Tap **Lopeta treeni** when finished, or let Barbell Buddy **auto-save and finalize the session at `23:59`** local time automatically (completed sessions then move to **Historia**).
- **4-Tab Mobile Experience**:
  1. **Treeni**: The partner switcher stays below the header even while reading sets. **Lisää sarja** shows the selected lifter, reps and load. It stays above the tabs while adjusting the wheels and scrolls away when you reach the set list. A fast wheel flick glides a short distance; +/− still moves one stop.
  2. **Historia**: Browse previous workouts and expand a session to see the sets. As in active and read-only workouts, each exercise lists lifters in participant order and keeps their individual sets in logging order. Deleting a session requires confirmation.
  3. **Kehitys**: Compare personal records in **Porukka**. In **Oma näkymä**, tap an exercise trend to inspect just that lifter’s chart without leaving the page. For estimated 1RM, the line shows the running record; tap a point for the day’s actual estimate and best set. Select a date in **Treeniaktiivisuus** and expand individual exercises for their sets.
  4. **Asetukset**: Switch Main User, customize themes & secondary widget border colors, manage users and exercises (**Joel** can rename exercises across all sessions), and restore deleted sessions (**Poistetut treenit**, visible to **Joel** at the bottom of Settings).
- **Admin PIN**:
  - Switching Main User to **Joel** requires his 4-digit admin PIN.
  - Anyone can add new users or exercises; **only Joel** can delete users, rename or remove exercises, and restore sessions deleted from history.
- **Themes & Secondary App Colors**:
  - Choose between **Vaalea**, **Tumma**, and **Pinkki** themes.
  - In **Vaalea** and **Tumma** themes, customize **Korostusväri** for widget borders and active highlights (**Neonvihreä**, **Turkoosi**, **Kirkkaanoranssi**, **Sähkönsininen**, **Kirkkaanvioletti**).

---

## Local Development

```bash
npm install
npm run dev
```

Without Supabase environment variables configured, Barbell Buddy automatically runs using its **Local Realtime Store** (`localStorage` + `BroadcastChannel`), syncing instantly across multiple browser tabs out of the box.

### Quality Checks

```bash
npm run typecheck   # TypeScript project build check (tsc -b)
npm test            # Vitest + React Testing Library suite
npm run build       # Production PWA build into dist/
```

---

## Connecting Supabase for Cross-Phone Cloud Sync

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase dashboard, paste the contents of [`supabase/schema.sql`](./supabase/schema.sql), and click **Run**.
   - This creates all tables, starter seed data (`Julie`, `Joel`, `Leevi`, and the 5 exercises), Row-Level Security policies, admin PIN/deletion RPCs, and adds the tables to `supabase_realtime`.
3. Create the **Shared Crew Passcode** account:
   - In Supabase Dashboard → **Authentication → Users → Add user → Create new user**:
     - **Email**: `crew@barbellbuddy.app` (or your preferred crew email)
     - **Password**: Choose a shared crew passcode for Julie, Joel, and Leevi
     - Enable **Auto Confirm User**.
4. Copy `.env.example` to `.env.local` for local cloud testing:
   ```env
   VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<your-anon-public-key>
   VITE_CREW_AUTH_EMAIL=crew@barbellbuddy.app
   ```

---

## Deploying to GitHub Pages

1. In your GitHub repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
2. Open **Settings → Secrets and variables → Actions** and add repository secrets (optional if using Local Realtime mode, required for cross-phone cloud sync):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_CREW_AUTH_EMAIL`
3. Push to `main` (or trigger **Deploy Barbell Buddy PWA to GitHub Pages** manually in the **Actions** tab). Your PWA will be live at `https://<username>.github.io/barbell-buddy/`.

---

## Installing on Mobile

### iPhone (iOS Safari)
1. Open your GitHub Pages URL in **Safari** on iPhone.
2. Tap the **Share** button (square with upward arrow) → **Add to Home Screen** → **Add**.
3. Launch **Barbell Buddy** from your Home Screen.

On iPhones with a notch, the background behind the clock and battery follows **Vaalea**, **Tumma** or **Pinkki**. If an installed copy still shows the old status bar after an update, fully close and reopen it.

### Android (Chrome)
1. Open your GitHub Pages URL in **Chrome**.
2. Tap the **⋮** menu → **Add to Home screen / Install app**.
