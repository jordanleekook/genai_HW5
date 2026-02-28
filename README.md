# YouTube AI Chat Assistant (Homework 5)

React app with AI chat tools for analyzing YouTube channel data. Includes user accounts (first/last name), YouTube channel data download, and chat tools: **generateImage**, **plot_metric_vs_time**, **play_video**, **compute_stats_json**.

## Setup

1. **Install dependencies**
   ```bash
   npm run install:all
   ```
   Or manually: `npm install` in root, then `npm install` in `client/` and `server/`.

2. **Environment**
   - In `server/`, copy `.env.example` to `.env`.
   - Set `OPENAI_API_KEY` (required for chat and image generation).
   - Set `YOUTUBE_API_KEY` (required for the YouTube Channel Download tab and for generating the sample Veritasium file).

3. **Veritasium sample data**
   - A placeholder `client/public/veritasium-channel.json` is included.
   - To download real data for 10 videos from https://www.youtube.com/@veritasium (so you and the grader can verify it works), run:
     ```bash
     npm run download-sample
     ```
     with `YOUTUBE_API_KEY` set in `server/.env`. This overwrites `client/public/veritasium-channel.json`.

## Run

- **Development (client + server)**
  ```bash
  npm run dev
  ```
  - Client: http://localhost:5173  
  - Server: http://localhost:3001  

- **Server only** (if you already built the client or use another frontend):
  ```bash
  npm run server
  ```

## Features

- **Auth**: Create account (First Name, Last Name, email, password) and login. Names are stored and passed to the AI so it can address the user by name.
- **YouTube Channel Download**: Tab to enter a channel URL (e.g. https://www.youtube.com/@veritasium), set max videos (default 10, max 100), download metadata, and download the result as JSON. Progress bar shown while downloading.
- **Chat**: Drag a channel JSON file (or use “📎 JSON”) to load it into context. Optionally attach an image (“🖼 Image”) as anchor for image generation.
- **Tools** (described in `client/public/prompt_chat.txt`):
  - **generateImage**: Generate an image from a text prompt (and optional anchor image). Image is shown in chat; click to enlarge, link to download.
  - **plot_metric_vs_time**: Plot a numeric field (e.g. view_count, like_count) vs time for channel videos. React chart in chat; click to enlarge, button to download.
  - **play_video**: Show a clickable card (title + thumbnail) that opens the video on YouTube in a new tab. User can ask by title, ordinal (first/last), or “most viewed”.
  - **compute_stats_json**: Mean, median, std, min, max for a numeric field in the channel JSON.

## Tool names (for grading)

- `generateImage`
- `plot_metric_vs_time`
- `play_video`
- `compute_stats_json`

All are defined and described in `client/public/prompt_chat.txt`.
