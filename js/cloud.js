// BigBang Journal Cloud Layer (Supabase Auth, Sync, Prop Firms, Share Links)
const SUPABASE_URL = 'https://ohbgpfvcxxhivcqlwgcn.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_v_VX9scrDm-q_tJP_iKrrA_XItxWS68';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

let currentUser = null;
let isReadOnly = false;
let pfRecords = [];
let pfFilter = 'all';
let shareLinks = [];

let vantaEffect = null;
function initVantaLogin() {
  const el = document.getElementById('vantaLoginBg');
  if (!el || typeof VANTA === 'undefined' || vantaEffect) return;
  try {
    vantaEffect = VANTA.NET({
      el: el,
      mouseControls: true,
      touchControls: true,
      gyroControls: false,
      minHeight: 200.00,
      minWidth: 200.00,
      scale: 1.00,
      scaleMobile: 1.00,
      color: 0xffd700,
      backgroundColor: 0x050508,
      points: 11.00,
      maxDistance: 22.00,
      spacing: 17.00,
      showDots: true
    });
  } catch (e) {
    console.warn('Vanta init skipped:', e);
  }
}
function destroyVantaLogin() {
  if (vantaEffect) {
    try { vantaEffect.destroy(); } catch (e) {}
    vantaEffect = null;
  }
}


function qs(id) { return document.getElementById(id); }
function money(n) {
  const num = Number(n || 0);
  return (num < 0 ? '-' : '') + '$' + Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Wrap saveState so every local change also syncs to Supabase
const _origSaveState = typeof saveState === 'function' ? saveState : null;
let syncTimer = null;

async function pushCloudState() {
  if (!currentUser || isReadOnly || typeof state === 'undefined') return;
  try {
    // Upsert a single snapshot row per user for instant cross-device sync
    const today = new Date().toISOString().slice(0, 10);
    const { data: existing } = await sb
      .from('journal_entries')
      .select('id')
      .eq('user_id', currentUser.id)
      .eq('year', 0)
      .eq('month', 0)
      .limit(1);

    if (existing && existing.length > 0) {
      await sb.from('journal_entries')
        .update({ payload: state, updated_at: new Date().toISOString() })
        .eq('id', existing[0].id);
    } else {
      await sb.from('journal_entries').insert({
        user_id: currentUser.id,
        entry_date: today,
        year: 0,
        month: 0,
        payload: state
      });
    }
  } catch (err) {
    console.warn('Cloud sync warning:', err);
  }
}

if (_origSaveState) {
  window.saveState = function() {
    if (isReadOnly) return;
    _origSaveState();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(pushCloudState, 600);
  };
}

async function pullCloudState() {
  if (!currentUser) return;
  const { data } = await sb
    .from('journal_entries')
    .select('payload')
    .eq('user_id', currentUser.id)
    .eq('year', 0)
    .eq('month', 0)
    .limit(1);

  if (data && data.length > 0 && data[0].payload) {
    window.state = data[0].payload;
    if (typeof localStorage !== 'undefined' && typeof STORAGE_KEY !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(window.state));
    }
    if (typeof renderAll === 'function') renderAll();
  }
}

// Prop Firm Records
async function loadPropFirms() {
  if (!currentUser) return;
  const { data, error } = await sb
    .from('prop_firm_records')
    .select('*')
    .eq('user_id', currentUser.id)
    .order('record_date', { ascending: false });
  if (!error && data) {
    pfRecords = data;
    renderPropFirms();
  }
}

