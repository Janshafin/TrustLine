// TrustLine Live Dashboard — Spectator & Interactive Demo Script

const API_BASE = window.location.origin;

let dealsHistory = [];
let isChecking = false;

// DOM Elements
const btnRunUnderfunded = document.getElementById('btn-run-underfunded');
const btnRunFunded = document.getElementById('btn-run-funded');
const btnRefresh = document.getElementById('btn-refresh');
const tableBody = document.getElementById('deals-table-body');
const dealCountBadge = document.getElementById('deal-count');
const protocolAnnouncer = document.getElementById('protocol-announcer');
const underfundedCard = document.getElementById('card-underfunded');
const fundedCard = document.getElementById('card-funded');
const underfundedBadge = document.getElementById('badge-attempt-1');
const fundedBadge = document.getElementById('badge-attempt-2');

const txHashFunded = document.getElementById('tx-hash-funded');
const txLinkFunded = document.getElementById('tx-link-funded');
const addrPayer1 = document.getElementById('addr-payer-1');
const addrPayee1 = document.getElementById('addr-payee-1');
const addrPayer2 = document.getElementById('addr-payer-2');
const addrPayee2 = document.getElementById('addr-payee-2');

const stepCards = [
  document.getElementById('step-1'),
  document.getElementById('step-2'),
  document.getElementById('step-3'),
  document.getElementById('step-4'),
];

