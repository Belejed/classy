import {authorize} from '../server/classAccess.js';
import {canManageTasks,canManageSchedule,canManageAnnouncements} from '../src/utils/permissions.js';

function escapeText(value) {
  return String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'","&#39;");
}

const RESEND_BATCH_URL = 'https://api.resend.com/emails/batch';
const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const DEFAULT_FROM = process.env.RESEND_FROM_EMAIL || 'Classy Academic Hub <notifikasi@classy.exars.my.id>';
const DEFAULT_CC = process.env.RESEND_CC_EMAIL || 'exars.012@gmail.com';
const PORTAL_URL = 'https://classy.exars.my.id';

/**
 * Generate standard responsive HTML email template for Classy notifications
 */
function buildHtmlTemplate({ type, title, subtitle, contentHtml, metaRows = [], ctaLabel = 'Buka Portal Kelas', ctaUrl = PORTAL_URL, photoUrl = null }) {
  const badgeStyle = 
    type === 'important' || type === 'reminder_1h' || type === 'task_deadline' 
      ? { bg: '#E11D48', color: '#FFFFFF', border: '#BE123C' } :
    type === 'task_new' 
      ? { bg: '#0284C7', color: '#FFFFFF', border: '#0369A1' } :
    type === 'class_approval_request'
      ? { bg: '#6366F1', color: '#FFFFFF', border: '#4F46E5' } :
    type === 'reminder_2h' 
      ? { bg: '#D97706', color: '#FFFFFF', border: '#B45309' } :
      { bg: '#0F172A', color: '#FFFFFF', border: '#000000' };

  const badgeText = 
    type === 'class_approval_request' ? 'PERSETUJUAN KELAS BARU' :
    type === 'announcement' ? 'PENGUMUMAN KELAS' :
    type === 'important' ? 'PENGUMUMAN PENTING' :
    type === 'reminder_2h' ? 'PENGINGAT KELAS (2 JAM LAGI)' :
    type === 'reminder_1h' ? 'PENGINGAT KELAS (1 JAM LAGI)' :
    type === 'schedule_update' ? 'PERUBAHAN JADWAL KULIAH' :
    type === 'task_new' ? 'TUGAS KULIAH BARU' :
    type === 'task_deadline' ? 'PENGINGAT DEADLINE TUGAS' : 'NOTIFIKASI AKADEMIK';

  const metaHtml = metaRows.length > 0 ? `
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="width: 100%; margin: 20px 0; border-collapse: separate; border-spacing: 0; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      ${metaRows.map(([k, v], i) => `
        <tr style="border-bottom: ${i === metaRows.length - 1 ? 'none' : '1px solid #E2E8F0'};">
          <td style="padding: 11px 16px; font-size: 11px; font-weight: 700; color: #64748B; text-transform: uppercase; width: 35%; border-bottom: ${i === metaRows.length - 1 ? 'none' : '1px solid #E2E8F0'}; letter-spacing: 0.5px;">${k}</td>
          <td style="padding: 11px 16px; font-size: 13px; font-weight: 600; color: #0F172A; border-bottom: ${i === metaRows.length - 1 ? 'none' : '1px solid #E2E8F0'};">${v}</td>
        </tr>
      `).join('')}
    </table>
  ` : '';

  const isBase64 = photoUrl && photoUrl.startsWith('data:');
  const photoHtml = photoUrl ? (
    !isBase64 ? `
      <div style="margin: 22px 0; text-align: center;">
        <a href="${photoUrl}" target="_blank" style="text-decoration: none;">
          <img src="${photoUrl}" alt="Foto Pengumuman" style="max-width: 100%; height: auto; border-radius: 14px; border: 1px solid #E2E8F0; box-shadow: 0 4px 16px rgba(0,0,0,0.06); display: block; margin: 0 auto;" />
        </a>
        <p style="font-size: 11px; color: #94A3B8; margin-top: 8px;">Klik gambar untuk memperbesar</p>
      </div>
    ` : `
      <div style="margin: 22px 0; text-align: center;">
        <img src="cid:announcement-photo" alt="Foto Pengumuman" style="max-width: 100%; height: auto; border-radius: 14px; border: 1px solid #E2E8F0; box-shadow: 0 4px 16px rgba(0,0,0,0.06); display: block; margin: 0 auto;" />
        <p style="font-size: 11px; color: #94A3B8; margin-top: 8px;">Foto lampiran pengumuman</p>
      </div>
    `
  ) : '';

  return `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #FDFBF7; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #0F172A;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="width: 100%; background-color: #FDFBF7; padding: 24px 12px;">
    <tr>
      <td align="center">
        <!-- Main Card Container (Classy Light Theme) -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="max-width: 580px; width: 100%; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.05); border: 1px solid #E2E8F0;">
          
          <!-- Top Light Header (Clean mobile-proof header) -->
          <tr>
            <td style="background-color: #FFFFFF; border-bottom: 1px solid #E2E8F0; padding: 20px 22px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="width: 100%;">
                <tr>
                  <td style="width: 44px; vertical-align: top; padding-right: 12px;">
                    <img src="${PORTAL_URL}/classy-logo.png" alt="Classy Logo" width="40" height="40" style="width: 40px; height: 40px; border-radius: 10px; display: block; border: 1px solid #E2E8F0;" />
                  </td>
                  <td style="vertical-align: top;">
                    <div style="line-height: 1.3;">
                      <span style="font-size: 18px; font-weight: 800; color: #0F172A; letter-spacing: -0.4px; vertical-align: middle;">Classy</span>
                      <span style="display: inline-block; font-size: 9px; font-weight: 800; color: #475569; background-color: #F1F5F9; border: 1px solid #CBD5E1; padding: 2px 7px; border-radius: 6px; vertical-align: middle; margin-left: 6px; letter-spacing: 0.5px; text-transform: uppercase;">PORTAL KELAS</span>
                    </div>
                    <div style="font-size: 12px; color: #64748B; font-weight: 600; margin-top: 4px;">
                      ${subtitle || 'Notifikasi Akademik'}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Badge Bar (High-contrast, dark-mode proof) -->
              <div style="margin-top: 14px; padding-top: 12px; border-top: 1px solid #F1F5F9;">
                <span style="display: inline-block; background-color: ${badgeStyle.bg}; color: ${badgeStyle.color}; border: 1px solid ${badgeStyle.border}; font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; letter-spacing: 0.5px;">
                  ${badgeText}
                </span>
              </div>
            </td>
          </tr>

          <!-- Email Content Body -->
          <tr>
            <td style="padding: 28px 28px 24px 28px;">
              <h2 style="margin: 0 0 14px 0; font-size: 19px; font-weight: 800; color: #0F172A; letter-spacing: -0.3px; line-height: 1.35;">${title}</h2>
              
              <div style="font-size: 14px; line-height: 1.65; color: #334155; margin-bottom: 20px;">
                ${contentHtml}
              </div>

              ${photoHtml}
              ${metaHtml}

              <!-- Action CTA Button (Web Primary Button Style) -->
              <div style="text-align: center; margin: 28px 0 12px 0;">
                <a href="${ctaUrl}" target="_blank" style="background-color: #0F172A; color: #FFFFFF; font-size: 13px; font-weight: 700; text-decoration: none; padding: 12px 26px; border-radius: 12px; display: inline-block; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.15);">
                  ${ctaLabel} →
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer (Warm Cream Accent) -->
          <tr>
            <td style="background-color: #FDFBF7; padding: 18px 28px; border-top: 1px solid #E2E8F0; text-align: center;">
              <p style="margin: 0; font-size: 11px; color: #64748B; line-height: 1.5;">
                Email otomatis dikirimkan oleh sistem portal perkuliahan <strong>Classy</strong>.<br/>
                Salinan terkirim ke koordinator: <code>${DEFAULT_CC}</code>
              </p>
              <p style="margin: 6px 0 0 0; font-size: 10px; color: #94A3B8;">
                © ${new Date().getFullYear()} Classy Academic Hub · <a href="${PORTAL_URL}" style="color: #0F172A; font-weight: 700; text-decoration: underline;">classy.exars.my.id</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

export default async function handler(req, res) {
  // CORS Headers
  const origin = req.headers?.origin;
  const allowedOrigins = [
    'https://classy.exars.my.id',
    'https://noted-by-blazed.vercel.app'
  ];
  const isAllowed = !origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app') || origin.startsWith('http://localhost:');

  if (origin && !isAllowed) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }

  if (typeof res.setHeader === 'function') {
    if (isAllowed && origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else if (!origin) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {recipients,subject,type,title,subtitle,message,metaRows=[],photoUrl,classId} = req.body || {};
    const access = await authorize(req,res,classId);
    if (!access) return;
    const apiKey = process.env.RESEND_API_KEY || RESEND_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'RESEND_API_KEY is not configured' });
    }


    const {role,owner,room} = access;
    const permitted = type === 'schedule_update' ? canManageSchedule(role,owner)
      : ['task_new','task_deadline'].includes(type) ? canManageTasks(role,owner)
      : ['announcement','important'].includes(type) && canManageAnnouncements(role,owner);
    if (!permitted) return res.status(403).json({error:'Izin pengiriman email ditolak.'});
    if (typeof subject !== 'string' || !subject.trim() || subject.length > 300 || /[\r\n]/.test(subject)
      || !Array.isArray(recipients) || !Array.isArray(metaRows) || metaRows.length > 20
      || !metaRows.every(row => Array.isArray(row) && row.length === 2)) {
      return res.status(400).json({error:'Data email tidak valid.'});
    }
    const members = new Set((room.members || []).filter(m=>m && (!m.status || m.status==='approved'))
      .map(m=>String(m.email || '').trim().toLowerCase()).filter(Boolean));
    const cleanRecipients = [...new Set(recipients.filter(value=>typeof value==='string')
      .map(value=>value.trim().toLowerCase()).filter(email=>members.has(email) && !email.endsWith('@example.com')))];
    if (!cleanRecipients.length || cleanRecipients.length > 99) {
      return res.status(400).json({error:'Penerima email tidak valid.'});
    }
    const image = typeof photoUrl === 'string' && /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(photoUrl)
      ? photoUrl : null;
    const finalHtml = buildHtmlTemplate({
      type, title:escapeText(title || subject), subtitle:escapeText(subtitle),
      contentHtml:escapeText(message).replace(/\n/g,'<br/>'),
      metaRows:metaRows.map(row=>row.map(escapeText)), photoUrl:image
    });

    // Process attachments: attach base64 image cleanly if provided
    const payloadAttachments = [];
    if (image) {
      const parts = photoUrl.split(',');
      if (parts.length > 1) {
        const mimeMatch = photoUrl.match(/^data:([^;]+);/);
        const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        let ext = 'jpg';
        if (mimeType.includes('png')) ext = 'png';
        else if (mimeType.includes('pdf')) ext = 'pdf';
        else if (mimeType.includes('webp')) ext = 'webp';

        payloadAttachments.push({
          filename: `lampiran_pengumuman.${ext}`,
          content: parts[1],
          content_id: 'announcement-photo'
        });
      }
    }

    // 1-ON-1 INDIVIDUAL BATCH DISPATCH (If sendIndividual is true)
    const batchPayload = cleanRecipients.map(rEmail => {
      const item = {
        from: process.env.RESEND_FROM_EMAIL || DEFAULT_FROM,
        to: [rEmail],
        reply_to: DEFAULT_CC,
        subject: subject,
        html: finalHtml
      };
      if (payloadAttachments.length > 0) item.attachments = payloadAttachments;
      return item;
    });

    // Always include coordinator DEFAULT_CC copy if not already in recipients
    if (!cleanRecipients.includes(DEFAULT_CC)) {
      const coordItem = {
        from: process.env.RESEND_FROM_EMAIL || DEFAULT_FROM,
        to: [DEFAULT_CC],
        reply_to: DEFAULT_CC,
        subject: subject,
        html: finalHtml
      };
      if (payloadAttachments.length > 0) coordItem.attachments = payloadAttachments;
      batchPayload.push(coordItem);
    }

    const batchResponse = await fetch(RESEND_BATCH_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(batchPayload)
    });


    if (!batchResponse.ok) {
      console.error('Resend Batch API error:', batchResponse.status);
      return res.status(batchResponse.status).json({
        error: 'Gagal mengirim email via Resend'
      });
    }

    return res.status(200).json({
      success: true,
      mode: 'individual_batch',
      count: batchPayload.length,

    });
  } catch {
    return res.status(500).json({error:'Email belum bisa dikirim.'});
  }
}
