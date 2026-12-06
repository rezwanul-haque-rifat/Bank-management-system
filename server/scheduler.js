import { pool } from './db.js';
import { executeTransfer } from './ledger.js';
import { notify, formatMoney } from './notify.js';

let running = false;

/**
 * Execute due scheduled transfers atomically. Each scheduled row is claimed
 * with `for update skip locked`, the transfer and the status update share one
 * database transaction, and per-row savepoints keep one bad transfer from
 * affecting the others.
 */
export async function processDueScheduledTransfers() {
  if (running) return 0;
  running = true;
  let processed = 0;
  const client = await pool.connect();

  try {
    await client.query('begin');
    const { rows } = await client.query(
      `select id, owner_card, receiver_card, amount, note
         from scheduled_transfers
        where status = 'scheduled' and run_at <= now()
        order by run_at asc
        limit 10
          for update skip locked`
    );

    for (const row of rows) {
      const savepoint = `sp_${row.id}`;
      await client.query(`savepoint ${savepoint}`);
      try {
        const amount = Number.parseInt(row.amount, 10) || 0;
        const result = await executeTransfer({
          senderCard: row.owner_card,
          receiverCard: row.receiver_card,
          amount,
          note: row.note,
          source: 'scheduled',
          client,
        });

        await client.query(
          `update scheduled_transfers
              set status = 'completed', transaction_id = $1, executed_at = now(), error = null
            where id = $2`,
          [result.transactionId, row.id]
        );
        await client.query(`release savepoint ${savepoint}`);
        processed += 1;
      } catch (error) {
        await client.query(`rollback to savepoint ${savepoint}`).catch(() => {});
        const message = (error.message || 'Scheduled transfer failed').slice(0, 300);
        await client.query(
          `update scheduled_transfers
              set status = 'failed', error = $1, executed_at = now()
            where id = $2`,
          [message, row.id]
        );
        await notify(
          row.owner_card,
          {
            title: 'Scheduled transfer failed',
            body: `${formatMoney(Number.parseInt(row.amount, 10) || 0)} could not be sent. ${message}`,
            kind: 'alert',
          },
          client
        );
        await client.query(`release savepoint ${savepoint}`).catch(() => {});
      }
    }

    await client.query('commit');
    return processed;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    console.error('Scheduled transfer processor error:', error.message);
    return 0;
  } finally {
    client.release();
    running = false;
  }
}

export function startScheduler() {
  const run = () => processDueScheduledTransfers().catch(() => {});
  run();
  const timer = setInterval(run, 30 * 1000);
  timer.unref?.();
  return timer;
}
