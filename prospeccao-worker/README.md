# Worker de prospecção — Torre Forte

Fila de e-mail/WhatsApp com delay anti-ban e webhook Z-API para respostas.

```bash
cd prospeccao-worker
pip install -r requirements.txt
python main.py
```

O processo escuta em `http://localhost:8788` e processa campanhas `running` a cada `PROSPECCAO_POLL_SECONDS` (padrão 20s).

Configure na Z-API o webhook de mensagem recebida para:

- desenvolvimento: `https://SEU_TUNEL/webhook/zapi`
- produção: Edge Function `prospeccao-inbound` ou este worker atrás de HTTPS

Variáveis (`.env` na raiz do projeto):

- `VITE_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RESEND_API_KEY` (opcional se a chave estiver em Configurações)
- `ANTHROPIC_API_KEY`
