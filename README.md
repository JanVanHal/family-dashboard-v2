# Family Home Dashboard

A family home dashboard that runs as a static site on GitHub Pages. Each person signs in with Google in the browser. Shared data lives in the family's own Google Sheet. There is no server and no build step. Open the site at `https://<user>.github.io/<repo>/`.

`js/config.js` ships with empty `CLIENT_ID` and `SHEET_ID`. Values saved in the browser are used first. Nothing secret belongs in this repo.

## Features

- **Home.** Today and Tomorrow cards, each with a round "+" add button. The Chores, To-dos, Meals, and Board cards also have "+" buttons. A Local clock card and a second-timezone clock card. Weather. Cards can be dragged and hidden. Reset layout restores the original order and shows every card.
- **Calendar.** Google and local events are merged. Show or hide each calendar. Open a day for its details.
- **Family.** Members with colours and emoji.
- **Mail.** The last 10 inbox emails, with School, Sport, and Work filters. Read-only.
- **Lists.** Shopping list, Chores, To-dos, and Meals, each with favourites and Copy list.
- **Board.** A family message board.
- **Info.** A shared notes box.
- **Settings.** Location, timezone, currency, and 4 colour themes (each with light and dark). Reset layout and Google setup.

The theme control switches light and dark and remembers the choice on that device. Settings offers Terracotta (the default), Ocean, Forest, and Lavender. Each theme works in light and dark.

## Data and privacy

Google sign-in happens in the browser. The sign-in token is kept only for the browser session. Shared data lives in the family's own Google Sheet. Nothing secret is stored in the repo. Do not commit a client secret, API key, or refresh token.

Gmail access is read-only: the dashboard lists mail and opens it in Gmail. It cannot send, delete, or change mail. Calendar access is read-only. The sheet is read and written for the shared lists.

Weather comes from Open-Meteo and needs no key. It can show before anyone signs in.

## Setup

1. Create a Google Cloud project.
2. Enable the Google Calendar, Gmail, and Google Sheets APIs.
3. Configure the OAuth consent screen and add each family member as a test user. While the app is in Testing, only those accounts can sign in. Use these scopes:
   - `https://www.googleapis.com/auth/calendar.readonly`
   - `https://www.googleapis.com/auth/gmail.readonly`
   - `https://www.googleapis.com/auth/spreadsheets`
4. Create an OAuth client ID of type Web application, with the site's address as an authorised JavaScript origin (for example `https://<user>.github.io`). Leave the redirect URI blank. This page uses the browser token flow. Copy the client ID. It looks like `YOUR_CLIENT_ID`.
5. Create a Google Sheet and share it with the family members as Editor.
6. Copy the Sheet ID (the part of the Sheet's address between `/d/` and `/edit`). It looks like `YOUR_SHEET_ID`.
7. Open the site's Setup page (`https://<user>.github.io/<repo>/`), paste the client ID and Sheet ID, and sign in. The first sign-in creates any missing tabs. You do not need to add them yourself.
8. Use "Copy family link" to set up the other family devices. Opening that link saves the same client ID and Sheet ID in that browser and then removes them from the address bar.

Google will refuse sign-in from an origin that is not on the client. Use the GitHub Pages address you authorised.

Settings includes Google setup. It shows whether the values are set (the client ID is shortened) and can change them, copy the family link, or clear the saved values. After a clear, the app uses `js/config.js` again, or the setup page when those are empty too.