function renderPropFirms() {
  const invested = pfRecords.filter(r => r.record_type === 'purchase').reduce((s, r) => s + Number(r.net_amount || 0), 0);
  const discounts = pfRecords.filter(r => r.record_type === 'purchase').reduce((s, r) => s + Number(r.discount_amount || 0), 0);
  const payouts = pfRecords.filter(r => r.record_type === 'payout').reduce((s, r) => s + Number(r.net_amount || 0), 0);
  const netProfit = payouts - invested;
  const roi = invested > 0 ? ((netProfit / invested) * 100).toFixed(1) : '0.0';
  const purchaseCount = pfRecords.filter(r => r.record_type === 'purchase').length;
  const payoutCount = pfRecords.filter(r => r.record_type === 'payout').length;

  if (qs('pfTotalInvested')) qs('pfTotalInvested').textContent = money(invested);
  if (qs('pfTotalDiscounts')) qs('pfTotalDiscounts').textContent = `${money(discounts)} saved in discounts`;
  if (qs('pfTotalPayouts')) qs('pfTotalPayouts').textContent = money(payouts);
  if (qs('pfPayoutCount')) qs('pfPayoutCount').textContent = `${payoutCount} payout${payoutCount === 1 ? '' : 's'} logged`;
  if (qs('pfNetProfit')) {
    qs('pfNetProfit').textContent = money(netProfit);
    qs('pfNetProfit').className = 'font-display text-2xl mt-2 ' + (netProfit >= 0 ? 'text-emerald-400' : 'text-red-400');
  }
  if (qs('pfRoi')) qs('pfRoi').textContent = `${roi}%`;
  if (qs('pfAccountCount')) qs('pfAccountCount').textContent = `${purchaseCount} account${purchaseCount === 1 ? '' : 's'} purchased`;

  const tbody = qs('pfTableBody');
  if (!tbody) return;
  const rows = pfRecords.filter(r => pfFilter === 'all' || r.record_type === pfFilter);
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="px-4 py-8 text-center text-zinc-500">No prop firm records yet.</td></tr>';
    return;
  }
  tbody.innerHTML = rows.map(r => {
    const isPayout = r.record_type === 'payout';
    const badge = isPayout
      ? '<span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-semibold text-[10px] uppercase">Payout</span>'
      : '<span class="px-2 py-0.5 rounded bg-red-500/15 text-red-400 font-semibold text-[10px] uppercase">Purchase</span>';
    const proofHtml = r.proof_url
      ? `<button type="button" onclick="openProof('${r.proof_url}')" class="text-[#FFD700] hover:underline font-semibold">View</button>`
      : '<span class="text-zinc-600">—</span>';
    const deleteHtml = isReadOnly
      ? ''
      : `<button type="button" onclick="deletePfRecord('${r.id}')" class="text-zinc-500 hover:text-red-400">Delete</button>`;
    return `
      <tr class="hover:bg-zinc-900/40">
        <td class="px-4 py-3 text-zinc-300">${r.record_date}</td>
        <td class="px-4 py-3">${badge}</td>
        <td class="px-4 py-3 text-white font-medium">${r.firm_name}${r.account_label ? ` <span class="text-zinc-500 font-normal">(${r.account_label})</span>` : ''}</td>
        <td class="px-4 py-3 text-right text-zinc-400">${money(r.original_amount)}</td>
        <td class="px-4 py-3 text-right text-emerald-400/90">${isPayout ? '—' : money(r.discount_amount)}</td>
        <td class="px-4 py-3 text-right font-bold ${isPayout ? 'text-emerald-400' : 'text-red-400'}">${money(r.net_amount)}</td>
        <td class="px-4 py-3 text-center">${proofHtml}</td>
        <td class="px-4 py-3 text-right owner-only">${deleteHtml}</td>
      </tr>
    `;
  }).join('');
}

window.openProof = function(url) {
  qs('proofLightboxImg').src = url;
  qs('proofLightbox').classList.remove('hidden');
};

window.deletePfRecord = async function(id) {
  if (isReadOnly || !confirm('Delete this record?')) return;
  await sb.from('prop_firm_records').delete().eq('id', id);
  await loadPropFirms();
  if (typeof showToast === 'function') showToast('Record deleted');
};

// Share Links
async function loadShareLinks() {
  if (!currentUser) return;
  const { data } = await sb
    .from('share_links')
    .select('*')
    .eq('user_id', currentUser.id)
    .order('created_at', { ascending: false });
  shareLinks = data || [];
  renderShareLinks();
}

function renderShareLinks() {
  const box = qs('shareLinksList');
  if (!box) return;
  if (!shareLinks.length) {
    box.innerHTML = '<div class="p-6 text-center text-xs text-zinc-500">No share links created yet.</div>';
    return;
  }
  const baseUrl = window.location.origin + window.location.pathname;
  box.innerHTML = shareLinks.map(l => {
    const url = `${baseUrl}?share=${l.token}`;
    return `
      <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p class="text-sm font-semibold text-white">${l.label || 'Shared View'} <span class="ml-2 text-[10px] uppercase px-2 py-0.5 rounded bg-[#FFD700]/15 text-[#FFD700]">${l.start_date && l.end_date ? `${l.start_date} → ${l.end_date}` : l.scope_type}</span></p>
          <p class="text-[11px] text-zinc-500 mt-0.5 break-all">${url}</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" onclick="copyShareUrl('${url}')" class="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-white font-medium">Copy</button>
          <button type="button" onclick="revokeShareLink('${l.id}')" class="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-xs text-red-400 font-medium">Revoke</button>
        </div>
      </div>
    `;
  }).join('');
}

