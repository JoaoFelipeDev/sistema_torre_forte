from __future__ import annotations

import asyncio
import random
import re
from datetime import datetime, timezone
from typing import Any

import httpx
from supabase import create_client

from config import ANTHROPIC_API_KEY, RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL
from email_template import render_prospeccao_email
from zapi_client import ZAPIClient, ZAPIError

zapi = ZAPIClient()


def sb():
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("Configure VITE_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY")
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)


def digits(value: str | None) -> str:
    return re.sub(r"\D", "", value or "")


def greeting(raw: str | None) -> str:
    cleaned = re.sub(r"\s+", " ", (raw or "")).strip(" -–")
    if not cleaned:
        return "tudo bem"
    first = re.split(r"[\s\-/|]+", cleaned)[0]
    return first[:1].upper() + first[1:].lower()


def personalize(template: str, lead: dict[str, Any]) -> str:
    return (
        template.replace("{nome}", greeting(lead.get("fantasia")))
        .replace("{fantasia}", (lead.get("fantasia") or "sua empresa").strip())
        .replace("{cidade}", (lead.get("city") or "sua cidade").strip())
    )


def wa_phone(lead: dict[str, Any]) -> str:
    d = digits(lead.get("mobile") or lead.get("phone"))
    if not d:
        return ""
    return d if d.startswith("55") else f"55{d}"


def in_window(campaign: dict[str, Any]) -> bool:
    now = datetime.now().astimezone()
    if now.isoweekday() not in (campaign.get("weekdays") or [1, 2, 3, 4, 5]):
        return False
    start = campaign.get("hour_start") or "09:00:00"
    end = campaign.get("hour_end") or "18:00:00"
    current = now.strftime("%H:%M:%S")
    return str(start) <= current <= str(end)


async def send_email(settings: dict[str, Any], to: str, subject: str, body: str) -> None:
    key = (settings.get("resend_api_key") or RESEND_API_KEY or "").strip()
    if not key:
        raise RuntimeError("RESEND_API_KEY não configurada")
    async with httpx.AsyncClient(timeout=30.0) as client:
        res = await client.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            json={
                "from": settings.get("email_from") or "Torre Forte <noreply@torreforte.com.br>",
                "to": [to],
                "subject": subject or "Torre Forte",
                "text": body,
                "html": render_prospeccao_email(body, "outreach"),
                "reply_to": settings.get("email_reply_to") or None,
            },
        )
    if res.status_code >= 400:
        raise RuntimeError(f"Resend {res.status_code}: {res.text}")


