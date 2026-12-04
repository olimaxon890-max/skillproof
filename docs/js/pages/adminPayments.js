import { api } from '../api.js?v=15';
import { html, skeletonCards, toast, withBusy, fmtDateTime, empty } from '../ui.js';
import { dash, pageHead, statCard } from '../components/layout.js?v=15';
import { PAYMENT_CARD_NUMBER, PAYMENT_CARD_HOLDER, CONTACT_TELEGRAM, PAYMENT_WEBHOOK_URL } from '../config.js';

const CARD_STORAGE_KEY = 'sp_owner_visa_card';

function parseSum(str) {
  const digits = String(str || '').replace(/[^\d]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function fmtSum(n) {
  return String(n || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + " so'm";
}

export default async function (ctx) {
  ctx.render(dash('admin', html`${pageHead("Kassa va To'lovlar tarixi", "Tranzaksiyalarni boshqarish, Visa karta rekvizitlari va HTTP-bildirishnomalar (Webhook)")}${skeletonCards(3)}`));

  let orders = [];
  let settings = {
    card_number: PAYMENT_CARD_NUMBER,
    card_holder: PAYMENT_CARD_HOLDER,
    telegram: CONTACT_TELEGRAM,
    webhook_url: PAYMENT_WEBHOOK_URL,
    events: {
      payment_succeeded: true,
      payment_waiting_for_capture: true,
      payment_canceled: true,
      refund_succeeded: true
    }
  };
  let activeTab = 'history';
  let filterQ = '';
  let filterStatus = '';
  let filterMethod = '';

  async function load() {
    try {
      const [o, s] = await Promise.all([
        api.get('/admin/orders'),
        api.get('/admin/kassa-settings').catch(() => settings)
      ]);
      orders = o || [];
      if (s) settings = { ...settings, ...s, events: { ...settings.events, ...(s.events || {}) } };
    } catch (e) { return toast(e.message, 'error'); }
    draw();
  }

  function filteredOrders() {
    const q = filterQ.trim().toLowerCase();
    return orders.filter((o) => {
      if (filterStatus && o.status !== filterStatus) return false;
      if (filterMethod && (o.method || 'visa_p2p') !== filterMethod) return false;
      if (q) {
        const hay = `${o.code} ${o.tx_id || ''} ${o.plan_title} ${o.contact} ${o.card_mask || ''} ${o.amount}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function draw() {
    if (!ctx.isCurrent()) return;
    const pending = orders.filter((o) => o.status === 'pending').length;
    const active = orders.filter((o) => o.status === 'active').length;
    const revenue = orders.filter((o) => o.status === 'active').reduce((s, o) => s + parseSum(o.amount), 0);
    const list = filteredOrders();

    ctx.render(dash('admin', html`
      ${pageHead("Kassa va To'lovlar tarixi", "Kelib tushgan to'lovlar tarixi (История платежей), Visa rekvizitlari va HTTP-bildirishnomalar (Webhook)")}

      <div class="row g-3 mb-4">
        <div class="col-md-3 col-6">${statCard('bi-receipt', 'navy', orders.length, 'Jami operatsiyalar')}</div>
        <div class="col-md-3 col-6">${statCard('bi-check2-circle', 'green', active, "To'landi (Faol)")}</div>
        <div class="col-md-3 col-6">${statCard('bi-hourglass-split', 'yellow', pending, 'Tasdiq kutilmoqda')}</div>
        <div class="col-md-3 col-6">${statCard('bi-cash-stack', 'violet', fmtSum(revenue), 'Tasdiqlangan tushum')}</div>
      </div>

      <!-- Kassa Tabs (Operatsiyalar vs Integratsiya / Webhook) -->
      <ul class="nav nav-pills nav-pills-sp gap-2 mb-3">
        <li class="nav-item">
          <button class="nav-link ${activeTab === 'history' ? 'active' : ''}" id="tab-history">
            <i class="bi bi-clock-history me-1"></i>To'lovlar tarixi (${orders.length})
          </button>
        </li>
        <li class="nav-item">
          <button class="nav-link ${activeTab === 'webhook' ? 'active' : ''}" id="tab-webhook">
            <i class="bi bi-gear-wide-connected me-1"></i>Karta va HTTP-bildirishnomalar (Webhook)
          </button>
        </li>
      </ul>

      ${activeTab === 'history' ? html`
        <!-- Qidiruv va Filtr Paneli (Videodagi YooKassa "История платежей" filtri) -->
        <div class="card-sp card-pad mb-3">
          <form id="filter-form" class="row g-2 align-items-end">
            <div class="col-md-4">
              <label class="form-label small mb-1">Qidiruv</label>
              <input class="form-control form-control-sm" id="f-q" placeholder="Buyurtma kodi, UUID, mijoz yoki karta..." value="${filterQ}">
            </div>
            <div class="col-md-3">
              <label class="form-label small mb-1">To'lov usuli</label>
              <select class="form-select form-select-sm" id="f-method">
                <option value="" ${!filterMethod ? 'selected' : ''}>Barcha usullar</option>
                <option value="visa_p2p" ${filterMethod === 'visa_p2p' ? 'selected' : ''}>Visa P2P (${settings.card_number})</option>
                <option value="card_kassa" ${filterMethod === 'card_kassa' ? 'selected' : ''}>Bank kartasi (Kassa Test)</option>
              </select>
            </div>
            <div class="col-md-3">
              <label class="form-label small mb-1">To'lov holati</label>
              <select class="form-select form-select-sm" id="f-status">
                <option value="" ${!filterStatus ? 'selected' : ''}>Barcha holatlar</option>
                <option value="active" ${filterStatus === 'active' ? 'selected' : ''}>To'landi (Faol)</option>
                <option value="pending" ${filterStatus === 'pending' ? 'selected' : ''}>Tasdiq kutilmoqda</option>
                <option value="rejected" ${filterStatus === 'rejected' ? 'selected' : ''}>Bekor qilindi</option>
                <option value="refunded" ${filterStatus === 'refunded' ? 'selected' : ''}>Qaytarildi (Refund)</option>
              </select>
            </div>
            <div class="col-md-2 d-flex gap-1">
              <button type="submit" class="btn btn-sm btn-primary flex-grow-1 fw-bold">Topish</button>
              <button type="button" class="btn btn-sm btn-light-soft" id="f-reset" title="Tozalash"><i class="bi bi-arrow-counterclockwise"></i></button>
            </div>
          </form>
        </div>

        <!-- Tranzaksiyalar ro'yxati -->
        <div class="card-sp">
          ${list.length ? html`<div class="table-responsive"><table class="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Tranzaksiya / Sana</th>
                <th>Xizmat va Mijoz</th>
                <th>Holat</th>
                <th>Summa va Karta</th>
                <th class="text-end">Boshqaruv</th>
              </tr>
            </thead>
            <tbody>
              ${list.map((o) => html`<tr>
                <td>
                  <div class="d-flex align-items-center gap-2">
                    <span class="badge bg-dark font-monospace">${o.code}</span>
                    <span class="badge bg-light text-secondary border" style="font-size:.7rem;">${o.method === 'card_kassa' ? 'Kassa Test' : 'Visa P2P'}</span>
                  </div>
                  <div class="font-monospace text-muted mt-1" style="font-size:.72rem;">${o.tx_id || '—'}</div>
                  <div class="small text-muted">${fmtDateTime(o.created_at)}</div>
                </td>
                <td>
                  <div class="fw-bold text-navy">${o.plan_title}</div>
                  <div class="small text-muted">${o.contact}</div>
                </td>
                <td>
                  ${o.status === 'active'
                    ? html`<div class="fw-bold text-success small"><i class="bi bi-check-circle-fill me-1"></i>To'landi</div>
                           <div class="text-muted" style="font-size:.72rem;">${o.activated_at ? fmtDateTime(o.activated_at) : ''}</div>`
                    : o.status === 'rejected'
                    ? html`<div class="fw-bold text-danger small"><i class="bi bi-x-circle-fill me-1"></i>Bekor qilindi</div>`
                    : o.status === 'refunded'
                    ? html`<div class="fw-bold text-secondary small"><i class="bi bi-arrow-return-left me-1"></i>Qaytarildi</div>`
                    : html`<div class="fw-bold text-warning small"><i class="bi bi-clock-fill me-1"></i>Tasdiq kutilmoqda</div>
                           <div class="text-muted" style="font-size:.72rem;">Chekni tekshirib tasdiqlang</div>`}
                </td>
                <td>
                  <div class="fw-bold text-navy fs-6">${o.amount}</div>
                  <div class="small text-muted font-monospace"><i class="bi bi-credit-card-2-front me-1 text-primary"></i>${o.card_mask || '4463 09** **** 4165'}</div>
                </td>
                <td class="text-end">
                  ${o.status === 'pending' ? html`
                    <button class="btn btn-sm btn-success fw-bold me-1" data-act="${o.id}"><i class="bi bi-check-lg me-1"></i>Tasdiqlash</button>
                    <button class="btn btn-sm btn-outline-danger" data-rej="${o.id}" title="Rad etish"><i class="bi bi-x-lg"></i></button>
                  ` : o.status === 'active' ? html`
                    <button class="btn btn-sm btn-outline-secondary" data-ref="${o.id}" title="Qaytarish (Refund)"><i class="bi bi-arrow-counterclockwise me-1"></i>Qaytarish</button>
                  ` : html`<span class="small text-muted">—</span>`}
                </td>
              </tr>`)}
            </tbody>
          </table></div>` : empty('bi-receipt', "Operatsiyalar topilmadi", "Tanlangan filtr bo'yicha to'lovlar mavjud emas.")}
        </div>
      ` : html`
        <!-- TAB 2: KARTA VA HTTP-BILDIRISHNOMALAR (WEBHOOK) — Videodagidek Integratsiya bo'limi -->
        <div class="row g-4">
          <div class="col-lg-6">
            <div class="card-sp card-pad h-100" style="background:linear-gradient(135deg,#f5f3ff,#fdf2f8);border:1.5px solid #c4b5fd;">
              <span class="badge bg-violet text-white mb-2"><i class="bi bi-credit-card-2-front me-1"></i>VISA SO'MLIK KARTA REKVIZITLARI</span>
              <h5 class="fw-bold text-navy mb-1">Pul qabul qiluvchi shaxsiy karta</h5>
              <p class="small text-muted mb-3">Bu ma'lumotlar barcha mijozlarga <b>Tariflar (#/pricing)</b> va to'lov oynasida ko'rinadi. Hech qachon CVV yoki PIN-kod kiritilmaydi.</p>

              <form id="card-form">
                <div class="mb-3">
                  <label class="form-label small fw-bold">16 xonali Visa so'mlik karta raqami</label>
                  <input class="form-control font-monospace fw-bold" id="c-num" value="${settings.card_number || PAYMENT_CARD_NUMBER}">
                </div>
                <div class="mb-3">
                  <label class="form-label small fw-bold">Karta egasining Ism-Familiyasi</label>
                  <input class="form-control" id="c-holder" value="${settings.card_holder || PAYMENT_CARD_HOLDER}">
                </div>
                <div class="mb-3">
                  <label class="form-label small fw-bold">Chek yuboriladigan Telegram manzil</label>
                  <input class="form-control" id="c-tg" value="${settings.telegram || CONTACT_TELEGRAM}">
                </div>
                <button class="btn btn-primary fw-bold w-100" type="submit" id="save-card-btn">
                  <i class="bi bi-check2-circle me-1"></i>Karta rekvizitlarini saqlash
                </button>
              </form>
            </div>
          </div>

          <div class="col-lg-6">
            <div class="card-sp card-pad h-100">
              <span class="badge bg-primary text-white mb-2"><i class="bi bi-broadcast me-1"></i>INTEGRATSIYA • HTTP-BILDIRISHNOMALAR</span>
              <h5 class="fw-bold text-navy mb-1">HTTP-bildirishnomalar (Webhook)</h5>
              <p class="small text-muted mb-3">
                Bildirishnomalar to'lov holatini avtomatik kuzatish imkonini beradi. Test Kassa rejimida <code>payment.succeeded</code> yoqilgan bo'lsa, to'lov avtomatik <b>«To'landi»</b> holatiga o'tadi.
              </p>

              <form id="webhook-form">
                <div class="mb-3">
                  <label class="form-label small fw-bold">Bildirishnomalar uchun URL (Webhook)</label>
                  <input class="form-control font-monospace small" id="wh-url" placeholder="https://skillprove.uz/api/payments/webhook" value="${settings.webhook_url || ''}">
                </div>

                <div class="fw-bold small text-navy mb-2">Qaysi hodisalar haqida xabar berish:</div>
                <div class="list-group list-group-flush mb-3 small">
                  <label class="list-group-item d-flex justify-content-between align-items-center px-0">
                    <span><code>payment.succeeded</code> <span class="text-muted ms-1">(To'lov muvaffaqiyatli)</span></span>
                    <input class="form-check-input form-switch" type="checkbox" role="switch" id="ev-succeeded" ${settings.events?.payment_succeeded !== false ? 'checked' : ''}>
                  </label>
                  <label class="list-group-item d-flex justify-content-between align-items-center px-0">
                    <span><code>payment.waiting_for_capture</code> <span class="text-muted ms-1">(Tasdiq kutilmoqda)</span></span>
                    <input class="form-check-input form-switch" type="checkbox" role="switch" id="ev-waiting" ${settings.events?.payment_waiting_for_capture !== false ? 'checked' : ''}>
                  </label>
                  <label class="list-group-item d-flex justify-content-between align-items-center px-0">
                    <span><code>payment.canceled</code> <span class="text-muted ms-1">(To'lov bekor qilindi)</span></span>
                    <input class="form-check-input form-switch" type="checkbox" role="switch" id="ev-canceled" ${settings.events?.payment_canceled !== false ? 'checked' : ''}>
                  </label>
                  <label class="list-group-item d-flex justify-content-between align-items-center px-0">
                    <span><code>refund.succeeded</code> <span class="text-muted ms-1">(Pul qaytarildi)</span></span>
                    <input class="form-check-input form-switch" type="checkbox" role="switch" id="ev-refund" ${settings.events?.refund_succeeded !== false ? 'checked' : ''}>
                  </label>
                </div>

                <div class="d-flex gap-2">
                  <button class="btn btn-primary fw-bold flex-grow-1" type="submit" id="save-wh-btn">
                    <i class="bi bi-save me-1"></i>Saqlash
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      `}
    `));

    const $ = (s) => ctx.root.querySelector(s);
    $('#tab-history').onclick = () => { activeTab = 'history'; draw(); };
    $('#tab-webhook').onclick = () => { activeTab = 'webhook'; draw(); };

    if (activeTab === 'history') {
      $('#filter-form').onsubmit = (e) => {
        e.preventDefault();
        filterQ = $('#f-q').value;
        filterMethod = $('#f-method').value;
        filterStatus = $('#f-status').value;
        draw();
      };
      $('#f-reset').onclick = () => { filterQ = ''; filterMethod = ''; filterStatus = ''; draw(); };

      ctx.root.querySelectorAll('[data-act]').forEach((b) => {
        b.onclick = () => withBusy(b, async () => {
          try {
            const r = await api.post(`/admin/orders/${b.dataset.act}/activate`);
            toast(`Buyurtma ${r.order.code} tasdiqlandi va 30 kunga faollashtirildi!`, 'success');
            load();
          } catch (e) { toast(e.message, 'error'); }
        });
      });

      ctx.root.querySelectorAll('[data-rej]').forEach((b) => {
        b.onclick = () => withBusy(b, async () => {
          try {
            await api.post(`/admin/orders/${b.dataset.rej}/reject`);
            toast('Buyurtma bekor qilindi', 'info');
            load();
          } catch (e) { toast(e.message, 'error'); }
        });
      });

      ctx.root.querySelectorAll('[data-ref]').forEach((b) => {
        b.onclick = () => withBusy(b, async () => {
          try {
            await api.post(`/admin/orders/${b.dataset.ref}/refund`);
            toast("Tranzaksiya «Qaytarildi (Refund)» holatiga o'tkazildi", 'info');
            load();
          } catch (e) { toast(e.message, 'error'); }
        });
      });
    } else {
      $('#card-form').onsubmit = async (e) => {
        e.preventDefault();
        const card_number = $('#c-num').value.trim();
        const card_holder = $('#c-holder').value.trim() || PAYMENT_CARD_HOLDER;
        const telegram = $('#c-tg').value.trim() || CONTACT_TELEGRAM;
        localStorage.setItem(CARD_STORAGE_KEY, JSON.stringify({ number: card_number, holder: card_holder, telegram }));
        await withBusy($('#save-card-btn'), async () => {
          settings = await api.put('/admin/kassa-settings', { card_number, card_holder, telegram });
          toast("Visa karta va Telegram sozlamalari muvaffaqiyatli saqlandi!", 'success');
        });
      };

      $('#webhook-form').onsubmit = async (e) => {
        e.preventDefault();
        await withBusy($('#save-wh-btn'), async () => {
          settings = await api.put('/admin/kassa-settings', {
            webhook_url: $('#wh-url').value.trim(),
            events: {
              payment_succeeded: $('#ev-succeeded').checked,
              payment_waiting_for_capture: $('#ev-waiting').checked,
              payment_canceled: $('#ev-canceled').checked,
              refund_succeeded: $('#ev-refund').checked,
            }
          });
          toast("HTTP-bildirishnomalar (Webhook) sozlamalari muvaffaqiyatli saqlandi!", 'success');
        });
      };
    }
  }

  load();
}
