from __future__ import annotations

from typing import Any
import httpx


class ZAPIError(Exception):
    pass


class ZAPIClient:
    _BASE = "https://api.z-api.io/instances/{instance_id}/token/{token}"

    def _url(self, instance_id: str, token: str, path: str) -> str:
        return f"{self._BASE.format(instance_id=instance_id, token=token)}/{path.lstrip('/')}"

    def _headers(self, client_token: str | None) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if client_token:
            headers["Client-Token"] = client_token
        return headers

    async def send_text(self, instance_id: str, token: str, phone: str, message: str, client_token: str | None = None) -> dict[str, Any]:
        url = self._url(instance_id, token, "send-text")
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(url, json={"phone": phone, "message": message}, headers=self._headers(client_token))
        if response.status_code >= 400:
            raise ZAPIError(f"Z-API send-text {response.status_code}: {response.text}")
        return response.json()

    async def check_number(self, instance_id: str, token: str, phone: str, client_token: str | None = None) -> dict[str, Any] | list[dict[str, Any]]:
        url = self._url(instance_id, token, f"phone-exists/{phone}")
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, headers=self._headers(client_token))
        if response.status_code >= 400:
            raise ZAPIError(f"Z-API check-number {response.status_code}: {response.text}")
        return response.json()

    def is_number_valid(self, check_result: dict[str, Any] | list[dict[str, Any]]) -> bool:
        if isinstance(check_result, list):
            if not check_result:
                return False
            check_result = check_result[0]
        if not isinstance(check_result, dict):
            return False
        return bool(check_result.get("exists", check_result.get("value", False)))
