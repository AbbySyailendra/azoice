import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatDateId, formatNumber, formatRupiah } from '../types';

interface CreditsResponse {
  wallet: {
    balance: number;
    total_purchased: number;
    total_used: number;
  };
  pricing: {
    creditsPerChar: number;
    minCreditsPerGen: number;
    maxCharsPerGen: number;
  };
  transactions: Array<{
    id: string;
    type: string;
    amount: number;
    balance_after: number;
    description: string;
    created_at: string;
  }>;
  plans: Array<{
    id: string;
    name: string;
    audience_label: string;
    price_idr: number;
    credits_amount: number;
    max_chars_per_gen: number;
    duration_days: number;
    description: string;
  }>;
}

const TX_LABELS: Record<string, string> = {
  bonus: 'Bonus',
  charge: 'Pemakaian',
  refund: 'Pengembalian',
  admin_adjust: 'Penyesuaian Admin',
  purchase: 'Pembelian Paket',
};

export function CreditsView() {
  const [data, setData] = useState<CreditsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<CreditsResponse>('/api/credits')
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <div className="h-64 rounded-xl bg-white border border-[#E4E6EB] animate-pulse" />;
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="fb-card rounded-xl p-5">
          <div className="text-xs font-semibold text-[#65676B]">Saldo Kredit Aktif</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-[#1877F2]">
            {formatNumber(data.wallet.balance)}
          </div>
          <div className="mt-1 text-xs text-[#65676B]">
            Tarif: {data.pricing.creditsPerChar} kredit / karakter (min {data.pricing.minCreditsPerGen})
          </div>
        </div>
        <div className="fb-card rounded-xl p-5">
          <div className="text-xs font-semibold text-[#65676B]">Total Kredit Digunakan</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-[#050505]">
            {formatNumber(data.wallet.total_used)}
          </div>
          <div className="mt-1 text-xs text-[#65676B]">Otomatis dikembalikan bila gagal</div>
        </div>
        <div className="fb-card rounded-xl p-5">
          <div className="text-xs font-semibold text-[#65676B]">Batas Karakter Per Generate</div>
          <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-[#050505]">
            {formatNumber(data.pricing.maxCharsPerGen)}
          </div>
          <div className="mt-1 text-xs text-[#65676B]">Dapat diatur oleh administrator</div>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#050505]">Paket Kredit Tersedia</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.plans.map((plan) => (
            <div
              key={plan.id}
              className="fb-card rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-xs text-[#1877F2] font-semibold">{plan.audience_label}</div>
                <h3 className="mt-1 text-lg font-bold text-[#050505]">{plan.name}</h3>
                <div className="mt-3 text-2xl font-bold font-mono tabular-nums text-[#050505]">
                  {formatRupiah(plan.price_idr)}
                </div>
                <div className="text-xs text-[#65676B] mt-0.5">
                  {formatNumber(plan.credits_amount)} kredit · Masa aktif {plan.duration_days} hari
                </div>
                <p className="mt-3 text-xs text-[#65676B] leading-relaxed">{plan.description}</p>
              </div>
              <div className="pt-3 border-t border-[#E4E6EB] text-[11px] text-[#65676B]">
                Batas naskah: {formatNumber(plan.max_chars_per_gen)} karakter / generate · Penambahan kredit dilakukan melalui administrator.
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="fb-card rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E6EB]">
          <h2 className="text-base font-bold text-[#050505]">Riwayat Transaksi Kredit</h2>
          <p className="text-xs text-[#65676B] mt-0.5">
            Buku besar atomik mencatat setiap pemotongan, bonus, penyesuaian, dan pengembalian otomatis.
          </p>
        </div>

        {data.transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#65676B]">
            Belum ada riwayat transaksi kredit.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F8FA] text-[#65676B] border-b border-[#E4E6EB]">
                <tr>
                  <th className="px-6 py-3 font-semibold">Waktu</th>
                  <th className="px-6 py-3 font-semibold">Jenis</th>
                  <th className="px-6 py-3 font-semibold">Keterangan</th>
                  <th className="px-6 py-3 font-semibold text-right">Perubahan</th>
                  <th className="px-6 py-3 font-semibold text-right">Saldo Akhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6EB]">
                {data.transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F7F8FA]">
                    <td className="px-6 py-3.5 font-mono tabular-nums text-[#65676B] whitespace-nowrap">
                      {formatDateId(tx.created_at)}
                    </td>
                    <td className="px-6 py-3.5 text-[#050505] font-medium whitespace-nowrap">
                      {TX_LABELS[tx.type] || tx.type}
                    </td>
                    <td className="px-6 py-3.5 text-[#65676B]">{tx.description}</td>
                    <td
                      className={`px-6 py-3.5 font-mono tabular-nums font-bold text-right whitespace-nowrap ${
                        tx.amount >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {tx.amount > 0 ? `+${formatNumber(tx.amount)}` : formatNumber(tx.amount)}
                    </td>
                    <td className="px-6 py-3.5 font-mono tabular-nums text-[#050505] font-semibold text-right whitespace-nowrap">
                      {formatNumber(tx.balance_after)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
