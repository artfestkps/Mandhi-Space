// Unmounted until a durable message handler and the Meta connection are configured.
const express = require('express');
const crypto = require('node:crypto');
const { verifySignature, shopMessages } = require('./instagram-events');

function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function createInstagramWebhook({ verifyToken, appSecret, professionalId, handleMessage }) {
  if (!verifyToken || !appSecret || !professionalId || typeof handleMessage !== 'function') throw new Error('Instagram webhook configuration missing');
  const router = express.Router();
  router.get('/', (req, res) => {
    if (req.query['hub.mode'] !== 'subscribe' || !sameSecret(req.query['hub.verify_token'], verifyToken) || typeof req.query['hub.challenge'] !== 'string') return res.sendStatus(403);
    return res.status(200).type('text/plain').send(req.query['hub.challenge']);
  });
  router.post('/', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
    if (!verifySignature(req.body, req.get('x-hub-signature-256'), appSecret)) return res.sendStatus(403);
    let payload;
    try { payload = JSON.parse(req.body.toString('utf8')); } catch { return res.sendStatus(400); }
    try {
      // The handler must persist the message ID before acknowledgement and be idempotent.
      for (const message of shopMessages(payload, professionalId)) await handleMessage(message);
      return res.sendStatus(200);
    } catch {
      return res.sendStatus(503); // Meta can retry a transient failure.
    }
  });
  return router;
}

module.exports = { createInstagramWebhook };
