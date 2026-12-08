# Docker deploy (PostgreSQL + migrations + Flame 9 app)

## VPS low RAM (build fails at `next build`)

Add swap before `docker compose up --build` (as root):

```bash
fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
```

## Root build

```bash
cd /home/falconswift-flame9/cafe-flame9
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --build
```

If **app** build fails, see last lines:

```bash
docker compose -f docker/docker-compose.yml build app --progress=plain 2>&1 | tail -80
```

## Windows → VPS upload

```powershell
$env:DEPLOY_PASS='your-ssh-password'
node scripts/remote-deploy-flame9.mjs
```