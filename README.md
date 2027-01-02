# Techconscience autopilot

Posts short reels to Instagram slowly and safely, answers comments and DMs, and collects leads in a private dashboard.

## How it works
- `content/topics.json`: 15 topics, each with a comment keyword and a free checklist.
- `content/scripts.json`: the video scripts.
- `factory/`: turns a script into a finished video (free English voice, animated screens, captions), then listens to the audio to check it.
- `ops/`: free AIs that write and check new scripts, a daily health check, a weekly review and a monthly council.
- `worker/`: runs on Cloudflare. Posts, replies, stores leads privately and shows the dashboard.

## Safety switches (`worker/wrangler.toml`)
- `HOLD_POSTING = "1"`: nothing is posted. `"0"`: posting is on.
- `BOT_PUBLIC = "0"`: only the owner's test account gets answers. `"1"`: everyone.
- After changing one, run Actions > deploy-worker.

## Posting speed
Month 1: 1 a week. Month 2: 2 a week. Month 3: 3 a week. Then 1, 2, 3, 4 and 5 a day. Never more than 5.
If Instagram limits a post, posting pauses for 2 weeks and restarts one step slower.

## If something breaks
1. Open the dashboard and read Alerts and Health.
2. Open Actions on GitHub. A red mark shows which job failed.
3. Until it is fixed, answer people by hand in the Instagram app.

This repo is public. Never commit tokens, leads, customer phone numbers, message text or the dashboard link.
Fonts: Inter (SIL Open Font License). Voice: Kokoro (Apache 2.0). No music is used.