window.copyShareUrl = async function(url) {
  await navigator.clipboard.writeText(url);
  if (typeof showToast === 'function') showToast('Share link copied!');
};

window.revokeShareLink = async function(id) {
  if (!confirm('Revoke this share link? Visitors will no longer be able to view it.')) return;
  await sb.from('share_links').delete().eq('id', id);
  await loadShareLinks();
};

// View Switching Hook for new tabs
const _origSwitchView = typeof switchView === 'function' ? switchView : null;
if (_origSwitchView) {
  window.switchView = function(view) {
    ['propfirms', 'share'].forEach(v => {
      const el = qs('view-' + v);
      if (el) el.classList.add('hidden');
    });
    _origSwitchView(view);
    if (view === 'propfirms' || view === 'share') {
      document.querySelectorAll('main section[id^="view-"]').forEach(s => s.classList.add('hidden'));
      const target = qs('view-' + view);
      if (target) target.classList.remove('hidden');
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
      if (qs('pageTitle')) {
        qs('pageTitle').textContent = view === 'propfirms' ? 'Prop Firms & Live Proofs' : 'Shareable Read-Only Links';
      }
      if (qs('pageSubtitle')) {
        qs('pageSubtitle').textContent = view === 'propfirms'
          ? 'Track account purchases, discounts, live payouts, and verified screenshot proofs'
          : 'Generate secure read-only links for any custom date range';
      }
    }
  };
}

