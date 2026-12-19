import { put } from '@vercel/blob';

export const config = {
  api: {
    bodyParser: false,
  },
};

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseMultipart(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!match) return { fields: {}, files: [] };

  const boundary = Buffer.from('--' + (match[1] || match[2]).trim());
  const fields = {};
  const files = [];

  let start = buffer.indexOf(boundary);
  if (start === -1) return { fields, files };
  start += boundary.length;

  while (start < buffer.length) {
    if (buffer[start] === 45 && buffer[start + 1] === 45) break;
    if (buffer[start] === 13 && buffer[start + 1] === 10) start += 2;

    const nextBoundary = buffer.indexOf(boundary, start);
    if (nextBoundary === -1) break;

    let part = buffer.subarray(start, nextBoundary);
    if (part.length >= 2 && part[part.length - 2] === 13 && part[part.length - 1] === 10) {
      part = part.subarray(0, part.length - 2);
    }

    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd !== -1) {
      const headersText = part.subarray(0, headerEnd).toString('utf8');
      const body = part.subarray(headerEnd + 4);

      const nameMatch = /name="([^"]+)"/i.exec(headersText);
      const filenameMatch = /filename="([^"]+)"/i.exec(headersText);
      const ctMatch = /Content-Type:\s*([^\r\n]+)/i.exec(headersText);

      if (filenameMatch && nameMatch) {
        files.push({
          fieldName: nameMatch[1],
          filename: filenameMatch[1],
          contentType: ctMatch ? ctMatch[1].trim() : 'application/octet-stream',
          data: body,
        });
      } else if (nameMatch) {
        fields[nameMatch[1]] = body.toString('utf8').trim();
      }
    }

    start = nextBoundary + boundary.length;
  }

  return { fields, files };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const rawBody = await readRawBody(req);
    const { fields, files } = parseMultipart(rawBody, req.headers['content-type']);

    if (!files.length) {
      return res.status(400).json({ error: 'Tidak ada file yang dikirim' });
    }

    const arsip = (fields.arsip || 'umum').replace(/[^a-zA-Z0-9_-]/g, '_');
    const uploaded = [];

    for (const f of files) {
      const safeName = (f.filename || 'file.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
      const pathname = `muibekut/${arsip}/${Date.now()}-${safeName}`;
      const blob = await put(pathname, f.data, {
        access: 'public',
        contentType: f.contentType,
        token: process.env.BLOB_READ_WRITE_TOKEN,
      });
      uploaded.push({
        name: f.filename,
        url: blob.url,
        size: f.data.length,
      });
    }

    return res.status(200).json({ files: uploaded });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Upload gagal' });
  }
}
