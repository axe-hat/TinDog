# 🐾 TinDog — a full-stack dating app for dogs

TinDog started life as the classic **HTML + Bootstrap landing page** from Dr. Angela Yu's
_Complete Web Development Bootcamp_. This repository takes that concept end-to-end and turns it
into a real, interactive **full-stack web application**: create a profile for your dog, swipe
through pups nearby, match, and chat — all backed by a REST API and a database.

The original landing page is preserved (faithfully re-built as a React component and archived
under [`legacy/`](./legacy)) so nothing from the tutorial is lost.

---

## ✨ Features

- **Marketing landing page** — animated gradient hero, feature highlights, testimonial, press
  strip and three-tier pricing (Chihuahua / Labrador / Mastiff), all from the original design.
- **Authentication** — email + password sign-up and login with hashed passwords (bcrypt) and
  JWT sessions.
- **Swipe deck** — draggable, physics-y profile cards with like/pass, keyboard shortcuts
  (← / →) and a satisfying "It's a match!" moment.
- **Matches & chat** — a matches list plus a real conversation view; demo dogs reply so the
  chat feels alive.
- **Profile editor** — update your dog's name, breed, age, city and bio, and regenerate its
  avatar.
- **Self-contained artwork** — every dog photo, the phone mock-up and the press logos are
  generated **inline as SVG**, so the app needs zero external image hosts.
- **Responsive & accessible** — works from phone to desktop.

---

## 🧱 Tech stack

| Layer      | Technology                                                        |
|------------|-------------------------------------------------------------------|
| Frontend   | React 18, TypeScript, Vite, React Router, Bootstrap 5 (+ custom CSS) |
| Backend    | Node.js, Express, TypeScript                                      |
| Database   | SQLite (via `better-sqlite3`)                                     |
| Auth       | JWT (`jsonwebtoken`) + `bcryptjs`                                 |
| Tooling    | npm workspaces, `tsx`, `concurrently`                             |

---

## 📁 Project structure

```
TinDog/
├── client/                 # React + Vite + TypeScript frontend
│   ├── src/
│   │   ├── components/      # Navbar, Footer, SwipeCard, MatchModal, Graphics…
│   │   ├── pages/           # Landing, Login, Signup, Discover, Matches, Chat, Profile
│   │   ├── auth/            # AuthContext (JWT in localStorage)
│   │   └── api.ts           # typed fetch client
│   └── vite.config.ts       # dev proxy /api -> :4300
├── server/                 # Express + SQLite + JWT backend
│   ├── src/
│   │   ├── routes/          # auth, dogs, swipes, matches
│   │   ├── db.ts            # schema + connection
│   │   ├── seed.ts          # 12 demo dogs
│   │   └── avatar.ts        # deterministic SVG dog-avatar generator
│   └── .env.example
├── legacy/                 # the original static bootcamp page (index.html + style.css)
└── package.json            # npm workspaces + scripts
```

---

## 🚀 Getting started

**Prerequisites:** Node.js 18+ and npm.

```bash
# 1. Install everything (root + both workspaces)
npm install

# 2. Configure the server (optional — sensible defaults are used otherwise)
cp server/.env.example server/.env
#   then edit server/.env and set a strong JWT_SECRET

# 3. Run frontend + backend together (dev)
npm run dev
```

- Frontend (Vite): **http://localhost:5173**
- Backend (API): **http://localhost:4300** (Vite proxies `/api` calls to it)

Open **http://localhost:5173**, click **Join free**, create your dog, and start swiping. The 12
demo dogs like you back automatically, so you'll match right away.

### Production build

```bash
npm run build     # builds the client, then compiles the server
npm start         # serves the built client + API together on http://localhost:4300
```

In production the Express server serves the compiled React app, so everything runs on a single
port (`4300`).

---

## 🔌 API overview

| Method | Endpoint                       | Description                          |
|--------|--------------------------------|--------------------------------------|
| POST   | `/api/auth/signup`             | Create account + dog profile         |
| POST   | `/api/auth/login`              | Log in, returns a JWT                |
| GET    | `/api/auth/me`                 | Current user + dog                   |
| GET    | `/api/dogs/discover`           | Swipe deck (unseen dogs)             |
| PUT    | `/api/dogs/me`                 | Update my dog profile                |
| POST   | `/api/swipes`                  | Like/pass a dog (returns match)      |
| GET    | `/api/matches`                 | My matches                           |
| GET    | `/api/matches/:id/messages`    | Conversation thread                  |
| POST   | `/api/matches/:id/messages`    | Send a message                       |
| GET    | `/api/plans`                   | Pricing tiers                        |

All routes except signup/login and `/api/plans` require an `Authorization: Bearer <token>` header.

---

## 🔒 A note on secrets

No secrets are committed. `server/.env` is git-ignored; only `server/.env.example` (with a
placeholder `JWT_SECRET`) is tracked. Set a real `JWT_SECRET` in your own `server/.env` before
deploying anywhere public.

---

## 🙏 Credits

- Original **TinDog** concept and landing-page design from
  [The Complete Web Development Bootcamp](https://www.udemy.com/course/the-complete-web-development-bootcamp/)
  by Dr. Angela Yu.
- Built with [React](https://react.dev/), [Vite](https://vitejs.dev/),
  [Express](https://expressjs.com/) and [Bootstrap 5](https://getbootstrap.com/).
