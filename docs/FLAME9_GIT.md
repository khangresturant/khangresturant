# Flame 9 GitHub (`ahmad17676/flame9`)

- **Single branch:** `main` only. Do not create feature/release branches on this repo.
- **Workflow:** commit on `main` → `git push` (no `git push --all`).
- **Secrets:** never commit `.env`, `.env.local`, or VPS passwords (`DEPLOY_PASS` is env-only).

```bash
git checkout main
git pull
# ... edit ...
git add -A
git commit -m "describe change"
git push origin main
```

Remote for this project: `https://github.com/ahmad17676/flame9.git`