'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Users, Clock, AlertTriangle, TrendingUp, Search, User } from 'lucide-react';
import { toast } from 'sonner';
import Image from 'next/image';
import AdminGuard from '@/components/AdminGuard';
import { useDebounce } from '@/hooks/useDebounce';
import { resolveAvatarUrl } from '@/lib/profile/resolveAvatarUrl';
import { logger } from '@/lib/logger';

interface ProSubscriberRow {
  user_id: string;
  nickname: string;
  avatar_url: string | null;
  plan_type: string;
  status: string;
  start_date: string;
  expires_at: string;
}

interface SearchableProfileRow {
  id: string;
  nickname: string | null;
  avatar_url: string | null;
}

interface ProConfigRow {
  key: string;
  value: Record<string, unknown> | number | string | null;
  updated_at?: string;
}

function ProSubscribersTab() {
  const supabase = useSupabaseClient();
  const [subscribers, setSubscribers] = useState<ProSubscriberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  const fetchSubscribers = useCallback(async () => {
    setLoading(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.rpc as any)('admin_get_pro_subscribers', {
        p_status: statusFilter === 'all' ? null : statusFilter,
        p_page: page,
        p_limit: 50
      });

      if (error) throw error;
      const result = (data || {}) as { data?: ProSubscriberRow[] };
      setSubscribers(result.data || []);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error fetching subscribers');
    } finally {
      setLoading(false);
    }
  }, [supabase, statusFilter, page]);

  useEffect(() => {
    void fetchSubscribers();
  }, [fetchSubscribers]);

  const handleExtend = async (userId: string) => {
    const days = prompt('How many days to extend? (e.g. 7, 30, 90)');
    if (!days || isNaN(Number(days))) return;

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.rpc as any)('admin_extend_pro', {
        p_user_id: userId,
        p_extra_days: Number(days)
      });
      if (error) throw error;
      toast.success(`Extended PRO for ${days} days`);
      void fetchSubscribers();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error extending PRO');
    }
  };

  const handleRevoke = async (userId: string, nickname: string) => {
    if (!confirm(`Are you sure you want to revoke PRO from ${nickname}?`)) return;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.rpc as any)('admin_revoke_pro', {
        p_user_id: userId,
        p_reason: 'Revoked by admin'
      });
      if (error) throw error;
      toast.success('Revoked PRO successfully');
      void fetchSubscribers();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error revoking PRO');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'trial': return <Badge className="bg-blue-600">Trial</Badge>;
      case 'active': return <Badge className="bg-green-600">Active</Badge>;
      case 'expired': return <Badge className="bg-gray-600">Expired</Badge>;
      case 'cancelled': return <Badge className="bg-red-600">Cancelled</Badge>;
      default: return <Badge>{status}</Badge>;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px] bg-[#374151] border-2 border-black text-white">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="trial">Trial</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <ModernCard>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left text-gray-300">
            <thead className="text-xs uppercase bg-[#111827] text-gray-400">
              <tr>
                <th className="px-6 py-3">User</th>
                <th className="px-6 py-3">Plan</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Start Date</th>
                <th className="px-6 py-3">Expires</th>
                <th className="px-6 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-4 text-center">Loading...</td>
                </tr>
              ) : subscribers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-4 text-center">No subscribers found</td>
                </tr>
              ) : (
                subscribers.map((sub, i) => (
                  <tr key={i} className="border-b border-gray-700 bg-[#1F2937] hover:bg-[#374151]">
                    <td className="px-6 py-4 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-600 flex items-center justify-center">
                        {sub.avatar_url ? (
                          <Image src={resolveAvatarUrl(sub.avatar_url, supabase) || ''} alt={sub.nickname} width={32} height={32} />
                        ) : (
                          <User size={16} />
                        )}
                      </div>
                      <span className="font-medium text-white">{sub.nickname}</span>
                    </td>
                    <td className="px-6 py-4 capitalize">{sub.plan_type}</td>
                    <td className="px-6 py-4">{getStatusBadge(sub.status)}</td>
                    <td className="px-6 py-4">{new Date(sub.start_date).toLocaleDateString()}</td>
                    <td className="px-6 py-4">{new Date(sub.expires_at).toLocaleDateString()}</td>
                    <td className="px-6 py-4 flex gap-2">
                      <Button size="sm" className="bg-[#F59E0B] hover:bg-[#D97706] text-black" onClick={() => handleExtend(sub.user_id)}>
                        Extend
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => handleRevoke(sub.user_id, sub.nickname)}>
                        Revoke
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ModernCard>
      <div className="flex justify-between items-center mt-4">
        <Button variant="outline" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1 || loading}>
          Previous
        </Button>
        <span className="text-gray-400">Page {page}</span>
        <Button variant="outline" onClick={() => setPage(p => p + 1)} disabled={subscribers.length < 50 || loading}>
          Next
        </Button>
      </div>
    </div>
  );
}

