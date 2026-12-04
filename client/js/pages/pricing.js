import { api, session } from '../api.js?v=16';
import { html, toast, fmtDateTime } from '../ui.js';
import { PAYMENT_CARD_NUMBER, PAYMENT_CARD_HOLDER, CONTACT_TELEGRAM, CONTACT_TELEGRAM_HANDLE } from '../config.js';

const CARD_STORAGE_KEY = 'sp_owner_visa_card';

function getCardConfig(kassaCfg) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(CARD_STORAGE_KEY) || 'null'); } catch {}
  const num = (saved?.number && /\d{4}/.test(saved.number)) ? saved.number : (kassaCfg?.card_number || PAYMENT_CARD_NUMBER);
  const holder = (saved?.holder && saved.holder.trim()) ? saved.holder : (kassaCfg?.card_holder || PAYMENT_CARD_HOLDER);
  const telegram = (saved?.telegram && saved.telegram.includes('t.me/')) ? saved.telegram : (kassaCfg?.telegram || CONTACT_TELEGRAM);
  const handle = telegram.includes('t.me/') ? '@' + telegram.split('t.me/')[1].replace(/\/.*$/, '') : (CONTACT_TELEGRAM_HANDLE || '@atesstat');
  return { number: num, holder, telegram, handle };
}

function formatCardInput(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function maskCardNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 12) return '5555 55** **** 4444';
  return `${digits.slice(0, 4)} ${digits.slice(4, 6)}** **** ${digits.slice(-4)}`;
}

function detectCardBrand(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('4')) return { label: 'VISA', bg: '#1a1f71', color: '#fff' };
  if (d.startsWith('5')) return { label: 'MasterCard', bg: '#eb001b', color: '#fff' };
  if (d.startsWith('9860')) return { label: 'HUMO', bg: '#059669', color: '#fff' };
  if (d.startsWith('8600') || d.startsWith('5614')) return { label: 'UZCARD', bg: '#0284c7', color: '#fff' };
  return { label: 'KARTA', bg: '#64748b', color: '#fff' };
}

