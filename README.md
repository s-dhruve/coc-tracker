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

## Upgrade planner

Both pages share your import, active timers, and saved discount. Left to Max targets TH19. Rush Fixer targets one Town Hall below your imported level. Open a category to inspect individual upgrades. Grouped copies show per-copy time and cost. Category totals include all required copies. The bars measure completed upgrade work. Builder category times and the combined builder estimate divide remaining work by six, assuming all builders stay busy. Individual building, trap, hero and Guardian upgrades run sequentially. Pets have their own queue.

Active timers contribute their estimated remaining time and their paid cost is omitted. Future costs and durations use the selected boost. When migrating older settings, the tracker uses the previous Builder Boost. Flexible wall costs are listed once. Export IDs without reference data are flagged. The next-six lists check the imported Town Hall, hero and research facility limits, and active items. Resources and builder availability are assumed.

The planner uses Home Village reference data from [Goblins Farm build 19.32.5](https://github.com/GoblinsFarm/clash-of-clans-data/tree/25ebfb777bf7aab497fc23873bc3fc2298f4cc39), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Level tables and building counts are condensed in `planner-data.js`. Export mappings and research facility requirements use the [community mapping](https://gist.github.com/rahulkhatri137/a8449943df45100c5f1e1359cd9ec67a) and [ClashKing static data](https://github.com/clashkinginc/clashy.go/tree/HEAD/static).