// Helper: Format Address (0x1234...abcd)
function truncateAddress(addr) {
  if (!addr || addr.length < 10) return addr || '—';
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

// Helper: Highlight active pipeline step
function highlightPipelineStep(stepIdx) {
  stepCards.forEach((card, idx) => {
    if (idx === stepIdx) {
      card.classList.add('active');
      card.classList.remove('complete');
      card.dataset.stage = 'checking';
    } else {
      card.classList.remove('active');
      if (idx < stepIdx) {
        card.classList.add('complete');
        card.dataset.stage = 'confirmed';
      } else {
        card.classList.remove('complete');
        card.dataset.stage = 'waiting';
      }
    }
  });
}

// Helper: Reset pipeline steps
function resetPipeline() {
  stepCards.forEach((card, idx) => {
    card.classList.remove('complete');
    card.dataset.stage = idx === 0 ? 'queued' : 'waiting';
    if (idx === 0) card.classList.add('active');
    else card.classList.remove('active');
  });
}

function setRunState(isFunded, state) {
  const card = isFunded ? fundedCard : underfundedCard;
  const badge = isFunded ? fundedBadge : underfundedBadge;
  const label = isFunded ? 'SETTLE' : 'INSUFFICIENT';

  card.classList.toggle('is-processing', state === 'checking');
  card.classList.toggle('is-resolved', state === 'resolved');

  if (state === 'checking') {
    badge.innerHTML = '<span class="chip-dot"></span> CHECKING TEE';
    badge.classList.remove('chip-insufficient', 'chip-settled');
    protocolAnnouncer.textContent = 'Confidential solvency check is now running inside the hardware enclave.';
  } else {
    badge.innerHTML = `<span class="chip-dot ${isFunded ? 'green' : ''}"></span> ${label}`;
    badge.classList.toggle('chip-insufficient', !isFunded);
    badge.classList.toggle('chip-settled', isFunded);
    protocolAnnouncer.textContent = isFunded
      ? 'Solvency confirmed. The policy-gated settlement path completed.'
      : 'Solvency was insufficient. No balance data or funds were released.';
  }
}

// Render deals in the live history table
function renderDealsTable(deals) {
  if (!deals || deals.length === 0) {
    tableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="7">
          <div class="empty-state">
            <span class="empty-icon">⏳</span>
            <span>No transactions recorded yet. Click a demo simulation button above or run <code>./scripts/run-demo.sh</code></span>
          </div>
        </td>
      </tr>
    `;
    dealCountBadge.textContent = '0 active deals';
    return;
  }

  dealCountBadge.textContent = `${deals.length} active deal${deals.length === 1 ? '' : 's'}`;

  const rowsHtml = deals.map(deal => {
    const dateStr = new Date(deal.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const isSettled = deal.status === 'settled';
    const isInsufficient = deal.status === 'insufficient';
    const isCheckingStatus = deal.status === 'checking' || deal.status === 'pending';

    let statusBadge = '';
    if (isSettled) {
      statusBadge = '<span class="verdict-tag tag-settled"><span class="status-indicator success"></span> SETTLED</span>';
    } else if (isInsufficient) {
      statusBadge = '<span class="verdict-tag tag-insufficient"><span class="status-indicator"></span> INSUFFICIENT</span>';
    } else if (isCheckingStatus) {
      statusBadge = '<span class="verdict-tag" style="background:var(--color-sulfur);color:var(--color-obsidian);border:1px solid rgba(7,6,7,0.16)"><span class="status-indicator" style="background:var(--color-ember)"></span> CHECKING TEE</span>';
    } else {
      statusBadge = `<span class="verdict-tag tag-insufficient">${deal.status.toUpperCase()}</span>`;
    }

    let proofCol = '—';
    if (isSettled && deal.txHash) {
      proofCol = `
        <a href="https://sepolia.basescan.org/tx/${deal.txHash}" target="_blank" rel="noopener noreferrer" class="tx-link" title="${deal.txHash}">
          <span class="mono-tx">${deal.txHash.slice(0, 10)}...</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/></svg>
        </a>
      `;
    } else if (isInsufficient) {
      proofCol = '<span style="color:#f43f5e;font-size:0.75rem">Attestation: Underfunded (Zero Balance Leaked)</span>';
    } else if (isCheckingStatus) {
      proofCol = '<span style="color:var(--color-obsidian);font-size:0.75rem">Computing inside Intel SGX...</span>';
    }

    return `
      <tr>
        <td style="color:rgba(7,6,7,0.58);font-size:0.78rem">${dateStr}</td>
        <td><code class="mono-addr">${truncateAddress(deal.dealId)}</code></td>
        <td><code class="mono-addr">${truncateAddress(deal.payerAddress)}</code></td>
        <td><code class="mono-addr">${truncateAddress(deal.payeeAddress)}</code></td>
        <td style="font-weight:700;font-family:var(--font-mono)">$${Number(deal.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
        <td>${statusBadge}</td>
        <td>${proofCol}</td>
      </tr>
    `;
  }).join('');

  tableBody.innerHTML = rowsHtml;
}

// Update Top Cards with the latest relevant deal runs
function updateTopCards(deals) {
  if (!deals || deals.length === 0) return;

  const latestSettled = deals.find(d => d.status === 'settled');
  const latestInsufficient = deals.find(d => d.status === 'insufficient');

  if (latestSettled) {
    addrPayer2.textContent = truncateAddress(latestSettled.payerAddress);
    addrPayee2.textContent = truncateAddress(latestSettled.payeeAddress);

    if (latestSettled.txHash) {
      txHashFunded.textContent = truncateAddress(latestSettled.txHash);
      txLinkFunded.href = `https://sepolia.basescan.org/tx/${latestSettled.txHash}`;
      txLinkFunded.style.pointerEvents = 'auto';
    }
  }

  if (latestInsufficient) {
    addrPayer1.textContent = truncateAddress(latestInsufficient.payerAddress);
    addrPayee1.textContent = truncateAddress(latestInsufficient.payeeAddress);
  }
}

// Fetch deals from backend
async function fetchDeals() {
  try {
    const res = await fetch(`${API_BASE}/api/demo/deals`);
    if (!res.ok) return;
    const data = await res.json();
    dealsHistory = data.deals || [];
    renderDealsTable(dealsHistory);
    updateTopCards(dealsHistory);
  } catch (err) {
    console.warn('[Dashboard] Error polling deals:', err);
  }
}

// Trigger Verify-and-Pay simulation
async function triggerSimulation(amountUsd, isFunded) {
  if (isChecking) return;
  isChecking = true;

  const btn = isFunded ? btnRunFunded : btnRunUnderfunded;
  const originalHtml = btn.innerHTML;
  btn.innerHTML = `<span class="dot live-pulse"></span> Running Enclave Check...`;
  btn.disabled = true;
  setRunState(isFunded, 'checking');

  // Animate step progression
  highlightPipelineStep(0); // Intent (x402)
  await new Promise(r => setTimeout(r, 400));

  highlightPipelineStep(1); // CRE TEE
  await new Promise(r => setTimeout(r, 400));

  const payerAddress = isFunded
    ? '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD18'
    : '0x0000000000000000000000000000000000000001';

  const payeeAddress = '0x2222222222222222222222222222222222222222';
  const payerWalletId = isFunded ? 'wallet_agent_a_funded_demo' : 'wallet_agent_a_underfunded_demo';

  try {
    const res = await fetch(`${API_BASE}/api/verify-and-pay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Payment-Proof': 'x402-browser-demo-proof',
      },
      body: JSON.stringify({
        payerWalletId,
        payerAddress,
        payeeAddress,
        amountUsd,
        description: `Browser Demo Trigger: ${isFunded ? 'Funded' : 'Underfunded'} path ($${amountUsd})`,
      }),
    });

    highlightPipelineStep(2); // DealRegistry
    await new Promise(r => setTimeout(r, 300));

    if (isFunded) {
      highlightPipelineStep(3); // Privy Policy
    }

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'The verification service returned an error.');
    }
    console.log('[Dashboard] Deal result:', data);
    setRunState(isFunded, 'resolved');

    // Refresh history
    await fetchDeals();
  } catch (err) {
    console.error('[Dashboard] Error triggering deal:', err);
    (isFunded ? fundedCard : underfundedCard).classList.remove('is-processing');
    protocolAnnouncer.textContent = 'The demo service could not complete this run. Try again once the backend is available.';
  } finally {
    isChecking = false;
    btn.innerHTML = originalHtml;
    btn.disabled = false;
    setTimeout(() => {
      resetPipeline();
      underfundedCard.classList.remove('is-resolved');
      fundedCard.classList.remove('is-resolved');
    }, 3000);
  }
}

// Event Listeners
btnRunUnderfunded.addEventListener('click', () => triggerSimulation(500000, false));
btnRunFunded.addEventListener('click', () => triggerSimulation(50, true));
btnRefresh.addEventListener('click', () => fetchDeals());

// Initial load & Polling loop (every 1.5 seconds)
fetchDeals();
setInterval(fetchDeals, 1500);
