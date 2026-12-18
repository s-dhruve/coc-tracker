# Clash Progress Tracker

A small mobile-friendly dashboard for a Clash of Clans village export. It runs in your browser; no account or API key is needed.

## Git Steps
1. Start from up-to-date main
- `git switch main`
- `git pull origin main`
- `git switch -c feature/new-branch-name`

2. Work, commit, push changes
- `git add .`
- `git commit -m "my message"`
- `git push -u origin feature/new-branch-name`
- - eval "$(ssh-agent -s)"
- - ssh-add --apple-use-keychain ~/.ssh/id_ed25519
- - ssh -T git@github.com
git remote set-url origin git@github.com:YOUR-USERNAME/coc-tracker.git
git push -u origin HEAD

3. Finalize
- Open GitHub and merge changes to main. Can delete feature branch once merged.
- Go back to Step 1

#### If switching between devices
1. Push changes to feature branch
- `git add .`
- `git commit -m "my message"`
- `git push -u origin feature/branch-name`

2. On second device
- If feature branch already exists on second device
- `git switch feature/branch-name`
- `git pull`
- If feature branch does NOT already exist
- `git fetch origin`
- `git switch --track origin/feature/branch-name `

## Try it

Open `index.html` in a browser on your computer. In Clash of Clans, open **Settings → More Settings → Data Export** and tap **Copy**. Paste the export into the dashboard and choose **Import village**. The page saves the latest import in the browser on that device.

To use it on your phone, the phone needs access to these app files, for example via a website hosted on your local network or a web host. Opening the page on your computer does not automatically put it on your phone. Browser storage is separate per browser and device; clearing it can delete your saved village.

## Git Steps
1. Start from up-to-date main
- `git switch main`
- `git pull origin main`
- `git switch -c feature/new-branch-name`

2. Work, commit, push changes
- `git add .`
- `git commit -m "my message"`
- `git push -u origin feature/new-branch-name`

3. Finalize
- Open GitHub and merge changes to main. Can delete feature branch once merged.
- Go back to Step 1

#### If switching between devices
1. Push changes to feature branch
- `git add .`
- `git commit -m "my message"`
- `git push -u origin feature/branch-name`

2. On second device
- If feature branch already exists on second device
- `git switch feature/branch-name`
- `git pull`
- If feature branch does NOT already exist
- `git fetch origin`
- `git switch --track origin/feature/branch-name `

## How it works

- `index.html` defines the page and loads the other files.
- `styles.css` controls colors, spacing, and the mobile layout.
- `building-levels.js` contains building levels and their Town Hall requirements.
- `research-levels.js` contains troop, spell, siege machine, and pet levels and Town Hall requirements.
- `upgrade-data.js` contains individual upgrade costs and times.
- `hero-data.js` contains hero level targets, costs, and times.
- `app.js` reads the JSON, stores it locally, and displays building entries and timers.
- `sample-export.json` is your sample data; the app does not load it automatically.