// Init
document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const shareToken = params.get('share');

  // Wire Prop Firm modal controls
  const openModal = (type) => {
    qs('pfRecordType').value = type;
    qs('pfModalTitle').textContent = type === 'payout' ? 'Add Payout / Withdrawal' : 'Add Account Purchase';
    qs('pfAmountLabel').textContent = type === 'payout' ? 'Payout Amount ($)' : 'Original Price ($)';
    qs('pfDiscountRow').classList.toggle('hidden', type === 'payout');
    qs('pfDate').value = new Date().toISOString().slice(0, 10);
    qs('pfModal').classList.remove('hidden');
  };
  qs('openAddPurchaseBtn')?.addEventListener('click', () => openModal('purchase'));
  qs('openAddPayoutBtn')?.addEventListener('click', () => openModal('payout'));
  qs('closePfModalBtn')?.addEventListener('click', () => qs('pfModal').classList.add('hidden'));
  qs('closeLightboxBtn')?.addEventListener('click', () => qs('proofLightbox').classList.add('hidden'));

  const updateNetDisplay = () => {
    const orig = Number(qs('pfOriginal').value || 0);
    const disc = Number(qs('pfDiscount').value || 0);
    qs('pfNetDisplay').value = money(Math.max(0, orig - disc));
  };
  qs('pfOriginal')?.addEventListener('input', updateNetDisplay);
  qs('pfDiscount')?.addEventListener('input', updateNetDisplay);

  document.querySelectorAll('.pf-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      pfFilter = btn.dataset.pfFilter;
      document.querySelectorAll('.pf-filter-btn').forEach(b => {
        b.classList.toggle('bg-[#FFD700]/15', b === btn);
        b.classList.toggle('text-[#FFD700]', b === btn);
        b.classList.toggle('text-zinc-400', b !== btn);
      });
      renderPropFirms();
    });
  });

  qs('pfForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    const btn = qs('pfSaveBtn');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    const type = qs('pfRecordType').value;
    const orig = Number(qs('pfOriginal').value || 0);
    const disc = type === 'payout' ? 0 : Number(qs('pfDiscount').value || 0);
    const net = Math.max(0, orig - disc);

    let proofUrl = null;
    const fileInput = qs('pfProofFile');
    if (fileInput?.files?.[0]) {
      const file = fileInput.files[0];
      const path = `${currentUser.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error: upErr } = await sb.storage.from('proof-screenshots').upload(path, file);
      if (!upErr) {
        const { data: pub } = sb.storage.from('proof-screenshots').getPublicUrl(path);
        proofUrl = pub?.publicUrl || null;
      }
    }

    await sb.from('prop_firm_records').insert({
      user_id: currentUser.id,
      record_type: type,
      firm_name: qs('pfFirmName').value.trim(),
      account_label: qs('pfAccountLabel').value.trim() || null,
      record_date: qs('pfDate').value,
      original_amount: orig,
      discount_amount: disc,
      net_amount: net,
      proof_url: proofUrl,
      notes: qs('pfNotes').value.trim() || null
    });

    qs('pfForm').reset();
    qs('pfModal').classList.add('hidden');
    btn.disabled = false;
    btn.textContent = 'Save Record';
    await loadPropFirms();
    if (typeof showToast === 'function') showToast('Saved to cloud!');
  });


  const syncShareDateVisibility = () => {
    const scope = qs('shareScope')?.value || 'custom';
    const row = qs('shareCustomDatesRow');
    if (!row) return;
    row.classList.toggle('hidden', scope !== 'custom');
  };
  qs('shareScope')?.addEventListener('change', syncShareDateVisibility);
  // Pre-fill custom date range to current year Jan 1 -> today
  if (qs('shareStartDate') && !qs('shareStartDate').value) {
    const now = new Date();
    qs('shareStartDate').value = `${now.getFullYear()}-01-01`;
    qs('shareEndDate').value = now.toISOString().slice(0, 10);
  }
  syncShareDateVisibility();

  qs('createShareForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    const scope = qs('shareScope').value;
    const now = new Date();
    let startDate = null, endDate = null;
    if (scope === 'custom') {
      startDate = qs('shareStartDate')?.value || null;
      endDate = qs('shareEndDate')?.value || null;
      if (!startDate || !endDate) {
        if (typeof showToast === 'function') showToast('Please pick both a start and end date.');
        return;
      }
      if (startDate > endDate) {
        if (typeof showToast === 'function') showToast('Start date must be before end date.');
        return;
      }
    } else if (scope === '1m') {
      const y = window.state?.selectedYear || now.getFullYear();
      const m = (window.state?.selectedMonth ?? now.getMonth());
      startDate = new Date(y, m, 1).toISOString().slice(0, 10);
      endDate = new Date(y, m + 1, 0).toISOString().slice(0, 10);
    } else if (scope === '3m') {
      endDate = now.toISOString().slice(0, 10);
      startDate = new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);
    } else if (scope === '1y') {
      const y = window.state?.selectedYear || now.getFullYear();
      startDate = `${y}-01-01`;
      endDate = `${y}-12-31`;
    }
    const token = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    await sb.from('share_links').insert({
      token,
      user_id: currentUser.id,
      label: qs('shareLabel').value.trim() || `${scope.toUpperCase()} Shared View`,
      scope_type: scope,
      start_date: startDate,
      end_date: endDate,
      include_prop_firms: qs('shareIncludePf').checked
    });
    qs('shareLabel').value = '';
    await loadShareLinks();
    if (typeof showToast === 'function') showToast('Share link created!');
  });

  qs('cloudLogoutBtn')?.addEventListener('click', async () => {
    await sb.auth.signOut();
    window.location.reload();
  });

  qs('authForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = qs('authError');
    errBox.classList.add('hidden');
    const { data, error } = await sb.auth.signInWithPassword({
      email: qs('authEmail').value.trim(),
      password: qs('authPassword').value
    });
    if (error) {
      errBox.textContent = error.message;
      errBox.classList.remove('hidden');
      return;
    }
    currentUser = data.user;
    qs('authOverlay').classList.add('hidden');
    destroyVantaLogin();
    await pullCloudState();
    await loadPropFirms();
    await loadShareLinks();
  });

  // Read-only shared mode
  if (shareToken) {
    isReadOnly = true;
    document.body.classList.add('is-readonly');
    qs('readonlyBanner').classList.remove('hidden');
    const { data } = await sb.rpc('get_shared_journal', { share_token: shareToken });
    if (data && !data.error) {
      qs('readonlyLabel').textContent = data.label || 'Shared Performance View';
      pfRecords = data.prop_firms || [];
      renderPropFirms();
      if (data.trades && data.trades.length > 0 && data.trades[0].trades) {
        window.state = data.trades[0];
        if (typeof renderAll === 'function') renderAll();
      }
    } else {
      qs('readonlyLabel').textContent = 'Invalid or expired share link';
    }
    if (typeof lucide !== 'undefined') lucide.createIcons();
    return;
  }

  // Normal Owner Mode
  const { data: { session } } = await sb.auth.getSession();
  if (session?.user) {
    currentUser = session.user;
    qs('authOverlay').classList.add('hidden');
    destroyVantaLogin();
    await pullCloudState();
    await loadPropFirms();
    await loadShareLinks();
  } else {
    qs('authOverlay').classList.remove('hidden');
    initVantaLogin();
  }
  if (typeof lucide !== 'undefined') lucide.createIcons();
});
