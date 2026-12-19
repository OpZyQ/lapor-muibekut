import { put } from '@vercel/blob';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) {
      return res.status(400).json({ error: 'Gunakan FormData (multipart/form-data)' });
    }

    const request = new Request(`https://${req.headers.host}${req.url}`, {
      method: 'POST',
      headers: req.headers,
      body: req,
      duplex: 'half',
    });

    const formData = await request.formData();
    const arsip = String(formData.get('arsip') || 'umum').replace(/[^a-zA-Z0-9-_]/g, '');
    const files = formData.getAll('files').filter((f) => f && typeof f.arrayBuffer === 'function');

    if (!files.length) {
      return res.status(400).json({ error: 'Tidak ada file yang dikirim' });
    }

    const uploaded = [];
    for (const file of files) {
      const safeName = String(file.name || 'foto.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
      const pathname = `laporan/${arsip}/${Date.now()}-${safeName}`;
      const blob = await put(pathname, file, {
        access: 'public',
        addRandomSuffix: true,
      });
      uploaded.push({
        name: file.name,
        url: blob.url,
      });
    }

    return res.status(200).json({ files: uploaded });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Gagal upload ke Blob' });
  }
}

export const config = {
  api: {
    bodyParser: false,
  },
};
