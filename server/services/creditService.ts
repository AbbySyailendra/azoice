import { db, getSetting, runTransaction } from '../db.ts';
import { safeId } from '../security.ts';

export function ensureWallet(userId: string): {
  user_id: string;
  balance: number;
  total_purchased: number;
  total_used: number;
  updated_at: string;
} {
  const existing = db.prepare('SELECT * FROM credit_wallets WHERE user_id = ?').get(userId) as
    | { user_id: string; balance: number; total_purchased: number; total_used: number; updated_at: string }
    | undefined;
  if (existing) return existing;

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO credit_wallets (user_id, balance, total_purchased, total_used, updated_at)
    VALUES (?, 0, 0, 0, ?)
  `).run(userId, now);
  return { user_id: userId, balance: 0, total_purchased: 0, total_used: 0, updated_at: now };
}

export function calculateCredits(characterCount: number): number {
  const perChar = Math.max(0.1, Number(getSetting('credits_per_char', '1')) || 1);
  const minCredits = Math.max(1, Number(getSetting('min_credits_per_gen', '10')) || 10);
  return Math.max(minCredits, Math.ceil(characterCount * perChar));
}

export function addCredits(params: {
  userId: string;
  amount: number;
  type: 'bonus' | 'purchase' | 'admin_adjust' | 'refund';
  description: string;
  referenceType?: string;
  referenceId?: string;
  idempotencyKey?: string;
  createdBy?: string | null;
}): { balanceAfter: number; transactionId: string; duplicate?: boolean } {
  if (!Number.isInteger(params.amount) || params.amount === 0) {
    throw new Error('Jumlah kredit harus berupa bilangan bulat selain nol.');
  }

  return runTransaction(() => {
    if (params.idempotencyKey) {
      const dup = db
        .prepare('SELECT id, balance_after FROM credit_transactions WHERE idempotency_key = ?')
        .get(params.idempotencyKey) as { id: string; balance_after: number } | undefined;
      if (dup) {
        return { balanceAfter: dup.balance_after, transactionId: dup.id, duplicate: true };
      }
    }

    const wallet = ensureWallet(params.userId);
    const nextBalance = wallet.balance + params.amount;
    if (nextBalance < 0) {
      throw new Error('Saldo kredit tidak boleh menjadi negatif.');
    }

    const now = new Date().toISOString();
    const purchasedDelta = params.type === 'purchase' && params.amount > 0 ? params.amount : 0;
    const usedDelta = params.type === 'refund' && params.amount > 0 ? -Math.min(wallet.total_used, params.amount) : 0;

    db.prepare(`
      UPDATE credit_wallets
      SET balance = ?, total_purchased = total_purchased + ?, total_used = MAX(0, total_used + ?), updated_at = ?
      WHERE user_id = ?
    `).run(nextBalance, purchasedDelta, usedDelta, now, params.userId);

    const txId = safeId('ctx');
    db.prepare(`
      INSERT INTO credit_transactions (
        id, user_id, type, amount, balance_after, reference_type, reference_id, idempotency_key, description, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      txId,
      params.userId,
      params.type,
      params.amount,
      nextBalance,
      params.referenceType ?? '',
      params.referenceId ?? '',
      params.idempotencyKey ?? null,
      params.description,
      params.createdBy ?? null,
      now
    );

    return { balanceAfter: nextBalance, transactionId: txId };
  });
}

export function chargeCreditsAtomic(params: {
  userId: string;
  amount: number;
  referenceId: string;
  idempotencyKey: string;
  description: string;
}): { balanceAfter: number; transactionId: string; duplicate: boolean } {
  if (!Number.isInteger(params.amount) || params.amount <= 0) {
    throw new Error('Nominal pemotongan kredit tidak valid.');
  }

  return runTransaction(() => {
    const dup = db
      .prepare('SELECT id, balance_after FROM credit_transactions WHERE idempotency_key = ?')
      .get(params.idempotencyKey) as { id: string; balance_after: number } | undefined;
    if (dup) {
      return { balanceAfter: dup.balance_after, transactionId: dup.id, duplicate: true };
    }

    const wallet = ensureWallet(params.userId);
    if (wallet.balance < params.amount) {
      throw new Error(`Saldo kredit tidak mencukupi. Dibutuhkan ${params.amount.toLocaleString('id-ID')} kredit, tersedia ${wallet.balance.toLocaleString('id-ID')} kredit.`);
    }

    const nextBalance = wallet.balance - params.amount;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE credit_wallets
      SET balance = ?, total_used = total_used + ?, updated_at = ?
      WHERE user_id = ?
    `).run(nextBalance, params.amount, now, params.userId);

    const txId = safeId('ctx');
    db.prepare(`
      INSERT INTO credit_transactions (
        id, user_id, type, amount, balance_after, reference_type, reference_id, idempotency_key, description, created_by, created_at
      ) VALUES (?, ?, 'charge', ?, ?, 'generated_audio', ?, ?, ?, ?, ?)
    `).run(
      txId,
      params.userId,
      -params.amount,
      nextBalance,
      params.referenceId,
      params.idempotencyKey,
      params.description,
      params.userId,
      now
    );

    return { balanceAfter: nextBalance, transactionId: txId, duplicate: false };
  });
}
