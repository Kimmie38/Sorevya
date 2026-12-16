# Sorevya

Verified adult social & dating community (UK launch).

The repository is split into two independent apps:

```
Sorevya/
  frontend/   # Next.js (App Router) + TypeScript + Tailwind CSS v4 — all work to date
  backend/    # API & services (not built yet — see backend/README.md)
```

## Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:3000
```

See [`frontend/README.md`](frontend/README.md) for routes, the mock API, PWA
setup, structure and brand tokens.

## Backend

Not implemented yet. The frontend runs on mocks in `frontend/src/lib/auth/api.ts`,
`frontend/src/lib/mock/data.ts` and `frontend/src/lib/ai/mock.ts`; each function
is annotated with the endpoint it will call. [`backend/README.md`](backend/README.md)
lists the planned API surface.
