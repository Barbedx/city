# City administration

[Українською](admin.uk.md)

Open `/admin` on the City Worker. Use a dedicated, randomly generated `ADMIN_KEY` of at least 32 characters. The browser keeps it in memory until logout or reload. Set the production key as a Worker secret. Keep the existing `STATS_KEY` for `/stats`.

For local use, set `ADMIN_KEY` in the environment of `bun run dev:server` and open
`http://localhost:41063/admin`. When running the game from another local port, add its origin to the server's
`ORIGINS`. Start the game with `VITE_OPERATIONS_URL=http://localhost:41063 bun run dev`.
An empty `VITE_OPERATIONS_URL` disables the connection. Without that variable, the game derives the address
from `VITE_STATS_URL`. The game can start with its built-in defaults when the Worker is unavailable.

- **Launches** shows the existing anonymous, aggregated statistics by UTC day. Opening a mode and
  finishing its initial load are counted separately. These counts are not unique player counts.
- **Player settings** requires a code from the player. The player can create or remove the code in
  the game settings. The administrator enters it and edits the browser's supported overrides. Selecting the
  player's setting for a field removes the override. Changes apply on the next launch. Removing the code
  in the game disconnects the browser. Share a code only with the administrator.
- **Daily quests** assigns an existing calendar template to a local calendar date, explicitly disables
  the quest, or restores the calendar default. A quest with saved progress keeps its original template.
- **Cinema** schedules non-overlapping shows. Enter the hour in the browser's time zone. Use a YouTube video
  whose rights holder permits the show and whose channel allows embedding. The game loads the schedule
  at launch, switches automatically at each boundary and fills gaps with local shorts. The box office
  displays Kyiv time. A change of time or video identifies a new screening, not a transfer of tickets.
- **Chat** reads the latest 50 messages in the global game chat, including the existing Telegram bridge
  when enabled.

The Worker stores schedules and device overrides in the `Admin` SQLite Durable Object. If another
operator changes a record before you save it, reload the record and apply your changes again.
