# Atlas Display & Moderation Platform

An open-source, real-time message submission, community moderation, and channel display projection application. Created and open-sourced by [@clovea](https://reddit.com/u/clovea_xd).

This project features:
* **Interactive Submitter Dashboard**: Post text or YouTube links. YouTube links automatically parse and render as inline video players on the displays.
* **Real-time Display Channels**: Dynamic channels with automated projection and viewer skip (Like/Dislike) mechanics.
* **Apple-Style Theme**: A clean, premium, light-themed aesthetic inspired by modern minimalist design.
* **Dynamic Mod Fallback**: Bypasses the moderation queue automatically if fewer than 3 active moderators are online.
* **Technical Logs drawer**: Collapsible, statistics-driven progress tracks showing content scores and skip thresholds.

---

## Possible Applications

For a platform like **Atlas**, possible applications include:

### Civic & Public Events
Empowers citizens to project questions, comments, or live feeds onto public screens at community meetings, town halls, or citizen journalism streams. Moderation filters out inappropriate content, while audience voting prioritizes active discussion points.
* Public forums and town halls
* Community meetings
* Peaceful demonstrations and rallies
* Citizen journalism feeds
* Public comment displays

### Conferences & Events
Provides an interactive presentation companion. Attendees submit Q&A questions or YouTube video links to project on the main stage screen, allowing moderators to review submissions in real-time, and letting the audience upvote/downvote to filter the queue.
* Audience Q&A walls
* Conference session feedback
* Event announcements
* Live attendee-submitted videos and messages

### Education
Encourages active learning by turning any classroom display into a collaborative participation wall. Students submit answers, debate points, or media links, while teachers moderate and students vote on submissions.
* Student discussion boards
* Campus event displays
* Classroom participation walls
* Debate and polling systems

### Entertainment
Facilitates watch parties and streams. Communities can collaboratively build and vote on play queues or submit memes and reaction content, letting the crowd's voting power cycle the display.
* Community-curated video channels
* Livestream watch parties
* Fan-submitted content displays
* Interactive audience voting

### Organizations
Serves as a transparent display board for company announcements, peer recognition, or feedback. Employees can submit questions during town halls, while internal moderators approve content to be projected.
* Employee feedback displays
* Company town halls
* Internal announcements
* Team recognition boards

### Public Spaces
Turns public digital signage (community centers, libraries, shared spaces) into active, crowd-curated announcement boards where local news and postings are moderated and displayed.
* Digital signage networks
* Community center information screens
* Library or campus displays
* Local news and event boards

### Media & Journalism
Powering crowdsourced media networks. Viewers submit footage or report live events directly, which are reviewed by editors (moderators) and immediately displayed on broadcast channels based on crowd interest.
* Crowdsourced reporting
* Viewer-submitted footage
* Live moderation of user content
* Community-driven news channels

The combination of **submission → moderation → voting → automatic display** makes it useful anywhere a group wants to collectively decide what content appears on a shared screen or livestream.

---

## Getting Started

### 1. Installation
Install the project dependencies:
```bash
npm install
```

### 2. Run the Development Server
To launch the application locally, run:
```bash
npx next dev --webpack
```
*Note: We force Webpack compiling (`--webpack`) to avoid directory permission constraints associated with Next.js Turbopack in some local directories.*

Open [http://localhost:3000](http://localhost:3000) with your browser.

---

## Managing Channels

Channels are stored in the SQLite database (`cjp-cam.db`) in the `channels` table.

### To Add a Channel:
1. **Via Seeding**: Open `src/lib/db.js` and add your channel inside the seed function (run 1, 2, 3 are default):
   ```javascript
   insertChannel.run(4, 'Channel 4');
   ```
2. **Via SQLite CLI**: Run this command directly in your project root:
   ```bash
   sqlite3 cjp-cam.db "INSERT INTO channels (id, name) VALUES (4, 'Channel 4');"
   ```
3. **Update UI options**:
   * Add the channel option to the dropdown in `src/app/page.js`.
   * Add the channel ID to the display navigation array in `src/app/display/[channelId]/page.js`.

---

---

## Security, Moderation & Display System

The platform is designed with a core set of security and moderation principles, balancing ease of local setup with a clear roadmap for production-grade security:

### 1. Security Features
* **XSS Protection (Incorporated)**: React naturally escapes text outputs to prevent HTML injections. YouTube inputs are strictly parsed for numeric IDs, preventing malicious iframe source redirection.
* **Anti-Spam Rate Limits (Incorporated)**: Mod and viewer votes enforce a 2-second rate limit to prevent script-driven ballot stuffing.
* **Blind Moderation (Incorporated)**: Submissions are anonymous. The system does not save submitter usernames/IPs in the `submissions` table, meaning moderators review content purely on its own merit.
* **Audit Trails (Incorporated)**: Mod votes are recorded with timestamps and IDs inside the database for transparent change tracking.
* **Sybil Protection (Planned)**: Production scaling would involve adding CAPTCHAs (like Cloudflare Turnstile) and IP-based rate limiting via middleware.

### 2. Moderation Mechanics
* **Dynamic Mod Fallback (Incorporated)**: If active moderators online drop below 3, the queue enters fallback bypass mode. Content is automatically approved to avoid streaming interruptions.
* **60% Supermajority Quorum (Incorporated)**: Submission reviews calculate approval/rejection rates against a frozen snapshot of online mods at the exact time the message was received.
* **Automated Pre-Filtering (Planned)**: Integrating NLP packages like `bad-words` or toxicity APIs to auto-reject inappropriate language before it hits human moderators.

### 3. Display & Channel Management
* **Deduplication Safeguards (Incorporated)**: Prevents double posting. The server blocks submissions with identical text or links if they are already active or pending moderation.
* **Vacant Channel Autostart (Incorporated)**: If a channel is empty, approved messages automatically skip the queue and project instantly to fill empty displays.
* **Display Cooldowns (Incorporated)**: Viewer downvote actions are rate-limited to 2 seconds to ensure stability.

---

## Deployment & Hosting Roadmap

Depending on your requirements (from quick local prototyping to scalable serverless deployments), choose one of the three architectural options below:

### Level 1: Local Development (Default / Out of the Box)
* **Database**: Local SQLite file (`cjp-cam.db`).
* **Presence Store**: Local in-memory JavaScript Map (`global.activeSessions`).
* **Best For**: Rapid local testing, developer sandboxes, and offline prototyping.
* **Setup**: Zero-configuration required. Simply clone the repository and run:
  ```bash
  npm install
  npx next dev --webpack
  ```

---

### Level 2: Hybrid Persistent Hosting (Supabase Database + Local Presence)
* **Database**: Hosted PostgreSQL (Supabase / Neon).
* **Presence Store**: Local in-memory JavaScript Map.
* **Best For**: Deploying on a persistent single-node server instance (like a VPS, Render, Fly.io, or Docker container) where server memory is shared and persistent, but you want a hosted, persistent database.
* **Setup**:
  1. Create a free Postgres database on [Supabase](https://supabase.com/).
  2. In your Supabase Dashboard, go to **SQL Editor**, paste the SQL schema below, and click **Run**:
     ```sql
     CREATE TABLE IF NOT EXISTS channels (
       id SERIAL PRIMARY KEY,
       name VARCHAR(255) NOT NULL,
       active_submission_id INT,
       viewer_snapshot INT
     );

     CREATE TABLE IF NOT EXISTS submissions (
       id SERIAL PRIMARY KEY,
       content TEXT NOT NULL,
       channel_id INT NOT NULL,
       status VARCHAR(50) NOT NULL DEFAULT 'PENDING_MODERATION',
       auto_approved INT NOT NULL DEFAULT 0,
       moderator_snapshot INT,
       viewer_snapshot INT,
       displayed INT NOT NULL DEFAULT 0,
       is_active INT NOT NULL DEFAULT 0,
       created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
     );

     CREATE TABLE IF NOT EXISTS votes (
       id SERIAL PRIMARY KEY,
       submission_id INT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
       user_id VARCHAR(255) NOT NULL,
       vote_type VARCHAR(50) NOT NULL,
       voted_at BIGINT NOT NULL,
       created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
       CONSTRAINT unique_vote UNIQUE (submission_id, user_id)
     );

     INSERT INTO channels (id, name) VALUES 
     (1, 'Channel 1'),
     (2, 'Channel 2'),
     (3, 'Channel 3')
     ON CONFLICT (id) DO NOTHING;
     ```
  3. Install the Postgres driver locally:
     ```bash
     npm install pg
     ```
  4. Replace the contents of `src/lib/db.js` with this Postgres pool adapter:
     ```javascript
     import { Pool } from 'pg';
     const connectionString = process.env.DATABASE_URL;
     const pool = new Pool({
       connectionString,
       ssl: { rejectUnauthorized: false }
     });
     const db = {
       prepare: (sql) => ({
         run: async (...params) => {
           const formattedSql = sql.replace(/\?/g, (_, idx) => `$${idx + 1}`);
           const res = await pool.query(formattedSql, params);
           return { lastInsertRowid: res.rows[0]?.id, changes: res.rowCount };
         },
         get: async (...params) => {
           const formattedSql = sql.replace(/\?/g, (_, idx) => `$${idx + 1}`);
           const res = await pool.query(formattedSql, params);
           return res.rows[0];
         },
         all: async (...params) => {
           const formattedSql = sql.replace(/\?/g, (_, idx) => `$${idx + 1}`);
           const res = await pool.query(formattedSql, params);
           return res.rows;
         }
       }),
       transaction: (fn) => fn
     };
     export default db;
     ```
  5. Add your database connection string in your local `.env` or host dashboard as `DATABASE_URL`.

---

### Level 3: Production Serverless (Supabase + Upstash Redis)
* **Database**: Hosted PostgreSQL (Supabase / Neon).
* **Presence Store**: Hosted serverless Redis (Upstash Redis).
* **Best For**: Deploying on serverless platforms (like **Vercel** or Netlify) where compute nodes are stateless, isolated, and scale horizontally across multiple regions.
* **Setup**:
  1. Follow **Level 2** steps above to set up Supabase and update `src/lib/db.js`.
  2. Create a free serverless Redis store on [Upstash](https://upstash.com/).
  3. Install the Upstash Redis SDK:
     ```bash
     npm install @upstash/redis
     ```
  4. Replace the contents of `src/lib/sessions.js` with this Redis client (Redis handles TTL timeouts automatically via `ex: 60`):
     ```javascript
     import { Redis } from '@upstash/redis';
     const redis = new Redis({
       url: process.env.UPSTASH_REDIS_REST_URL,
       token: process.env.UPSTASH_REDIS_REST_TOKEN,
     });
     export async function registerHeartbeat(userId, role, channelId = null) {
       const key = `presence:${channelId || 'global'}:${role}:${userId}`;
       await redis.set(key, Date.now(), { ex: 60 });
     }
     export async function getActiveCounts(channelId = null) {
       const modPattern = `presence:global:moderator:*`;
       const viewerPattern = channelId ? `presence:${channelId}:viewer:*` : `presence:*:viewer:*`;
       const modKeys = await redis.keys(modPattern);
       const viewerKeys = await redis.keys(viewerPattern);
       return {
         moderators: modKeys.length,
         viewers: viewerKeys.length
       };
     }
     ```
  5. Add these environment variables in your Vercel Project Settings:
     * `DATABASE_URL` = (Your Supabase PostgreSQL connection string)
     * `UPSTASH_REDIS_REST_URL` = (Your Upstash Redis URL)
     * `UPSTASH_REDIS_REST_TOKEN` = (Your Upstash Redis Token)
  6. Deploy your project on Vercel from your GitHub repository.
