import { Router } from 'express';
import { processDueScheduledTransfers } from '../scheduler.js';

const router = Router();

/**
 * Scheduled-transfer worker endpoint.
 *
 * Locally the worker runs on a timer (`startScheduler`). On Vercel long-lived
 * timers are not reliable, so a Vercel Cron job calls this route instead. The
 * route is also usable with any external cron service.
 *
 * Protection: when CRON_SECRET is set, the caller must send
 * `Authorization: Bearer <CRON_SECRET>`. Vercel adds this header automatically
 * for cron invocations once the variable exists in the project.
 */
router.get('/cron/scheduled-transfers', async (req, res) => {
  const secret = process.env.CRON_SECRET;

  if (secret) {
    if (req.headers.authorization !== `Bearer ${secret}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  } else if (process.env.VERCEL) {
    // Refuse to expose an unauthenticated worker in production.
    return res.status(503).json({ error: 'CRON_SECRET is not configured' });
  }

  try {
    const processed = await processDueScheduledTransfers();
    return res.json({ ok: true, processed });
  } catch (error) {
    console.error('Cron worker failed:', error.message);
    return res.status(500).json({ error: 'Scheduled transfer worker failed' });
  }
});

export default router;
