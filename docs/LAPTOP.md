# RentaKo on another computer

## Set it up

1. Install Claude from https://claude.com/download and sign in.
2. Make a new, empty folder, such as `C:\RentaKo`. Not in OneDrive, Desktop or Documents.
3. Open that folder in Claude (Code) and paste this. Claude does the rest.

```text
Set up my RentaKo project on this computer and get it running, from start to finish. I'm not a developer, so do every technical step yourself, one after the other, without asking me things you can find out. Stop only when you need my hands: a "Yes" window from Windows, a restart, or a sign-in. Then tell me in one line what to click. Keep your messages short and simple.

I allow you to install Git, Node.js and Docker Desktop (I accept their license terms), to download my project and everything it needs, and to run it on this computer.

1. PROGRAMS. Check for Git, Node.js 22.18 or newer, and Docker Desktop. Install only what's missing, from the official source. On Windows use winget: Git.Git, OpenJS.NodeJS.LTS and Docker.DockerDesktop. Docker needs WSL 2, so run "wsl --install --no-distribution" or "wsl --update" if it's missing or old. On a Mac use the official installers. After installing, reload PATH so you can use the new programs right away. If a restart is really needed, tell me: I'll come back to this chat and type "continue", and you go on where you stopped. Then start Docker Desktop and wait until it's running.

2. PROJECT. Use the folder I opened if it's empty. If not, make C:\RentaKo (on a Mac: ~/RentaKo). Get https://github.com/modi0704/CarRentalService directly into that folder, not into a folder inside it. If RentaKo is already there, run git pull. Never throw away changes that aren't uploaded yet: tell me about them instead.

3. RULES. Read CLAUDE.md, README.md, docs/RENTAKO_SPEC.md and docs/RENTAKO_BUILD_PLAN.md, and follow the rules in CLAUDE.md from now on. Only for this project, set the Git name to "RentaKo" and the Git email to "dev@rentako.test". The project is public, and my own email must not show.

4. START. Start RentaKo as README.md says and keep it running in the background. The first start downloads a few GB, so wait for it. Never run db:reset. If something fails, find the cause, fix it on this computer and try again. Don't change RentaKo's code for that. If the code really is the problem, tell me.

5. CHECK. Run npm test, npm run types, npm run lint and npm run build. Then use http://localhost:3000 in the browser like a new shop owner: make an account with an @example.test email, confirm it in the test inbox at http://127.0.0.1:54324, make a shop, add a car and open the booking page. Afterwards remove only that test account and that shop.

6. UPLOADING. Run "git push --dry-run" to see if this computer may upload to GitHub. It sends nothing. If GitHub asks for a sign-in, I'll do it.

7. DONE. Open http://localhost:3000 for me. Tell me in a few lines what works, what doesn't, how I start RentaKo myself, which folder to open in Claude next time, where the work stopped and what the next step is. Then wait: no new work and no code changes until I say so.
```

What only you can do: click "Yes" when Windows asks, restart if needed, and sign in to GitHub. Claude may also ask you to allow some steps.

You need about 10 GB of free space and a good internet connection.

## Every day after that

**When you start,** on either computer:

```text
Get the newest version of RentaKo from GitHub, start it, and tell me in a few lines where we stopped.
```

**When you stop,** before you go to the other computer:

```text
Test and save everything, write in the docs where we stopped, and upload it to GitHub. Check first that nothing private goes along.
```

Work on one computer at a time. If you forget to upload, the other computer doesn't have that work.

## What doesn't come along

- **Test shops and accounts.** Each computer has its own. A new one starts empty.
- **Chats.** Claude on the other computer reads the docs instead.