async def process_campaign(campaign: dict[str, Any], settings: dict[str, Any]) -> dict[str, int]:
    client = sb()
    if not in_window(campaign):
        return {"sent": 0, "failed": 0, "reason": "fora_janela"}

    start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    sent_today = (
        client.table("prospeccao_campaign_targets")
        .select("id", count="exact")
        .eq("campaign_id", campaign["id"])
        .eq("status", "sent")
        .gte("sent_at", start)
        .execute()
    )
    cap = min(
        int(campaign.get("daily_limit") or 80),
        int(settings["daily_whatsapp_limit"] if campaign["channel"] == "whatsapp" else settings["daily_email_limit"]),
    )
    if (sent_today.count or 0) >= cap:
        return {"sent": 0, "failed": 0, "reason": "limite_diario"}

    claimed = client.rpc("claim_prospeccao_targets", {"p_campaign_id": campaign["id"], "p_limit": 1}).execute()
    targets = claimed.data or []
    sent = failed = 0
    delay_min = int(settings.get("delay_min_seconds") or 45)
    delay_max = int(settings.get("delay_max_seconds") or 120)

    for target in targets:
        lead_res = client.table("prospeccao_leads").select("*").eq("id", target["lead_id"]).maybe_single().execute()
        lead = lead_res.data
        if not lead:
            client.table("prospeccao_campaign_targets").update({"status": "skipped", "error_message": "Lead ausente"}).eq("id", target["id"]).execute()
            continue
        if lead.get("is_sandbox"):
            client.table("prospeccao_campaign_targets").update({"status": "skipped", "error_message": "Lead sandbox"}).eq("id", target["id"]).execute()
            continue
        text = personalize(campaign["body"], lead)
        try:
            if campaign["channel"] == "email":
                if not lead.get("email"):
                    raise RuntimeError("Sem e-mail")
                await send_email(settings, lead["email"], campaign.get("subject") or "Torre Forte", text)
            else:
                phone = wa_phone(lead)
                if not phone:
                    raise RuntimeError("Sem telefone")
                instance = settings.get("zapi_instance_id")
                token = settings.get("zapi_token")
                if not instance or not token:
                    raise RuntimeError("Z-API não configurada")
                check = await zapi.check_number(instance, token, phone, settings.get("zapi_client_token"))
                if not zapi.is_number_valid(check):
                    raise RuntimeError("Número sem WhatsApp")
                await zapi.send_text(instance, token, phone, text, settings.get("zapi_client_token"))
            client.table("prospeccao_campaign_targets").update({
                "status": "sent",
                "sent_at": datetime.now(timezone.utc).isoformat(),
                "error_message": None,
            }).eq("id", target["id"]).execute()
            client.table("prospeccao_messages").insert({
                "lead_id": lead["id"],
                "campaign_id": campaign["id"],
                "channel": campaign["channel"],
                "direction": "outbound",
                "body": text,
                "generated_by": "sistema",
            }).execute()
            next_status = "contatado" if lead.get("status") == "novo" else lead.get("status")
            client.table("prospeccao_leads").update({
                "status": next_status,
                "last_contacted_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }).eq("id", lead["id"]).execute()
            sent += 1
        except (RuntimeError, ZAPIError) as exc:
            failed += 1
            msg = str(exc)
            skipped = bool(re.search(r"sem e-mail|sem telefone|sem WhatsApp", msg, re.I))
            if re.search(r"ban|block", msg, re.I):
                client.table("prospeccao_campaigns").update({"status": "paused", "paused_at": datetime.now(timezone.utc).isoformat()}).eq("id", campaign["id"]).execute()
            client.table("prospeccao_campaign_targets").update({
                "status": "skipped" if skipped else "failed",
                "error_message": msg,
            }).eq("id", target["id"]).execute()
        if campaign["channel"] == "whatsapp":
            await asyncio.sleep(random.randint(delay_min, delay_max))
        else:
            await asyncio.sleep(2)

    pending = (
        client.table("prospeccao_campaign_targets")
        .select("id", count="exact")
        .eq("campaign_id", campaign["id"])
        .eq("status", "pending")
        .execute()
    )
    if (pending.count or 0) == 0:
        client.table("prospeccao_campaigns").update({
            "status": "completed",
            "completed_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", campaign["id"]).execute()
    return {"sent": sent, "failed": failed}


async def tick() -> dict[str, Any]:
    client = sb()
    settings_res = client.table("prospeccao_settings").select("*").limit(1).execute()
    settings = (settings_res.data or [None])[0]
    if not settings:
        return {"error": "sem settings"}
    camps = client.table("prospeccao_campaigns").select("*").eq("status", "running").execute()
    summary = []
    for campaign in camps.data or []:
        summary.append({"campaign_id": campaign["id"], **await process_campaign(campaign, settings)})
    return {"campaigns": summary}


async def generate_ai_reply(
    system_prompt: str,
    history: list[dict[str, str]],
    api_key: str | None = None,
) -> str | None:
    key = (api_key or ANTHROPIC_API_KEY or "").strip()
    if not key:
        return None
    async with httpx.AsyncClient(timeout=45.0) as client:
        res = await client.post(
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": key,
                "anthropic-version": "2023-06-01",
                "Content-Type": "application/json",
            },
            json={
                "model": "claude-sonnet-4-6",
                "max_tokens": 400,
                "system": system_prompt,
                "messages": history,
            },
        )
    if res.status_code >= 400:
        raise RuntimeError(res.text)
    data = res.json()
    content = data.get("content") or []
    return content[0].get("text") if content else None