The game export uses numeric IDs. The `names` list in `app.js` translates known IDs into names. Add a new line like `1000000: "Army Camp",` to personalize or extend it. Unrecognized IDs remain visible. Names are based on this [community mapping](https://gist.github.com/rahulkhatri137/a8449943df45100c5f1e1359cd9ec67a); it can lag behind game updates. Some entries represent multiple buildings; `Quantity` comes from the export's `cnt` field. Some special buildings have no regular level.

Timers assume the export's `timestamp` is Unix time in seconds and each `timer` is seconds remaining at export. These countdowns are estimates: helpers, boosts, magic items, and new upgrades can change the actual finish time. Re-import after changes. An estimated completion is not confirmation that an upgrade has finished.

The six overview tiles show Home Village building, trap, and hero timers, sorted by exported remaining time. Builder numbers are display positions, not actual builder identities. Empty tiles mean no matching timer was found; they do not prove a builder is available. Separate Laboratory and Pet House tiles display their export timers. The dashboard assumes six builder slots and does not determine how many builders are unlocked. If an export has more than six matching builder timers, only the first six appear in the overview. Builder Base data is ignored by the dashboard.

Building targets are derived from [Goblins Farm building data](https://github.com/GoblinsFarm/clash-of-clans-data), game build **19.32.5**, read November 27, 2026. The data is available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); this app extracts building levels and Town Hall requirements from it. Credit: [Goblins Farm wiki](https://goblinsfarm.com/wiki/). It is unofficial and may become outdated. Special buildings and missing reference entries show no target. The list only covers exported buildings; it does not count unbuilt buildings, traps, or other categories toward completion. In-progress entries use the level stated in the export; re-import to confirm completion.

The remaining-levels summary includes known building and hero gaps; it multiplies each building gap by its exported quantity (or one when no quantity is given). It includes work shown as in progress at export. Entries with missing targets, missing levels, invalid quantities, or levels above the reference target are counted separately and excluded from the total. The filter only shows entries with known levels remaining. Hero targets use the exported Hero Hall level, independently of the selected Town Hall. Hero Hall caps come from the [community reference table](https://clash-of-clans.1337wiki.com/hero-hall/) and can change with game updates.

The Recommended Upgrade Order section has separate builder, laboratory, and pet sections. Select a target Town Hall from 15 through 18 (the page starts at 18). Laboratory and pet items are ranked by the sum of the times for all remaining levels, longest first. For builders, up to two heroes are prioritized based on the exported Hero Hall level, with other heroes hidden when two are already in progress; buildings follow. When fewer than two heroes are upgrading, a notice suggests the available hero with the longest remaining time when one is known. Heroes and buildings are each ranked longest first within their groups. Ranking is per individual item; building quantities multiply the builder totals, not the per-item ranking. If time data is incomplete, the item appears after those with known times. Active upgrades use the estimated time remaining; their already-paid level cost is omitted. A completed timer remains an estimate until a fresh export confirms it.

Each recommendation section can be expanded separately and has its own Gold, Elixir, Dark Elixir, and work-time totals. Totals cover only known candidates from the export and may be incomplete when reference data or export categories are missing. Laboratory and pet totals cover only their respective queues; no resource total combines all three sections.

The Pet House and Laboratory timelines start at the current time, wait for the respective exported active timer, and then project up to five distinct ranked items. Each item is upgraded through all remaining levels to the selected Town Hall target before starting the next; if an active item still has levels left, only its later levels are scheduled. The projection assumes immediate starts, sufficient resources, and that selected perks remain active, and does not check current eligibility. An expired exported timer is treated as complete for the projection but must be confirmed by a fresh export. Missing export categories, multiple active timers, or missing duration data prevent a reliable full timeline.

The Builder timeline projects the next five assignments across six assumed builder slots. It uses active building, trap, and hero timers for initial availability, assigns the highest-ranked ready item to the next available slot, and treats each building copy separately. Active exported entries are excluded from builder recommendations until a fresh export confirms completion, but their remaining work is included in the totals. Another copy of an upgrading building can still be recommended. Each assignment covers all remaining levels for that item. Builder numbers are display slots; availability, immediate starts, sufficient resources, and uninterrupted work are assumptions. Unknown timers, missing categories, and incomplete duration data can prevent a full projection.

Each timeline item shows the resource cost of its next single level, even though its projected duration covers all remaining levels. In-progress entries show the standard reference cost of the level already started; it may differ from the amount actually paid due to discounts or other game effects. Missing costs are labeled unavailable.

Active Perks lets you choose one Builder Boost and one Lab + Pet Boost, each 10%, 15%, or 20%. Tap a selected button again to turn that boost off. The selection is saved in the browser. For future levels, each selected percentage reduces both cost and time, rounded to the nearest resource unit or second per level. Recommendations, totals, timeline costs, and projected dates use the selected perks and assume they remain active throughout the projection. Timers for upgrades already underway come from the export and are not discounted again. Potion effects and other temporary changes are not modeled.

The builder totals cover the known exported building and hero entries in that section. They exclude walls, traps, the Town Hall itself, unbuilt buildings, unlisted heroes, and entries without usable data, and they may be incomplete. Builder time is combined work for all buildings and heroes, not calendar time with six builders working in parallel. The target is a planning goal and can be above your current Town Hall; the lists do not check whether an upgrade is available now. Your export is stored only in your browser; don't host your personal `sample-export.json` publicly unless you intend to share it.

Research, pet, and hero targets are extracted from the troops, spells, pets, and heroes datasets from [Goblins Farm](https://github.com/GoblinsFarm/clash-of-clans-data), game build **19.32.5**, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The export ID mapping is based on the community mapping linked above. These datasets can become outdated; unknown IDs are counted in the section rather than assumed maxed.
