const LOGO_URL =
  "https://cdn.jsdelivr.net/gh/JoaoFelipeDev/sistema_torre_forte@main/public/logo-torre-forte.png";

const LIME = "#91AF00";
const INK = "#1B2330";
const MUTED = "#6B7280";
const BODY = "#374151";
const LINE = "#E5E7EB";
const CANVAS = "#EEF1F4";

export type ProspeccaoEmailKind = "outreach" | "reply";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function bodyToHtml(text: string) {
  return escapeHtml(text)
    .split(/\n{2,}/)
    .map((block) => {
      const inner = block.trim().replace(/\n/g, "<br>");
      if (!inner) return "";
      return `<p style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.65;color:${BODY};">${inner}</p>`;
    })
    .join("");
}

function benefitCell(title: string, copy: string) {
  return `
    <td width="33%" valign="top" style="padding:0 6px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F9F2;border:1px solid #E4EBC7;border-radius:10px;">
        <tr>
          <td style="padding:14px 12px;">
            <div style="width:8px;height:8px;border-radius:8px;background:${LIME};margin-bottom:10px;"></div>
            <p style="margin:0 0 6px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:${INK};">${title}</p>
            <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:${MUTED};">${copy}</p>
          </td>
        </tr>
      </table>
    </td>`;
}

export function renderProspeccaoEmail(text: string, kind: ProspeccaoEmailKind = "outreach"): string {
  const paragraphs = bodyToHtml(text);
  const extras = kind === "outreach"
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 28px;">
        <tr>
          ${benefitCell("Demandas", "Clientes já contratados, com serviço recorrente.")}
          ${benefitCell("Cotação", "Processo organizado, sem disputa informal.")}
          ${benefitCell("Pagamento", "Fluxo da rede, com prazos claros.")}
        </tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td align="center" style="padding:4px 0 8px;">
            <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:${MUTED};">
              Responda este e-mail para conversarmos sobre a entrada na rede.
            </p>
          </td>
        </tr>
      </table>`
    : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Torre Forte</title>
</head>
<body style="margin:0;padding:0;background:${CANVAS};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CANVAS};padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid ${LINE};">
          <tr>
            <td align="center" style="padding:28px 32px 18px;background:#ffffff;">
              <img src="${LOGO_URL}" alt="Torre Forte — Sistema de gestão de frota" width="280" style="display:block;width:280px;max-width:80%;height:auto;border:0;">
            </td>
          </tr>
          <tr>
            <td style="height:4px;background:${LIME};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:32px 36px 12px;">
              <p style="margin:0 0 18px;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:${LIME};">
                Rede credenciada de manutenção
              </p>
              ${paragraphs}
              ${extras}
            </td>
          </tr>
          <tr>
            <td style="padding:0 36px 8px;">
              <div style="height:1px;background:${LINE};line-height:1px;font-size:0;">&nbsp;</div>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 36px 28px;background:#ffffff;">
              <p style="margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;color:${INK};">
                Torre <span style="color:${LIME};">Forte</span>
              </p>
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.55;color:${MUTED};">
                Sistema de gestão de manutenção de frotas e embarcações.<br>
                Demandas · cotação · pagamento organizados.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 36px;background:${INK};">
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.5;color:#9CA3AF;text-align:center;">
                Você recebeu este e-mail porque seu contato está em uma base de prospecção da Torre Forte.
                Se não tiver interesse, responda pedindo para não receber mais mensagens.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
