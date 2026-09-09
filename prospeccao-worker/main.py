"""
Worker de prospecção Torre Forte.

Uso:
  cd prospeccao-worker
  pip install -r requirements.txt
  python main.py

Endpoints:
  POST /tick                 — processa 1 item de cada campanha running
  POST /webhook/zapi         — mensagens recebidas (configure na Z-API)
"""
from __future__ import annotations

import asyncio
import re
from datetime import datetime, timezone

from fastapi import FastAPI, Request
from supabase import create_client
import uvicorn

from config import SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, WORKER_POLL_SECONDS
from dispatcher import generate_ai_reply, tick, wa_phone
from zapi_client import ZAPIClient

app = FastAPI(title="Torre Forte Prospecção Worker")
zapi = ZAPIClient()


def sb():
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)


@app.get("/health")
async def health():
    return {"ok": True}


@app.post("/tick")
async def tick_endpoint():
    return await tick()


@app.post("/webhook/zapi")
async def zapi_webhook(request: Request):
    payload = await request.json()
    if payload.get("fromMe"):
        return {"ignored": True}
    phone = re.sub(r"\D", "", str(payload.get("phone") or payload.get("from") or ""))
    body = ""
    if isinstance(payload.get("text"), dict):
        body = str(payload["text"].get("message") or "")
    body = (body or str(payload.get("body") or payload.get("message") or "")).strip()
    if not phone or not body:
        return {"ignored": True}

    client = sb()
    tail = phone[-11:]
    leads = client.table("prospeccao_leads").select("*").or_(f"mobile.ilike.%{tail},phone.ilike.%{tail}").execute()
    lead = None
    for row in leads.data or []:
        mobile = re.sub(r"\D", "", row.get("mobile") or "")
        land = re.sub(r"\D", "", row.get("phone") or "")
        if mobile.endswith(tail) or land.endswith(tail) or phone.endswith(mobile) or phone.endswith(land):
            lead = row
            break
    if not lead:
        return {"unmatched": True}

    client.table("prospeccao_messages").insert({
        "lead_id": lead["id"],
        "channel": "whatsapp",
        "direction": "inbound",
        "body": body,
        "generated_by": "sistema",
    }).execute()

    low = body.lower()
    status = "em_conversa"
    if re.search(r"não tenho interesse|nao tenho interesse|parar|stop|remover", low):
        status = "recusou"
    elif "cnpj" in low or re.search(r"\d{14}", low):
        if re.search(r"quero|aceito|cadastr", low):
            status = "pronto_cadastro"
    elif re.search(r"tenho interesse|pode ser|vamos|quero entrar", low):
        status = "interessado"

    client.table("prospeccao_leads").update({
        "status": status,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }).eq("id", lead["id"]).execute()
    client.table("prospeccao_campaign_targets").update({"status": "replied"}).eq("lead_id", lead["id"]).in_("status", ["sent", "sending"]).execute()

    if lead.get("ai_enabled") and status != "recusou":
        settings = (client.table("prospeccao_settings").select("*").limit(1).execute().data or [None])[0]
        history_rows = (
            client.table("prospeccao_messages")
            .select("direction, body")
            .eq("lead_id", lead["id"])
            .order("created_at")
            .limit(20)
            .execute()
        )
        history = [
            {"role": "user" if row["direction"] == "inbound" else "assistant", "content": row["body"]}
            for row in history_rows.data or []
        ]
        try:
            reply = await generate_ai_reply(
                (settings or {}).get("ai_prompt") or "",
                history,
                (settings or {}).get("anthropic_api_key"),
            )
            if reply and settings:
                client.table("prospeccao_messages").insert({
                    "lead_id": lead["id"],
                    "channel": "whatsapp",
                    "direction": "outbound",
                    "body": reply,
                    "generated_by": "ia",
                }).execute()
                if settings.get("zapi_instance_id") and settings.get("zapi_token"):
                    dest = phone or wa_phone(lead)
                    await zapi.send_text(settings["zapi_instance_id"], settings["zapi_token"], dest, reply, settings.get("zapi_client_token"))
        except Exception as exc:
            print("IA reply failed", exc)

    return {"ok": True, "lead_id": lead["id"], "status": status}


async def loop_worker():
    while True:
        try:
            result = await tick()
            print("tick", result)
        except Exception as exc:
            print("tick error", exc)
        await asyncio.sleep(WORKER_POLL_SECONDS)


@app.on_event("startup")
async def startup():
    asyncio.create_task(loop_worker())


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8788, reload=False)