function GrantManualTab() {
  const supabase = useSupabaseClient();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 500);
  const [users, setUsers] = useState<SearchableProfileRow[]>([]);
  const [selectedUser, setSelectedUser] = useState<SearchableProfileRow | null>(null);
  
  const [duration, setDuration] = useState('30');
  const [reason, setReason] = useState('');
  const [isGranting, setIsGranting] = useState(false);

  useEffect(() => {
    if (!debouncedQuery) {
      setUsers([]);
      return;
    }
    const searchUsers = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, nickname, avatar_url')
        .ilike('nickname', `%${debouncedQuery}%`)
        .limit(10);
      if (data) setUsers(data);
    };
    searchUsers();
  }, [debouncedQuery, supabase]);

  const handleGrant = async () => {
    if (!selectedUser) return;
    setIsGranting(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.rpc as any)('admin_grant_pro', {
        p_user_id: selectedUser.id,
        p_duration_days: Number(duration),
        p_reason: reason
      });
      if (error) throw error;
      toast.success(`Granted PRO to ${selectedUser.nickname}`);
      setSelectedUser(null);
      setQuery('');
      setReason('');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error granting PRO');
    } finally {
      setIsGranting(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <ModernCard>
        <ModernCardContent className="p-6 space-y-6">
          <div className="space-y-2">
            <Label className="text-white">Search User</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
              <Input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by nickname..."
                className="pl-10 bg-[#374151] border-2 border-black text-white"
              />
            </div>
            {users.length > 0 && !selectedUser && (
              <div className="mt-2 bg-[#111827] border border-gray-700 rounded-md overflow-hidden">
                {users.map(u => (
                  <div 
                    key={u.id} 
                    className="p-3 hover:bg-[#374151] cursor-pointer flex items-center gap-3 border-b border-gray-700 last:border-0"
                    onClick={() => setSelectedUser(u)}
                  >
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-600 flex items-center justify-center">
                      {u.avatar_url ? (
                        <Image src={resolveAvatarUrl(u.avatar_url, supabase) || ''} alt={u.nickname || 'Usuario'} width={32} height={32} />
                      ) : (
                        <User size={16} />
                      )}
                    </div>
                    <span className="text-white">{u.nickname}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedUser && (
            <div className="space-y-6 p-4 border border-gray-700 rounded-lg bg-[#111827]">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full overflow-hidden bg-gray-600 flex items-center justify-center">
                  {selectedUser.avatar_url ? (
                    <Image src={resolveAvatarUrl(selectedUser.avatar_url, supabase) || ''} alt={selectedUser.nickname || 'Usuario'} width={48} height={48} />
                  ) : (
                    <User size={24} />
                  )}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">{selectedUser.nickname}</h3>
                  <Button variant="link" className="h-auto p-0 text-gray-400 text-sm" onClick={() => setSelectedUser(null)}>Change user</Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-white">Duration</Label>
                <div className="flex flex-wrap gap-4">
                  {[
                    { label: '1 semana', value: '7' },
                    { label: '1 mes', value: '30' },
                    { label: '3 meses', value: '90' },
                    { label: '6 meses', value: '180' },
                    { label: '1 año', value: '365' },
                  ].map(opt => (
                    <label key={opt.value} className="flex items-center gap-2 text-gray-300 cursor-pointer">
                      <input 
                        type="radio" 
                        name="duration" 
                        value={opt.value} 
                        checked={duration === opt.value} 
                        onChange={e => setDuration(e.target.value)}
                        className="accent-gold"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-white">Reason</Label>
                <Input 
                  value={reason} 
                  onChange={e => setReason(e.target.value)} 
                  placeholder="E.g. Giveaway winner, compensation..." 
                  className="bg-[#374151] border-2 border-black text-white"
                />
              </div>

              <Button 
                onClick={handleGrant} 
                disabled={isGranting || !reason}
                className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-black font-bold"
              >
                Otorgar PRO
              </Button>
            </div>
          )}
        </ModernCardContent>
      </ModernCard>
    </div>
  );
}

const ANTI_SPAM_FIELDS: Array<{ field: string; label: string }> = [
  { field: 'lone_football_daily', label: 'Fútbol/Kiosco sueltos / día' },
  { field: 'lone_football_active', label: 'Fútbol/Kiosco sueltos activos' },
  { field: 'group_pack_daily', label: 'Lotes (packs) / día' },
  { field: 'group_pack_per_template', label: 'Lotes activos / colección' },
  { field: 'card_world_daily_free', label: 'Cartas (TCG/Poké) / día Gratis' },
  { field: 'card_world_active_free', label: 'Cartas activas máx. Gratis' },
  { field: 'card_world_daily_pro', label: 'Límite diario PRO (anti-bot)' },
  { field: 'burst_10m', label: 'Ráfaga máx. / 10 min' },
];

const CREDIT_ECONOMY_FIELDS: Array<{ field: string; label: string }> = [
  { field: 'ad_reward_credits', label: 'Créditos / anuncio recompensado' },
  { field: 'ad_daily_cap_credits', label: 'Tope diario créditos por ads' },
  { field: 'ad_cooldown_seconds', label: 'Cooldown entre ads (seg)' },
  { field: 'highlight_48h_credits', label: 'Coste Destacado 48h' },
  { field: 'highlight_7d_credits', label: 'Coste Destacado 7 días' },
  { field: 'match_boost_24h_credits', label: 'Coste Impulso Match 24h' },
  { field: 'extra_listing_credits', label: 'Coste +1 anuncio suelto extra' },
  { field: 'welcome_bonus_credits', label: 'Bono bienvenida (+cr)' },
  { field: 'trade_reward_credits', label: 'Bono intercambio confirmado' },
  { field: 'trade_reward_weekly_max', label: 'Máx. bonos intercambio / sem.' },
  { field: 'referral_bonus_credits', label: 'Bono invitación (ambos)' },
  { field: 'max_free_ad_balance', label: 'Saldo máx. acumulable con ads' },
];

function ConfigTab() {
  const supabase = useSupabaseClient();
  const [config, setConfig] = useState<ProConfigRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [playPacksDraft, setPlayPacksDraft] = useState<{
    play_packs_enabled: boolean;
    packs: Array<{ id: string; credits: number; price_eur: number }>;
  } | null>(null);

  const fetchConfig = useCallback(async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.from as any)('pro_config').select('*').order('key');
      if (error) {
        logger.error('[AdminPro] Error fetching pro_config:', error);
        setConfig([]);
        return;
      }
      const rows = (data || []) as ProConfigRow[];
      setConfig(rows);
      const packsRow = rows.find((r) => r.key === 'credit_packs_config');
      const packsVal =
        packsRow?.value && typeof packsRow.value === 'object'
          ? (packsRow.value as Record<string, unknown>)
          : null;
      if (packsVal) {
        setPlayPacksDraft({
          play_packs_enabled: Boolean(packsVal.play_packs_enabled),
          packs: Array.isArray(packsVal.packs)
            ? (packsVal.packs as Array<Record<string, unknown>>).map((p) => ({
                id: String(p.id),
                credits: Number(p.credits ?? 0),
                price_eur: Number(p.price_eur ?? 0),
              }))
            : [],
        });
      }
    } catch (e) {
      logger.error('[AdminPro] Exception fetching pro_config:', e);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void fetchConfig();
  }, [fetchConfig]);

  const saveJsonConfig = async (key: string, jsonValue: Record<string, unknown>, successMsg = 'Configuración guardada') => {
    setSavingKey(key);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.rpc as any)('admin_update_pro_config', {
        p_key: key,
        p_value: jsonValue,
      });
      if (error) throw error;
      toast.success(successMsg);
      await fetchConfig();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error saving configuration');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSave = async (key: string, value: string) => {
    const configItem = config.find(c => c.key === key);
    let jsonValue: Record<string, unknown>;
    if (configItem?.value && typeof configItem.value === 'object') {
      const obj = configItem.value as Record<string, unknown>;
      const firstKey = Object.keys(obj)[0];
      jsonValue = { ...obj, [firstKey]: Number(value) };
    } else {
      jsonValue = { value: Number(value) };
    }
    await saveJsonConfig(key, jsonValue);
  };

  const handleSaveMultiNumeric = async (
    key: string,
    fields: Array<{ field: string; label: string }>,
    existingValue: Record<string, unknown>
  ) => {
    const nextValue: Record<string, unknown> = { ...(existingValue || {}) };
    for (const f of fields) {
      const input = document.getElementById(`config-${key}-${f.field}`) as HTMLInputElement | null;
      if (input) {
        const parsed = Number(input.value);
        if (!Number.isNaN(parsed)) {
          nextValue[f.field] = parsed;
        }
      }
    }
    await saveJsonConfig(key, nextValue);
  };

  const getDisplayValue = (value: ProConfigRow['value']): string => {
    if (typeof value === 'object' && value !== null) {
      const vals = Object.values(value);
      return String(vals[0] ?? '');
    }
    return String(value ?? '');
  };

  const getDisplayLabel = (key: string): string => {
    const labels: Record<string, string> = {
      listing_anti_spam_limits: 'Límites Anti-Spam por Mundo (Pillar 1)',
      credit_economy: 'Economía Unificada de Créditos (Pillar 2)',
      credit_packs_config: 'Packs de Créditos — Google Play (Android)',
      highlight_credits_monthly: 'Créditos mensuales PRO',
      trial_duration_days: 'Días de prueba (default / patron)',
      daily_listing_limit_free: 'Límite diario base legacy (referencia)',
      extra_listing_rewarded_ads: 'Anuncios subida extra (legacy)',
      extra_listing_price_cents: 'Precio subida extra céntimos (legacy)',
      highlight_credits_trial: 'Créditos incluidos en prueba PRO',
      lemonsqueezy_variants: 'LemonSqueezy Suscripciones Web',
    };
    return labels[key] || key;
  };

  const handleSaveLsVariants = async () => {
    const storeSlug = (document.getElementById('ls-store-slug') as HTMLInputElement)?.value || 'cambiocromos';
    const monthlyId = (document.getElementById('ls-monthly-id') as HTMLInputElement)?.value || '';
    const yearlyId = (document.getElementById('ls-yearly-id') as HTMLInputElement)?.value || '';

    const rawExisting = config.find(c => c.key === 'lemonsqueezy_variants')?.value;
    const existing =
      rawExisting && typeof rawExisting === 'object'
        ? (rawExisting as Record<string, unknown>)
        : {};
    await saveJsonConfig(
      'lemonsqueezy_variants',
      {
        ...existing,
        store_slug: storeSlug,
        monthly_variant_id: monthlyId,
        yearly_variant_id: yearlyId,
      },
      'Configuración de LemonSqueezy guardada'
    );
  };

  if (loading) return <div className="text-white">Cargando...</div>;

  return (
    <div className="space-y-4">
      {config.map((item) => {
        if (item.key === 'listing_anti_spam_limits') {
          const val = (item.value && typeof item.value === 'object'
            ? item.value
            : {}) as Record<string, unknown>;
          return (
            <ModernCard key={item.key}>
              <ModernCardContent className="p-6 space-y-4">
                <div>
                  <h3 className="text-white font-bold">{getDisplayLabel(item.key)}</h3>
                  <p className="text-gray-400 text-xs font-mono">{item.key}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {ANTI_SPAM_FIELDS.map((f) => (
                    <div key={f.field}>
                      <Label className="text-xs text-gray-300">{f.label}</Label>
                      <Input
                        id={`config-${item.key}-${f.field}`}
                        type="number"
                        defaultValue={String(val[f.field] ?? 0)}
                        className="bg-[#374151] border-2 border-black text-white mt-1"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex justify-end">
                  <Button
                    disabled={savingKey === item.key}
                    onClick={() => handleSaveMultiNumeric(item.key, ANTI_SPAM_FIELDS, val)}
                    className="bg-[#F59E0B] hover:bg-[#D97706] text-black font-bold"
                  >
                    {savingKey === item.key ? 'Guardando...' : 'Guardar Límites Anti-Spam'}
                  </Button>
                </div>
              </ModernCardContent>
            </ModernCard>
          );
        }

        if (item.key === 'credit_economy') {
          const val = (item.value && typeof item.value === 'object'
            ? item.value
            : {}) as Record<string, unknown>;
          return (
            <ModernCard key={item.key}>
              <ModernCardContent className="p-6 space-y-4">
                <div>
                  <h3 className="text-white font-bold">{getDisplayLabel(item.key)}</h3>
                  <p className="text-gray-400 text-xs font-mono">{item.key}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {CREDIT_ECONOMY_FIELDS.map((f) => (
                    <div key={f.field}>
                      <Label className="text-xs text-gray-300">{f.label}</Label>
                      <Input
                        id={`config-${item.key}-${f.field}`}
                        type="number"
                        defaultValue={String(val[f.field] ?? 0)}
                        className="bg-[#374151] border-2 border-black text-white mt-1"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex justify-end">
                  <Button
                    disabled={savingKey === item.key}
                    onClick={() => handleSaveMultiNumeric(item.key, CREDIT_ECONOMY_FIELDS, val)}
                    className="bg-[#F59E0B] hover:bg-[#D97706] text-black font-bold"
                  >
                    {savingKey === item.key ? 'Guardando...' : 'Guardar Economía de Créditos'}
                  </Button>
                </div>
              </ModernCardContent>
            </ModernCard>
          );
        }

        if (item.key === 'credit_packs_config' && playPacksDraft) {
          return (
            <ModernCard key={item.key}>
              <ModernCardContent className="p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-white font-bold">{getDisplayLabel(item.key)}</h3>
                    <p className="text-gray-400 text-xs font-mono">
                      credit_packs_config (solo Android Google Play — Web LS congelado)
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2.5 cursor-pointer bg-[#111827] border border-gray-700 px-3 py-2 rounded-lg">
                    <input
                      type="checkbox"
                      checked={playPacksDraft.play_packs_enabled}
                      onChange={(e) =>
                        setPlayPacksDraft((prev) =>
                          prev ? { ...prev, play_packs_enabled: e.target.checked } : prev
                        )
                      }
                      className="h-4 w-4 accent-[#FFC000]"
                    />
                    <span className="text-xs font-bold text-white">
                      play_packs_enabled ({playPacksDraft.play_packs_enabled ? 'ACTIVO' : 'OCULTO'})
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {playPacksDraft.packs.map((pack, idx) => (
                    <div
                      key={pack.id}
                      className="p-3 rounded-lg bg-[#111827] border border-gray-700 grid grid-cols-3 gap-2 items-end"
                    >
                      <div>
                        <Label className="text-[11px] text-gray-400">SKU Play</Label>
                        <Input
                          value={pack.id}
                          readOnly
                          className="bg-gray-800 border-gray-700 text-gray-300 text-xs mt-1 font-mono"
                        />
                      </div>
                      <div>
                        <Label className="text-[11px] text-gray-400">Créditos</Label>
                        <Input
                          type="number"
                          value={pack.credits}
                          onChange={(e) => {
                            const valNum = Number(e.target.value);
                            setPlayPacksDraft((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.packs];
                              next[idx] = { ...next[idx], credits: valNum };
                              return { ...prev, packs: next };
                            });
                          }}
                          className="bg-[#374151] border-2 border-black text-white text-xs mt-1"
                        />
                      </div>
                      <div>
                        <Label className="text-[11px] text-gray-400">Precio (€)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={pack.price_eur}
                          onChange={(e) => {
                            const valNum = Number(e.target.value);
                            setPlayPacksDraft((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.packs];
                              next[idx] = { ...next[idx], price_eur: valNum };
                              return { ...prev, packs: next };
                            });
                          }}
                          className="bg-[#374151] border-2 border-black text-white text-xs mt-1"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <Button
                    disabled={savingKey === item.key}
                    onClick={() =>
                      saveJsonConfig(
                        'credit_packs_config',
                        playPacksDraft as unknown as Record<string, unknown>,
                        'Configuración de Packs Google Play guardada'
                      )
                    }
                    className="bg-[#F59E0B] hover:bg-[#D97706] text-black font-bold"
                  >
                    {savingKey === item.key ? 'Guardando...' : 'Guardar Packs Google Play'}
                  </Button>
                </div>
              </ModernCardContent>
            </ModernCard>
          );
        }

        if (item.key === 'lemonsqueezy_variants') {
          const val = (item.value && typeof item.value === 'object'
            ? item.value
            : {}) as Record<string, string | undefined>;
          return (
            <ModernCard key={item.key}>
              <ModernCardContent className="p-6 space-y-4">
                <div>
                  <h3 className="text-white font-bold">{getDisplayLabel(item.key)}</h3>
                  <p className="text-gray-400 text-sm font-mono">lemonsqueezy_variants (checkout web)</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label className="text-xs text-gray-300">Store Slug</Label>
                    <Input
                      id="ls-store-slug"
                      defaultValue={val.store_slug || 'cambiocromos'}
                      placeholder="cambiocromos"
                      className="bg-[#374151] border-2 border-black text-white mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">Variant ID Mensual</Label>
                    <Input
                      id="ls-monthly-id"
                      defaultValue={val.monthly_variant_id || val.monthly || ''}
                      placeholder="Ej: 1903433"
                      className="bg-[#374151] border-2 border-black text-white mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">Variant ID Anual</Label>
                    <Input
                      id="ls-yearly-id"
                      defaultValue={val.yearly_variant_id || val.yearly || ''}
                      placeholder="Ej: 1903426"
                      className="bg-[#374151] border-2 border-black text-white mt-1"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    disabled={savingKey === item.key}
                    onClick={handleSaveLsVariants}
                    className="bg-[#F59E0B] hover:bg-[#D97706] text-black font-bold"
                  >
                    Guardar LemonSqueezy
                  </Button>
                </div>
              </ModernCardContent>
            </ModernCard>
          );
        }

        if (item.key === 'trial_duration_days' && typeof item.value === 'object' && item.value !== null) {
          const trialVal = item.value as Record<string, unknown>;
          const trialFields = [
            { field: 'default', label: 'Días de prueba (base)' },
            { field: 'patron_bonus_days', label: 'Días extra Patrons' },
          ];
          return (
            <ModernCard key={item.key}>
              <ModernCardContent className="p-6 space-y-4">
                <div>
                  <h3 className="text-white font-bold">{getDisplayLabel(item.key)}</h3>
                  <p className="text-gray-400 text-xs font-mono">{item.key}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {trialFields.map((f) => (
                    <div key={f.field}>
                      <Label className="text-xs text-gray-300">{f.label}</Label>
                      <Input
                        id={`config-${item.key}-${f.field}`}
                        type="number"
                        defaultValue={String(trialVal[f.field] ?? 0)}
                        className="bg-[#374151] border-2 border-black text-white mt-1"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex justify-end">
                  <Button
                    disabled={savingKey === item.key}
                    onClick={() => handleSaveMultiNumeric(item.key, trialFields, trialVal)}
                    className="bg-[#F59E0B] hover:bg-[#D97706] text-black font-bold"
                  >
                    Guardar
                  </Button>
                </div>
              </ModernCardContent>
            </ModernCard>
          );
        }

        return (
          <ModernCard key={item.key}>
            <ModernCardContent className="p-6 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-white font-bold">{getDisplayLabel(item.key)}</h3>
                <p className="text-gray-400 text-sm font-mono">{item.key}</p>
                {typeof item.value === 'object' && item.value !== null && Object.keys(item.value).length > 1 && (
                  <p className="text-gray-500 text-xs mt-1">
                    {JSON.stringify(item.value)}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <Input
                  type="number"
                  defaultValue={getDisplayValue(item.value)}
                  id={`config-${item.key}`}
                  className="w-24 bg-[#374151] border-2 border-black text-white"
                />
                <Button
                  disabled={savingKey === item.key}
                  onClick={() => {
                    const val = (document.getElementById(`config-${item.key}`) as HTMLInputElement).value;
                    handleSave(item.key, val);
                  }}
                  className="bg-[#F59E0B] hover:bg-[#D97706] text-black font-bold"
                >
                  Guardar
                </Button>
              </div>
            </ModernCardContent>
          </ModernCard>
        );
      })}
    </div>
  );
}

function StatsTab() {
  const supabase = useSupabaseClient();
  const [stats, setStats] = useState({
    active_subscribers: 0,
    active_trials: 0,
    trials_expiring_week: 0,
    conversion_rate: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data, error } = await (supabase.rpc as any)('admin_get_pro_stats');
        if (error) {
          logger.error('[AdminPro] Error fetching stats:', error);
          return;
        }
        if (data) {
          setStats({
            active_subscribers: data.active_subscribers || 0,
            active_trials: data.active_trials || 0,
            trials_expiring_week: data.expiring_this_week || 0,
            conversion_rate: data.conversion_rate || 0
          });
        }
      } catch (err) {
        logger.error('[AdminPro] Exception fetching stats:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, [supabase]);

  if (loading) return <div className="text-white">Loading...</div>;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <ModernCard>
        <ModernCardContent className="p-6 flex items-center gap-4">
          <div className="p-4 bg-blue-900/50 rounded-lg text-blue-400">
            <Users size={32} />
          </div>
          <div>
            <p className="text-gray-400 text-sm font-medium">Total Active Subscribers</p>
            <h3 className="text-3xl font-bold text-white">{stats.active_subscribers}</h3>
          </div>
        </ModernCardContent>
      </ModernCard>

      <ModernCard>
        <ModernCardContent className="p-6 flex items-center gap-4">
          <div className="p-4 bg-amber-900/50 rounded-lg text-amber-400">
            <Clock size={32} />
          </div>
          <div>
            <p className="text-gray-400 text-sm font-medium">Total Active Trials</p>
            <h3 className="text-3xl font-bold text-white">{stats.active_trials}</h3>
          </div>
        </ModernCardContent>
      </ModernCard>

      <ModernCard>
        <ModernCardContent className="p-6 flex items-center gap-4">
          <div className="p-4 bg-red-900/50 rounded-lg text-red-400">
            <AlertTriangle size={32} />
          </div>
          <div>
            <p className="text-gray-400 text-sm font-medium">Trials Expiring This Week</p>
            <h3 className="text-3xl font-bold text-white">{stats.trials_expiring_week}</h3>
          </div>
        </ModernCardContent>
      </ModernCard>

      <ModernCard>
        <ModernCardContent className="p-6 flex items-center gap-4">
          <div className="p-4 bg-green-900/50 rounded-lg text-green-400">
            <TrendingUp size={32} />
          </div>
          <div>
            <p className="text-gray-400 text-sm font-medium">Conversion Rate (Trial → Paid)</p>
            <h3 className="text-3xl font-bold text-white">{stats.conversion_rate}%</h3>
          </div>
        </ModernCardContent>
      </ModernCard>
    </div>
  );
}

export default function AdminProPage() {
  return (
    <AdminGuard>
      <div className="min-h-screen bg-[#1F2937]">
        <div className="container mx-auto px-4 py-8">
          <div className="mb-8">
            <h1 className="text-3xl font-black uppercase text-white mb-2">
              PRO Management
            </h1>
            <p className="text-gray-400">
              Manage subscriptions, trials, and PRO configuration
            </p>
          </div>

          <Tabs defaultValue="subscribers" className="w-full">
            <TabsList className="bg-[#111827] border border-gray-700 mb-6">
              <TabsTrigger value="subscribers" className="data-[state=active]:bg-gold data-[state=active]:text-black">
                Suscriptores
              </TabsTrigger>
              <TabsTrigger value="grant" className="data-[state=active]:bg-gold data-[state=active]:text-black">
                Otorgar Manual
              </TabsTrigger>
              <TabsTrigger value="config" className="data-[state=active]:bg-gold data-[state=active]:text-black">
                Configuración
              </TabsTrigger>
              <TabsTrigger value="stats" className="data-[state=active]:bg-gold data-[state=active]:text-black">
                Estadísticas
              </TabsTrigger>
            </TabsList>

            <TabsContent value="subscribers">
              <ProSubscribersTab />
            </TabsContent>

            <TabsContent value="grant">
              <GrantManualTab />
            </TabsContent>

            <TabsContent value="config">
              <ConfigTab />
            </TabsContent>

            <TabsContent value="stats">
              <StatsTab />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </AdminGuard>
  );
}