export default async function (ctx) {
  const user = session.user;
  const [myOrders, kassaCfg] = await Promise.all([
    api.get('/orders/my').catch(() => []),
    api.get('/public/kassa-config').catch(() => null),
  ]);
  const card = getCardConfig(kassaCfg);

  ctx.render(html`<div class="container py-4 page-enter">
    <!-- Hero Banner -->
    <div class="p-4 p-lg-5 rounded-4 mb-4 text-white position-relative overflow-hidden" style="background:linear-gradient(135deg,#1e1b4b 0%,#4f46e5 45%,#7c3aed 75%,#db2777 100%);box-shadow:0 20px 45px rgba(124,58,237,0.22);">
      <div class="row align-items-center g-4">
        <div class="col-lg-8">
          <span class="badge bg-warning text-dark fw-bold px-3 py-2 rounded-pill mb-3">
            <i class="bi bi-gem me-1"></i>SKILLPROVE KASSA VA BIZNES TARIFLAR
          </span>
          <h1 class="display-6 fw-bold text-white mb-2">Bilimingizni rasmiy QR-sertifikat va PRO karyeraga aylantiring!</h1>
          <p class="opacity-90 mb-0" style="font-size:1.05rem;">
            Nomzodlar uchun QR-sertifikatlar va intervyuga tayyorgarlik bazasi, o'quv markazlari uchun yopiq imtihon markazi hamda IT-kompaniyalar uchun saralangan dasturchilar kontaktlari.
          </p>
        </div>
        <div class="col-lg-4 text-lg-end">
          <div class="p-3 rounded-4 text-start" style="background:rgba(255,255,255,0.14);border:1.5px solid rgba(255,255,255,0.32);backdrop-filter:blur(12px);">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <span class="small fw-bold text-warning"><i class="bi bi-credit-card-2-front-fill me-1"></i>VISA SO'MLIK KARTA</span>
              <span class="badge bg-light text-primary fw-bold">VISA • UZS</span>
            </div>
            <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
              <div class="fs-5 fw-bold font-monospace" style="letter-spacing:0.5px;">${card.number}</div>
              <button type="button" class="btn btn-sm btn-light py-0 px-2 fw-bold" id="hero-copy-card" title="Karta raqamini nusxalash"><i class="bi bi-copy"></i></button>
            </div>
            <div class="d-flex justify-content-between align-items-center small opacity-90">
              <span>${card.holder}</span>
              <a href="${card.telegram}" target="_blank" rel="noopener" class="text-warning fw-bold text-decoration-none"><i class="bi bi-telegram me-1"></i>${card.handle}</a>
            </div>
          </div>
        </div>
      </div>
    </div>

    ${myOrders.length ? html`
      <div class="card-sp card-pad mb-4 border-primary">
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
          <h6 class="fw-bold mb-0 text-navy"><i class="bi bi-receipt-cutoff text-violet me-2"></i>Mening to'lovlarim tarixi</h6>
          ${user?.role === 'admin' ? html`<a href="#/admin/payments" class="btn btn-sm btn-primary">Admin Kassa va To'lovlar paneliga o'tish</a>` : ''}
        </div>
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead><tr><th>Buyurtma / Tranzaksiya</th><th>Tarif</th><th>Usul / Karta</th><th>Summa</th><th>Sana</th><th>Holat</th></tr></thead>
            <tbody>
              ${myOrders.map((o) => html`<tr>
                <td>
                  <span class="badge bg-dark font-monospace">${o.code}</span>
                  ${o.tx_id ? html`<div class="text-muted font-monospace" style="font-size:.7rem;">${o.tx_id.slice(0, 18)}…</div>` : ''}
                </td>
                <td class="fw-semibold">${o.plan_title}</td>
                <td class="small">
                  <span class="badge bg-light text-dark border">${o.method === 'card_kassa' ? 'Kassa (Test)' : 'Visa P2P'}</span>
                  <div class="text-muted font-monospace" style="font-size:.72rem;">${o.card_mask || ''}</div>
                </td>
                <td class="fw-bold">${o.amount}</td>
                <td class="small text-muted">${fmtDateTime(o.created_at)}</td>
                <td>${o.status === 'active'
                  ? html`<span class="badge-soft approved"><i class="bi bi-check-circle-fill me-1"></i>To'landi (30 kun)</span>`
                  : o.status === 'rejected'
                  ? html`<span class="badge-soft blocked">Bekor qilindi</span>`
                  : html`<span class="badge-soft pending"><i class="bi bi-clock-history me-1"></i>Tasdiq kutilmoqda</span>`}</td>
              </tr>`)}
            </tbody>
          </table>
        </div>
      </div>
    ` : ''}

    <!-- 1- va 4-YO'L: NOMZODLAR VA O'QUVCHILAR UCHUN TARIFLAR -->
    <div class="mb-5">
      <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
        <div>
          <span class="chip chip-violet">1- va 4-yo'nalish • B2C Tariflar</span>
          <h3 class="fw-bold mt-1 mb-0">O'quvchilar va Nomzodlar uchun Xizmatlar</h3>
        </div>
      </div>

      <div class="row g-4">
        <!-- 1. Bepul Start -->
        <div class="col-lg-4">
          <div class="card-sp card-pad h-100 d-flex flex-column justify-content-between">
            <div>
              <span class="chip mb-2">Boshlang'ich</span>
              <h4 class="fw-bold">Start (Bepul)</h4>
              <div class="display-6 fw-bold text-navy my-2">0 so'm</div>
              <p class="small text-muted">Platforma bilan tanishish va o'z bilimini dastlabki sinovdan o'tkazish uchun.</p>
              <hr>
              <ul class="list-unstyled small" style="line-height:2;">
                <li><i class="bi bi-check-circle-fill text-success me-2"></i>Ochiq vakansiyalar bo'yicha test topshirish</li>
                <li><i class="bi bi-check-circle-fill text-success me-2"></i>Umumiy ball va foiz ko'rsatkichini ko'rish</li>
                <li><i class="bi bi-check-circle-fill text-success me-2"></i>Anti-Cheat va Veb-Kamera nazoratli imtihon muhiti</li>
                <li class="text-muted"><i class="bi bi-lock-fill me-2"></i>Rasmiy QR-kodli Sertifikat va chuqur tahlil</li>
                <li class="text-muted"><i class="bi bi-lock-fill me-2"></i>⭐ PRO nishoni va Intervyuga tayyorgarlik bazasi</li>
              </ul>
            </div>
            <a href="#/jobs" class="btn btn-light-soft w-100 mt-3">Testlarni ko'rish</a>
          </div>
        </div>

        <!-- 2. Pullik QR-Sertifikat va Ekspert Tahlili (1-yo'l) -->
        <div class="col-lg-4">
          <div class="card-sp card-pad h-100 d-flex flex-column justify-content-between" style="border:2px solid #0ea5e9;">
            <div>
              <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-info text-dark fw-bold">1-YO'L • SERTIFIKAT</span>
                <span class="small text-muted">Bir martalik</span>
              </div>
              <h4 class="fw-bold">Rasmiy QR-Sertifikat + Tahlil</h4>
              <div class="display-6 fw-bold text-navy my-2">25 000 <span class="fs-6 fw-normal text-muted">so'm</span></div>
              <p class="small text-muted">Rezyume (CV), ish joyi yoki o'quv markaziga taqdim etish uchun rasmiy tasdiqlangan hujjat.</p>
              <hr>
              <ul class="list-unstyled small" style="line-height:2;">
                <li><i class="bi bi-check-circle-fill text-info me-2"></i><b>Maxsus ID (SP-2026-XXXX) va QR-kodli Sertifikat</b></li>
                <li><i class="bi bi-check-circle-fill text-info me-2"></i><b>skillprove.uz/#/verify/ID</b> orqali rasmiy tekshiruv</li>
                <li><i class="bi bi-check-circle-fill text-info me-2"></i><b>Batafsil texnik tahlil:</b> texnologiyalar kesimida kuchli va oqsagan mavzular diagnostikasi</li>
                <li><i class="bi bi-check-circle-fill text-info me-2"></i>Shaxsiy o'quv adabiyotlari tavsiyasi</li>
              </ul>
            </div>
            <button class="btn btn-primary w-100 mt-3 fw-bold" data-pay="🏅 Rasmiy QR-Sertifikat va Batafsil Tahlil|25 000 so'm|cert">
              <i class="bi bi-credit-card-fill me-1"></i>To'lash (25 000 so'm)
            </button>
          </div>
        </div>

        <!-- 3. PRO Nomzod Obunasi (4-yo'l) -->
        <div class="col-lg-4">
          <div class="card-sp card-pad h-100 d-flex flex-column justify-content-between position-relative" style="border:2.5px solid #7c3aed;background:linear-gradient(180deg,#ffffff 0%,#f5f3ff 100%);">
            <div>
              <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-violet text-white fw-bold">4-YO'L • PRO NOMZOD</span>
                <span class="small text-violet fw-bold">30 kunlik obuna</span>
              </div>
              <h4 class="fw-bold">⭐ PRO Nomzod</h4>
              <div class="display-6 fw-bold text-violet my-2">49 000 <span class="fs-6 fw-normal text-muted">so'm / oy</span></div>
              <p class="small text-muted">IT-kompaniyalarga tezroq ishga kirish va texnik suhbatlarga tayyorlanish uchun to'liq paket.</p>
              <hr>
              <ul class="list-unstyled small" style="line-height:2;">
                <li><i class="bi bi-star-fill text-warning me-2"></i><b>Barcha QR-Sertifikatlar va Tahlillar bepul</b></li>
                <li><i class="bi bi-star-fill text-warning me-2"></i>Profilda va kompaniyalar ro'yxatida <b>«⭐ PRO»</b> nishoni</li>
                <li><i class="bi bi-star-fill text-warning me-2"></i><b>«Intervyuga tayyorgarlik» (#/candidate/prep)</b> bo'limidagi barcha texnik savollar va kod yechimlari</li>
                <li><i class="bi bi-star-fill text-warning me-2"></i>Cheksiz Code Sandbox mashqlari</li>
              </ul>
            </div>
            <button class="btn btn-violet w-100 mt-3 fw-bold" data-pay="⭐ PRO Nomzod Oylik Obunasi|49 000 so'm|pro">
              <i class="bi bi-rocket-takeoff-fill me-1"></i>PRO To'lash (49 000 so'm)
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 2- va 5-YO'L: O'QUV MARKAZLARI VA IT-KOMPANIYALAR UCHUN (B2B) -->
    <div class="mb-5">
      <div class="mb-3">
        <span class="chip chip-violet">2- va 5-yo'nalish • B2B Korporativ Tariflar</span>
        <h3 class="fw-bold mt-1 mb-0">🏢 O'quv Markazlari va IT-Kompaniyalar uchun</h3>
      </div>

      <div class="row g-4">
        <!-- 2-yo'l: O'quv markazlari -->
        <div class="col-lg-6">
          <div class="card-sp card-pad h-100 d-flex flex-column justify-content-between" style="border-left:6px solid #7c3aed;">
            <div>
              <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-violet text-white">2-YO'L • O'QUV MARKAZLARI UCHUN</span>
                <span class="fw-bold text-violet fs-5">350 000 so'm / oy</span>
              </div>
              <h4 class="fw-bold">🏫 «Imtihon Markazi» Paketi (#/company/exams)</h4>
              <p class="small text-muted">
                O'quv markazingiz guruhlari uchun maxsus kirish kodli (EXAM-XXXX) yopiq imtihon sessiyalarini o'tkazish tizimi:
              </p>
              <ul class="list-unstyled small" style="line-height:1.95;">
                <li><i class="bi bi-check2-square text-violet me-2"></i><b>Yopiq Imtihon Sessiyalari:</b> guruh uchun maxsus kod yaratish, o'quvchilar <code>#/exam</code> orqali kiradi</li>
                <li><i class="bi bi-check2-square text-violet me-2"></i><b>Anti-Cheat + Veb-Kamera Nazorati:</b> veb-kamera proctoring (kadr saqlash, kamerani yopishni bloklash) va boshqa oynaga o'tilsa avtomatik bloklash</li>
                <li><i class="bi bi-check2-square text-violet me-2"></i><b>Guruh Reytingi va CSV (Excel):</b> barcha o'quvchilar natijalarini bir tugmada yuklab olish</li>
              </ul>
            </div>
            <button class="btn btn-violet w-100 mt-2 fw-bold" data-pay="🏫 O'quv Markazi Imtihon Markazi Obunasi|350 000 so'm|b2b-edu">
              <i class="bi bi-building-check me-1"></i>Imtihon markazini to'lash (350 000 so'm)
            </button>
          </div>
        </div>

        <!-- 5-yo'l: IT-Kompaniyalar HR Recruiting -->
        <div class="col-lg-6">
          <div class="card-sp card-pad h-100 d-flex flex-column justify-content-between" style="border-left:6px solid #10b981;">
            <div>
              <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-success text-white">5-YO'L • IT-KOMPANIYALAR UCHUN (HR-TECH)</span>
                <span class="fw-bold text-success fs-5">190 000 so'm / oy</span>
              </div>
              <h4 class="fw-bold">💼 «HR-Recruiting & Nomzod Kontaktlari» Paketi</h4>
              <p class="small text-muted">
                Amaliy sinov va Code Sandbox'da bilimi tasdiqlangan nomzodlarning yopiq aloqa ma'lumotlarini (rozilik asosida) ochish:
              </p>
              <ul class="list-unstyled small" style="line-height:1.95;">
                <li><i class="bi bi-check2-square text-success me-2"></i><b>Yopiq kontaktlarni ochish:</b> nomzodlarning yashirilgan <b>Email va Telefon</b> raqamlarini 30 kunga to'liq ochish</li>
                <li><i class="bi bi-check2-square text-success me-2"></i>Nomzodlarning yozgan dasturiy kodlari va yechimlarini ko'rish</li>
                <li><i class="bi bi-check2-square text-success me-2"></i>Nomzodlarni taqqoslash va to'liq CSV hisobot yuklab olish</li>
              </ul>
            </div>
            <button class="btn btn-success w-100 mt-2 fw-bold text-white" data-pay="💼 HR-Recruiting & TOP Kontaktlar Paketi|190 000 so'm|b2b-hr">
              <i class="bi bi-person-check-fill me-1"></i>HR-Paketni to'lash (190 000 so'm)
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 6-YO'L: GRANTLAR, STARTAP INVESTITSIYALAR VA HAMKORLIK -->
    <div class="card-sp card-pad mb-4" style="background:linear-gradient(135deg,#0f172a,#1e1b4b);color:#fff;">
      <div class="row align-items-center g-4">
        <div class="col-lg-8">
          <span class="badge bg-warning text-dark fw-bold mb-2">6-YO'NALISH • STARTAP VA GRANT SALOHIYATI</span>
          <h3 class="text-white fw-bold mb-2">🌱 Startap Ekotizimi, Grantlar va Ta'lim Hamkorligi</h3>
          <p class="text-white-50 small mb-3">
            SkillProve (skillprove.uz) — O'zbekistonda raqamli ta'lim sifatini oshirish va yoshlarni adolatli (meritokratiya asosida) ish bilan ta'minlashga qaratilgan ijtimoiy-texnologik platforma. Loyiha <b>Raqamli Avlod Qizlari</b>, <b>IT Park (Tumaris.Tech)</b> va <b>Yoshlar Ventures</b> dasturlari uchun ishlab chiqilgan.
          </p>
          <div class="d-flex flex-wrap gap-2">
            <span class="badge bg-light bg-opacity-10 border border-light border-opacity-25 px-3 py-2">📈 B2C + B2B Gibrid Biznes-Model</span>
            <span class="badge bg-light bg-opacity-10 border border-light border-opacity-25 px-3 py-2">🛡️ QR-Verifikatsiya va Anti-Cheat</span>
            <span class="badge bg-light bg-opacity-10 border border-light border-opacity-25 px-3 py-2">💻 Avtomatlashtirilgan Code Sandbox</span>
          </div>
        </div>
        <div class="col-lg-4">
          <div class="p-3 rounded-4" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.2);">
            <div class="small text-warning fw-bold mb-1">Hamkorlik va to'lovlar bo'yicha:</div>
            <div class="fw-bold mb-1"><i class="bi bi-telegram me-2"></i><a href="${card.telegram}" target="_blank" rel="noopener" class="text-white text-decoration-none">${card.handle}</a></div>
            <div class="small text-white-50"><i class="bi bi-globe me-2"></i>https://skillprove.uz</div>
          </div>
        </div>
      </div>
    </div>

    <!-- SKILLPROVE KASSA — TO'LOV MODALI (Visa P2P + Onlayn Karta Kassa + Muvaffaqiyatli kvitansiya) -->
    <div id="pay-modal" class="d-none" style="position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.74);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;">
      <div class="bg-white rounded-4 shadow-lg overflow-hidden" style="max-width:480px;width:100%;border:1.5px solid #c4b5fd;">
        <!-- Kassa Top Header -->
        <div class="px-4 py-3 text-white d-flex justify-content-between align-items-center" style="background:linear-gradient(135deg,#252b69,#6d28d9);">
          <div class="d-flex align-items-center gap-2">
            <span class="d-inline-flex align-items-center justify-content-center rounded-3 bg-white text-primary fw-bold" style="width:32px;height:32px;"><i class="bi bi-shield-check"></i></span>
            <div>
              <div class="fw-bold lh-1">SkillProve Kassa</div>
              <div class="opacity-75" style="font-size:.75rem;" id="pm-sub-amount">49 000 so'm</div>
            </div>
          </div>
          <button type="button" class="btn-close btn-close-white" id="pm-close"></button>
        </div>

        <div class="p-4">
          <!-- Step 0: Loading (Videodagidek buyurtma yuklanish bosqichi) -->
          <div id="pm-loading" class="text-center py-5 d-none">
            <div class="spinner-border text-primary mb-3" style="width:3rem;height:3rem;" role="status"></div>
            <h6 class="fw-bold text-navy mb-1" id="pm-load-title">Buyurtma yaratilmoqda...</h6>
            <div class="small text-muted" id="pm-load-sub">SkillProve Kassa xavfsiz to'lov oynasi ochilmoqda</div>
          </div>

          <!-- Step 1: Checkout Form (2 tabs: Real Visa P2P + Online Card Kassa) -->
          <div id="pm-checkout">
            <div class="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
              <div>
                <div class="small text-muted">Tanlangan xizmat:</div>
                <div class="fw-bold text-navy" id="pm-title">PRO Nomzod</div>
              </div>
              <div class="fs-5 fw-bold text-violet" id="pm-amount">49 000 so'm</div>
            </div>

            <!-- Payment Mode Tabs -->
            <div class="d-grid gap-2 mb-3" style="grid-template-columns:1fr 1fr;">
              <button type="button" class="btn btn-sm btn-primary fw-bold" id="tab-visa">
                <i class="bi bi-credit-card-2-front me-1"></i>Visa kartaga (Haqiqiy)
              </button>
              <button type="button" class="btn btn-sm btn-light-soft fw-bold" id="tab-kassa">
                <i class="bi bi-bank me-1"></i>Karta kassa (Test)
              </button>
            </div>

            <!-- TAB 1: Real Visa So'mlik Card P2P Transfer -->
            <div id="pane-visa">
              <div class="p-3 rounded-4 text-white mb-3" style="background:linear-gradient(135deg,#1e1b4b 0%,#4f46e5 55%,#db2777 100%);">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <span class="small opacity-75">Visa so'mlik karta (UZS)</span>
                  <span class="badge bg-warning text-dark fw-bold">VISA</span>
                </div>
                <div class="d-flex align-items-center justify-content-between gap-2 my-1">
                  <span class="fs-5 fw-bold font-monospace" id="pm-visa-num">${card.number}</span>
                  <button type="button" class="btn btn-sm btn-light fw-bold py-1 px-2" id="pm-copy-visa"><i class="bi bi-copy me-1"></i>Nusxalash</button>
                </div>
                <div class="d-flex justify-content-between align-items-center small opacity-90 mt-2">
                  <span>${card.holder}</span>
                  <span>Chek: <b>${card.handle}</b></span>
                </div>
              </div>

              <div class="small text-muted mb-3">
                <i class="bi bi-info-circle-fill text-primary me-1"></i>
                Payme, Click, Uzum Bank yoki istalgan bank ilovasidan yuqoridagi Visa kartaga summani o'tkazing va pastdagi tugmani bosing.
              </div>

              <form id="pm-visa-form">
                <div class="mb-3">
                  <label class="form-label small fw-bold">Ism-familiya / Telefon (yoki Telegram) *</label>
                  <input class="form-control" id="pm-contact" required placeholder="Masalan: Jasur Karimov (+998 90 123 45 67)" value="${user ? `${user.first_name || ''} ${user.last_name || ''} (${user.email})`.trim() : ''}">
                </div>
                <button type="submit" class="btn btn-primary w-100 btn-lg fw-bold" id="pm-visa-submit">
                  <i class="bi bi-check2-circle me-2"></i>To'ladim — Tasdiqlashga yuborish
                </button>
              </form>
            </div>

            <!-- TAB 2: YooKassa-style Embedded Bank Card Checkout (Test Mode) -->
            <div id="pane-kassa" class="d-none">
              <div class="p-2 px-3 rounded-3 mb-3 small" style="background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;">
                <div class="d-flex justify-content-between align-items-center gap-2">
                  <span><i class="bi bi-info-circle-fill me-1"></i><b>Test kartasi rejimi:</b> Bank kassa integratsiyasi va Webhook sinovi (haqiqiy CVC kiritmang).</span>
                  <button type="button" class="btn btn-sm btn-outline-primary py-0 px-2 text-nowrap fw-bold" id="fill-test-card">Test karta</button>
                </div>
              </div>

              <form id="pm-kassa-form" novalidate>
                <div class="p-3 rounded-4 border mb-3" style="background:#f8fafc;">
                  <div class="d-flex align-items-center gap-2 mb-3">
                    <span class="badge bg-danger bg-opacity-10 text-danger p-2 rounded-3"><i class="bi bi-credit-card-fill"></i></span>
                    <span class="fw-bold text-navy small">Bank kartasi</span>
                  </div>

                  <div class="mb-3">
                    <label class="form-label small text-muted mb-1">Karta raqami</label>
                    <div class="position-relative">
                      <input class="form-control font-monospace fw-bold pe-5" id="kc-num" inputmode="numeric" maxlength="19" placeholder="5555 5555 5555 4444" required>
                      <span id="kc-brand" class="badge position-absolute top-50 end-0 translate-middle-y me-2" style="background:#64748b;color:#fff;font-size:.68rem;">KARTA</span>
                    </div>
                  </div>

                  <div class="row g-2 mb-2">
                    <div class="col-7">
                      <label class="form-label small text-muted mb-1">Amal qilish muddati</label>
                      <div class="d-flex align-items-center gap-1">
                        <input class="form-control text-center font-monospace" id="kc-mm" inputmode="numeric" maxlength="2" placeholder="MM" required>
                        <span class="text-muted fw-bold">/</span>
                        <input class="form-control text-center font-monospace" id="kc-yy" inputmode="numeric" maxlength="2" placeholder="YY" required>
                      </div>
                    </div>
                    <div class="col-5">
                      <label class="form-label small text-muted mb-1">Kod (CVC)</label>
                      <input class="form-control text-center font-monospace" id="kc-cvc" type="password" inputmode="numeric" maxlength="3" placeholder="CVC" required>
                    </div>
                  </div>
                </div>

                <div class="form-check mb-3 small">
                  <input class="form-check-input" type="checkbox" id="kc-receipt" checked>
                  <label class="form-check-label text-muted" for="kc-receipt">Kvitansiya kerak (ekranda to'liq chek chiqarish)</label>
                </div>

                <div class="alert alert-danger py-2 small d-none" id="kc-err"></div>

                <button type="submit" class="btn btn-primary w-100 btn-lg fw-bold" id="kc-submit">
                  To'lash <span id="kc-btn-amount">49 000 so'm</span>
                </button>
              </form>
            </div>
          </div>

          <!-- Step 2: Success / Receipt Screen (Videodagidek "Успешно / Muvaffaqiyatli!" ekrani) -->
          <div id="pm-receipt" class="d-none">
            <div class="text-center mb-3">
              <div id="rc-icon-wrap" class="mx-auto mb-2 d-flex align-items-center justify-content-center rounded-circle" style="width:64px;height:64px;background:#d1fae5;color:#059669;font-size:2rem;">
                <i class="bi bi-check-lg"></i>
              </div>
              <h4 class="fw-bold mb-1" id="rc-heading" style="color:#059669;">Muvaffaqiyatli!</h4>
              <div class="small text-muted" id="rc-subtitle">To'lov tasdiqlandi va tarifingiz 30 kunga faollashtirildi.</div>
            </div>

            <div class="p-3 rounded-4 border bg-light small mb-3">
              <div class="d-flex justify-content-between py-1 border-bottom">
                <span class="text-muted">Summa:</span>
                <span class="fw-bold text-navy" id="rc-sum">49 000 so'm</span>
              </div>
              <div class="d-flex justify-content-between py-1 border-bottom">
                <span class="text-muted">Qayerda to'landi:</span>
                <span class="fw-semibold">SkillProve (skillprove.uz)</span>
              </div>
              <div class="d-flex justify-content-between py-1 border-bottom">
                <span class="text-muted">Xizmat:</span>
                <span class="fw-semibold text-end" id="rc-plan">PRO Nomzod</span>
              </div>
              <div class="d-flex justify-content-between py-1 border-bottom">
                <span class="text-muted">To'lov usuli:</span>
                <span class="fw-semibold" id="rc-method">Bank kartasi</span>
              </div>
              <div class="d-flex justify-content-between py-1 border-bottom">
                <span class="text-muted">Buyurtma kodi:</span>
                <span class="badge bg-dark font-monospace" id="rc-code">SP-1044</span>
              </div>
              <div class="pt-2">
                <div class="text-muted" style="font-size:.75rem;">To'lov kodi (Tranzaksiya UUID):</div>
                <div class="font-monospace fw-semibold text-break" style="font-size:.76rem;" id="rc-tx">2bb29ef3-0001-5000-8000-11dd3775628b</div>
              </div>
            </div>

            <div id="rc-tg-box" class="alert alert-info py-2 small mb-3 d-none">
              <i class="bi bi-telegram me-1"></i>To'lov chekini (skrinshotini) <b id="rc-code-inline">SP-1044</b> kodi bilan <b>${card.handle}</b> ga yuboring — Admin panelda 1-klikda faollashtiriladi.
            </div>

            <div class="d-flex gap-2">
              <a id="rc-tg-btn" class="btn btn-primary flex-grow-1 fw-bold d-none" href="${card.telegram}" target="_blank" rel="noopener">
                <i class="bi bi-telegram me-1"></i>Chekni ${card.handle} ga yuborish
              </a>
              <button type="button" class="btn btn-primary flex-grow-1 fw-bold" id="rc-return-btn">
                <i class="bi bi-arrow-left-circle me-1"></i>Saytga qaytish
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>`);

  const $ = (s) => ctx.root.querySelector(s);
  let currentPlan = { title: '', amount: '', key: '' };

  function copyVisaNumber() {
    const clean = card.number.replace(/\s+/g, '');
    navigator.clipboard?.writeText(clean).then(() => toast(`Visa karta raqami nusxalandi: ${card.number}`, 'success')).catch(() => toast(card.number, 'info'));
  }
  $('#hero-copy-card').onclick = copyVisaNumber;
  $('#pm-copy-visa').onclick = copyVisaNumber;

  function showTab(which) {
    const isVisa = which === 'visa';
    $('#tab-visa').className = `btn btn-sm fw-bold ${isVisa ? 'btn-primary' : 'btn-light-soft'}`;
    $('#tab-kassa').className = `btn btn-sm fw-bold ${!isVisa ? 'btn-primary' : 'btn-light-soft'}`;
    $('#pane-visa').classList.toggle('d-none', !isVisa);
    $('#pane-kassa').classList.toggle('d-none', isVisa);
  }
  $('#tab-visa').onclick = () => showTab('visa');
  $('#tab-kassa').onclick = () => showTab('kassa');

  // Auto-format card number + detect VISA/MC/HUMO/UZCARD
  $('#kc-num').addEventListener('input', (e) => {
    e.target.value = formatCardInput(e.target.value);
    const b = detectCardBrand(e.target.value);
    const badge = $('#kc-brand');
    badge.textContent = b.label;
    badge.style.background = b.bg;
    badge.style.color = b.color;
  });
  $('#kc-mm').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 2); });
  $('#kc-yy').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 2); });
  $('#kc-cvc').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 3); });

  $('#fill-test-card').onclick = () => {
    $('#kc-num').value = '5555 5555 5555 4444';
    $('#kc-num').dispatchEvent(new Event('input'));
    $('#kc-mm').value = '12';
    $('#kc-yy').value = '28';
    $('#kc-cvc').value = '123';
    $('#kc-err').classList.add('d-none');
  };

  function openCheckout(title, amount, key) {
    currentPlan = { title, amount, key };
    $('#pm-title').textContent = title;
    $('#pm-amount').textContent = amount;
    $('#pm-sub-amount').textContent = amount;
    $('#kc-btn-amount').textContent = amount;
    $('#kc-err').classList.add('d-none');
    $('#pm-checkout').classList.add('d-none');
    $('#pm-receipt').classList.add('d-none');
    $('#pm-load-title').textContent = 'Buyurtma yaratilmoqda...';
    $('#pm-load-sub').textContent = "SkillProve Kassa to'lov oynasi tayyorlanmoqda";
    $('#pm-loading').classList.remove('d-none');
    $('#pay-modal').classList.remove('d-none');

    setTimeout(() => {
      if (!ctx.isCurrent()) return;
      $('#pm-loading').classList.add('d-none');
      $('#pm-checkout').classList.remove('d-none');
      showTab('visa');
    }, 450);
  }

  ctx.root.querySelectorAll('[data-pay]').forEach((btn) => {
    btn.onclick = () => {
      const [title, amount, key] = btn.dataset.pay.split('|');
      openCheckout(title, amount, key);
    };
  });

  function showReceipt(ord) {
    const isPaid = ord.status === 'active';
    const iconWrap = $('#rc-icon-wrap');
    iconWrap.style.background = isPaid ? '#d1fae5' : '#fef3c7';
    iconWrap.style.color = isPaid ? '#059669' : '#d97706';
    iconWrap.innerHTML = isPaid ? '<i class="bi bi-check-lg"></i>' : '<i class="bi bi-hourglass-split"></i>';

    const heading = $('#rc-heading');
    heading.textContent = isPaid ? 'Muvaffaqiyatli to\'landi!' : 'Buyurtma qabul qilindi!';
    heading.style.color = isPaid ? '#059669' : '#b45309';

    $('#rc-subtitle').textContent = isPaid
      ? `Webhook (${ord.webhook_event}) tasdiqlandi — tarifingiz 30 kunga avtomatik faollashtirildi.`
      : `Buyurtmangiz Admin Kassa paneliga tushdi (Holat: Tasdiq kutilmoqda).`;

    $('#rc-sum').textContent = ord.amount;
    $('#rc-plan').textContent = ord.plan_title;
    $('#rc-method').textContent = ord.method === 'card_kassa'
      ? `Bank kartasi (${ord.card_mask})`
      : `Visa P2P → ${card.number.slice(0, 4)} **** ${card.number.slice(-4)}`;
    $('#rc-code').textContent = ord.code;
    $('#rc-code-inline').textContent = ord.code;
    $('#rc-tx').textContent = ord.tx_id || ord.code;

    const tgMsg = encodeURIComponent(`Assalomu alaykum! SkillProve to'lov cheki:\nBuyurtma kodi: ${ord.code}\nXizmat: ${ord.plan_title}\nSumma: ${ord.amount}\nMijoz: ${ord.contact}`);
    $('#rc-tg-btn').href = `${card.telegram}?text=${tgMsg}`;
    $('#rc-tg-box').classList.toggle('d-none', isPaid);
    $('#rc-tg-btn').classList.toggle('d-none', isPaid);
    $('#rc-return-btn').className = isPaid ? 'btn btn-primary flex-grow-1 fw-bold' : 'btn btn-light-soft fw-bold';

    $('#pm-loading').classList.add('d-none');
    $('#pm-checkout').classList.add('d-none');
    $('#pm-receipt').classList.remove('d-none');

    if (ord.user && session.user && ord.user.id === session.user.id) {
      session.set(session.token, ord.user);
    }
  }

  // Submit Tab 1: Real Visa P2P
  $('#pm-visa-form').onsubmit = async (e) => {
    e.preventDefault();
    const contact = $('#pm-contact').value.trim();
    if (!contact) return toast("Aloqa ma'lumotingizni kiriting", 'warning');
    $('#pm-checkout').classList.add('d-none');
    $('#pm-load-title').textContent = "To'lov so'rovi yuborilmoqda...";
    $('#pm-load-sub').textContent = `Buyurtma kodi yaratilib Admin Kassa paneliga yuborilmoqda`;
    $('#pm-loading').classList.remove('d-none');
    try {
      const ord = await api.post('/orders', {
        plan_key: currentPlan.key,
        plan_title: currentPlan.title,
        amount: currentPlan.amount,
        contact,
        method: 'visa_p2p',
        card_mask: maskCardNumber(card.number),
        receipt_requested: true
      });
      setTimeout(() => {
        showReceipt(ord);
        toast(`Buyurtma ${ord.code} yaratildi! Chekni ${card.handle} ga yuboring.`, 'success');
      }, 650);
    } catch (err) {
      $('#pm-loading').classList.add('d-none');
      $('#pm-checkout').classList.remove('d-none');
      toast(err.message, 'error');
    }
  };

  // Submit Tab 2: Online Card Kassa (Test Mode like YooKassa in the video)
  $('#pm-kassa-form').onsubmit = async (e) => {
    e.preventDefault();
    const errBox = $('#kc-err');
    errBox.classList.add('d-none');
    const digits = $('#kc-num').value.replace(/\D/g, '');
    const mm = $('#kc-mm').value.trim();
    const yy = $('#kc-yy').value.trim();
    const cvc = $('#kc-cvc').value.trim();
    if (digits.length !== 16) { errBox.textContent = "16 xonali karta raqamini to'liq kiriting (yoki «Test karta» tugmasini bosing)."; return errBox.classList.remove('d-none'); }
    if (!/^(0[1-9]|1[0-2])$/.test(mm) || yy.length !== 2) { errBox.textContent = "Amal qilish muddatini MM / YY formatida kiriting (masalan: 12 / 28)."; return errBox.classList.remove('d-none'); }
    if (cvc.length !== 3) { errBox.textContent = "3 xonali test CVC kodini kiriting (masalan: 123)."; return errBox.classList.remove('d-none'); }

    $('#pm-checkout').classList.add('d-none');
    $('#pm-load-title').textContent = "To'lov qayta ishlanmoqda...";
    $('#pm-load-sub').textContent = "Bank shlyuzi va HTTP-bildirishnoma (Webhook) tekshirilmoqda";
    $('#pm-loading').classList.remove('d-none');

    try {
      const ord = await api.post('/orders', {
        plan_key: currentPlan.key,
        plan_title: currentPlan.title,
        amount: currentPlan.amount,
        contact: user ? `${user.first_name || ''} ${user.last_name || ''} (${user.email})`.trim() : 'Test Kassa Mijoz',
        method: 'card_kassa',
        card_mask: maskCardNumber(digits),
        receipt_requested: $('#kc-receipt').checked
      });
      setTimeout(() => {
        showReceipt(ord);
        toast(ord.status === 'active' ? `To'lov ${ord.code} muvaffaqiyatli tasdiqlandi!` : `To'lov ${ord.code} tasdiq kutmoqda (Webhook o'chirilgan)`, 'success');
      }, 1100);
    } catch (err) {
      $('#pm-loading').classList.add('d-none');
      $('#pm-checkout').classList.remove('d-none');
      toast(err.message, 'error');
    }
  };

  const closeAndRefresh = async () => {
    $('#pay-modal').classList.add('d-none');
    (await import('../router.js?v=15')).render();
  };
  $('#pm-close').onclick = () => $('#pay-modal').classList.add('d-none');
  $('#rc-return-btn').onclick = closeAndRefresh;
}
