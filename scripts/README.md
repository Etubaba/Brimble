Usage notes

- Build a workspace image using Railpack (if installed):

```bash
# from repo root
# build UI image (example)
railpack build -w shipyard-ui -t shipyard-ui:latest
```

- Run container locally with Docker (example):

```bash
docker run -d --name shipyard-ui -p 8080:8080 shipyard-ui:latest
```

- Use Caddy to proxy to running containers. Update `Caddyfile` to point to container ports.
