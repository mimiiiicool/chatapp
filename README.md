# CHATTER — Real-time Chat App

A real-time chat app built with **Node.js**, **Express**, and **Socket.io**.

## Features
- 💬 Multiple chat rooms (general, tech, random, gaming)
- 👤 Usernames with color-coded avatars
- ✍️ Typing indicators (live, per room)
- 📜 Message history (last 50 messages per room, persists while server runs)
- 🟢 Live online user list per room

---

## Run Locally

```bash
# 1. Install dependencies
npm install

# 2. Start the server
npm start

# 3. Open in browser
http://localhost:3000
```

For auto-restart on file changes during development:
```bash
npm run dev
```

---

## Deploy Globally (Free)

### Option A: Railway (Recommended — easiest)
1. Push this folder to a GitHub repo
2. Go to https://railway.app → New Project → Deploy from GitHub
3. Select your repo — Railway auto-detects Node.js
4. Done! You get a public URL like `https://chatter-production.up.railway.app`

### Option B: Render
1. Push to GitHub
2. Go to https://render.com → New Web Service
3. Connect repo, set:
   - **Build command**: `npm install`
   - **Start command**: `npm start`
4. Deploy — get a public URL

### Option C: ngrok (instant, no deploy needed)
```bash
# Run your server locally, then in another terminal:
npx ngrok http 3000
# Share the https://xxxx.ngrok.io URL with anyone
```

---

## Project Structure
```
chat-app/
├── server.js          # Node.js + Socket.io server
├── package.json
└── public/
    └── index.html     # Frontend (single file)
```

---

## Extend It
- Add persistent storage (MongoDB/SQLite) so history survives restarts
- Add private DMs between users
- Add emoji reactions
- Add image/file sharing
- Add user authentication
