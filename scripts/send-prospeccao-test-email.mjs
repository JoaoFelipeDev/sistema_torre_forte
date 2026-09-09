import { readFileSync } from 'fs';
import { resolve } from 'path';

const API_KEY = process.env.RESEND_API_KEY;
const FROM = process.env.RESEND_FROM || 'Torre Forte <onboarding@resend.dev>';
const TO = (process.env.RESEND_TO || '').split(',').map((s) => s.trim()).filter(Boolean);

if (!API_KEY || TO.length === 0) {
  console.error('Defina RESEND_API_KEY e RESEND_TO');
  process.exit(1);
}

const logoPath = resolve(process.cwd(), 'public/logo-torre-forte.png');
const logoB64 = readFileSync(logoPath).toString('base64');

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Torre Forte</title>
</head>
<body style="margin:0;padding:0;background:#ececec;font-family:Arial,Helvetica,sans-serif;color:#2b3d4f;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ececec;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e5e7eb;">
          <tr>
            <td style="background:#ffffff;padding:28px 32px 16px;text-align:center;">
              <img src="cid:logo-torre-forte" alt="Torre Forte — Sistema de Gestão de Frota" width="240" style="width:240px;max-width:80%;height:auto;display:block;margin:0 auto;" />
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px;">
              <div style="height:3px;background:linear-gradient(90deg,#9ca3af 0%,#8cc63f 100%);border-radius:99px;"></div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 36px 8px;">
              <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;color:#8cc63f;font-weight:700;">Rede credenciada</p>
              <h1 style="margin:0 0 16px;font-size:26px;line-height:1.25;color:#2b3d4f;font-weight:800;">Olá, tudo bem?</h1>
              <p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#374151;">
                Este é um e-mail de teste da <strong>Torre Forte</strong> — a rede que conecta oficinas e prestadores a contratos de manutenção de frota, embarcações, máquinas e aeronaves.
              </p>
              <p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#374151;">
                Entrar na rede significa receber demandas de clientes já contratados, com cotação e pagamento organizados. A avaliação de cadastro fica com o nosso gestor.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 36px 12px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="33%" style="padding:8px;vertical-align:top;">
                    <div style="background:#f7faf0;border:1px solid #e5efc8;border-radius:12px;padding:14px 12px;text-align:center;">
                      <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#2b3d4f;">Demandas reais</p>
                      <p style="margin:0;font-size:12px;color:#6b7280;line-height:1.4;">Clientes com contrato ativo</p>
                    </div>
                  </td>
                  <td width="33%" style="padding:8px;vertical-align:top;">
                    <div style="background:#f7faf0;border:1px solid #e5efc8;border-radius:12px;padding:14px 12px;text-align:center;">
                      <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#2b3d4f;">Cotação clara</p>
                      <p style="margin:0;font-size:12px;color:#6b7280;line-height:1.4;">Fluxo organizado no sistema</p>
                    </div>
                  </td>
                  <td width="33%" style="padding:8px;vertical-align:top;">
                    <div style="background:#f7faf0;border:1px solid #e5efc8;border-radius:12px;padding:14px 12px;text-align:center;">
                      <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#2b3d4f;">Pagamento</p>
                      <p style="margin:0;font-size:12px;color:#6b7280;line-height:1.4;">Acompanhamento pelo gestor</p>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 36px 28px;">
              <p style="margin:0 0 22px;font-size:16px;line-height:1.6;color:#374151;">
                Se fizer sentido para a sua oficina, responda este e-mail que a gente orienta os próximos passos do cadastro.
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:#8cc63f;border-radius:10px;">
                    <a href="mailto:contato@torreforte.com.br" style="display:inline-block;padding:12px 22px;color:#1f2937;text-decoration:none;font-weight:700;font-size:14px;">
                      Quero conhecer a rede
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#484a4b;padding:22px 36px;text-align:center;">
              <p style="margin:0 0 6px;font-size:14px;font-weight:700;color:#ffffff;letter-spacing:0.04em;">TORRE <span style="color:#8cc63f;">FORTE</span></p>
              <p style="margin:0;font-size:12px;color:#d1d5db;line-height:1.5;">
                Sistema de gestão de frota · contato@torreforte.com.br<br />
                Este é um envio de teste do módulo de prospecção.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

const text = `Torre Forte — rede credenciada

Olá, tudo bem?

Este é um e-mail de teste da Torre Forte — a rede que conecta oficinas e prestadores a contratos de manutenção de frota, embarcações, máquinas e aeronaves.

Entrar na rede significa receber demandas de clientes já contratados, com cotação e pagamento organizados. A avaliação de cadastro fica com o nosso gestor.

Se fizer sentido, responda este e-mail.

Equipe Torre Forte
contato@torreforte.com.br`;

async function send(to, from) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'Torre Forte — convite para a rede credenciada',
      html,
      text,
      attachments: [
        {
          filename: 'logo-torre-forte.png',
          content: logoB64,
          content_id: 'logo-torre-forte',
          content_type: 'image/png',
        },
      ],
    }),
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

let from = FROM;
for (const to of TO) {
  let result = await send(to, from);
  if (!result.ok && /domain is not verified|from/i.test(JSON.stringify(result.body)) && !from.includes('onboarding@resend.dev')) {
    from = 'Torre Forte <onboarding@resend.dev>';
    result = await send(to, from);
  }
  if (!result.ok) {
    console.error(`Falha para ${to}: ${result.status} ${JSON.stringify(result.body)}`);
    process.exitCode = 1;
  } else {
    console.log(`Enviado para ${to} via ${from} id=${result.body.id || '?'}`);
  }
}
