# RentaKo on another computer

## 1. Install these first

Install them in this order, then restart the computer once.

1. **Git:** https://git-scm.com
2. **Node.js:** https://nodejs.org (choose the LTS version)
3. **Docker Desktop:** https://www.docker.com. Open it once and accept its terms. Leave it open.
4. **Claude:** https://claude.com/download

You need about 6 GB of free space and a good internet connection for the first start.

## 2. Give Claude this prompt

Make a new, empty folder such as `C:\RentaKo`. Don't put it in OneDrive, Desktop or Documents: those often copy files to the cloud and slow everything down. Open the folder in Claude (Code), then paste this:

```text
Set up my RentaKo project on this computer, so I can continue the work from my PC. I'm not a developer. Do the technical steps yourself, and keep your answers short and simple.

1. Check that Git, Node.js (22.18 or newer) and Docker Desktop are installed, and that Docker is running. If something is missing, tell me what to install and wait for me.
2. Download https://github.com/modi0704/CarRentalService into this folder: directly in it, not in a folder inside it. If RentaKo is already here, get the newest version with git pull, and don't throw away changes that aren't uploaded yet. Tell me about them instead.
3. Read CLAUDE.md, README.md, docs/RENTAKO_SPEC.md and docs/RENTAKO_BUILD_PLAN.md. Follow the rules in CLAUDE.md from now on.
4. Only for this project, set the Git name to "RentaKo" and the Git email to "dev@rentako.test". The project is public, and my own email must not show.
5. Start RentaKo as README.md says. The first start downloads a few GB and can take a while. Never run db:reset.
6. Check that it works: run npm test, npm run types, npm run lint and npm run build. Then open http://localhost:3000 in the browser and make a throwaway test account with an @example.test email. The confirmation email shows at http://127.0.0.1:54324. Remove only that account afterwards.
7. Tell me in a few lines: does everything work, where did we stop, and what is the next step? Don't change any code and don't start new work until I say so.
```

## 3. Every day after that

**When you start,** on either computer:

```text
Get the newest version of RentaKo from GitHub, then tell me in a few lines where we stopped.
```

**When you stop,** before you go to the other computer:

```text
Test and save everything, write in the docs where we stopped, and upload it to GitHub. Check first that nothing private goes along.
```

The first upload from a computer asks you to sign in to GitHub in the browser.

Work on one computer at a time. If you forget to upload, the other computer doesn't have that work.

## What doesn't come along

- **Test shops and accounts.** Each computer has its own. A new one starts empty.
- **Chats.** Claude on the other computer reads the docs instead.
