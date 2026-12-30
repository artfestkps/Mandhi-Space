// Verification and filtering for the Instagram webhook. This module performs no network calls.
const crypto = require('node:crypto');

function verifySignature(rawBody, signature, secret) {
  if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string' || !secret || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  const actual = Buffer.from(signature.slice(7), 'hex');
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
  return crypto.timingSafeEqual(actual, expected);
}

function shopMessages(payload, professionalId) {
  if (!professionalId || payload?.object !== 'instagram' || !Array.isArray(payload.entry)) return [];
  const results = [];
  for (const entry of payload.entry) {
    if (entry.id !== professionalId || !Array.isArray(entry.messaging)) continue;
    for (const event of entry.messaging) {
      const msg = event?.message;
      const sender = event?.sender?.id;
      if (!msg || msg.is_echo || typeof msg.mid !== 'string' || typeof sender !== 'string' || sender === professionalId) continue;
      if (event.recipient?.id !== professionalId || typeof msg.text !== 'string' || msg.text.trim().toUpperCase() !== 'SHOP') continue;
      results.push({ messageId: msg.mid, senderId: sender });
    }
  }
  return results;
}

module.exports = { verifySignature, shopMessages };
