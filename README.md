# Torre Forte

Sistema de **gestão de manutenção** de veículos automotores e embarcações: contratos, ordens de serviço, orçamentos e módulo financeiro contratual, com três perfis (Gestor, Cliente, Credenciado).

Projeto de portfólio full-stack (React + TypeScript + Supabase) — demonstrando domínio B2B, auth e regras por perfil.

> Não versionar `.env` / secrets. Use `.env.example`.

## Stack

- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS
- **Backend:** Supabase (PostgreSQL, Auth, Row Level Security)
- **Mapas:** Leaflet
- **Motion:** GSAP / Motion (quando aplicável)

## Como rodar

```bash
npm install
cp .env.example .env   # se existir; senão crie com as chaves Supabase
npm run dev
```

## Destaques para recrutadores

- App de gestão com múltiplos papéis
- TypeScript end-to-end no front
- Persistência e auth via Supabase + RLS
- Domínio operacional real (OS, contratos, financeiro)

## Autor

João Felipe — [GitHub](https://github.com/JoaoFelipeDev) · [Portfólio](https://github.com/JoaoFelipeDev/screenshot-perfect)
