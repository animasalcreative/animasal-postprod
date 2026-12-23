// Animasal post prod sayfası — İSKELET (13.11.2026). Gerçek Supabase'te DENENMEDİ.
// Giriş: Google (Supabase Auth, pkce). Veri: musteri_giris / musteri_proje / musteri_istek / musteri_mesaj (security definer işlevler).
// Müşteri eski tablolara erişemez (uyeler'e bağlı değil). config.js: window.AP_AYAR = { url, anahtar } (yap.mjs .env.local'dan yazar).
/* global supabase */
const $ = (s) => document.querySelector(s)
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const DURUM = { sira: ['Sırada', 'd-sira'], cal: ['Çalışılıyor', 'd-cal'], gon: ['Gönderildi', 'd-gon'], oniz: ['Önizleme', 'd-oniz'], rev: ['Revizede', 'd-rev'], ok: ['Onaylandı', 'd-ok'], eks: ['Eksik', 'd-eks'], ipt: ['İptal', 'd-ipt'] }
const sakla = (k, v) => { try { localStorage.setItem(k, v) } catch {} }
const al = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const tarih = (t) => (t ? new Date(t).toLocaleString('tr-TR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')

const sb = supabase.createClient(window.AP_AYAR.url, window.AP_AYAR.anahtar, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, storageKey: 'pp-oturum' } })
const d = { giris: null, proje: null, pid: al('pp-proje'), bolum: null, gorunum: 'plan', suzgec: null, ara: '', mpKapali: al('pp-mesaj-kapali') === '1', mpPlan: null, sonMesaj: 0, ses: al('pp-ses') !== '0', sesSet: al('pp-ses-set') === 'belirgin' ? 'belirgin' : 'hafif', secili: new Set(), okAcik: false }

// ---- telefon bildirimi (web push, 28.11): Animasal mesaj yazınca ve teslim linki gönderince ----
// iPhone'da yalnızca ana ekrana eklenmiş sayfada (iOS 16.4+). Abonelik: musteri_push_abone (app/supabase/postprod-bildirim.sql)
const iosMu = /iPhone|iPad|iPod/.test(navigator.userAgent)
const anaEkrandaMi = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
const pushDestekli = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!window.AP_AYAR?.vapid
d.push = 'bilinmiyor' // yok | anaekran | kapali | reddedildi | acik
function b64Uint8(b64) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}
async function pushHazirla() {
  if (!pushDestekli()) { d.push = iosMu && !anaEkrandaMi() ? 'anaekran' : 'yok'; return }
  try {
    const reg = await navigator.serviceWorker.register('sw.js')
    const sub = await reg.pushManager.getSubscription()
    d.push = Notification.permission === 'denied' ? 'reddedildi' : sub ? 'acik' : 'kapali'
    if (sub) { const j = sub.toJSON(); sb.rpc('musteri_push_abone', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_cihaz: navigator.userAgent }).then(() => {}, () => {}) }
  } catch { d.push = 'yok' }
}
async function pushDugme() {
  if (d.push === 'acik') {
    if (!confirm('Bu cihazda bildirimler açık. Deneme bildirimi gönderilsin mi? (İptal: bildirimleri kapat)')) {
      try { const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && (await reg.pushManager.getSubscription()); if (sub) { await sb.rpc('musteri_push_iptal', { p_endpoint: sub.endpoint }); await sub.unsubscribe() } } catch {}
      d.push = 'kapali'; ciz(); return tost('Bu cihazda bildirimler kapandı')
    }
    const r = await sb.rpc('musteri_push_dene'); return tost(r.error ? 'Olmadı: ' + r.error.message : 'Deneme bildirimi gönderildi')
  }
  if (d.push === 'anaekran') return tost("iPhone'da bildirim için: Safari'de Paylaş → Ana Ekrana Ekle, sonra ana ekrandaki Animasal PP'den açıp buraya bas.")
  if (d.push === 'reddedildi') return tost('Bildirim izni kapalı. iPhone: Ayarlar → Bildirimler → Animasal PP; bilgisayarda tarayıcının site ayarları.')
  if (!pushDestekli()) return tost('Bu tarayıcı bildirimi desteklemiyor.')
  const izin = await Notification.requestPermission()
  if (izin !== 'granted') { d.push = izin === 'denied' ? 'reddedildi' : 'kapali'; ciz(); return tost('Bildirim izni verilmedi.') }
  try {
    const reg = await navigator.serviceWorker.register('sw.js')
    await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64Uint8(window.AP_AYAR.vapid) }))
    const j = sub.toJSON()
    const r = await sb.rpc('musteri_push_abone', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_cihaz: navigator.userAgent })
    if (r.error) return tost('Kaydedilemedi: ' + r.error.message)
    d.push = 'acik'; ciz(); tost('Bildirimler açık: Animasal mesaj yazınca ve teslim linki gönderince haber gelecek')
    sb.rpc('musteri_push_dene').then(() => {}, () => {})
  } catch (e) { tost('Bildirimler açılamadı: ' + e.message) }
}

// ---- 17.12 (Aytaç): "Telefona ekle" kılavuzu: ana ekrana ekleme + bildirimleri açma, cihaza göre adımlar ----
const androidMu = /Android/i.test(navigator.userAgent)
let kurulumOlayi = null // Android / bilgisayar Chrome-Edge: tarayıcının "yükle" penceresi (beforeinstallprompt)
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); kurulumOlayi = e })
window.addEventListener('appinstalled', () => { kurulumOlayi = null; tost('Sayfa ana ekrana eklendi. Bundan sonra ana ekrandaki "Animasal PP" simgesinden açın.') })
const PUSH_DURUM = {
  acik: ['✓ Bu cihazda bildirimler açık.', 'iyi'],
  kapali: ['Bildirimler bu cihazda henüz kapalı.', ''],
  reddedildi: ['Bildirim izni bu cihazda reddedilmiş. Açmak için: iPhone → Ayarlar → Bildirimler → Animasal PP; Android → Ayarlar → Uygulamalar → Chrome (ya da Animasal PP) → Bildirimler; bilgisayarda adres çubuğundaki kilit simgesi → Bildirimler → İzin ver.', 'kotu'],
  anaekran: ['iPhone\'da bildirim yalnızca ana ekrana eklenmiş sayfada çalışır: önce yukarıdaki adımlarla ekleyin, sonra ana ekrandaki "Animasal PP"den açıp buradaki düğmeye basın.', 'uyari'],
  yok: ['Bu tarayıcı bildirimi desteklemiyor. iPhone\'da Safari (iOS 16.4 ve üstü), Android\'de Chrome, bilgisayarda Chrome / Edge kullanın.', 'uyari'],
  bilinmiyor: ['Bildirim durumu okunamadı; sayfayı yenileyip tekrar deneyin.', 'uyari']
}
function telefonPenceresi(sekme) {
  document.querySelectorAll('.perde.tel-perde').forEach((x) => x.remove())
  const cihaz = sekme || (iosMu ? 'ios' : androidMu ? 'android' : 'pc')
  const eklendi = anaEkrandaMi()
  const adim = (l) => `<ol class="tel-adim">${l.map((x) => `<li>${x}</li>`).join('')}</ol>`
  const ADIMLAR = {
    ios: adim([
      '<b>Safari</b> ile açın (Chrome\'da da olur ama bildirim için Safari önerilir). Adres: <span class="tel-link">' + esc(location.origin + location.pathname) + '</span>',
      'Alttaki <b>Paylaş</b> düğmesine basın (kutudan yukarı çıkan ok <span class="tel-ikon">⬆︎</span>).',
      'Listeyi aşağı kaydırıp <b>Ana Ekrana Ekle</b>\'ye, sonra sağ üstte <b>Ekle</b>\'ye basın.',
      'Ana ekranda <b>Animasal PP</b> simgesi çıkar. Sayfayı bundan sonra oradan açın; bir kez Google ile giriş yapın.',
      'Açılan sayfada üstteki <b>🔕 Bildirimleri aç</b>\'a basıp <b>İzin Ver</b> deyin. (iOS 16.4 ve üstü gerekir.)'
    ]),
    android: adim([
      '<b>Chrome</b> ile açın. Adres: <span class="tel-link">' + esc(location.origin + location.pathname) + '</span>',
      kurulumOlayi ? 'Aşağıdaki <b>Ana ekrana ekle</b> düğmesine basıp <b>Yükle</b> deyin.' : 'Sağ üstteki <b>⋮</b> menüsünden <b>Ana ekrana ekle</b> (ya da <b>Uygulamayı yükle</b>) seçin, sonra <b>Ekle / Yükle</b>.',
      'Ana ekranda <b>Animasal PP</b> simgesi çıkar. Sayfayı bundan sonra oradan açabilirsiniz.',
      'Üstteki <b>🔕 Bildirimleri aç</b>\'a basıp <b>İzin ver</b> deyin. (Android\'de ana ekrana eklemeden de bildirim çalışır.)'
    ]),
    pc: adim([
      '<b>Chrome</b> ya da <b>Edge</b> kullanın.',
      kurulumOlayi ? 'İsterseniz aşağıdaki <b>Uygulama olarak yükle</b> ile sayfayı ayrı pencerede açılan bir uygulama yapın.' : 'İsterseniz adres çubuğunun sağındaki <b>yükle</b> simgesiyle (ekran + aşağı ok) sayfayı uygulama olarak yükleyin. Şart değil.',
      'Üstteki <b>🔕 Bildirimleri aç</b>\'a basıp tarayıcının sorusuna <b>İzin ver</b> deyin. Sayfa kapalıyken de bilgisayarın köşesinde bildirim çıkar (tarayıcı açıksa).'
    ])
  }
  const [pd, pr] = PUSH_DURUM[d.push] || PUSH_DURUM.bilinmiyor
  const k = pencere(`<h3>📱 Telefona ekle ve bildirimleri aç</h3>
    <p class="gizli-not" style="margin:0">Bildirim açıkken Animasal size mesaj yazınca, bir plan için soru sorunca ve teslim linki gönderince telefonunuza haber gelir; sayfayı açık tutmanıza gerek kalmaz.</p>
    <div class="tel-sekmeler">${[['ios', 'iPhone'], ['android', 'Android'], ['pc', 'Bilgisayar']].map(([k2, ad]) => `<button class="btn ${k2 === cihaz ? 'ana' : ''}" data-telsek="${k2}">${ad}</button>`).join('')}</div>
    ${eklendi && cihaz !== 'pc' ? '<div class="tel-durum iyi">✓ Sayfa şu an ana ekrandan açılmış.</div>' : ''}
    ${ADIMLAR[cihaz]}
    ${kurulumOlayi && cihaz !== 'ios' ? `<button class="btn ana" id="telYukle">${cihaz === 'pc' ? 'Uygulama olarak yükle' : 'Ana ekrana ekle'}</button>` : ''}
    <div class="tel-durum ${pr}"><b>Bu cihazda bildirim:</b> ${esc(pd)}</div>
    <div class="satir" style="justify-content:flex-end;gap:8px;flex-wrap:wrap">
      ${['kapali', 'acik'].includes(d.push) ? `<button class="btn ${d.push === 'acik' ? '' : 'ana'}" id="telBildirim">${d.push === 'acik' ? 'Deneme bildirimi gönder' : '🔔 Bildirimleri aç'}</button>` : ''}
      <button class="btn" id="telKopya">Adresi kopyala</button>
      <button class="btn" id="telKapat">Kapat</button></div>`)
  k.classList.add('tel-perde')
  k.querySelectorAll('[data-telsek]').forEach((x) => { x.onclick = () => telefonPenceresi(x.dataset.telsek) })
  k.querySelector('#telKapat').onclick = () => k.remove()
  k.querySelector('#telKopya').onclick = () => navigator.clipboard?.writeText(location.origin + location.pathname).then(() => tost('Adres kopyalandı; telefona gönderip orada açın.'), () => tost('Kopyalanamadı: ' + location.origin + location.pathname))
  const y = k.querySelector('#telYukle')
  if (y) y.onclick = async () => { const o = kurulumOlayi; if (!o) return; o.prompt(); const c = await o.userChoice.catch(() => null); kurulumOlayi = null; if (c?.outcome !== 'accepted') tost('Eklenmedi. İsterseniz menüden tekrar deneyin.'); telefonPenceresi(cihaz) }
  const b = k.querySelector('#telBildirim')
  if (b) b.onclick = async () => { if (d.push === 'acik') { const r2 = await sb.rpc('musteri_push_dene'); tost(r2.error ? 'Olmadı: ' + r2.error.message : 'Deneme bildirimi gönderildi; birkaç saniye içinde gelmeli.') } else { await pushDugme(); telefonPenceresi(cihaz) } }
}

// 28.11 (Aytaç): linkler en yeni üstte (zamanı olmayan en altta)
function yeniUstte(l, z) { return [...l].sort((a, b) => (Date.parse(z(b)) || 0) - (Date.parse(z(a)) || 0)) }
function tost(m) { document.querySelectorAll('.tost').forEach((x) => x.remove()); const t = document.createElement('div'); t.className = 'tost'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 3500) }
// 04.12 (Aytaç: "post prod'a da ses koyabilir miyiz"): olay türüne göre ayrı ses. Notalar: [frekans, başlangıç sn, süre sn, dalga, düzey]
// mesaj: iki yumuşak nota · soru: Animasal bir plan için soru sordu, belirgin üç nota (iki kez) · teslim: yeni teslim linki, yükselen dörtlü
const SESLER = {
  mesaj: [[880, 0, 0.22, 'sine', 0.16], [1320, 0.09, 0.25, 'sine', 0.16]],
  soru: [[1175, 0, 0.16, 'square', 0.07], [880, 0.18, 0.16, 'square', 0.07], [1175, 0.36, 0.24, 'square', 0.07], [1175, 0.8, 0.16, 'square', 0.07], [880, 0.98, 0.16, 'square', 0.07], [1175, 1.16, 0.3, 'square', 0.07]],
  teslim: [[523, 0, 0.3, 'triangle', 0.22], [659, 0.12, 0.3, 'triangle', 0.22], [784, 0.24, 0.3, 'triangle', 0.22], [1047, 0.36, 0.5, 'triangle', 0.24]]
}
// 21.12 (Aytaç: "seçilebilir daha belirgin uyarı sesi"): Hafif (yukarıdaki) / Belirgin set; seçim bu tarayıcıda (pp-ses-set)
const SESLER_BELIRGIN = {
  mesaj: [[988, 0, 0.25, 'triangle', 0.45], [1319, 0.14, 0.35, 'triangle', 0.45], [988, 0.6, 0.25, 'triangle', 0.45], [1319, 0.74, 0.4, 'triangle', 0.45]],
  soru: [[1568, 0, 0.5, 'sine', 0.42], [784, 0, 0.6, 'triangle', 0.32], [1568, 0.6, 0.5, 'sine', 0.42], [784, 0.6, 0.6, 'triangle', 0.32], [1568, 1.4, 0.5, 'sine', 0.42], [784, 1.4, 0.6, 'triangle', 0.32], [1568, 2, 0.7, 'sine', 0.42], [784, 2, 0.9, 'triangle', 0.32]],
  teslim: [[523, 0, 0.3, 'square', 0.14], [659, 0.15, 0.3, 'square', 0.14], [784, 0.3, 0.3, 'square', 0.14], [1047, 0.45, 0.8, 'square', 0.16], [523, 0, 0.8, 'triangle', 0.3], [1047, 0.45, 1, 'triangle', 0.34]]
}
let ac = null, sonSes = 0
function sesBaglam() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume().catch(() => {}) } catch {} return ac }
function ses(tur = 'mesaj', zorla = false, set = null) {
  if (!d.ses && !zorla) return
  if (!zorla && Date.now() - sonSes < 800) return
  sonSes = Date.now()
  try {
    const c = sesBaglam(); if (!c) return
    const t = c.currentTime + 0.02
    const liste = (set || d.sesSet) === 'belirgin' ? SESLER_BELIRGIN : SESLER
    for (const [f, b, s, dalga, duzey] of liste[tur] || liste.mesaj) {
      const o = c.createOscillator(), g = c.createGain(); o.type = dalga; o.frequency.value = f
      g.gain.setValueAtTime(0, t + b); g.gain.linearRampToValueAtTime(duzey, t + b + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + b + s)
      o.connect(g).connect(c.destination); o.start(t + b); o.stop(t + b + s + 0.02)
    }
  } catch {}
}
const ding = () => ses('mesaj')
// Tarayıcı, sayfaya bir kez dokunulmadan ses çalmaya izin vermez: ilk tıklamada ses açılır
document.addEventListener('pointerdown', () => sesBaglam(), { once: true, capture: true })
// Sekme arkadayken başlıkta görülmemiş olay sayısı: "(2) ⚠ Animasal soruyor · Animasal"
const ANA_BASLIK = document.title
let gorulmemis = 0, sonOlay = ''
function baslikGuncelle() { document.title = gorulmemis ? `(${gorulmemis}) ${sonOlay} · ${ANA_BASLIK}` : ANA_BASLIK }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { gorulmemis = 0; baslikGuncelle() } })

// ---- maskot (22.12, Aytaç): giriş, yükleniyor, link alındı, hepsi onaylandı anlarında ahtapot animasyonu ----
// Kapatılabilir: bu tarayıcıda (pp-maskot) ve proje bazında (Pipeline → Post prod satırı; Netflix projesinde varsayılan kapalı).
// Tarayıcıda "hareketi azalt" açıksa hiç oynamaz. Videolar maskot/ klasöründe (sessiz, küçük).
function maskotAcik() {
  if (al('pp-maskot') === '0') return false
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
  return d.sayfaAyar?.maskot !== false
}
const maskotVideo = (ad, sinif) => `<video class="${sinif}" src="maskot/${ad}.mp4" autoplay muted loop playsinline aria-hidden="true"></video>`
// tek seferlik: sağ altta küçük kart, video bitince ya da tıklayınca kaybolur
function maskotOyna(ad, yazi) {
  if (!maskotAcik()) return
  document.querySelector('.maskot-tek')?.remove()
  const k = document.createElement('div')
  k.className = 'maskot-tek'
  k.title = 'Kapatmak için tıklayın'
  k.innerHTML = `<video src="maskot/${ad}.mp4" autoplay muted playsinline aria-hidden="true"></video>${yazi ? `<div>${esc(yazi)}</div>` : ''}`
  const kapat = () => { k.classList.add('gidiyor'); setTimeout(() => k.remove(), 400) }
  k.onclick = kapat
  k.querySelector('video').onended = kapat
  k.querySelector('video').onerror = () => k.remove()
  document.body.appendChild(k)
}
// 22.12: revize yazılırken kutunun içinde, yazı alanının üstünde not alan ahtapot (döngü)
const revizeMaskot = () => (maskotAcik() ? '<video class="maskot-kutu" src="maskot/revize.mp4" autoplay muted loop playsinline aria-hidden="true" onerror="this.remove()"></video>' : '')
function yukleniyorGoster() {
  if (!maskotAcik() || $('#kok').childElementCount) return
  $('#kok').innerHTML = `<div class="kart giris">${maskotVideo('yukleniyor', 'maskot-giris')}<p class="gizli-not">Projeniz yükleniyor…</p></div>`
}

// ---- giriş ----
async function basla() {
  const { data } = await sb.auth.getSession()
  if (!data.session) return girisEkrani()
  const g = await sb.rpc('musteri_giris')
  if (g.error) return girisEkrani('Giriş doğrulanamadı: ' + g.error.message)
  if (!g.data) return girisEkrani('Bu hesap Google hesabı değil ya da Animasal ekibine ait. Post prod Google hesabınızla girin.', true)
  d.giris = g.data
  if (!g.data.projeler.length) return girisEkrani(`${esc(g.data.eposta)} hiçbir projeye ekli değil. Animasal'a haber verildi; eklendiğinizde bu sayfadan girebilirsiniz.`, true)
  if (!g.data.projeler.some((p) => p.id === d.pid)) d.pid = g.data.projeler[0].id
  yukleniyorGoster()
  await pushHazirla()
  await yukle()
  // 28.11 (Supabase yükü): yenileme 3 çağrı (proje + teslimler + indirilenler); sekme arka plandayken yapılmaz,
  // sekmeye dönülünce (son yenilemeden 15 sn geçtiyse) hemen yapılır. Gün boyu açık bırakılan sekme sunucuyu yormaz.
  // 04.12: ses açıksa arka plandaki sekme de 2 dakikada bir bakar (soru / mesaj / teslim linki gelince ses çalsın); ses kapalıysa eskisi gibi bakmaz
  setInterval(() => { if (document.visibilityState === 'visible') yukle({ arka: true }) }, 30e3)
  setInterval(() => { if (document.visibilityState !== 'visible' && d.ses && Date.now() - (d.sonYukleme || 0) > 110e3) yukle({ arka: true }) }, 120e3)
  nabiz()
  setInterval(nabiz, 30e3)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    nabiz()
    if (Date.now() - (d.sonYukleme || 0) > 15e3) yukle({ arka: true })
  })
}
// Animasal'ın Pipeline'ında "şu an sayfada" görünmek için (14.11): yalnızca sekme görünürken; hata sessiz (SQL çalıştırılmamış olabilir)
function nabiz() {
  if (document.visibilityState !== 'visible' || !d.pid) return
  sb.rpc('musteri_nabiz', { p_pid: d.pid, p_kim: al('pp-kim') || null }).then(() => {}, () => {})
}
function girisEkrani(hata = '', cikis = false) {
  $('#kok').innerHTML = `<div class="kart giris">${maskotAcik() ? maskotVideo('giris', 'maskot-giris') : ''}<img src="logo.png" alt="Animasal"><h1>Animasal · Post prod</h1>
    <p class="gizli-not">Planlarınızı görmek, onay / revize vermek ve Animasal ile yazışmak için projeye eklenmiş Google hesabınızla girin.</p>
    ${hata ? `<div class="hata-kutu">${hata}</div>` : ''}
    <button class="btn ana" id="gGiris">Google ile giriş</button>${cikis ? '<button class="btn" id="cikis">Başka hesapla gir</button>' : ''}</div>`
  $('#gGiris').onclick = () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } })
  if (cikis) $('#cikis').onclick = async () => { await sb.auth.signOut(); girisEkrani() }
}

// ---- veri ----
// 28.11: mesaj paneli açık ve sayfa görünürken Animasal'ın okunmamış mesajları okundu sayılır (Pipeline'da "post prod gördü")
async function okunduBildir() {
  if (d.mpKapali || document.visibilityState !== 'visible' || d.okunduSql === false) return
  if (!(d.proje?.mesajlar || []).some((m) => m.taraf === 'animasal' && 'okundu' in m && !m.okundu)) return
  const r = await sb.rpc('musteri_okundu', { p_pid: d.pid })
  if (r.error && /musteri_okundu|function|PGRST202/i.test(r.error.message + (r.error.code || ''))) d.okunduSql = false
  else if (!r.error) for (const m of d.proje.mesajlar) if (m.taraf === 'animasal' && !m.okundu) m.okundu = new Date().toISOString()
}
async function yukle({ arka = false } = {}) {
  d.sonYukleme = Date.now()
  const r = await sb.rpc('musteri_proje', { p_pid: d.pid })
  if (r.error) return tost('Yüklenemedi: ' + r.error.message)
  const eski = d.proje
  d.proje = r.data
  // 28.11: teslim linkleri Pipeline'ın teslim kayıtlarından (postprod-teslimler.sql); işlev yoksa planlardan (eski yol)
  if (d.teslimSql !== false) {
    const t = await sb.rpc('musteri_teslimler', { p_pid: d.pid })
    if (t.error) { if (/musteri_teslimler|function|PGRST202/i.test(t.error.message + (t.error.code || ''))) d.teslimSql = false }
    else d.proje.teslimKayitlari = t.data || []
  }
  // 28.11: "indirildi" işaretleri (postprod-oneriler.sql); işlev yoksa yalnızca bu tarayıcıda tutulur
  if (d.indirSql !== false) {
    const t = await sb.rpc('musteri_indirilenler', { p_pid: d.pid })
    if (t.error) { if (/musteri_indirilenler|function|PGRST202/i.test(t.error.message + (t.error.code || ''))) d.indirSql = false }
    else d.proje.indirilenler = t.data || {}
  }
  // 29.11: render önizlemeleri (postprod-onizleme.sql); işlev yoksa düğme çıkmaz
  if (d.onizSql !== false) {
    const t = await sb.rpc('musteri_onizlemeler', { p_pid: d.pid })
    if (t.error) { if (/musteri_onizlemeler|function|PGRST202/i.test(t.error.message + (t.error.code || ''))) d.onizSql = false; d.onizlemeler = new Map() }
    else d.onizlemeler = new Map((t.data || []).map((x) => [x.plan, x]))
  }
  // 14.12: kayıt izi (revize geçmişi, yalnızca okunur) ve sayfa ayarları (brief yazma, tanışma formu) · postprod-iz.sql; işlev yoksa yok
  if (d.izSql !== false) {
    const [t, a] = await Promise.all([sb.rpc('musteri_iz', { p_pid: d.pid }), sb.rpc('musteri_ayar', { p_pid: d.pid })])
    if (t.error) { if (/musteri_iz|function|PGRST202/i.test(t.error.message + (t.error.code || ''))) d.izSql = false; d.izler = [] }
    else d.izler = t.data || []
    d.sayfaAyar = a.error ? {} : a.data || {}
  }
  // Pipeline bölümü "teslim edildi" deyince durum = teslim yazar (teslimEdildi alanı yazılmaz)
  for (const b of d.proje.bolumler || []) b.teslimEdildi = b.durum === 'teslim' || b.teslimEdildi === true || b.teslimEdildi === 'true'
  sakla('pp-proje', d.pid)
  const acik = (d.proje.bolumler || []).filter((b) => !b.teslimEdildi)
  // 16.12 (Aytaç: "post prod sayfası hep RAMAZAN'da takılı kalıyor"): son açık bölüm (BLM_06 · RAMAZAN, plansız) her yenilemede seçiliyordu.
  // Seçilen bölüm bu tarayıcıda proje başına hatırlanır; yoksa planı olan son açık bölüm, o da yoksa son açık bölüm.
  if (d.bolum == null || !d.proje.bolumler.some((b) => b.no === d.bolum)) {
    const hs = al('pp-bolum-' + d.pid)
    const hatir = hs === null ? NaN : Number(hs)
    const planli = acik.filter((b) => (d.proje.planlar || []).some((p) => p.bolum === b.no))
    d.bolum = d.proje.bolumler.some((b) => b.no === hatir) ? hatir
      : (planli[planli.length - 1] || acik[acik.length - 1] || d.proje.bolumler[d.proje.bolumler.length - 1] || {}).no ?? null
  }
  // 22.12: bu bölümün bütün planları onaylanınca (bu oturumda olduysa) bir kez kutlama; bölüm başına bu tarayıcıda bir kez
  {
    const b = (d.proje.bolumler || []).find((x) => x.no === d.bolum)
    const l = (d.proje.planlar || []).filter((p) => p.bolum === d.bolum && !p.tanitim && !p.anaPlan && p.durum !== 'ipt')
    const hepsi = l.length > 0 && l.every((p) => grupDurum(p) === 'ok')
    const anahtar = 'pp-kutlama-' + d.pid + '-' + d.bolum
    if (hepsi && d.hepsiOnay === false && d.hepsiOnayBolum === d.bolum && !b?.teslimEdildi && al(anahtar) !== '1') { sakla(anahtar, '1'); maskotOyna('kutlama', `${b?.ad || 'Bölüm ' + d.bolum}: bütün planlar onaylandı. Emeğiniz için çok teşekkürler 🎉`) }
    d.hepsiOnay = hepsi; d.hepsiOnayBolum = d.bolum
  }
  const yeniAnimasal = (d.proje.mesajlar || []).filter((m) => m.taraf === 'animasal' && m.id > d.sonMesaj)
  const ayniProje = eski && d.olayPid === d.pid
  const teslimSayi = new Set([...(d.proje.teslimKayitlari || []).map((x) => x.link), ...(d.proje.planlar || []).map((x) => x.teslimLink)].filter(Boolean)).size
  const yeniTeslim = ayniProje && d.teslimSayi != null && teslimSayi > d.teslimSayi
  if (ayniProje && (yeniAnimasal.length || yeniTeslim)) {
    const soru = yeniAnimasal.some((m) => String(m.metin || '').startsWith('⚠ Animasal soruyor'))
    ses(soru ? 'soru' : yeniTeslim ? 'teslim' : 'mesaj')
    if (d.mpKapali && yeniAnimasal.length) d.okunmamis = (d.okunmamis || 0) + yeniAnimasal.length
    if (document.visibilityState !== 'visible') { gorulmemis += yeniAnimasal.length + (yeniTeslim ? 1 : 0); sonOlay = soru ? '⚠ Animasal soruyor' : yeniTeslim ? 'Yeni teslim linki' : 'Animasal mesajı'; baslikGuncelle() }
  }
  d.olayPid = d.pid
  d.teslimSayi = teslimSayi
  d.sonMesaj = Math.max(0, ...(d.proje.mesajlar || []).map((m) => m.id))
  okunduBildir()
  if (!arka) formGerekirseAc()
  // 30 sn'lik yenilemede açık bir seçim listesi (proje) kapanmasın: çizim bir sonraki yenilemeye kalır
  const a = document.activeElement
  if (arka && a && a.tagName === 'SELECT' && $('#kok').contains(a)) return
  ciz()
}

// ---- yeniden çizimde yazılanları koru (14.11) ----
// ciz() bütün sayfayı innerHTML ile yeniden kurar; yazılmakta olan mesaj, "Yazan" adı, link kutusu ve açık revize / eksik notları
// çizimden önce okunur, sonra değer + imleç (+ odak) geri konur.
const KORUNAN = ['mpMetin', 'mpKim', 'linkGir', 'ara', 'refLink', 'refNot']
function yazilariAl() {
  const s = { alan: {}, notlar: [], odak: null, mpAlt: true, mpUst: 0 }
  for (const id of KORUNAN) { const e = document.getElementById(id); if (e) s.alan[id] = { v: e.value, b: e.selectionStart, s: e.selectionEnd } }
  document.querySelectorAll('.notkutu[data-p]').forEach((k) => { const t = k.querySelector('textarea'); s.notlar.push({ p: k.dataset.p, k: k.dataset.k, v: t.value, b: t.selectionStart, s: t.selectionEnd }) })
  const a = document.activeElement
  if (a && KORUNAN.includes(a.id)) s.odak = a.id
  else if (a && a.closest && a.closest('.notkutu[data-p]')) s.odak = 'not:' + a.closest('.notkutu').dataset.p
  const g = $('#mpGovde'); if (g) { s.mpAlt = g.scrollHeight - g.scrollTop - g.clientHeight < 40; s.mpUst = g.scrollTop }
  return s
}
function yazilariKoy(s) {
  const imlec = (e, x) => { try { if (x.b != null) e.setSelectionRange(x.b, x.s ?? x.b) } catch {} }
  for (const [id, x] of Object.entries(s.alan)) {
    const e = document.getElementById(id)
    if (!e || id === 'ara') continue // arama d.ara'dan çizilir
    if (e.value !== x.v) e.value = x.v
  }
  for (const n of s.notlar) if ($('#not-' + n.p)) notKutusu(n.p, n.k, n.v, false)
  if (s.odak?.startsWith('not:')) { const t = document.querySelector(`.notkutu[data-p="${s.odak.slice(4)}"] textarea`); const n = s.notlar.find((x) => 'not:' + x.p === s.odak); if (t) { t.focus(); if (n) imlec(t, n) } }
  else if (s.odak) { const e = document.getElementById(s.odak); if (e) { e.focus(); imlec(e, s.alan[s.odak]) } }
  const g = $('#mpGovde'); if (g) g.scrollTop = s.mpAlt ? g.scrollHeight : s.mpUst
}
// Plan satırındaki revize / eksik not kutusu (açık kutu yeniden çizimde korunur)
function notKutusu(pid, k, metin = '', odakla = true) {
  const yer = $('#not-' + pid); if (!yer) return
  yer.innerHTML = `<div class="notkutu" data-p="${esc(pid)}" data-k="${esc(k)}">${k === 'rev' ? revizeMaskot() : ''}<textarea placeholder="${k === 'rev' ? 'Ne düzeltilecek?' : 'Ne eksik?'}"></textarea><div class="satir"><button class="btn">${k === 'rev' ? 'Revize gönder' : 'Eksik olarak bildir'}</button></div></div>`
  const t = yer.querySelector('textarea'); t.value = metin
  if (odakla) t.focus()
  yer.querySelector('button').onclick = async () => {
    const not = t.value.trim()
    yer.innerHTML = '' // gönderilirken kapanır; olmazsa yazıyla geri açılır
    if (await istek('karar', { karar: k, not }, pid)) tost(k === 'rev' ? 'Revize gönderildi' : 'Eksik bildirildi')
    else notKutusu(pid, k, not)
  }
}
// Post prod'un eklediği link Pipeline işleyene kadar listede "iletiliyor…" diye görünür (14.11)
d.yerelLinkler = [] // [{ link, tanitim, bolum, pid, zaman }]: gönderilen ama henüz istek listesinde görünmeyenler
function bekleyenLinkler(b, tanitim) {
  const P = d.proje, kayitli = new Set(((tanitim ? b.tanitimLinkleri : b.linkler) || []).map((l) => l.link))
  const l = []
  const gun = Date.now() - 864e5
  for (const i of P.istekler || []) {
    if (i.tur !== 'link' || i.bolum !== d.bolum || !!i.veri?.tanitim !== tanitim || kayitli.has(i.veri?.link)) continue
    if (i.durum === 'yeni' || i.durum === 'isleniyor') l.push({ link: i.veri?.link, zaman: i.zaman, durum: 'iletiliyor' })
    else if (i.durum === 'red' && Date.parse(i.zaman) > gun) l.push({ link: i.veri?.link, zaman: i.zaman, durum: 'red', not: i.cevap?.not })
  }
  d.yerelLinkler = d.yerelLinkler.filter((y) => y.pid === d.pid && !kayitli.has(y.link) && !(P.istekler || []).some((i) => i.tur === 'link' && i.veri?.link === y.link && i.durum !== 'yeni' && i.durum !== 'isleniyor'))
  for (const y of d.yerelLinkler) if (y.bolum === d.bolum && y.tanitim === tanitim && !l.some((x) => x.link === y.link)) l.push({ link: y.link, zaman: y.zaman, durum: 'iletiliyor' })
  return l
}
async function istek(tur, veri = {}, plan = null) {
  const r = await sb.rpc('musteri_istek', { p_pid: d.pid, p_bolum: d.bolum, p_plan: plan, p_tur: tur, p_veri: veri, p_kim: al('pp-kim') || null })
  if (r.error) { tost('Olmadı: ' + r.error.message); return null }
  await yukle()
  return r.data
}

// ---- çizim ----
// Teslim linkleri: Pipeline'ın teslim kayıtları + (eski teslimler için) planlardaki linkler; aynı link bir kez, en yeni üstte
function teslimListesi() {
  const tanitim = d.gorunum === 'tanitim', m = new Map()
  for (const t of d.proje?.teslimKayitlari || []) {
    if (t.bolum !== d.bolum || !!t.tanitim !== tanitim || m.has(t.link)) continue
    m.set(t.link, { link: t.link, zaman: t.zaman, plan: t.plan, dosya: t.dosya, servis: t.servis, ekIs: t.ekIs, indirildi: t.indirildi, indiren: t.indiren })
  }
  for (const p of planlar()) if (p.teslimLink && !m.has(p.teslimLink)) m.set(p.teslimLink, { link: p.teslimLink, zaman: p.teslimZaman, plan: planlar().filter((x) => x.teslimLink === p.teslimLink).length })
  // 28.11: numara gönderim sırasıyla (ilk gönderilen Part_01; ek işler kendi içinde; Pipeline'daki Part etiketi gibi)
  const l = [...m.values()].sort((a, b) => (Date.parse(a.zaman) || 0) - (Date.parse(b.zaman) || 0))
  const say = {}
  for (const t of l) { const g = t.ekIs || ''; say[g] = (say[g] || 0) + 1; t.etiket = `${t.ekIs ? t.ekIs + ' · ' : ''}Part_${iki(say[g])}` }
  return l.reverse()
}
const teslimAlti = (t) => [t.ekIs ? `ek iş ${t.ekIs}` : '', t.servis ? `${t.servis} linki` : t.dosya ? `${t.dosya} dosya` : t.plan ? `${t.plan} plan` : ''].filter(Boolean).join(' · ')
const planlar = () => (d.proje?.planlar || []).filter((p) => p.bolum === d.bolum && !!p.tanitim === (d.gorunum === 'tanitim'))
// müşterinin bekleyen kararı (Pipeline işleyene kadar) planın görünen durumunu değiştirir
const bekleyenKarar = (pid) => (d.proje?.istekler || []).find((i) => i.tur === 'karar' && i.plan === pid && i.durum === 'yeni')
// 04.12 (Aytaç: "önizlemede olan planlar Gönderildi görünüyor; Önizleme olarak, sarı"): planın açılmış önizlemesi var ama plan gerçekten
// gönderilmemiş (Animasal'da ya da render dosyası olmadan After Effects önizlemesi / ham görüntü kopyasıyla açılmış) → "Önizleme".
// Onayla çıkmaz, "Kalanları onayla"ya girmez; önizlemeden revize istenebilir.
// 04.12 (Aytaç: "gönderilmeden gönderildi olmasın; gerçek render'dan alınmış önizleme olsa bile WeTransfer'den gitmeden"): Gönderildi
// yalnızca teslim linki (WeTransfer) gitmiş planda. Gitmemişse önizlemesi açıksa Önizleme, değilse Çalışılıyor.
const gonderildiMi = (p) => !!p.teslimLink
const onizlemede = (p) => !!d.onizlemeler?.get(p.id) && (['sira', 'cal'].includes(p.durum) || (p.durum === 'gon' && !gonderildiMi(p)))
// 21.12 (Aytaç): Onayla / Revize / Eksik yalnızca teslim linkiyle gönderilmiş planda; revizedeki plan yeni hali gönderilene kadar
// kararsız kalır (önizlemeden ▶ ile yine revize notu eklenebilir). Önizlemeden revize istenince düğmelerin açılması böyle kapandı.
const kararAcik = (p, s = gorunenDurum(p)) => s === 'gon' || (s === 'eks' && gonderildiMi(p)) || (s === 'rev' && gonderildiMi(p) && (Date.parse(p.teslimZaman || 0) || 0) > sonRevizeZamani(p.id))
// 21.12 (Aytaç): önizlemeden onay. Gönderilmemiş planda (Önizleme ya da yeni önizlemesi gelmiş revize) yalnızca Onayla; istek veri.onizleme
// ile gider, sayfada ve Pipeline'da "önizlemeden onaylandı" görünür. Teslim dosyası gelince post prod yine Revize isteyebilir.
const onizOnayAcik = (p, s = gorunenDurum(p)) => (s === 'oniz' || s === 'rev') && !kararAcik(p, s) && !!d.onizlemeler?.get(p.id) && !onizlemeEski(p.id)
const onizOnaylandi = (pid) => { const l = (d.proje?.istekler || []).filter((i) => i.tur === 'karar' && i.plan === pid && !['red', 'kapandi'].includes(i.durum)).sort((a, b) => String(b.zaman).localeCompare(String(a.zaman))); return l[0]?.veri?.karar === 'ok' && !!l[0].veri.onizleme }
const gorunenDurum = (p) => { const k = bekleyenKarar(p.id); return k ? k.veri.karar : onizlemede(p) ? 'oniz' : p.durum === 'gon' && !gonderildiMi(p) ? 'cal' : p.durum }
// 28.11 (Aytaç): Animasal'ın iptal ettiği plan (notuyla) onaylanmış sayılır, açık listeden kalkar, "Onaylanan planlar"a iner
// plan kimliği → numara (mesajlarda plan kimliği tutulur; eski mesajlarda numara)
const planNoOf = (id) => String((d.proje?.planlar || []).find((p) => p.id === id)?.no || '').split(' ')[0]
const grupDurum = (p) => (gorunenDurum(p) === 'ipt' ? 'ok' : gorunenDurum(p))
const bekleyenGeriAlma = (pid) => (d.proje?.istekler || []).find((i) => i.tur === 'revize-iptal' && i.plan === pid && (i.durum === 'yeni' || i.durum === 'isleniyor'))
function sayac() {
  const c = { toplam: 0, gon: 0, oniz: 0, ok: 0, rev: 0, eks: 0, kalan: 0 }
  for (const p of planlar()) { if (p.anaPlan) continue; const s = grupDurum(p); c.toplam++; if (s in c) c[s]++; if (s === 'sira' || s === 'cal') c.kalan++ }
  return c
}
// Bildirim akışı (13.11, Aytaç: "Pipeline'daki panodan ~%50 büyük, özet akışı gibi"): Animasal'dan gelenler ve isteklerinizin durumu.
// Yalnızca okunur; yeniler kalın (bu tarayıcıda son görülen ana göre), panele tıklayınca görüldü sayılır.
const ISTEK_AD = { 'revize-iptal': 'revize geri alma isteğiniz', karar: 'kararınız', 'kalanlari-onayla': '"Kalanları onayla" isteğiniz', acil: 'acil isteğiniz', 'teslim-tarihi': 'teslim tarihi isteğiniz', link: 'linkiniz', 'ortak-cevap': 'cevabınız' }
function bildirimler() {
  const P = d.proje, l = []
  const planNo = (id) => String((P.planlar || []).find((p) => p.id === id)?.no || '').split(' ')[0]
  const bEt = (no) => (no != null && no !== d.bolum ? `B${no} · ` : '')
  for (const m of P.mesajlar || []) if (m.taraf === 'animasal') l.push({ z: m.zaman, r: '--gon', t: `${bEt(m.bolum)}Animasal mesaj yazdı${m.plan ? ` (${planNo(m.plan)})` : ''}: “${m.metin.slice(0, 140)}”`, msj: 1 })
  const teslim = new Map()
  for (const t of P.teslimKayitlari || []) if (!teslim.has(t.link)) teslim.set(t.link, { z: t.zaman, n: t.plan, b: t.bolum, s: t.servis })
  for (const p of P.planlar || []) if (p.teslimLink && !(P.teslimKayitlari || []).some((t) => t.link === p.teslimLink)) { const t = teslim.get(p.teslimLink) || { z: p.teslimZaman, n: 0, b: p.bolum }; t.n++; teslim.set(p.teslimLink, t) }
  for (const t of teslim.values()) l.push({ z: t.z, r: '--gon', t: `${bEt(t.b)}Animasal teslim linki gönderdi${t.s ? ` (${t.s})` : t.n ? ` · ${t.n} plan` : ''}` })
  for (const i of P.istekler || []) {
    if (i.tur === 'indirildi' || i.tur === 'istek-iptal' || i.durum === 'kapandi') continue
    const ne = `${bEt(i.bolum)}${i.plan ? planNo(i.plan) + ' · ' : ''}${ISTEK_AD[i.tur] || 'isteğiniz'}`
    const z = i.cevap?.yonetim?.zaman || i.islendi || i.zaman
    if (i.durum === 'islendi') l.push({ z, r: i.tur === 'karar' && i.veri?.karar === 'rev' ? '--rev' : '--ok', t: i.tur === 'link' ? `${bEt(i.bolum)}Linkiniz okundu, planlar oluştu` : `${ne} Animasal'a işlendi`, plan: i.plan })
    else if (i.durum === 'red') l.push({ z, r: '--rev', t: `${ne} kabul edilmedi${i.cevap?.not ? `: ${i.cevap.not}` : ''}`, plan: i.plan })
    else if (i.durum === 'ortak') l.push({ z, r: '--eks', t: `${ne} Animasal'ın kararını bekliyor`, plan: i.plan })
    else if (i.durum === 'karsi') l.push({ z, r: '--eks', t: `Animasal karşı öneri yaptı (${ne})${i.cevap?.metin ? `: “${i.cevap.metin}”` : ''}`, plan: i.plan })
    else if (i.durum === 'yeni' || i.durum === 'isleniyor') l.push({ z, r: '--sira', t: `${ne} Animasal'a iletiliyor…`, plan: i.plan })
  }
  return l.map((x) => ({ ...x, ms: Date.parse(x.z) || 0 })).filter((x) => x.ms).sort((a, b) => b.ms - a.ms).slice(0, 60)
}
const gorulen = () => +(al('pp-gordu-' + d.pid) || 0)
function bildirimPaneli() {
  const gordu = gorulen()
  const l = bildirimler(), yeni = l.filter((x) => x.ms > gordu).length
  return `<section class="pp-bildirim" id="ppBildirim" aria-label="Bildirimler"><div class="ppb-ust"><b>Bildirimler</b>${yeni ? `<span class="mp-rozet">${yeni} yeni</span>` : ''}<span class="gizli-not" style="margin-left:auto">Animasal'dan gelenler</span></div>
    <div class="ppb-liste">${l.map((x, i) => `<button class="ppb-satir${x.ms > gordu ? ' yeni' : ''}" data-bi="${i}" style="--r:var(${x.r})"><i></i><time>${esc(tarih(x.z))}</time><span>${esc(x.t)}</span></button>`).join('') || '<span class="gizli-not" style="padding:6px">Henüz bildirim yok.</span>'}</div></section>`
}

// 28.11 (Aytaç: "yanlışlıkla verilmiş revizeler için iptal etme seçeneği"): Animasal'a henüz işlenmemiş karar geri çekilir;
// işlenmiş revize "Revizeyi geri al" ile Animasal'a gider (revize Animasal'da açılmadıysa plan eski haline döner)
function geriAlDugme(p, s) {
  const k = bekleyenKarar(p.id)
  if (k) return `<button class="btn kucuk" data-gericek="${k.id}" data-p="${p.id}">Vazgeç (${({ ok: 'onay', rev: 'revize', eks: 'eksik' })[k.veri?.karar] || 'karar'} gitmesin)</button>`
  if (s !== 'rev') return ''
  if (bekleyenGeriAlma(p.id)) return `<small class="gizli-not">Revizeyi geri alma isteğiniz Animasal'a iletiliyor…</small>`
  return `<button class="btn kucuk menu-kaynak" data-geri="${p.id}" title="Yanlışlıkla verdiğiniz revizeyi geri alır">Revizeyi geri al</button>`
}
// ---- teslim linkleri: numara, indirildi işareti (28.11, Aytaç) ----
d.indirYerel = {} // link → true/false (sunucudan dönene kadar)
function indirildiMi(t) {
  if (t.link in d.indirYerel) return d.indirYerel[t.link]
  const sv = d.proje?.indirilenler?.[t.link]
  if (sv) return !!sv.indirildi
  try { return !!JSON.parse(al('pp-indirildi-' + d.pid) || '{}')[t.link] } catch { return false }
}
async function indirildiYap(t, deger) {
  d.indirYerel[t.link] = deger
  ciz()
  const r = await sb.rpc('musteri_istek', { p_pid: d.pid, p_bolum: d.bolum, p_plan: null, p_tur: 'indirildi', p_veri: { link: t.link, indirildi: deger, etiket: t.etiket }, p_kim: al('pp-kim') || null })
  if (r.error) { // sunucuda işlev yoksa yalnızca bu tarayıcıda tutulur
    let m = {}
    try { m = JSON.parse(al('pp-indirildi-' + d.pid) || '{}') } catch {}
    m[t.link] = deger
    sakla('pp-indirildi-' + d.pid, JSON.stringify(m))
  } else { await yukle(); delete d.indirYerel[t.link] }
}
const iki = (n) => String(n).padStart(2, '0')
d.gorunenLinkler = {}
// VFX IN (bölüm / tanıtım linkleri) ve VFX OUT (Animasal teslimleri) satırı: numara, Aç, "indirildi" kutusu
// 28.11 (Aytaç): VFX OUT'ta açılmamış link "Yeni" etiketli; link ya da Aç tıklanınca etiket kalkar (bu tarayıcıda)
const tiklananlar = () => { try { return JSON.parse(al('pp-tiklandi-' + d.pid) || '{}') } catch { return {} } }
function tiklandi(link) { const m = tiklananlar(); if (m[link]) return; m[link] = Date.now(); sakla('pp-tiklandi-' + d.pid, JSON.stringify(m)) }
function linkSatiri(t, alt, yeniEt) {
  d.gorunenLinkler[t.link] = t
  const ind = indirildiMi(t), kim = d.proje?.indirilenler?.[t.link]?.indiren
  const yeni = yeniEt && !ind && !tiklananlar()[t.link]
  return `<div class="link teslim-link${ind ? ' indirildi' : ''}${yeni ? ' yeni' : ''}"><div class="tl-ust"><b class="tl-no">${esc(t.etiket)}</b>${yeni ? '<span class="tl-yeni">Yeni</span>' : ''}<a class="tl-link" href="${esc(t.link)}" target="_blank" rel="noopener" data-tik="${esc(t.link)}"><code>${esc(t.link)}</code></a></div>
    <div class="tl-alt"><small>${tarih(t.zaman)}${alt ? ' · ' + esc(alt) : ''}${ind && kim ? ' · işaretleyen: ' + esc(kim) : ''}</small>
    <a class="btn kucuk" href="${esc(t.link)}" target="_blank" rel="noopener" data-tik="${esc(t.link)}">Aç</a>
    <label class="tl-kutu"><input type="checkbox" data-indir="${esc(t.link)}" ${ind ? 'checked' : ''}> indirildi</label></div></div>`
}

// kutu: yeni (indirilmemiş) linkler üstte, indirilenler altta kapalı bölümde
// 16.12 (Aytaç: "referans mp4 göndermek için ayrı bir WeTransfer linki kutusu; Pipeline'a bildirim olarak gelsin, program bir şey yapmasın"):
// referans linki plan açmaz, indirilmez: Animasal'a MESAJ olarak gider (sunucu yönetime bildirim yollar, Pipeline'da post prod mesajı olarak görünür).
// Kutuda bu bölüm için gönderilmiş referans linkleri, mesajlardan okunarak listelenir. İleride izleme Pipeline'a alınmadan yapılabilir.
const REF_ON = '📎 Referans linki'
const referansMesajlari = () => (d.proje?.mesajlar || []).filter((m) => m.taraf !== 'animasal' && String(m.metin || '').startsWith(REF_ON) && (m.bolum ?? null) === (d.bolum ?? null))
// Yanlış kutuya yapıştırmaya karşı (Aytaç: "kırmızı, açılır kapanır, bölüm linkinden ayrı, butonla açılsın; yalnız referans olduğunun
// onayını alsın, gönderince kapansın"): kutu kapalı başlar, en altta; açınca onay kutusu işaretlenmeden Gönder çalışmaz; bölüm linki
// olarak eklenmiş link buraya, buraya gönderilmiş link bölüm linklerine sorulmadan giremez; yanlışlıkla gönderilen referans linki
// "Plan linkiydi · Bölüm linklerine taşı" ile düzeltilir (Animasal'a hem link isteği hem açıklayıcı mesaj gider).
const refLinkOf = (m) => String(m.metin || '').split('\n')[0].replace(/^📎 Referans linki[^:]*:\s*/, '').trim()
const linkSade = (l) => String(l || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase()
const bolumLinkleriSade = () => {
  const b = (d.proje?.bolumler || []).find((x) => x.no === d.bolum) || {}
  return new Set([...(b.linkler || []), ...(b.tanitimLinkleri || [])].map((l) => linkSade(l.link)).concat(d.yerelLinkler.filter((y) => y.pid === d.pid).map((y) => linkSade(y.link))))
}
const refTasindi = (link) => bolumLinkleriSade().has(linkSade(link))
function referansKarti() {
  const l = yeniUstte(referansMesajlari(), (m) => m.zaman)
  const liste = l.length ? `<details class="ref-gonderilen"${d.refListe ? ' open' : ''}><summary>Bu bölümde gönderilen referans linkleri (${l.length})</summary>${l.map((m) => {
    const link = refLinkOf(m), not = String(m.metin).split('\n').slice(1).join(' ')
    return `<div class="link"><code>${esc(link)}</code><small>${tarih(m.zaman)} · ${esc(m.ad || '')}${not ? ' · ' + esc(not) : ''}</small>${refTasindi(link) ? '<small class="ref-tasindi">Bölüm linklerine taşındı</small>' : `<button class="btn kucuk" data-reftasi="${esc(link)}" title="Bu link aslında plan görüntüsüyse: Bölüm linklerine eklenir, planlar Animasal'da oluşur">Plan linkiydi · Bölüm linklerine taşı</button>`}</div>`
  }).join('')}</details>` : ''
  if (!d.refAcik) return `<div class="kart ref-kart-kapali"><button class="btn ref-ac" id="refAc">📎 Referans videosu gönder</button><div class="gizli-not">Yalnızca örnek / referans videolar için. Plan görüntüleri buraya değil, yukarıdaki Bölüm linklerine.</div>${liste}</div>`
  return `<div class="kart ref-kart"><h2>Referans videosu gönder</h2>
    <div class="ref-uyari"><b>Plan görüntülerini buraya koymayın.</b> Bu linkten plan açılmaz; Animasal'a yalnızca bildirim olarak gider. Plan görüntüleri yukarıdaki <b>Bölüm linkleri</b> kutusuna.</div>
    <form id="refForm" class="ref-form">
      <input id="refLink" placeholder="https://we.tl/…" aria-label="Referans videosu linki">
      <input id="refNot" class="ref-not" placeholder="Not (isteğe bağlı): hangi plan için, neye dikkat edilsin" aria-label="Referans notu" maxlength="300">
      <label class="ref-onay"><input type="checkbox" id="refOnay"${d.refOnay ? ' checked' : ''}> Bu linkte yalnızca referans / örnek videolar var, plan görüntüsü yok.</label>
      <div class="satir"><button type="button" class="btn" id="refVazgec">Vazgeç</button><button class="btn ref-gonder" id="refGonder"${d.refOnay ? '' : ' disabled'}>Referans olarak gönder</button></div>
    </form>${liste}</div>`
}
function linkKutusu(id, liste, alt, bos, yeniEt = false) {
  const yeni = liste.filter((t) => !indirildiMi(t)), ind = liste.filter(indirildiMi), acik = !!d.indAcik?.[id]
  return `${liste.length ? '<div class="gizli-not">İndirdiğiniz linki işaretleyin; aşağıdaki "İndirilenler"e iner.</div>' : ''}${yeni.map((t) => linkSatiri(t, alt(t), yeniEt)).join('') || `<div class="gizli-not">${liste.length ? 'Yeni link yok.' : bos}</div>`}${ind.length ? `<button class="ind-ackapa" data-indac="${id}" aria-expanded="${acik}">${acik ? '▾' : '▸'} İndirilenler (${ind.length})</button>${acik ? ind.map((t) => linkSatiri(t, alt(t))).join('') : ''}` : ''}`
}

function ciz() {
  const korunan = yazilariAl()
  const P = d.proje, b = (P.bolumler || []).find((x) => x.no === d.bolum) || {}, c = sayac()
  const parca = (n, renk) => `<i style="width:${c.toplam ? (n / c.toplam) * 100 : 0}%;background:var(${renk})"></i>`
  const kutu = (k, ad) => `<button class="sayi" data-s="${k}" aria-pressed="${d.suzgec === k}"><b>${k === 'toplam' ? c.toplam : c[k]}</b><span>${ad}</span></button>`
  const q = d.ara.toLocaleUpperCase('tr')
  const bagli = new Map()
  for (const p of planlar()) if (p.anaPlan) bagli.set(p.anaPlan, [...(bagli.get(p.anaPlan) || []), p])
  const araUyar = (p) => !q || `${p.no} ${p.aciklama}`.toLocaleUpperCase('tr').includes(q)
  // 13.11 (Aytaç): onaylananlar altta ayrı, açılır "Onaylanan planlar" bölümünde (süzgeç "Onaylandı" ise üstte)
  const gor = planlar().filter((p) => !p.anaPlan && (d.suzgec === 'ok' || grupDurum(p) !== 'ok') && (!d.suzgec || d.suzgec === 'toplam' || (d.suzgec === 'kalan' ? ['sira', 'cal'].includes(gorunenDurum(p)) : grupDurum(p) === d.suzgec)) && araUyar(p))
  const okListe = d.suzgec === 'ok' ? [] : planlar().filter((p) => !p.anaPlan && grupDurum(p) === 'ok' && araUyar(p))
  const secilebilir = (p) => gorunenDurum(p) === 'ok' || kararAcik(p)
  for (const id of [...d.secili]) if (!planlar().some((p) => p.id === id && secilebilir(p))) d.secili.delete(id)
  const gorSec = gor.filter(secilebilir)
  // 04.12: Animasal'ın plana bağlı sorusu ("⚠ Animasal soruyor"), post prod o plana cevap yazana kadar satırda görünür
  // 04.12: eski mesajlarda plan numarası da yazılmış olabilir; Animasal "✓ Animasal …" (çözüldü) yazınca da kapanır
  const animasalSoru = (id) => { const pl = (P.planlar || []).find((x) => x.id === id); const no = pl ? String(pl.no).split(' ')[0] : null; const l = (P.mesajlar || []).filter((m) => m.plan === id || (no && m.plan === no)); const q = [...l].reverse().find((m) => m.taraf === 'animasal' && String(m.metin || '').startsWith('⚠ Animasal soruyor')); return q && !l.some((m) => m.zaman > q.zaman && (m.taraf !== 'animasal' || String(m.metin || '').startsWith('✓ Animasal'))) ? q : null }
  const sorular = (P.planlar || []).filter((x) => !x.anaPlan && animasalSoru(x.id))
  const satir = (p) => { const s = gorunenDurum(p), [ad, sinif] = DURUM[s] || DURUM.cal, karar = kararAcik(p, s)
    return `<tr class="${p.acil ? 'acil' : ''}${d.secili.has(p.id) ? ' secili' : ''}${animasalSoru(p.id) ? ' soru' : ''}" data-plan="${p.id}"><td class="sec">${secilebilir(p) ? `<input type="checkbox" data-sec="${p.id}" ${d.secili.has(p.id) ? 'checked' : ''} aria-label="${esc(String(p.no).split(' ')[0])} planını seç">` : ''}</td><td class="no">${esc(String(p.no).split(' ')[0])}</td>
          <td class="acik">${d.onizlemeler?.get(p.id) ? (d.onizlemeler.get(p.id).kaynak === 'plate' || (d.onizlemeler.get(p.id).dosyalar || []).some((f) => f.plate) ? `<button class="izle-btn" data-izle="${p.id}" title="Animasal çizerek göstermenizi istedi: ham görüntünün küçük kopyası açılır, kareye çizip not yazarak gönderin (plan revize olmaz)">✏ Çizerek göster</button>` : `<button class="izle-btn" data-izle="${p.id}" title="${onizlemede(p) ? 'Önizleme: plan henüz gönderilmedi; bu sıkıştırılmış küçük bir kopya (teslim dosyası değildir). İzleyip kareye çizerek revize isteyebilirsiniz; onay, plan gönderilince' : "Önizleme: render'ın sıkıştırılmış küçük kopyası (teslim dosyası değildir). İzleyip kareye çizerek not bırakabilir, revize isteyebilirsiniz"}">▶ Önizleme</button>${onizTarihEt(p.id)}`) : ''}${esc(p.aciklama)}${(bagli.get(p.id) || []).map((x) => `<span class="bagli">↳ ${esc(String(x.no).split(' ')[0])} · ${esc(x.aciklama)} (aynı plan)</span>`).join('')}${p.animasalNot ? `<span class="not">Animasal notu: ${esc(p.animasalNot)}</span>` : ''}${(() => { const q = animasalSoru(p.id); return q ? `<span class="pmusteri soru" style="color:var(--rev,#e06666)">Animasal soruyor: ${esc(q.metin.replace(/^⚠ Animasal soruyor · [^:]*: /, ''))} <button class="btn" data-msj="${p.id}" title="Bu plan hakkında Animasal'a cevap yazın">Cevapla</button></span>` : '' })()}${p.musteriNot ? `<span class="pmusteri">Sizin notunuz: ${esc(p.musteriNot)}</span>` : ''}${bekleyenKarar(p.id) ? '<span class="pmusteri">Animasal\'a iletiliyor…</span>' : ''}${(() => { const bi = bekleyenBrief(p.id); return bi ? `<span class="pmusteri">${bi.durum === 'ortak' ? 'Açıklama değişikliğiniz: plan üzerinde çalışıldığı için Animasal\'ın onayı bekleniyor' : 'Açıklamanız Animasal\'a iletiliyor…'} · “${esc(String(bi.veri?.aciklama || '').slice(0, 120))}”</span>` : '' })()}${(() => { const ts = taslakOf(p.id); return ts ? `<span class="pmusteri taslak-et">${ts.duzelt ? 'Yazım düzeltmesi' : 'Açıklama değişikliği'} listede, henüz gönderilmedi · “${esc(ts.aciklama.slice(0, 120))}” <button class="btn kucuk" data-tsilp="${p.id}" title="Bu açıklamayı listeden siler; Animasal'a hiçbir şey gitmez">Sil</button></span>` : '' })()}${(() => { const ps = planSilIstek(p.id); if (ps && ['yeni', 'isleniyor'].includes(ps.durum)) return '<span class="pmusteri">Silme isteğiniz Animasal\'a iletiliyor…</span>'; if (ps && ps.durum === 'red') return `<span class="pmusteri" style="color:var(--rev,#e06666)">Silinmedi: ${esc(ps.cevap?.not || '')}</span>`; return '' })()}<div class="plan-dug menu-kaynak">${s === 'sira' && sayfadanEklendi(p) && !planSilIstek(p.id, true) ? `<button class="brief-btn" data-plansil="${p.id}" title="Bu planı yanlışlıkla eklediyseniz silin. Yalnızca bu sayfadan eklenen ve üzerinde henüz çalışılmamış plan silinir.">Planı sil</button>` : ''}${d.sayfaAyar?.briefYaz && s !== 'ipt' ? `<button class="brief-btn" data-brief="${p.id}" title="${String(p.aciklama || '').trim() ? 'Planın açıklamasını görün ve değiştirin. Eski açıklama kayıtta saklanır.' : 'Planın açıklamasını (brief) yazın.'}">${String(p.aciklama || '').trim() ? '✎ Açıklamayı değiştir' : '✎ Açıklama yaz'}</button>${String(p.aciklama || '').trim() ? `<button class="brief-btn" data-duzelt="${p.id}" title="Yalnızca yazım yanlışı için: plan üzerinde çalışılıyor olsa da revize olmaz, onay beklemez.">✎ Yazımı düzelt</button>` : ''}` : ''}</div></td>
          <td><span class="durum ${sinif}">${ad}</span>${revizeSayisi(p.id) ? `<button class="rev-balon" data-revler="${p.id}" title="Bu plan için ${revizeSayisi(p.id)} kez revize istediniz · tıklayınca revizelerin notları açılır">${revizeSayisi(p.id)}</button>` : ''}${s === 'ipt' ? '<small class="gizli-not">onaylandı sayılır</small>' : ''}${planIzi(p.id).length ? `<button class="gecmis-btn menu-kaynak" data-gecmis="${p.id}" title="Bu planla ilgili verdiğiniz kararların ve açıklama değişikliklerinin kaydı (yalnızca görüntülenir)">Geçmiş (${planIzi(p.id).length})</button>` : ''}</td>${P.ayar.tahminAcik ? `<td class="tt">${p.tahmin ? tarih(p.tahmin) + '<small>tahmini</small>' : '<small>—</small>'}</td>` : ''}
          <td>${['ipt', 'ok'].includes(s) ? '' : `<button class="acilbtn" data-acil="${p.id}" aria-pressed="${p.acil}">ACİL</button>`}</td>
          <td><button class="uc-btn" data-uc="${p.id}" aria-haspopup="menu" aria-label="${esc(String(p.no).split(' ')[0])} için işlemler" title="Bu planın bütün işlemleri (satıra sağ tıklayınca da açılır)">⋯</button>${karar ? `<div class="karar"><button class="k-ok" data-k="ok" data-p="${p.id}">Onayla</button><button class="k-rev" data-k="rev" data-p="${p.id}">Revize</button><button class="k-eks" data-k="eks" data-p="${p.id}">Eksik</button></div>` : onizOnayAcik(p, s) ? `<div class="karar"><button class="k-ok" data-k="ok" data-oniz="1" data-p="${p.id}" title="Teslim dosyası henüz gönderilmedi; önizlemeye bakarak onaylarsınız">Önizlemeden onayla</button></div><small class="gizli-not">${s === 'rev' ? 'Yeni önizleme geldi' : 'Önizleme'} · ▶ ile izleyip revize de isteyebilirsiniz</small>` : s === 'ok' ? `${onizOnaylandi(p.id) ? '<small class="gizli-not">önizlemeden onaylandı</small>' : ''}<div class="karar"><button class="k-rev" data-k="rev" data-p="${p.id}" title="Onayı geri alır, plan revizeye döner">Revize iste</button></div><small class="gizli-not">Onayı geri alır</small>` : s === 'ipt' ? '' : s === 'rev' ? '<small class="gizli-not">Revizede · yeni hali gönderilince karar verilir; ▶ Önizleme’den izleyip yeni not ekleyebilirsiniz</small>' : s === 'oniz' ? '<small class="gizli-not">Önizleme · ▶ ile izleyip revize isteyebilirsiniz; onay, plan gönderilince</small>' : '<small class="gizli-not">Gönderilince karar verilir</small>'}${geriAlDugme(p, s)}<div id="not-${p.id}"></div><button class="msj-btn menu-kaynak" data-msj="${p.id}">Bu plan hakkında yaz</button></td></tr>` }
  const sutun = P.ayar.tahminAcik ? 7 : 6
  d.ustSecilebilir = gorSec.map((p) => p.id)
  const acil = planlar().filter((p) => p.acil).length
  const ortak = (P.istekler || []).filter((i) => ['ortak', 'karsi'].includes(i.durum))
  $('#kok').innerHTML = `
  <header class="ust"><div class="dis"><img class="logo" alt="Animasal" src="logo.png"><div class="marka">Animasal <small>Post prod paneli</small></div>
    <div class="proje"><select id="proje" aria-label="Proje">${d.giris.projeler.map((p) => `<option value="${p.id}" ${p.id === d.pid ? 'selected' : ''}>${esc(p.ad)}</option>`).join('')}</select>
    <div class="kim"><span class="av">${esc((d.giris.eposta[0] || '?').toUpperCase())}</span>${esc(d.giris.eposta)}</div><button class="btn" id="ppSes" title="Animasal mesaj yazınca, bir plan için soru sorunca ve teslim linki gönderince çalan ses: kapalı / hafif / belirgin. Basınca seçip dinleyebilirsiniz.">${d.ses ? (d.sesSet === 'belirgin' ? '🔊 Ses: belirgin' : '🔉 Ses: hafif') : '🔇 Ses kapalı'}</button>${d.push !== 'yok' && d.push !== 'bilinmiyor' ? `<button class="btn" id="ppPush" title="Animasal mesaj yazınca ve teslim linki gönderince bu cihaza bildirim">${d.push === 'acik' ? '🔔 Bildirimler açık' : '🔕 Bildirimleri aç'}</button>` : ''}${anaEkrandaMi() && d.push === 'acik' ? '' : '<button class="btn" id="ppTelefon" title="Sayfayı telefonun ana ekranına ekleme ve bildirimleri açma adımları">📱 Telefona ekle</button>'}<button class="btn" id="ppTur" title="Sayfanın nasıl kullanılacağını adım adım gösterir">❓ Nasıl kullanılır?</button><button class="btn" id="cikis">Çıkış</button></div></div>${sorular.length ? `<div class="soru-bar" role="alert"><div class="dis"><b>⚠ Animasal ${sorular.length} plan için soru sordu, cevabınızı bekliyor:</b>${sorular.map((x) => `<button class="soru-git" data-sorugit="${x.id}" title="${esc(animasalSoru(x.id).metin)}">${x.bolum != null ? 'BLM_' + String(x.bolum).padStart(2, '0') + ' · ' : ''}${esc(String(x.no).split(' ')[0])}</button>`).join('')}<span class="gizli-not">Plana tıklayın; satırdaki “Cevapla” ile yazın.</span></div></div>` : ''}</header>
  <main class="dis">
    <nav class="sekmeler" role="tablist">${(() => { const { ust, eski } = ustBolumler(P.bolumler); return (eski.length ? `<select id="eskiBolum" class="sekme" aria-label="Eski bölümler"><option value="">Eski bölümler (${eski.length}) ▾</option>${eski.map((x) => `<option value="${x.no}" ${x.no === d.bolum ? 'selected' : ''}>${esc(x.ad || 'Bölüm ' + x.no)}${x.teslimEdildi ? ' ✓' : ''}</option>`).join('')}</select>` : '') + ust.map((x) => `<button class="sekme ${x.teslimEdildi ? 'teslim' : 'calisilan'}" role="tab" aria-selected="${x.no === d.bolum}" data-b="${x.no}" title="${x.teslimEdildi ? 'Teslim edildi' : 'Çalışılan bölüm'}">${esc(x.ad || 'Bölüm ' + x.no)}<small>${x.teslimEdildi ? '✓' : tarih(x.teslim).split(' ')[0] || ''}</small></button>`).join('') })()}</nav>
    <div class="govde"><section>
      <div class="kart ozet"><div class="ozet-ust"><div><h1>${esc(P.ad)}${b.no != null ? ' · ' + esc(b.ad || 'Bölüm ' + b.no) : ''}${d.gorunum === 'tanitim' ? ' · Tanıtım' : ''}</h1><div class="alt">Bağlı planlar ana planla tek sayılır · Animasal'ın iptal ettiği planlar onaylanmış sayılır</div></div>
        <div class="teslim"><div><div class="etiket">Teslim tarihi</div><div class="tarih">${b.teslimEdildi ? 'Teslim edildi' : tarih(b.teslim)}</div></div>${!b.teslimEdildi && P.ayar.tarihDegistir ? `<button class="btn" id="tarihDegis">${(P.istekler || []).some((i) => i.tur === 'teslim-tarihi' && i.bolum === d.bolum && ['yeni', 'ortak', 'karsi'].includes(i.durum)) ? 'Tarih isteğiniz iletildi' : 'Tarihi değiştir'}</button>` : ''}</div></div>
        <div class="ozet-orta"><div class="sayilar">${kutu('toplam', 'Toplam plan')}${kutu('gon', 'Onayınızı bekliyor')}${c.oniz ? kutu('oniz', 'Önizlemede') : ''}${kutu('ok', 'Onaylandı')}${kutu('rev', 'Revizede')}${kutu('eks', 'Eksik')}${kutu('kalan', "Animasal'da")}</div>${bildirimPaneli()}</div>
        <div class="cubuk" aria-hidden="true">${parca(c.ok, '--ok')}${parca(c.gon, '--gon')}${parca(c.oniz, '--oniz')}${parca(c.rev, '--rev')}${parca(c.eks, '--eks')}${parca(c.kalan, '--sira-z')}</div>
        ${d.sayfaAyar?.formAcik && !d.sayfaAyar?.kurulum ? '<div class="form-hatir">Animasal sizinle çalışma düzenini kurmak için birkaç soru soruyor. <button class="btn ana" id="formAc">Soruları yanıtla</button></div>' : ''}
        ${P.ayar.tahminAcik && b.tahmin ? `<div class="tahmin">Animasal'ın tahmini: bütün planlar <b>${tarih(b.tahmin)}</b> gönderilmiş olacak.</div>` : ''}
      </div>
      <div class="kart" style="margin-top:16px;overflow:hidden"><div class="arac">
        <div class="gorunum"><button class="gbtn" data-g="plan" aria-pressed="${d.gorunum === 'plan'}">Bölüm planları</button><button class="gbtn" data-g="tanitim" aria-pressed="${d.gorunum === 'tanitim'}">Tanıtım</button></div>
        <input id="ara" type="search" placeholder="Plan no ya da açıklama ara" value="${esc(d.ara)}">
        <span class="acil-say">Acil: <b>${acil}</b> / ${P.ayar.acilSinir}</span>
        ${d.sayfaAyar?.briefYaz && d.gorunum !== 'tanitim' ? '<button class="btn" id="planEkle" title="Yeni planları bir listeye yazın: numaralar sırayla kendiliğinden gelir, Enter yeni satır açar; bitince Onayla ve gönder. Görüntüleri her zamanki gibi WeTransfer linkiyle gönderin.">+ Plan ekle</button>' : ''}
        <button class="btn ana" id="kalanlar" ${c.gon ? '' : 'disabled'}>Kalanları onayla (${c.gon})</button></div>
        ${d.gorunum !== 'tanitim' ? taslakSeridi() : ''}
        ${d.secili.size ? `<div class="secim-serit" role="region" aria-label="Seçilen planlar"><b>${d.secili.size} plan seçildi</b><button class="btn ana" id="topOk">Onayla</button><button class="btn" id="topRev">Revize</button><button class="btn" id="topEks">Eksik</button><button class="btn" id="secKaldir">Seçimi kaldır</button></div>` : ''}
        <div class="tablo-kap"><table><thead><tr><th class="sec">${gorSec.length ? `<input type="checkbox" id="hepsiSec" ${gorSec.every((p) => d.secili.has(p.id)) ? 'checked' : ''} aria-label="Listedekilerin hepsini seç">` : ''}</th><th>Plan</th><th>Açıklama</th><th>Durum</th>${P.ayar.tahminAcik ? '<th>Tahmini</th>' : ''}<th>Acil</th><th>Kararınız</th></tr></thead><tbody>
        ${d.gorunum !== 'tanitim' ? taslaklar().filter((t) => !t.plan).map((t) => `<tr class="taslak-satir"><td class="sec"></td><td class="no">${esc(t.no)}</td><td class="acik">${esc(t.aciklama)}<span class="pmusteri taslak-et">Yeni plan · listede, henüz gönderilmedi</span></td><td><span class="durum taslak-durum">Gönderilmedi</span></td><td colspan="${sutun - 4}"><button class="btn kucuk" data-tduzno="${esc(t.no)}">Düzenle</button><button class="btn kucuk" data-tsilno="${esc(t.no)}" title="Bu planı listeden siler; Animasal'a hiçbir şey gitmez">Sil</button></td></tr>`).join('') : ''}
        ${d.gorunum !== 'tanitim' ? (d.proje?.istekler || []).filter((i) => i.tur === 'brief' && !i.plan && (i.bolum ?? null) === (d.bolum ?? null) && ['yeni', 'isleniyor'].includes(i.durum) && !planlar().some((p) => noSayi(p.no) === noSayi(i.veri?.no))).map((i) => `<tr class="taslak-satir gonderildi"><td class="sec"></td><td class="no">${esc(i.veri?.no || '')}</td><td class="acik">${esc(i.veri?.aciklama || '')}<span class="pmusteri">Yeni plan · Animasal'a iletiliyor, birazdan listeye girer</span></td><td><span class="durum taslak-durum">İletiliyor</span></td><td colspan="${sutun - 4}"></td></tr>`).join('') : ''}
        ${gor.map(satir).join('') || (taslaklar().some((t) => !t.plan) && d.gorunum !== 'tanitim' ? '' : `<tr><td colspan="${sutun}" class="gizli-not">Plan yok.</td></tr>`)}
        ${okListe.length ? `<tr class="ok-baslik"><td colspan="${sutun}"><button id="okAcKapa" aria-expanded="${d.okAcik}">${d.okAcik ? '▾' : '▸'} Onaylanan planlar (${okListe.length})</button><small class="gizli-not"> · fikriniz değişirse "Revize iste" ile onayı geri alabilirsiniz</small></td></tr>${d.okAcik ? okListe.map(satir).join('') : ''}` : ''}
        </tbody></table></div></div>
    </section>
    <aside class="yan">
      <div class="kart"><h2>Ortak kararlar</h2>${ortak.length ? ortak.map((i) => `<div class="istek"><b>${i.durum === 'ortak' ? "Animasal'ın cevabı bekleniyor" : 'Animasal karşı öneri yaptı'}</b><div>${esc(i.tur === 'acil' ? 'Acil isteği' : 'Teslim tarihi: ' + tarih(i.veri?.tarih))}</div>${i.durum === 'karsi' ? `<div>${esc(i.cevap?.metin || '')}</div><div class="satir"><button class="btn" data-ik="0" data-id="${i.id}">Kabul etmiyorum</button><button class="btn ana" data-ik="1" data-id="${i.id}">Kabul et</button></div>` : ''}</div>`).join('') : `<div class="gizli-not">Acil sınırı (${P.ayar.acilSinir}) üstü ve erken teslim tarihi Animasal'la birlikte kararlaştırılır.</div>`}</div>
      <div class="kart"><h2>${d.gorunum === 'tanitim' ? 'Tanıtım linkleri' : 'Bölüm linkleri'} <small class="vfx">VFX IN</small></h2><div class="gizli-not">WeTransfer linkini yapıştırın; planlar Animasal'da kendiliğinden oluşur.</div>
        <form class="linkgir" id="linkForm"><input id="linkGir" placeholder="https://we.tl/…" aria-label="WeTransfer linki"><button class="btn">Ekle</button></form>
        ${yeniUstte(bekleyenLinkler(b, d.gorunum === 'tanitim'), (l) => l.zaman).map((l) => `<div class="link ${l.durum === 'red' ? 'link-red' : 'link-bekliyor'}"><code>${esc(l.link)}</code><small>${tarih(l.zaman)} · ${l.durum === 'red' ? `okunamadı${l.not ? ': ' + esc(l.not) : ''}` : "Animasal'a iletiliyor…"}</small>${l.durum !== 'red' && d.sayfaAyar?.briefYaz && d.gorunum !== 'tanitim' ? '<button class="btn kucuk" data-linkbrief="1" title="Bu linkteki planların açıklamalarını şimdi yazın; Animasal\'a iletilir.">✎ Açıklamaları yaz</button>' : ''}</div>`).join('')}
        ${(() => {
          const pl = [...((d.gorunum === 'tanitim' ? b.tanitimLinkleri : b.linkler) || [])].sort((x, y) => (Date.parse(x.zaman) || 0) - (Date.parse(y.zaman) || 0)).map((l, i) => ({ ...l, n: i + 1 }))
          return linkKutusu('in', pl.reverse().map((l) => ({ ...l, etiket: '#' + iki(l.n) })), (l) => `${l.dosya} dosya`, '')
        })()}</div>
      ${(() => {
        return `<div class="kart"><h2>Animasal teslimleri <small class="vfx">VFX OUT</small></h2>${linkKutusu('out', teslimListesi(), teslimAlti, 'Henüz teslim linki yok.', true)}</div>`
      })()}
      ${referansKarti()}
    </aside></div>
  </main>
  <aside class="mesaj-panel" id="mesajPanel" data-kapali="${d.mpKapali}"><div class="mp-bas"><h2>Animasal ile mesajlar</h2><span class="mp-rozet" ${d.mpKapali && d.okunmamis ? '' : 'hidden'}>${d.okunmamis || 0}</span><button class="btn" id="mpSes" title="${d.ses ? 'Ses açık · kapatmak için basın' : 'Ses kapalı · açmak için basın'}">${d.ses ? '🔔' : '🔕'}</button><button class="btn" id="mpAcKapa">${d.mpKapali ? 'Mesajlar' : 'Daralt'}</button></div>
    <div class="mp-govde" id="mpGovde">${(P.mesajlar || []).map((m) => `<div class="balon ${m.taraf === 'animasal' ? 'biz' : 'siz'}">${m.plan ? `<span class="plan-et">${esc(planNoOf(m.plan) || m.plan)}</span>` : ''}<span>${esc(m.metin)}</span><small>${esc(m.ad)} · ${tarih(m.zaman)}${m.taraf === 'animasal' ? '' : m.okundu ? ' · ✓✓ Görüldü ' + tarih(m.okundu) : ' · ✓ Gönderildi'}</small></div>`).join('')}</div>
    <div class="mp-kim">Yazan: <input id="mpKim" placeholder="adınız" value="${esc(al('pp-kim') || '')}"> <span>(ortak hesapta ayırmak için)</span></div>
    <form class="mp-yaz" id="mpForm"><textarea id="mpMetin" placeholder="${d.mpPlan ? esc(planNoOf(d.mpPlan) || d.mpPlan) + ' hakkında yazın…' : 'Mesaj yazın…'} (Enter gönderir, Shift+Enter yeni satır)"></textarea><button class="btn ana">Gönder</button></form></aside>`
  document.body.classList.toggle('mp-acik', !d.mpKapali)
  baglantilar()
  yazilariKoy(korunan)
}

// Seçilen planlara aynı karar (13.11, Aytaç: çoklu seçim). Revize / eksikte tek not hepsine gider.
function onizOnayla(pid) {
  const p = planlar().find((x) => x.id === pid)
  const k = pencere(`<h3>${esc(String(p?.no || '').split(' ')[0])} · önizlemeden onayla</h3><div>Bu planın teslim dosyası henüz gönderilmedi; önizlemeye (sıkıştırılmış kopya) bakarak onaylıyorsunuz. Plan “Onaylandı · önizlemeden” görünür. Teslim dosyası gelince bir sorun görürseniz yine “Revize iste” diyebilirsiniz.</div><div class="satir"><button class="btn" data-v>Vazgeç</button><button class="btn ana" data-e>Önizlemeden onayla</button></div>`)
  k.querySelector('[data-v]').onclick = () => k.remove()
  k.querySelector('[data-e]').onclick = async () => { k.remove(); if (await istek('karar', { karar: 'ok', onizleme: true }, pid)) tost('Önizlemeden onaylandı') }
}
async function topluKarar(karar) {
  const idler = [...d.secili]
  if (!idler.length) return
  const ad = { ok: 'Onayla', rev: 'Revize', eks: 'Eksik' }[karar]
  const k = pencere(`<h3>${idler.length} plan · ${ad}</h3>${karar === 'rev' ? revizeMaskot() : ''}${karar === 'ok' ? `<div>Seçilen <b>${idler.length} plan</b> ONAYLANDI olacak.</div>` : `<label>${karar === 'rev' ? 'Ne düzeltilecek? (bütün seçilenlere gider)' : 'Ne eksik? (bütün seçilenlere gider)'}<textarea id="topNot" rows="3"${karar === 'rev' ? ' data-revkutu' : ''}></textarea></label>`}
    <div class="satir"><button class="btn" data-v>Vazgeç</button><button class="btn ana" data-e>${idler.length} plana uygula</button></div>`)
  k.querySelector('[data-v]').onclick = () => k.remove()
  k.querySelector('[data-e]').onclick = async () => {
    const not = k.querySelector('#topNot')?.value.trim() || ''
    k.remove()
    let hata = 0
    for (const id of idler) {
      const r = await sb.rpc('musteri_istek', { p_pid: d.pid, p_bolum: d.bolum, p_plan: id, p_tur: 'karar', p_veri: { karar, ...(not ? { not } : {}) }, p_kim: al('pp-kim') || null })
      if (r.error) hata++
    }
    d.secili.clear()
    await yukle()
    tost(hata ? `${idler.length - hata} plan iletildi, ${hata} plan iletilemedi` : `${idler.length} plan ${({ ok: 'onaylandı', rev: 'revizeye gönderildi', eks: 'eksik bildirildi' })[karar]}`)
  }
}

function sesSecimi() {
  const sec = () => (!d.ses ? 'kapali' : d.sesSet)
  const satir = (k, ad, acik) => `<div class="satir" style="align-items:center;gap:8px;margin:6px 0"><button class="btn${sec() === k ? ' ana' : ''}" data-sset="${k}" style="min-width:110px">${sec() === k ? '✓ ' : ''}${ad}</button><span class="gizli-not" style="flex:1">${acik}</span>${k === 'kapali' ? '' : `<button class="btn kucuk" data-dinle="${k}|mesaj">▶ Mesaj</button><button class="btn kucuk" data-dinle="${k}|soru">▶ Soru</button><button class="btn kucuk" data-dinle="${k}|teslim">▶ Teslim</button>`}</div>`
  const k = pencere(`<h3>Ses ve animasyon</h3><h3 style="font-size:14px;margin:6px 0 0">Uyarı sesi</h3><div class="gizli-not">Animasal mesaj yazınca, bir plan için soru sorunca ve teslim linki gönderince çalar. Seçim bu tarayıcıda saklanır. Tarayıcı, sayfaya bir kez tıklanmadan ses çaldırmaz; sekme uzun süre arkadaysa gecikebilir. Kesin haber için “Bildirimleri aç”.</div>
    ${satir('kapali', 'Kapalı', 'Hiç ses çalmaz.')}${satir('hafif', 'Hafif', 'Kısa, yumuşak sesler.')}${satir('belirgin', 'Belirgin', 'Daha yüksek ve tekrarlı; soru sorulunca zil iki kez çalar.')}
    <h3 style="margin-top:14px">Animasyonlar</h3><div class="satir" style="align-items:center;gap:8px;margin:6px 0"><button class="btn${al('pp-maskot') !== '0' ? ' ana' : ''}" data-mask="1" style="min-width:110px">${al('pp-maskot') !== '0' ? '✓ ' : ''}Açık</button><button class="btn${al('pp-maskot') === '0' ? ' ana' : ''}" data-mask="0" style="min-width:110px">${al('pp-maskot') === '0' ? '✓ ' : ''}Kapalı</button><span class="gizli-not" style="flex:1">Girişte, yüklenirken, link gönderince ve bütün planlar onaylanınca kısa, sessiz ahtapot animasyonu.</span></div>
    <div class="satir"><button class="btn" data-v>Kapat</button></div>`)
  k.querySelector('[data-v]').onclick = () => k.remove()
  k.querySelectorAll('[data-mask]').forEach((x) => (x.onclick = () => { sakla('pp-maskot', x.dataset.mask); tost(x.dataset.mask === '1' ? 'Animasyonlar açık.' : 'Animasyonlar kapalı.'); k.remove(); ciz() }))
  k.querySelectorAll('[data-dinle]').forEach((x) => (x.onclick = () => { const [set, tur] = x.dataset.dinle.split('|'); ses(tur, true, set) }))
  k.querySelectorAll('[data-sset]').forEach((x) => (x.onclick = () => {
    const v = x.dataset.sset
    d.ses = v !== 'kapali'; sakla('pp-ses', d.ses ? '1' : '0')
    if (d.ses) { d.sesSet = v; sakla('pp-ses-set', v); ses('soru', true) }
    tost(v === 'kapali' ? 'Ses kapalı.' : v === 'belirgin' ? 'Ses: belirgin.' : 'Ses: hafif.')
    k.remove(); ciz()
  }))
}
function pencere(html) { const k = document.createElement('div'); k.className = 'perde'; k.innerHTML = `<div class="pencere">${html}</div>`; k.onclick = (e) => { if (e.target === k) k.remove() }; document.body.appendChild(k); return k }
// 29.11 render önizlemesi: kısa süreli imzalı link (yalnızca bu projenin post prod hesabı) → izleyici.js
async function izleAc(pid) {
  const o = d.onizlemeler?.get(pid), p = planlar().find((x) => x.id === pid)
  if (!o || !p) return
  // 17.12: aynı önizlemeye bir gün aynı link (tarayıcı önbelleğinden gelsin, her açılışta yeniden inmesin);
  // Animasal önizlemeyi yenileyince (o.zaman değişir) yeni link alınır.
  const dosyalar = []
  let kayit = {}
  try { kayit = JSON.parse(al('pp-oniz-link') || '{}') } catch {}
  for (const k of Object.keys(kayit)) if (kayit[k].bitis < Date.now()) delete kayit[k]
  for (const f of o.dosyalar || []) {
    const anahtar = f.yol + '|' + (o.zaman || '')
    let url = kayit[anahtar]?.url
    if (!url) {
      const r = await sb.storage.from('onizleme').createSignedUrl(f.yol, 86400)
      if (r.error) return tost('Önizleme açılamadı: ' + r.error.message)
      url = r.data.signedUrl
      kayit[anahtar] = { url, bitis: Date.now() + 23 * 3600e3 }
    }
    dosyalar.push({ ...f, url })
  }
  sakla('pp-oniz-link', JSON.stringify(kayit))
  const s = gorunenDurum(p)
  const no = String(p.no).split(' ')[0]
  // 04.12 (Aytaç: "çizim istediğimizde plan render edilmemiş olsa bile post prod'a bir izleme gitmeli"): Animasal çizerek göstermenizi
  // istediyse plate'in küçük kopyası açılır; Onayla / Revize yok, yalnızca "Çizimi gönder" (plan revize olmaz, çizim Animasal'a işaret olarak düşer)
  // kaynak SQL'den (postprod-cizim.sql); çalıştırılmamışsa dosya kaydındaki plate işareti (plate kopyasında hiçbir zaman Revize / Onayla çıkmasın)
  if (o.kaynak === 'plate' || (o.dosyalar || []).some((f) => f.plate)) {
    return window.ppIzle({
      baslik: `${no} · ${p.aciklama || ''} · ham görüntü (plate)`,
      dosyalar,
      ayarAnahtar: 'pp-916-' + d.pid,
      gonderEtiket: 'Çizimi gönder · bu kare',
      notIpucu: 'Nerede, ne yapılsın? Kısa not yazın; kareye çizerek gösterin',
      notZorunlu: 'Önce kısa bir not yazın (ör. "bu tabela silinecek")',
      gonderAciklama: 'Bu, Animasal’ın sizden çizerek göstermenizi istediği ham görüntünün küçük bir kopyası (render değil). “Çizimi gönder”: çiziminiz ve notunuz o kareyle Animasal’a gider; planın durumu değişmez. Birden çok kareye ayrı ayrı gönderebilirsiniz. Kapat: hiçbir şey gönderilmez.',
      onRevize: async (not, isaret) => {
        const r = await istek('isaret', { not, isaret }, pid)
        if (!r) return false
        await sb.rpc('musteri_mesaj', { p_pid: d.pid, p_metin: `✏ ${no}: kareye çizerek gösterdik (kare ${isaret.kare}) · ${not}`, p_bolum: d.bolum, p_plan: pid, p_kim: al('pp-kim') || null })
        await yukle()
        tost('Çizim Animasal’a gönderildi (kare ' + isaret.kare + ')')
        return true
      },
      onOnay: null
    })
  }
  window.ppIzle({
    baslik: `${no} · ${p.aciklama || ''} · önizleme ${onizlemeTarihi(pid)}${onizlemeEski(pid) ? ' · REVİZEDEN ÖNCEKİ (yeni hali henüz gelmedi)' : ''} (teslim dosyası değil, sıkıştırılmış kopya)`,
    dosyalar,
    ayarAnahtar: 'pp-916-' + d.pid,
    onRevize: async (not, isaret) => { const r = await istek('karar', { karar: 'rev', not, isaret }, pid); if (r) tost('Revize gönderildi (kare ' + isaret.kare + ')'); return !!r },
    onOnay: kararAcik(p, s) || onizOnayAcik(p, s) ? async () => { const on = !kararAcik(p, s); const r = await istek('karar', { karar: 'ok', ...(on ? { onizleme: true } : {}) }, pid); if (r) tost(on ? 'Önizlemeden onaylandı' : 'Onaylandı'); return !!r } : null
  })
}
function baglantilar() {
  document.querySelectorAll('[data-gecmis]').forEach((x) => { x.onclick = () => gecmisAc(x.dataset.gecmis) })
  document.querySelectorAll('[data-revler]').forEach((x) => { x.onclick = (e) => { e.stopPropagation(); revizelerAc(x.dataset.revler) } })
  document.querySelectorAll('[data-brief]').forEach((x) => { x.onclick = () => briefAc(x.dataset.brief, null, 'degistir') })
  document.querySelectorAll('[data-duzelt]').forEach((x) => { x.onclick = () => briefAc(x.dataset.duzelt, null, 'duzelt') })
  if ($('#planEkle')) $('#planEkle').onclick = () => planListesiAc()
  document.querySelectorAll('[data-linkbrief]').forEach((x) => { x.onclick = () => planListesiAc() })
  if ($('#ppTur')) $('#ppTur').onclick = () => turBaslat()
  turKendiliginden()
  document.querySelectorAll('[data-tduzno]').forEach((x) => { x.onclick = () => planListesiAc(x.dataset.tduzno) })
  document.querySelectorAll('[data-tsilno]').forEach((x) => { x.onclick = () => { taslakSil(null, x.dataset.tsilno); ciz(); tost(`${x.dataset.tsilno} listeden silindi; Animasal'a hiçbir şey gitmedi.`) } })
  if ($('#taslakGor')) $('#taslakGor').onclick = () => taslakListesi()
  document.querySelectorAll('[data-tsilp]').forEach((x) => { x.onclick = () => { const t = taslakOf(x.dataset.tsilp); if (t) { taslakSil(t.plan, t.no); ciz(); tost("Listeden silindi; Animasal'a hiçbir şey gitmedi.") } } })
  document.querySelectorAll('[data-plansil]').forEach((x) => { x.onclick = () => planSilAc(x.dataset.plansil) })
  if ($('#taslakGonder')) $('#taslakGonder').onclick = () => taslakGonder()
  if ($('#formAc')) $('#formAc').onclick = () => formAc()
  document.querySelectorAll('[data-izle]').forEach((x) => { x.onclick = () => izleAc(x.dataset.izle) })
  $('#proje').onchange = (e) => { d.pid = e.target.value; d.bolum = null; yukle(); nabiz() }
  $('#cikis').onclick = async () => { await sb.auth.signOut(); location.reload() }
  if ($('#ppPush')) $('#ppPush').onclick = () => pushDugme()
  if ($('#ppTelefon')) $('#ppTelefon').onclick = () => telefonPenceresi()
  $('#ara').oninput = (e) => { d.ara = e.target.value; ciz(); $('#ara').focus(); $('#ara').setSelectionRange(d.ara.length, d.ara.length) }
  $('#mpKim').onchange = (e) => { sakla('pp-kim', e.target.value.trim()); nabiz() }
  const sesDegistir = () => { d.ses = !d.ses; sakla('pp-ses', d.ses ? '1' : '0'); if (d.ses) { ses('soru', true); tost('Ses açık: Animasal soru sorunca bu ses çalar. Mesajda ve teslim linkinde daha kısa sesler.') } else tost('Ses kapalı.'); ciz() }
  $('#mpSes').onclick = sesDegistir
  if ($('#ppSes')) $('#ppSes').onclick = sesSecimi
  $('#mpAcKapa').onclick = () => { d.mpKapali = !d.mpKapali; if (!d.mpKapali) { d.okunmamis = 0; okunduBildir() } sakla('pp-mesaj-kapali', d.mpKapali ? '1' : '0'); ciz() }
  $('#mpMetin').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#mpForm').requestSubmit() } }
  $('#mpForm').onsubmit = async (e) => { e.preventDefault(); const v = $('#mpMetin').value.trim(); if (!v) return
    const r = await sb.rpc('musteri_mesaj', { p_pid: d.pid, p_metin: v, p_bolum: d.bolum, p_plan: d.mpPlan, p_kim: al('pp-kim') || null })
    if (r.error) return tost('Gönderilemedi: ' + r.error.message)
    $('#mpMetin').value = '' // gönderildi: yeniden çizimde geri konmasın
    d.mpPlan = null; yukle() }
  $('#linkForm').onsubmit = async (e) => { e.preventDefault(); const v = $('#linkGir').value.trim()
    if (!/we\.tl|wetransfer\.com/i.test(v)) return tost('Şimdilik yalnızca WeTransfer linki okunabiliyor. Başka servis için linki mesajla gönderin.')
    if (referansMesajlari().some((m) => linkSade(refLinkOf(m)) === linkSade(v))) return tost('Bu linki Referans videosu olarak göndermiştiniz. Plan görüntüsüyse aşağıdaki listede "Plan linkiydi · Bölüm linklerine taşı"ya basın.')
    // listede hemen "iletiliyor…" diye görünür; kutu boşalır (olmazsa yazı geri gelir)
    const y = { link: v, tanitim: d.gorunum === 'tanitim', bolum: d.bolum, pid: d.pid, zaman: new Date().toISOString() }
    d.yerelLinkler.push(y); $('#linkGir').value = ''; ciz()
    if (await istek('link', { link: v, tanitim: y.tanitim })) { tost("Link eklendi · Animasal'a iletiliyor"); maskotOyna('link', 'Linkiniz bize ulaştı, planlar birazdan hazır 👍') }
    else { d.yerelLinkler = d.yerelLinkler.filter((x) => x !== y); ciz(); if ($('#linkGir')) $('#linkGir').value = v } }
  if ($('#refAc')) $('#refAc').onclick = () => { d.refAcik = true; d.refOnay = false; ciz(); setTimeout(() => $('#refLink')?.focus(), 0) }
  if ($('#refVazgec')) $('#refVazgec').onclick = () => { d.refAcik = false; d.refOnay = false; $('#refLink').value = ''; $('#refNot').value = ''; ciz() }
  if ($('#refOnay')) $('#refOnay').onchange = (e) => { d.refOnay = e.target.checked; $('#refGonder').disabled = !d.refOnay }
  document.querySelectorAll('.ref-gonderilen').forEach((x) => (x.ontoggle = () => { d.refListe = x.open }))
  if ($('#refForm')) $('#refForm').onsubmit = async (e) => { e.preventDefault()
    const v = $('#refLink').value.trim(), not = ($('#refNot')?.value || '').trim()
    if (!d.refOnay) return tost('Önce yalnızca referans video olduğunu onaylayın.')
    if (!/^https?:\/\/\S+$/i.test(v)) return tost('Linki yapıştırın (https:// ile başlamalı).')
    if (bolumLinkleriSade().has(linkSade(v))) return tost('Bu link Bölüm linklerine zaten eklenmiş; plan görüntüsü olarak işleniyor. Referans olarak gönderilmedi.')
    const b = (d.proje.bolumler || []).find((x) => x.no === d.bolum)
    const metin = `${REF_ON}${b ? ' (' + (b.ad || 'Bölüm ' + b.no) + ')' : ''}: ${v}${not ? '\n' + not : ''}`
    const r = await sb.rpc('musteri_mesaj', { p_pid: d.pid, p_metin: metin, p_bolum: d.bolum, p_plan: null, p_kim: al('pp-kim') || null })
    if (r.error) return tost('Gönderilemedi: ' + r.error.message)
    $('#refLink').value = ''; $('#refNot').value = ''
    d.refAcik = false; d.refOnay = false
    tost("Referans linki Animasal'a gönderildi; plan açılmadı"); yukle() }
  document.querySelectorAll('[data-reftasi]').forEach((x) => (x.onclick = () => {
    const link = x.dataset.reftasi
    const k = pencere(`<h3>Bu link plan görüntüsü müydü?</h3><div class="etki"><code>${esc(link)}</code><br>Bölüm linklerine eklenir: Animasal'da bu linkteki görüntülerden planlar oluşur. Animasal'a ayrıca "referans değil, plan linki" diye mesaj gider. Referans olarak gönderdiğiniz kayıt yerinde kalır.</div><div class="satir"><button class="btn" data-v>Vazgeç</button><button class="btn ana" data-e>Bölüm linklerine taşı</button></div>`)
    k.querySelector('[data-v]').onclick = () => k.remove()
    k.querySelector('[data-e]').onclick = async () => {
      k.remove()
      if (!/we\.tl|wetransfer\.com/i.test(link)) return tost('Bu WeTransfer linki değil; Bölüm linklerine eklenemez. Animasal\'a mesajla yazın.')
      const y = { link, tanitim: d.gorunum === 'tanitim', bolum: d.bolum, pid: d.pid, zaman: new Date().toISOString() }
      d.yerelLinkler.push(y); ciz()
      if (await istek('link', { link, tanitim: y.tanitim })) {
        await sb.rpc('musteri_mesaj', { p_pid: d.pid, p_metin: '↪ Referans olarak gönderdiğimiz link aslında plan görüntüsü; Bölüm linklerine taşıdık: ' + link, p_bolum: d.bolum, p_plan: null, p_kim: al('pp-kim') || null })
        tost("Link Bölüm linklerine taşındı · Animasal'a iletiliyor"); yukle()
      } else { d.yerelLinkler = d.yerelLinkler.filter((z) => z !== y); ciz() }
    }
  }))
  if ($('#tarihDegis')) $('#tarihDegis').onclick = () => {
    const b = (d.proje.bolumler || []).find((x) => x.no === d.bolum) || {}
    const yerel = (t) => { const z = t ? new Date(t) : new Date(Date.now() + 2 * 864e5); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 16) }
    const k = pencere(`<h3>Teslim tarihini değiştir</h3><label>Yeni teslim tarihi<input type="datetime-local" id="ttYeni" value="${yerel(b.teslim)}"></label>
      <div class="etki">${d.proje.ayar.tahminAcik && b.tahmin ? `Animasal'ın tahmini: <b>${tarih(b.tahmin)}</b>. Bundan erken bir tarih Animasal'ın onayına gider.` : "Yeni tarih Animasal'ın onayına gider; onaylanınca burada görünür."}</div>
      <div class="satir"><button class="btn" data-v>Vazgeç</button><button class="btn ana" data-e>İste</button></div>`)
    k.querySelector('[data-v]').onclick = () => k.remove()
    k.querySelector('[data-e]').onclick = async () => {
      const v = k.querySelector('#ttYeni').value
      if (!v) return tost('Tarih seçin')
      k.remove()
      const r = await istek('teslim-tarihi', { tarih: v })
      if (r) tost(r.ortak ? "Tarih isteğiniz Animasal'ın onayına gönderildi" : 'Teslim tarihi değiştirildi · Animasal’a iletildi')
    }
  }
  // çoklu seçim (üstteki "hepsini seç" yalnızca üst listedekileri seçer, onaylananları değil)
  document.querySelectorAll('[data-sec]').forEach((x) => (x.onchange = () => { x.checked ? d.secili.add(x.dataset.sec) : d.secili.delete(x.dataset.sec); ciz() }))
  if ($('#hepsiSec')) $('#hepsiSec').onchange = (e) => { for (const id of d.ustSecilebilir || []) e.target.checked ? d.secili.add(id) : d.secili.delete(id); ciz() }
  if ($('#secKaldir')) $('#secKaldir').onclick = () => { d.secili.clear(); ciz() }
  if ($('#topOk')) $('#topOk').onclick = () => topluKarar('ok')
  if ($('#topRev')) $('#topRev').onclick = () => topluKarar('rev')
  if ($('#topEks')) $('#topEks').onclick = () => topluKarar('eks')
  if ($('#okAcKapa')) $('#okAcKapa').onclick = () => { d.okAcik = !d.okAcik; ciz() }
  document.querySelectorAll('[data-tik]').forEach((x) => x.addEventListener('click', () => { tiklandi(x.dataset.tik); setTimeout(ciz, 50) }))
  document.querySelectorAll('[data-indac]').forEach((x) => (x.onclick = () => { d.indAcik = { ...(d.indAcik || {}), [x.dataset.indac]: !d.indAcik?.[x.dataset.indac] }; ciz() }))
  document.querySelectorAll('[data-indir]').forEach((x) => (x.onchange = () => { const t = d.gorunenLinkler[x.dataset.indir]; if (t) indirildiYap(t, x.checked) }))
  document.querySelectorAll('[data-gericek]').forEach((x) => (x.onclick = async () => {
    x.disabled = true
    const r = await istek('istek-iptal', { istek: +x.dataset.gericek }, x.dataset.p)
    if (r) tost(r.ok ? "Geri çekildi; Animasal'a gitmedi" : 'Geri çekilemedi: Animasal kararınızı işlemeye başlamış. "Revizeyi geri al" ya da mesajla yazın.')
  }))
  document.querySelectorAll('[data-geri]').forEach((x) => (x.onclick = () => {
    const p = planlar().find((y) => y.id === x.dataset.geri)
    const no = esc(String(p?.no || '').split(' ')[0])
    const k = pencere(`<h3>${no} · revizeyi geri al</h3><div>Revize yanlışlıkla mı verildi? İstek Animasal'a iletilir: revize üzerinde henüz çalışılmadıysa plan eski haline (gönderildi / onaylandı) döner. Çalışılmaya başlandıysa geri alınmaz, Animasal size döner.</div><div class="satir"><button class="btn" data-v>Vazgeç</button><button class="btn ana" data-e>Revizeyi geri al</button></div>`)
    k.querySelector('[data-e]').onclick = async () => { k.remove(); if (await istek('revize-iptal', {}, p.id)) tost("Animasal'a iletildi") }
  }))
  $('#kalanlar').onclick = () => { const n = sayac().gon; const k = pencere(`<h3>Kalanları onayla</h3><div>Onayınızı bekleyen <b>${n} plan</b> ONAYLANDI olacak. Revize ve eksik işaretledikleriniz değişmez.</div><div class="satir"><button class="btn" data-v>Vazgeç</button><button class="btn ana" data-e>${n} planı onayla</button></div>`)
    k.querySelector('[data-v]').onclick = () => k.remove(); k.querySelector('[data-e]').onclick = async () => { k.remove(); if (await istek('kalanlari-onayla', { planlar: planlar().filter((p) => gorunenDurum(p) === 'gon').map((p) => p.id) })) tost(n + ' plan onaylandı') } }
  const bp = $('#ppBildirim')
  if (bp) {
    const l = bildirimler()
    bp.onclick = () => { const son = l[0]?.ms; if (son && son > gorulen()) { sakla('pp-gordu-' + d.pid, String(son)); ciz() } }
    bp.querySelectorAll('[data-bi]').forEach((x) => (x.onclick = (e) => {
      const b = l[+x.dataset.bi]
      if (b?.msj) { d.mpKapali = false; d.okunmamis = 0; sakla('pp-mesaj-kapali', '0') }
      else if (b?.plan) d.ara = String((d.proje.planlar || []).find((p) => p.id === b.plan)?.no || '').split(' ')[0]
      sakla('pp-gordu-' + d.pid, String(l[0]?.ms || 0)); e.stopPropagation(); ciz()
    }))
  }
  document.querySelectorAll('[data-b]').forEach((x) => (x.onclick = () => { d.bolum = +x.dataset.b; sakla('pp-bolum-' + d.pid, d.bolum); d.suzgec = null; d.secili.clear(); ciz() }))
  const eb = document.getElementById('eskiBolum'); if (eb) eb.onchange = () => { if (eb.value === '') return; d.bolum = +eb.value; sakla('pp-bolum-' + d.pid, d.bolum); d.suzgec = null; d.secili.clear(); ciz() }
  document.querySelectorAll('[data-g]').forEach((x) => (x.onclick = () => { d.gorunum = x.dataset.g; d.suzgec = null; d.secili.clear(); ciz() }))
  document.querySelectorAll('[data-s]').forEach((x) => (x.onclick = () => { d.suzgec = d.suzgec === x.dataset.s ? null : x.dataset.s; ciz() }))
  document.querySelectorAll('[data-msj]').forEach((x) => (x.onclick = () => { d.mpPlan = x.dataset.msj; d.mpKapali = false; ciz(); $('#mpMetin').focus() }))
  // 04.12 kırmızı soru barı: plana git (bölümü / tanıtımı açar, satırı ortalar)
  document.querySelectorAll('[data-sorugit]').forEach((x) => (x.onclick = () => {
    const pl = (d.proje?.planlar || []).find((y) => y.id === x.dataset.sorugit)
    if (!pl) return
    d.bolum = pl.bolum; d.gorunum = pl.tanitim ? 'tanitim' : 'plan'; d.suzgec = null; d.ara = ''
    if (pl.anaPlan == null && ['ok', 'ipt'].includes(grupDurum(pl))) d.okAcik = true
    ciz()
    const tr = document.querySelector(`tr[data-plan="${pl.id}"]`)
    if (tr) { tr.scrollIntoView({ block: 'center' }); tr.classList.add('yanip'); setTimeout(() => tr.classList.remove('yanip'), 1600) }
  }))
  document.querySelectorAll('[data-acil]').forEach((x) => (x.onclick = async () => { const acik = x.getAttribute('aria-pressed') !== 'true'
    const r = await istek('acil', { acil: acik }, x.dataset.acil); if (r) tost(r.ortak ? "Acil sınırı doldu: Animasal'la ortak karar isteği gönderildi" : acik ? "Acil yapıldı · Animasal'a iletildi" : 'Acil kaldırıldı') }))
  document.querySelectorAll('[data-ik]').forEach((x) => (x.onclick = async () => { await istek('ortak-cevap', { istek: +x.dataset.id, kabul: x.dataset.ik === '1' }) }))
  document.querySelectorAll('[data-k]').forEach((x) => (x.onclick = async () => {
    if (x.dataset.k === 'ok' && x.dataset.oniz) { onizOnayla(x.dataset.p); return }
    if (x.dataset.k === 'ok') { if (await istek('karar', { karar: 'ok' }, x.dataset.p)) tost('Onaylandı'); return }
    notKutusu(x.dataset.p, x.dataset.k)
  }))
}

// 16.12 (Aytaç onayladı, maket https://claude.ai/artifact/Ug8NH8NuEiErw1UKsPmx6J): plan satırında sağ tık ve ⋯ menüsü.
// Menü o an satırda bulunan (gizlenmiş olanlar dahil) düğmelerden kurulur; her madde o düğmeye basar, kurallar satırla aynı kalır.
// Birden çok plan seçiliyken seçili bir satırda açılırsa yalnızca toplu yapılabilenler çıkar: Onayla / Revize / Eksik, ACİL.
function menuKapat() {
  document.querySelectorAll('.pp-menu').forEach((x) => x.remove())
  document.querySelectorAll('.uc-btn[aria-expanded="true"]').forEach((x) => x.setAttribute('aria-expanded', 'false'))
}
async function topluAcil(idler) {
  const k = pencere(`<h3>${idler.length} plan · ACİL</h3><div>Seçilen <b>${idler.length} plan</b> ACİL işaretlenir ve Animasal'a iletilir. Acil sınırı (${d.proje.ayar.acilSinir}) aşılırsa sınırın üstündekiler için Animasal'la ortak karar isteği gider.</div><div class="satir"><button class="btn" data-v>Vazgeç</button><button class="btn ana" data-e>${idler.length} planı ACİL yap</button></div>`)
  k.querySelector('[data-v]').onclick = () => k.remove()
  k.querySelector('[data-e]').onclick = async () => {
    k.remove()
    let hata = 0, ortak = 0
    for (const id of idler) {
      const r = await sb.rpc('musteri_istek', { p_pid: d.pid, p_bolum: d.bolum, p_plan: id, p_tur: 'acil', p_veri: { acil: true }, p_kim: al('pp-kim') || null })
      if (r.error) hata++; else if (r.data?.ortak) ortak++
    }
    await yukle()
    tost(hata ? `${idler.length - hata} plan ACİL yapıldı, ${hata} plan yapılamadı` : ortak ? `${idler.length - ortak} plan ACİL yapıldı; ${ortak} plan için acil sınırı doldu, Animasal'la ortak karar isteği gönderildi` : `${idler.length} plan ACİL yapıldı · Animasal'a iletildi`)
  }
}
function planMenusu(id, x, y, ucBtn) {
  menuKapat()
  const tr = document.querySelector(`tr[data-plan="${CSS.escape(id)}"]`)
  const pl = planlar().find((p) => p.id === id)
  if (!tr || !pl) return
  const kaynak = (sec) => document.querySelector(`tr[data-plan="${CSS.escape(id)}"] ${sec}`)
  const bas = (sec) => () => { menuKapat(); const el = kaynak(sec); if (el) el.click(); else tost('Bu işlem şu an bu plan için yapılamıyor (plan değişmiş olabilir)') }
  const oge = (simge, ad, sec, ipucu, sinif = '') => ({ simge, ad, is: typeof sec === 'function' ? sec : bas(sec), ipucu, sinif })
  const coklu = d.secili.has(id) && d.secili.size > 1
  let baslik, durumHtml, kararHtml = '', karar = null
  const gruplar = []
  if (coklu) {
    const sec = planlar().filter((p) => d.secili.has(p.id))
    baslik = `${sec.length} plan seçili`
    durumHtml = '<span class="durum ppm-toplu">toplu</span>'
    const kn = sec.filter((p) => gorunenDurum(p) === 'ok' || kararAcik(p)).length
    if (kn) karar = { baslik: `KARAR · seçilen ${kn} plana`, ok: () => { menuKapat(); topluKarar('ok') }, rev: () => { menuKapat(); topluKarar('rev') }, eks: () => { menuKapat(); topluKarar('eks') } }
    const acilHedef = sec.filter((p) => !['ipt', 'ok'].includes(gorunenDurum(p)) && !p.acil).map((p) => p.id)
    if (acilHedef.length) gruplar.push({ ad: 'PLAN', ogeler: [oge('!', `ACİL yap (${acilHedef.length})`, () => { menuKapat(); topluAcil(acilHedef) }, 'Seçilen planlar öne alınsın diye Animasal\'a iletilir')] })
    gruplar.push({ ad: 'SEÇİM', ogeler: [oge('✕', 'Seçimi kaldır', () => { menuKapat(); d.secili.clear(); ciz() }, 'Kutuların işaretini kaldırır; hiçbir şey gönderilmez')] })
  } else {
    const s = gorunenDurum(pl), [dAd, dSinif] = DURUM[s] || DURUM.cal
    baslik = String(pl.no).split(' ')[0]
    durumHtml = `<span class="durum ${dSinif}">${dAd}</span>`
    if (kaynak('[data-k="ok"]')) karar = { baslik: 'KARAR', ok: bas('[data-k="ok"]'), rev: bas('[data-k="rev"]'), eks: bas('[data-k="eks"]') }
    const izle = []
    const iz = kaynak('[data-izle]')
    if (iz) izle.push(/Çizerek/.test(iz.textContent) ? oge('✏', 'Çizerek göster', '[data-izle]', 'Kareye çizip not yazarak gönderirsiniz (plan revize olmaz)') : oge('▶', 'Önizlemeyi izle', '[data-izle]', 'Önizleme açılır; kareye çizip not yazarak revize isteyebilirsiniz'))
    if (s === 'ok' && kaynak('[data-k="rev"]')) izle.push(oge('↺', 'Revize iste (onayı geri al)', '[data-k="rev"]', 'Onay geri alınır, plan revizeye döner'))
    if (kaynak('[data-geri]')) izle.push(oge('↶', 'Revizeyi geri al', '[data-geri]', 'Yanlışlıkla verdiğiniz revizeyi geri almak için Animasal\'a istek gider'))
    if (kaynak('[data-gericek]')) izle.push(oge('↶', 'Kararı geri çek (Animasal\'a gitmesin)', '[data-gericek]', 'Kararınız Animasal\'a işlenmeden geri çekilir'))
    if (izle.length) gruplar.push({ ad: 'İZLE VE DÜZELT', ogeler: izle })
    const ack = []
    const br = kaynak('[data-brief]')
    if (br) ack.push(oge('✎', br.textContent.replace('✎', '').trim(), '[data-brief]', br.title))
    if (kaynak('[data-duzelt]')) ack.push(oge('Aa', 'Yazımı düzelt', '[data-duzelt]', 'Yalnızca yazım yanlışı için: revize olmaz, onay beklemez'))
    if (ack.length) gruplar.push({ ad: 'AÇIKLAMA', ogeler: ack })
    const plan = []
    const ac = kaynak('[data-acil]')
    if (ac) plan.push(oge('!', ac.getAttribute('aria-pressed') === 'true' ? "ACİL'i kaldır" : 'ACİL yap', '[data-acil]', 'Plan öne alınsın diye Animasal\'a iletilir'))
    if (kaynak('.msj-btn[data-msj]')) plan.push(oge('✉', 'Bu plan hakkında yaz', '.msj-btn[data-msj]', 'Sağdaki mesaj kutusu bu plan için açılır'))
    const gc = kaynak('[data-gecmis]')
    if (gc) plan.push(oge('◷', gc.textContent.trim(), '[data-gecmis]', 'Kararlarınızın ve açıklama değişikliklerinin kaydı (yalnızca görüntülenir)'))
    if (plan.length) gruplar.push({ ad: 'PLAN', ogeler: plan })
    if (kaynak('[data-plansil]')) gruplar.push({ ad: '', ogeler: [oge('✕', 'Planı sil…', '[data-plansil]', 'Sorulur; yalnızca bu sayfadan eklenmiş, üzerinde henüz çalışılmamış plan silinir', 'tehlike')] })
  }
  const m = document.createElement('div')
  m.className = 'pp-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', baslik + ' · işlemler'); m.dataset.plan = id
  if (karar) kararHtml = `<div class="ppm-grup"><div class="ppm-baslik">${esc(karar.baslik)}</div><div class="ppm-karar"><button role="menuitem" class="k-ok" data-mk="ok">Onayla</button><button role="menuitem" class="k-rev" data-mk="rev">Revize…</button><button role="menuitem" class="k-eks" data-mk="eks">Eksik…</button></div></div>`
  const tum = gruplar.flatMap((g) => g.ogeler)
  m.innerHTML = `<div class="ppm-ust"><b>${esc(baslik)}</b>${durumHtml}</div>${kararHtml}${gruplar.map((g) => `<div class="ppm-grup">${g.ad ? `<div class="ppm-baslik">${esc(g.ad)}</div>` : ''}${g.ogeler.map((o) => `<button role="menuitem" class="ppm-oge ${o.sinif}" data-mi="${tum.indexOf(o)}" title="${esc(o.ipucu || '')}"><i aria-hidden="true">${esc(o.simge)}</i><span>${esc(o.ad)}</span></button>`).join('')}</div>`).join('')}${!karar && !tum.length ? '<div class="ppm-grup gizli-not" style="padding:10px 12px">Bu plan için şu an yapılacak bir işlem yok.</div>' : ''}`
  m.querySelectorAll('[data-mi]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); tum[+b.dataset.mi].is() }))
  if (karar) m.querySelectorAll('[data-mk]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); karar[b.dataset.mk]() }))
  m.oncontextmenu = (e) => e.preventDefault()
  m.onkeydown = (e) => {
    const l = [...m.querySelectorAll('button')], i = l.indexOf(document.activeElement)
    if (e.key === 'Escape') { e.preventDefault(); menuKapat(); (ucBtn || tr).focus?.() }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]?.focus() }
  }
  document.body.appendChild(m)
  const W = window.innerWidth, H = window.innerHeight, r = m.getBoundingClientRect()
  const sol = ucBtn ? x - r.width : x
  m.style.left = Math.max(8, Math.min(sol, W - r.width - 8)) + 'px'
  m.style.top = (y + r.height > H - 8 ? Math.max(8, (ucBtn ? ucBtn.getBoundingClientRect().top - 4 : y) - r.height) : y) + 'px'
  if (ucBtn) ucBtn.setAttribute('aria-expanded', 'true')
  m.querySelector('button')?.focus({ preventScroll: true })
}
document.addEventListener('contextmenu', (e) => {
  const tr = e.target.closest?.('tr[data-plan]')
  if (!tr || e.target.closest('input,textarea,select,a,.pp-menu') || window.getSelection()?.toString()) return
  e.preventDefault(); planMenusu(tr.dataset.plan, e.clientX, e.clientY)
})
document.addEventListener('click', (e) => {
  const u = e.target.closest?.('[data-uc]')
  if (!u) return
  e.stopPropagation()
  if (document.querySelector('.pp-menu')?.dataset.plan === u.dataset.uc) return menuKapat()
  const r = u.getBoundingClientRect(); planMenusu(u.dataset.uc, r.right, r.bottom + 4, u)
})
document.addEventListener('mousedown', (e) => { if (!e.target.closest?.('.pp-menu,[data-uc]')) menuKapat() }, true)
window.addEventListener('resize', menuKapat)
window.addEventListener('scroll', (e) => { if (!e.target.closest?.('.pp-menu')) menuKapat() }, true)
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.querySelector('.pp-menu')) menuKapat() })

basla()

// Üstte en fazla 5 bölüm: teslim edilmemişlerin hepsi + kalan yere en son teslim edilenler (en az 1); gerisi "Eski bölümler"
function ustBolumler(bolumler, sinir = 5) {
  const sirali = [...(bolumler || [])].sort((a, b) => a.no - b.no)
  const acik = sirali.filter((b) => !b.teslimEdildi)
  const teslim = sirali.filter((b) => b.teslimEdildi)
  const ustSet = new Set([...acik, ...teslim.slice(-Math.max(1, sinir - acik.length))])
  return { ust: sirali.filter((b) => ustSet.has(b)), eski: sirali.filter((b) => !ustSet.has(b)).reverse() }
}

// ---- 14.12: kayıt izi (revize geçmişi), brief yazma, tanışma formu ----
// Kayıt izi Animasal'ın sunucusunda tutulur, değiştirilemez ve silinemez; burada yalnızca görüntülenir.
const IZ_AD = { revize: 'Revize istendi', onay: 'Onaylandı', eksik: 'Eksik dendi', iptal: 'İptal', brief: 'Açıklama', 'plan-ekle': 'Plan eklendi', 'plan-sil': 'Satır silindi', not: 'Not', 'revize-geri-al': 'Revize geri alındı', 'geri-cekildi': 'Karar geri çekildi', durum: 'Durum' }
const planIzi = (pid) => (d.izler || []).filter((z) => z.plan === pid)
// 19.12 (Aytaç: "son önizlemenin tarihi yazsın; revizeden sonra şu an hangisini izliyoruz bilmiyoruz"): önizlemenin yüklendiği an
// ve sizin son revize isteğinizden önce mi sonra mı (revizeden sonra yeni önizleme gelmediyse eskisini izliyorsunuz)
const sonRevizeZamani = (pid) => Math.max(0, ...planIzi(pid).filter((z) => z.tur === 'revize').map((z) => Date.parse(z.zaman) || 0),
  ...(d.proje?.istekler || []).filter((i) => i.tur === 'karar' && i.plan === pid && i.veri?.karar === 'rev' && !['red', 'kapandi'].includes(i.durum)).map((i) => Date.parse(i.zaman) || 0))
const onizlemeEski = (pid) => { const o = d.onizlemeler?.get(pid); const z = Date.parse(o?.zaman || '') || 0; return !!z && sonRevizeZamani(pid) > z }
const onizlemeTarihi = (pid) => { const o = d.onizlemeler?.get(pid); return o?.zaman ? tarih(o.zaman) : '' }
const onizTarihEt = (pid) => { const t = onizlemeTarihi(pid); if (!t) return ''; const e = onizlemeEski(pid)
  return `<span class="oniz-tarih${e ? ' eski' : ''}" title="${e ? 'Bu önizleme son revize isteğinizden ÖNCE yüklendi: revize edilmiş hali henüz gelmedi. Animasal yeni önizleme yükleyince tarih değişir.' : 'Önizlemenin Animasal tarafından yüklendiği an. Yeni sürüm gelince tarih değişir.'}">${e ? 'revizeden önceki · ' : 'son önizleme · '}${esc(t)}</span>` }
const revizeSayisi = (pid) => Math.max(0, planIzi(pid).filter((z) => z.tur === 'revize').length - planIzi(pid).filter((z) => z.tur === 'revize-geri-al').length)
const noSade = (x) => String(x || '').split(' ')[0].toLocaleUpperCase('tr').replace(/^0+(?=\d)/, '')
const sayfadanEklendi = (p) => (d.izler || []).some((z) => z.tur === 'plan-ekle' && (z.bolum ?? null) === (d.bolum ?? null) && noAnahtar(noBicimle(z.no)) === noAnahtar(noBicimle(p.no))) // 15.12: "P001" kaydı ile "001" planı aynı
const planSilIstek = (pid, acik) => (d.proje?.istekler || []).find((i) => i.tur === 'plan-sil' && i.plan === pid && (acik ? ['yeni', 'isleniyor'].includes(i.durum) : true))
function planSilAc(pid) {
  const pl = (d.proje?.planlar || []).find((x) => x.id === pid)
  if (!pl) return
  const k = pencere(`<h3>${esc(String(pl.no).split(' ')[0])} · planı sil</h3>
    <div>“${esc(pl.aciklama || '')}”</div>
    <div class="gizli-not">Bu planı bu sayfadan yanlışlıkla eklediyseniz silin; Animasal'a iletilir, plan listeden kalkar. Üzerinde çalışılmaya başlandıysa ya da görüntüsü geldiyse silinmez, size sebebi yazılır. Silme kayıtta (Geçmiş) görünür.</div>
    <div class="satir"><button class="btn" id="sVaz">Vazgeç</button><button class="btn ana" id="sSil">Evet, planı sil</button></div>`)
  k.querySelector('#sVaz').onclick = () => k.remove()
  k.querySelector('#sSil').onclick = async () => {
    k.querySelector('#sSil').disabled = true
    const r = await sb.rpc('musteri_plan_sil', { p_pid: d.pid, p_bolum: d.bolum, p_plan: pid, p_kim: al('pp-kim') || null })
    if (r.error) { k.querySelector('#sSil').disabled = false; return tost('Silinemedi: ' + (/musteri_plan_sil|PGRST202|function/i.test(r.error.message + (r.error.code || '')) ? 'bu özellik henüz açılmadı, Animasal\'a yazın' : /kapali/.test(r.error.message) ? 'bu projede plan ekleme / silme kapalı' : r.error.message)) }
    k.remove(); tost("✓ Silme isteği Animasal'a iletildi"); yukle()
  }
}
const bekleyenBrief = (pid) => (d.proje?.istekler || []).find((i) => i.tur === 'brief' && i.plan === pid && ['yeni', 'isleniyor', 'ortak', 'karsi'].includes(i.durum))
// 22.12 (Aytaç: "yuvarlak etikete tıklayınca revizenin ne olduğunu görelim"): yalnızca revizeler, yeniden eskiye, notlarıyla
function revizelerAc(pid) {
  const pl = (d.proje?.planlar || []).find((x) => x.id === pid)
  const hepsi = planIzi(pid).filter((z) => z.tur === 'revize' || z.tur === 'revize-geri-al').sort((a, b) => String(a.zaman).localeCompare(String(b.zaman)))
  let n = 0
  const satirlar = hepsi.map((z) => {
    if (z.tur === 'revize-geri-al') return `<div class="gecmis-satir"><b>Revize geri alındı</b><small>${tarih(z.zaman)} · ${esc(z.kim || '')}</small></div>`
    n++
    return `<div class="gecmis-satir"><b>Revize <span class="rev-balon">${n}</span></b><small>${tarih(z.zaman)} · ${esc(z.kim || '')} · ${z.kaynak === 'sheet' ? "sheet'ten" : 'bu sayfadan'}${z.cizim ? ' · kareye çizimli' : ''}</small><div>${z.yeni ? esc(z.yeni) : '<span class="gizli-not">Not yazılmamış.</span>'}</div></div>`
  }).reverse().join('')
  const k = pencere(`<h3>${esc(String(pl?.no || '').split(' ')[0])} · revizeler</h3>
    <div class="gizli-not">${esc(pl?.aciklama || '')}</div>
    <div class="gecmis-liste">${satirlar || '<div class="gizli-not">Kayıt yok.</div>'}</div>
    <div class="satir">${planIzi(pid).length > hepsi.length ? '<button class="btn" id="rGecmis">Bütün geçmiş</button>' : ''}<button class="btn ana" id="rKapat">Kapat</button></div>`)
  k.querySelector('#rKapat').onclick = () => k.remove()
  k.querySelector('#rGecmis')?.addEventListener('click', () => { k.remove(); gecmisAc(pid) })
}
function gecmisAc(pid) {
  const pl = (d.proje?.planlar || []).find((x) => x.id === pid)
  const l = planIzi(pid)
  const k = pencere(`<h3>${esc(String(pl?.no || '').split(' ')[0])} · geçmiş</h3>
    <div class="gizli-not">Bu planla ilgili kararlarınızın ve açıklama değişikliklerinin kaydı. Kayıt Animasal'ın sunucusunda tutulur; değiştirilemez, silinemez.</div>
    <div class="gecmis-liste">${l.map((z) => `<div class="gecmis-satir"><b>${IZ_AD[z.tur] || z.tur}${z.tur === 'revize' ? ` <span class="rev-balon">${l.filter((y) => y.tur === 'revize' && y.zaman <= z.zaman).length}</span>` : ''}</b><small>${tarih(z.zaman)} · ${esc(z.kim || '')} · ${z.kaynak === 'sheet' ? "sheet'ten" : 'bu sayfadan'}${z.cizim ? ' · kareye çizimli' : ''}</small>${z.eski ? `<div class="eski">Önce: ${esc(z.eski)}</div>` : ''}${z.yeni ? `<div>${z.eski ? 'Sonra: ' : ''}${esc(z.yeni)}</div>` : ''}</div>`).join('') || '<div class="gizli-not">Kayıt yok.</div>'}</div>
    <div class="satir"><button class="btn ana" id="gKapat">Kapat</button></div>`)
  k.querySelector('#gKapat').onclick = () => k.remove()
}
// 15.12 (Aytaç: "açıklama yaz kısmında Kaydet ve Değiştir mutlaka olsun"): açıklaması olan planda önce mevcut metin okunur halde
// + "Değiştir"; düzenlemede "Kaydet" ve "Vazgeç". Açıklaması boş planda / yeni planda doğrudan yazma + "Kaydet".
// 15.12 (Aytaç: "yazılan her planda bildirim gitmesin; liste bitince Onayla ve gönder olsun · küçük harfle yazsalar da hepsi büyük harf görünsün"):
// açıklamalar önce bu tarayıcıda TASLAK listesine girer (proje + bölüm başına, sayfa yenilense de kalır); "Onayla ve gönder" hepsini tek seferde
// Animasal'a iletir (Pipeline aynı turda işler: tek özet bildirim). Metin büyük harfe çevrilir (Türkçe: i → İ).
const buyuk = (x) => String(x || '').toLocaleUpperCase('tr')
const taslakAnahtar = () => `pp-taslak-${d.pid}-${d.bolum ?? 'x'}`
const taslaklar = () => { try { return JSON.parse(al(taslakAnahtar()) || '[]') } catch { return [] } }
const taslakYaz = (l) => { try { l.length ? localStorage.setItem(taslakAnahtar(), JSON.stringify(l)) : localStorage.removeItem(taslakAnahtar()) } catch { /* tarayıcı yazmaya izin vermiyor */ } }
const taslakOf = (pid) => taslaklar().find((t) => t.plan === pid)
function taslakEkle(t) {
  const l = taslaklar().filter((x) => (t.plan ? x.plan !== t.plan : !(x.plan == null && x.no === t.no)))
  taslakYaz([...l, { ...t, zaman: new Date().toISOString() }])
}
function taslakSil(plan, no) { taslakYaz(taslaklar().filter((x) => !(plan ? x.plan === plan : x.plan == null && x.no === no))) }
function taslakSeridi() {
  const l = taslaklar()
  if (!l.length || !d.sayfaAyar?.briefYaz) return ''
  return `<div class="taslak-serit" role="region" aria-label="Gönderilmemiş açıklamalar"><b>${l.length} açıklama hazır, henüz gönderilmedi</b><span class="gizli-not">Listeyi bitirince gönderin; Animasal'a tek seferde iletilir.</span><button class="btn" id="taslakGor">Listeyi gör</button><button class="btn ana" id="taslakGonder">Onayla ve gönder (${l.length})</button></div>`
}
function taslakListesi() {
  const l = taslaklar()
  const k = pencere(`<h3>Gönderilmemiş açıklamalar (${l.length})</h3>
    <div class="gizli-not">Bunlar yalnızca bu tarayıcıda duruyor; "Onayla ve gönder" deyince Animasal'a tek seferde iletilir.</div>
    <div class="gecmis-liste">${l.map((t, i) => `<div class="gecmis-satir"><b>${esc(t.plan ? String(t.no || '').split(' ')[0] + (t.duzelt ? ' · yazım düzeltmesi' : ' · açıklama değişikliği') : t.no + ' · yeni plan')}</b>${t.eski ? `<div class="eski">Şu anki: ${esc(t.eski)}</div>` : ''}<div>${esc(t.aciklama)}</div><div class="satir"><button class="btn" data-tduz="${i}">Düzenle</button><button class="btn" data-tsil="${i}">Sil</button></div></div>`).join('') || '<div class="gizli-not">Liste boş.</div>'}</div>
    <div class="satir"><button class="btn" id="tHepsiSil" ${l.length ? '' : 'hidden'}>Hepsini sil</button><button class="btn" id="tKapat">Kapat</button><button class="btn ana" id="tGonder" ${l.length ? '' : 'disabled'}>Onayla ve gönder (${l.length})</button></div>`)
  const $k = (s) => k.querySelector(s)
  $k('#tKapat').onclick = () => k.remove()
  $k('#tGonder').onclick = () => { k.remove(); taslakGonder() }
  $k('#tHepsiSil').onclick = () => { if (!confirm(`${l.length} açıklama silinsin mi? Animasal'a gönderilmemişlerdi; silinince geri gelmez.`)) return; taslakYaz([]); k.remove(); ciz(); tost('Liste silindi; hiçbir şey gönderilmedi.') }
  k.querySelectorAll('[data-tsil]').forEach((b) => { b.onclick = () => { const t = l[+b.dataset.tsil]; taslakSil(t.plan, t.no); k.remove(); ciz(); taslakListesi(); tost(`${String(t.no || '').split(' ')[0]} listeden silindi; Animasal'a hiçbir şey gitmedi.`) } })
  k.querySelectorAll('[data-tduz]').forEach((b) => { b.onclick = () => { const t = l[+b.dataset.tduz]; k.remove(); t.plan ? briefAc(t.plan, t) : planListesiAc(t.no) } })
}
function gonderOnay(l) {
  return new Promise((coz) => {
    const yeni = l.filter((t) => !t.plan).length, deg = l.length - yeni
    const k = pencere(`<h3>Göndermeden önce kontrol ettiniz mi?</h3>
      <div>${yeni ? `<b>${yeni}</b> yeni plan` : ''}${yeni && deg ? ' ve ' : ''}${deg ? `<b>${deg}</b> açıklama değişikliği` : ''} Animasal'a gönderilecek.</div>
      <div class="gecmis-liste">${[...l].sort(siraKarsilastir).map((t) => `<div class="gecmis-satir"><b>${esc(String(t.no || '').split(' ')[0])}${t.plan ? (t.duzelt ? ' · yazım düzeltmesi' : ' · açıklama değişikliği') : ' · yeni'}</b><div>${esc(t.aciklama)}</div></div>`).join('')}</div>
      <div class="gizli-not">Gönderilen yeni plan, üzerinde çalışılmaya başlanmadıysa sonradan “Planı sil” ile silinebilir.</div>
      <div class="satir"><button class="btn" id="oGeri">Geri dön, kontrol edeyim</button><button class="btn ana" id="oEvet">Evet, kontrol ettim · gönder</button></div>`)
    k.querySelector('#oGeri').onclick = () => { k.remove(); coz(false) }
    k.querySelector('#oEvet').onclick = () => { k.remove(); coz(true) }
    k.onclick = (e) => { if (e.target === k) { k.remove(); coz(false) } }
  })
}
const noSayi = (x) => { const m = String(x || '').split(' ')[0].match(/(\d{1,4})([A-Z])?$/i); return m ? +m[1] : NaN }
const siraKarsilastir = (a, b) => { const x = eParca(a.no), y = eParca(b.no); return (x?.e || 0) - (y?.e || 0) || (x ? x.p : noSayi(a.no) || 0) - (y ? y.p : noSayi(b.no) || 0) || String(a.no).localeCompare(String(b.no), 'tr') }
async function taslakGonder() {
  const l = taslaklar()
  if (!l.length) return
  if (!(await gonderOnay(l))) return
  const btn = document.querySelector('#taslakGonder'); if (btn) btn.disabled = true
  let tamam = 0; const kalan = []; let hata = ''
  for (const t of l) {
    const r = await sb.rpc('musteri_brief', { p_pid: d.pid, p_bolum: d.bolum, p_plan: t.plan || null, p_no: t.plan ? (t.duzelt ? '#DUZELT' : null) : t.no, p_aciklama: buyuk(t.aciklama), p_kim: al('pp-kim') || null })
    if (r.error) { kalan.push(t); hata = /kapali/.test(r.error.message) ? 'bu projede açıklama yazma kapalı' : r.error.message } else tamam++
  }
  taslakYaz(kalan)
  if (kalan.length) tost(`${tamam} açıklama gönderildi; ${kalan.length} gönderilemedi (${hata}). Gönderilemeyenler listede duruyor, yeniden deneyin.`)
  else tost(`✓ ${tamam} açıklama Animasal'a iletildi`)
  yukle()
}
window.addEventListener('beforeunload', (e) => { if (d.pid && taslaklar().length) { e.preventDefault(); e.returnValue = '' } })
// 15.12 (Aytaç: "+ Plan ekle deyince sütunlu satırlı liste; numaralar post prod'un kalıbıyla otomatik sıralı; Enter yeni satır; en sonda Onayla ve gönder,
// göndermeden önce kontrol ettiniz mi uyarısı"). Satırlar yazıldıkça bu tarayıcıdaki gönderilmemiş listeye kaydedilir (kapatınca kaybolmaz).
// 15.12 (Aytaç, BİM dikey dizi: her film bir bölüm, filmin kendi bölümleri plan adında): listenin üstünde "Bölüm kodu" (KA) ve
// "Bölüm no" (1) kutuları; numaralar KA_E01_P001, KA_E01_P002 … olur, bölüm no değişince P001'den başlar. Boşsa eski düzen (001 / kalıp).
// Pipeline bu adlarda E parçasını plan numarasında tutar (E01_P001), E01 ve E02'nin planları karışmaz.
const eParca = (x) => { const m = String(x || '').toUpperCase().match(/(?:^|[_\s-])E(\d{1,3})[_\s-]*[A-Z]{0,3}(\d{1,4})[_\s-]?([A-Z]?)$/); return m ? { e: +m[1], p: +m[2], h: m[3] } : null }
// 15.12 (Aytaç: "001 yazarsa ya da alt tire yerine - koyarsa?"): yazılan numara tek biçime çevrilir: "kd e1 p1" → "KD_E01_P001",
// "kd-p1" → "KD_P001", "1" → "001". Pipeline hepsini aynı okur; liste ve uyarılar da aynı plan sayar.
function noBicimle(x) {
  const t = buyuk(String(x || '').trim())
  const m = t.match(/^(?:([A-ZÇĞİÖŞÜ][A-Z0-9ÇĞİÖŞÜ]*)[_\s-]+)?(?:E(\d{1,3})[_\s-]*)?([A-ZÇĞİÖŞÜ]{0,3})(\d{1,4})(?:[_\s-]?([A-Z]))?$/)
  if (!m) return t
  if (m[1] && /^E\d+$/.test(m[1])) return t // "E01 001" gibi: E kod sanılmasın
  return [m[1], m[2] ? 'E' + m[2].padStart(2, '0') : '', (m[3] || '') + m[4].padStart(3, '0') + (m[5] || '')].filter(Boolean).join('_')
}
const noAnahtar = (x) => { const m = eParca(x); return m ? `E${m.e}|${m.p}${m.h}` : `|${noSayi(x)}` }
const ekodAnahtar = () => `pp-ekod-${d.pid}-${d.bolum ?? 'x'}`
// 15.12: bölümün adı varsa (Pipeline'da verilir, ör. "KAHVALTI MASASI") kod kutusu ilk açılışta adın baş harfleriyle dolar (KM)
const bolumAdiPP = () => String((d.proje?.bolumler || []).find((x) => x.no === d.bolum)?.ad || '').trim()
const basHarfKod = (ad) => buyuk(ad).split(/[^A-Z0-9ÇĞİÖŞÜ]+/).filter(Boolean).map((w, i, l) => (l.length === 1 ? w.slice(0, 2) : w[0])).join('').slice(0, 4)
const ekodOku = () => { const bos = { kod: basHarfKod(bolumAdiPP()), e: '', onek: '' }; try { return JSON.parse(al(ekodAnahtar()) || 'null') || bos } catch { return bos } }
const ekodYaz = (x) => { try { localStorage.setItem(ekodAnahtar(), JSON.stringify(x)) } catch { /* yazılamadı */ } }
function sonrakiNo(ek = ekodOku()) {
  const e = +ek.e || 0
  const nolar = [...(d.proje?.planlar || []).filter((p) => (p.bolum ?? null) === (d.bolum ?? null) && !p.tanitim).map((p) => p.no),
    ...taslaklar().filter((t) => !t.plan).map((t) => t.no),
    ...(d.proje?.istekler || []).filter((i) => i.tur === 'brief' && !i.plan && (i.bolum ?? null) === (d.bolum ?? null) && ['yeni', 'isleniyor'].includes(i.durum)).map((i) => i.veri?.no)] // gönderilmiş, Pipeline'ın henüz açmadığı
    .map((n) => { const m = eParca(n); return e ? (m && m.e === e ? m.p : 0) : (m ? 0 : noSayi(n)) }).filter((n) => n > 0)
  return (nolar.length ? Math.max(...nolar) : 0) + 1
}
const noYaz = (n, ek = ekodOku()) => {
  // 15.12 (Aytaç: "bölüm numarasının yanına ön ek kutusu; boş bırakılırsa 001"): [kod]_[E01]_[ön ek]001; boş olan parça yazılmaz.
  // Tanışma formundaki ad kalıbı listeyi etkilemez.
  const kod = ek.kod ? buyuk(ek.kod).replace(/[^A-Z0-9ÇĞİÖŞÜ]+/g, '') : ''
  const onek = ek.onek ? buyuk(ek.onek).replace(/[^A-ZÇĞİÖŞÜ]+/g, '').slice(0, 3) : ''
  return [kod, +ek.e ? 'E' + String(+ek.e).padStart(2, '0') : '', onek + String(n).padStart(3, '0')].filter(Boolean).join('_')
}
function planListesiAc(odakNo) {
  const varOlan = new Map((d.proje?.planlar || []).filter((p) => (p.bolum ?? null) === (d.bolum ?? null) && !p.tanitim).map((p) => [noAnahtar(p.no), p]))
  let ek = ekodOku()
  let satirlar = taslaklar().filter((t) => !t.plan).sort(siraKarsilastir).map((t) => ({ no: t.no, aciklama: t.aciklama }))
  if (!odakNo) satirlar.push({ no: noYaz(sonrakiNo(ek), ek), aciklama: '' })
  const k = pencere(`<h3>Yeni planlar${d.bolum != null ? ' · ' + esc(bolumAdiPP() || 'Bölüm ' + d.bolum) : ''}</h3>
    <div class="gizli-not">Her satıra bir plan yazın. Açıklamada <b>Enter</b> yeni satır açar, numara kendiliğinden sıradakidir (değiştirebilirsiniz). Yazdıklarınız bu tarayıcıda saklanır; “Onayla ve gönder” deyince Animasal'a tek seferde gider. Görüntüleri her zamanki gibi WeTransfer linkiyle gönderin; dosya adı bu numarayla başlasın.</div>
    <div class="ekod-satir"><label>Bölüm kodu<input id="lKod" class="buyuk-yaz" value="${esc(ek.kod || '')}" placeholder="ör. KA" maxlength="12"></label><label>Bölüm no<input id="lE" type="number" min="1" max="999" value="${esc(ek.e || '')}" placeholder="ör. 1"></label><label>Ön ek<input id="lOnek" class="buyuk-yaz" value="${esc(ek.onek || '')}" placeholder="ör. P" maxlength="3" style="width:70px"></label><span class="gizli-not" id="lOrnek"></span></div>
    <div class="liste-kap"><table class="liste-tablo"><thead><tr><th>#</th><th>Plan no</th><th>Açıklama</th><th></th></tr></thead><tbody id="lGovde"></tbody></table></div>
    <div class="satir"><button class="btn" id="lEkle">+ Satır ekle</button><span class="gizli-not" id="lSay" style="margin-right:auto"></span><button class="btn" id="lKapat">Kapat (liste saklanır)</button><button class="btn ana" id="lGonder">Onayla ve gönder</button></div>`)
  k.querySelector('.pencere').classList.add('genis')
  k.onclick = null
  const $k = (x) => k.querySelector(x)
  const kaydet = () => {
    const dolu = satirlar.map((r) => ({ no: noBicimle(r.no), aciklama: buyuk(String(r.aciklama || '').trim()) })).filter((r) => r.no && r.aciklama)
    const eski = taslaklar().filter((t) => t.plan)
    taslakYaz([...eski, ...dolu.map((r) => ({ plan: null, no: r.no, aciklama: r.aciklama, eski: '', zaman: new Date().toISOString() }))])
    const tumu = taslaklar().length
    $k('#lSay').textContent = `${dolu.length} yeni plan listede${tumu > dolu.length ? ` · ${tumu - dolu.length} açıklama değişikliği de bekliyor` : ''}`
    $k('#lGonder').textContent = `Onayla ve gönder (${tumu})`; $k('#lGonder').disabled = !tumu
  }
  const uyari = (r) => {
    const no = noBicimle(r.no)
    if (!no) return ''
    const ayni = satirlar.filter((x) => x !== r && String(x.no || '').trim() && noAnahtar(noBicimle(x.no)) === noAnahtar(no))
    if (ayni.length) return `Bu numara listede bir daha var (${noBicimle(ayni[0].no)}): Animasal ikisini aynı plan sayar`
    const v = varOlan.get(noAnahtar(no))
    return v ? `${String(v.no).split(' ')[0]} zaten var: gönderince onun açıklaması bu metinle değişir` : ''
  }
  const ciz2 = (odak) => {
    $k('#lGovde').innerHTML = satirlar.map((r, i) => `<tr><td class="sira">${i + 1}</td><td><input class="buyuk-yaz l-no" data-i="${i}" value="${esc(r.no)}"></td><td><input class="buyuk-yaz l-ac" data-i="${i}" value="${esc(r.aciklama)}" placeholder="açıklama"><small class="l-uyari" data-u="${i}">${esc(uyari(r))}</small></td><td><button class="btn kucuk" data-lsil="${i}" title="Satırı siler; Animasal'a hiçbir şey gitmez">Sil</button></td></tr>`).join('')
    k.querySelectorAll('.l-no').forEach((x) => {
      x.oninput = () => { satirlar[+x.dataset.i].no = x.value; satirlar[+x.dataset.i].elle = true; k.querySelectorAll('.l-uyari').forEach((u) => { u.textContent = uyari(satirlar[+u.dataset.u]) }); kaydet() }
      x.onblur = () => { const v = noBicimle(x.value); if (v && v !== x.value) { x.value = v; satirlar[+x.dataset.i].no = v; kaydet() } } // çıkınca tek biçim
      x.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); k.querySelector(`.l-ac[data-i="${x.dataset.i}"]`).focus() } }
    })
    k.querySelectorAll('.l-ac').forEach((x) => {
      x.oninput = () => { satirlar[+x.dataset.i].aciklama = x.value; kaydet() }
      x.onkeydown = (e) => {
        if (e.key !== 'Enter') return
        e.preventDefault()
        const i = +x.dataset.i
        if (i < satirlar.length - 1) return k.querySelector(`.l-ac[data-i="${i + 1}"]`).focus()
        if (!x.value.trim()) return
        yeniSatir()
      }
    })
    k.querySelectorAll('[data-lsil]').forEach((b) => { b.onclick = () => { satirlar.splice(+b.dataset.lsil, 1); if (!satirlar.length) satirlar.push({ no: noYaz(sonrakiNo(ek), ek), aciklama: '' }); ciz2(); kaydet() } })
    const hedef = odak != null ? k.querySelector(`.l-ac[data-i="${odak}"]`) : null
    if (hedef) { hedef.focus(); hedef.setSelectionRange(hedef.value.length, hedef.value.length) }
  }
  const ornekYaz = () => { const n = sonrakiNoListe(); $k('#lOrnek').textContent = +ek.e ? `Sıradaki numaralar: ${noYaz(n, ek)}, ${noYaz(n + 1, ek)} …` : `Sıradaki numaralar: ${noYaz(n, ek)}, ${noYaz(n + 1, ek)} … · Boş bıraktığınız kutu numaraya yazılmaz.` }
  const ekDegisti = () => {
    ek = { kod: buyuk($k('#lKod').value.trim()), e: $k('#lE').value ? String(Math.max(1, +$k('#lE').value)) : '', onek: buyuk($k('#lOnek').value.trim()) }
    ekodYaz(ek); ornekYaz()
    const son = satirlar[satirlar.length - 1]
    if (son && !son.elle && !String(son.aciklama || '').trim()) { son.no = noYaz(sonrakiNoListe(), ek); ciz2(); kaydet() } // boş son satır yeni koda göre yeniden numaralanır (elle yazılan numaraya dokunulmaz)
  }
  const sonrakiNoListe = () => {
    const e = +ek.e || 0
    const sayilar = satirlar.filter((r) => String(r.aciklama || '').trim()).map((r) => { const m = eParca(r.no); return e ? (m && m.e === e ? m.p : 0) : (m ? 0 : noSayi(r.no)) }).filter((n) => n > 0)
    return Math.max(sonrakiNo(ek), ...(sayilar.length ? [Math.max(...sayilar) + 1] : [1]))
  }
  $k('#lKod').oninput = ekDegisti; $k('#lE').oninput = ekDegisti; $k('#lOnek').oninput = ekDegisti
  ornekYaz()
  const yeniSatir = () => {
    satirlar.push({ no: noYaz(sonrakiNoListe(), ek), aciklama: '' }); ciz2(satirlar.length - 1)
    $k('.liste-kap').scrollTop = 1e6
  }
  $k('#lEkle').onclick = yeniSatir
  $k('#lKapat').onclick = () => { kaydet(); k.remove(); ciz() }
  $k('#lGonder').onclick = async () => {
    kaydet()
    const yarim = satirlar.filter((r) => (String(r.no || '').trim() && !String(r.aciklama || '').trim() && satirlar.length > 1) || (!String(r.no || '').trim() && String(r.aciklama || '').trim()))
    if (yarim.filter((r) => String(r.aciklama || '').trim()).length) return tost('Numarası boş satır var; numarasını yazın ya da satırı silin.')
    k.remove(); ciz(); await taslakGonder()
  }
  const oi = odakNo ? satirlar.findIndex((r) => r.no === odakNo) : satirlar.length - 1
  ciz2(oi < 0 ? satirlar.length - 1 : oi); kaydet()
}
// 15.12 (Aytaç: "Açıklamayı değiştir'in yanında Düzelt de olmalı; yazım yanlışı düzeltmesi revizyona sebep olmamalı"):
// küçük yazım düzeltmesi. Pipeline'da plan üzerinde çalışılmış olsa da onay beklemeden geçer, revize olmaz; bildirim gitmez.
// Büyük değişiklik düzeltme sayılmaz (Pipeline'da da aynı ölçü, data/ppBrief.js yazimDuzeltmesiMi).
const sadeMetin = (x) => buyuk(String(x || '')).replace(/\s+/g, ' ').trim()
function mesafe(a, b) {
  const m = a.length, n = b.length, r = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) { let ust = r[0]; r[0] = i; for (let j = 1; j <= n; j++) { const t = r[j]; r[j] = Math.min(r[j] + 1, r[j - 1] + 1, ust + (a[i - 1] === b[j - 1] ? 0 : 1)); ust = t } }
  return r[n]
}
const yazimDuzeltmesiMi = (eski, yeni) => { const a = sadeMetin(eski), b = sadeMetin(yeni); return !!a && a !== b && mesafe(a, b) <= Math.max(3, Math.ceil(Math.max(a.length, b.length) * 0.2)) }
function briefAc(pid, taslakVar, mod) {
  const pl = pid ? (d.proje?.planlar || []).find((x) => x.id === pid) : null
  const mevcut = String(pl?.aciklama || '').trim()
  const ts = taslakVar || (pid ? taslakOf(pid) : null)
  const duzelt = pl && mevcut && (mod === 'duzelt' || (!mod && ts?.duzelt))
  if (duzelt) return duzeltAc(pl, mevcut, ts)
  const k = pencere(`<h3>${pl ? `${esc(String(pl.no).split(' ')[0])} · açıklama (brief)` : '+ Yeni plan'}</h3>
    <div class="gizli-not">${pl ? "Açıklamayı değiştirmek işin kendisini değiştirir: plan üzerinde çalışılmaya başlandıysa Animasal'ın onayıyla REVİZE olur. Yalnızca yazım yanlışı varsa bunun yerine “Yazımı düzelt”i kullanın. " + "“Listeye ekle” açıklamayı gönderilecekler listesine koyar; bütün planları yazdıktan sonra üstteki “Onayla ve gönder” ile hepsi Animasal'a tek seferde iletilir. Plan üzerinde henüz çalışılmadıysa hemen geçerli olur; çalışılmaya başlandıysa Animasal'la birlikte karar verilir. Eski açıklama kayıtta saklanır (Geçmiş). Metin büyük harfle kaydedilir." : "Plan numarası ve açıklaması gönderilecekler listesine girer; “Onayla ve gönder” deyince Animasal'a iletilir, plan açılır. Görüntüsünü her zamanki gibi WeTransfer linkiyle gönderin; adı bu numarayla başlasın. Metin büyük harfle kaydedilir."}</div>
    ${ts ? `<div class="gizli-not"><b>Listede, henüz gönderilmedi:</b> ${esc(ts.aciklama)}</div>` : ''}
    ${pl ? '' : `<label>Plan numarası<input id="bNo" class="buyuk-yaz" value="${esc(ts?.no || '')}" placeholder="${esc(d.sayfaAyar?.onEk ? kalipOrnekPP(d.sayfaAyar.onEk) : '001')}"></label>`}
    <div id="bOku" ${pl && mevcut && !ts ? '' : 'hidden'}><div class="etiket-kucuk">Şu anki açıklama</div><div class="brief-oku">${esc(mevcut)}</div></div>
    <label id="bYaz" ${pl && mevcut && !ts ? 'hidden' : ''}>${pl && mevcut ? 'Yeni açıklama' : 'Açıklama'}<textarea id="bMetin" class="buyuk-yaz" rows="4">${esc(ts?.aciklama || mevcut)}</textarea></label>
    <div class="satir" id="bDugOku" ${pl && mevcut && !ts ? '' : 'hidden'}><button class="btn" id="bKapat">Kapat</button><button class="btn ana" id="bDegistir">Değiştir</button></div>
    <div class="satir" id="bDugYaz" ${pl && mevcut && !ts ? 'hidden' : ''}>${ts ? '<button class="btn" id="bCikar" title="Bu açıklamayı listeden siler; Animasal\'a hiçbir şey gitmez">Sil</button>' : ''}<button class="btn" id="bVaz">Vazgeç</button><button class="btn ana" id="bKaydet">Listeye ekle</button></div>`)
  const $k = (s) => k.querySelector(s)
  $k('#bKapat').onclick = () => k.remove()
  $k('#bDegistir').onclick = () => { $k('#bYaz').hidden = false; $k('#bDugYaz').hidden = false; $k('#bDugOku').hidden = true; const t = $k('#bMetin'); t.focus(); t.setSelectionRange(t.value.length, t.value.length) }
  $k('#bVaz').onclick = () => {
    if (pl && mevcut && !ts) { $k('#bMetin').value = mevcut; $k('#bYaz').hidden = true; $k('#bDugYaz').hidden = true; $k('#bDugOku').hidden = false } // düzenlemeden vazgeç: eski metin kalır
    else k.remove()
  }
  if ($k('#bCikar')) $k('#bCikar').onclick = () => { taslakSil(ts.plan, ts.no); k.remove(); ciz(); tost("Listeden silindi; Animasal'a hiçbir şey gitmedi.") }
  if (!(pl && mevcut && !ts)) ($k('#bNo') || $k('#bMetin')).focus()
  $k('#bKaydet').onclick = async () => {
    const metin = buyuk($k('#bMetin').value.trim()), no = pl ? null : buyuk(($k('#bNo').value || '').trim())
    if (!metin) return tost('Açıklama boş olamaz.')
    if (!pl && !no) return tost('Plan numarasını yazın.')
    if (pl && metin === buyuk(mevcut)) { if (ts) taslakSil(ts.plan, ts.no); k.remove(); ciz(); return tost('Açıklama şu ankiyle aynı; listeye eklenmedi.') }
    if (ts && !pl && ts.no !== no) taslakSil(null, ts.no)
    taslakEkle({ plan: pid || null, no: pl ? pl.no : no, aciklama: metin, eski: mevcut })
    k.remove(); ciz(); tost(`✓ Listeye eklendi (${taslaklar().length}) · bitince “Onayla ve gönder”e basın`)
  }
}
function duzeltAc(pl, mevcut, ts) {
  const k = pencere(`<h3>${esc(String(pl.no).split(' ')[0])} · yazımı düzelt</h3>
    <div class="gizli-not">Yalnızca yazım yanlışları için (harf hatası, eksik / fazla harf). Plan üzerinde çalışılıyor olsa bile REVİZE olmaz, Animasal'ın onayını beklemez, kimseye bildirim gitmez. İşin anlamı değişiyorsa “Açıklamayı değiştir”i kullanın.</div>
    <div class="etiket-kucuk">Şu anki açıklama</div><div class="brief-oku">${esc(mevcut)}</div>
    <label>Düzeltilmiş hali<textarea id="dMetin" class="buyuk-yaz" rows="3">${esc(ts?.aciklama || mevcut)}</textarea></label>
    <small id="dUyari" class="l-uyari"></small>
    <div class="satir">${ts ? '<button class="btn" id="dSil" title="Listeden siler; Animasal\'a hiçbir şey gitmez">Sil</button>' : ''}<button class="btn" id="dVaz">Vazgeç</button><button class="btn ana" id="dKaydet">Listeye ekle</button></div>`)
  const $k = (x) => k.querySelector(x)
  const t = $k('#dMetin'); t.focus(); t.setSelectionRange(t.value.length, t.value.length)
  const denetle = () => { const v = t.value; $k('#dUyari').textContent = sadeMetin(v) && sadeMetin(v) !== sadeMetin(mevcut) && !yazimDuzeltmesiMi(mevcut, v) ? 'Bu bir yazım düzeltmesinden fazlası; “Açıklamayı değiştir”i kullanın.' : '' }
  t.oninput = denetle
  $k('#dVaz').onclick = () => k.remove()
  if ($k('#dSil')) $k('#dSil').onclick = () => { taslakSil(pl.id); k.remove(); ciz(); tost("Listeden silindi; Animasal'a hiçbir şey gitmedi.") }
  $k('#dKaydet').onclick = () => {
    const metin = buyuk(t.value.trim())
    if (!metin) return tost('Açıklama boş olamaz.')
    if (sadeMetin(metin) === sadeMetin(mevcut)) { if (ts) taslakSil(pl.id); k.remove(); ciz(); return tost('Açıklama şu ankiyle aynı; listeye eklenmedi.') }
    if (!yazimDuzeltmesiMi(mevcut, metin)) { denetle(); return tost('Bu bir yazım düzeltmesinden fazlası; “Açıklamayı değiştir”i kullanın.') }
    taslakEkle({ plan: pl.id, no: pl.no, aciklama: metin, eski: mevcut, duzelt: true })
    k.remove(); ciz(); tost(`✓ Yazım düzeltmesi listeye eklendi (${taslaklar().length}) · bitince “Onayla ve gönder”e basın`)
  }
}
// 15.12: kalıp {NNN} yerine düz örnekle yazılmışsa (ör. "P001", "ABC_P001") sondaki rakamlar numara sayılır ve artar
const kalipOrnekPP = (kalip, n = 1) => {
  const k = String(kalip || '').toUpperCase().replace(/\{BLM\}/g, String(d.bolum ?? 1))
  if (/\{N+\}/.test(k)) return k.replace(/\{N+\}/g, (m) => String(n).padStart(m.length - 2, '0'))
  const m = k.match(/^(.*?)(\d+)([A-Z]?)$/)
  return m ? m[1] + String(n).padStart(m[2].length, '0') : k + String(n).padStart(3, '0')
}
function formGerekirseAc() {
  const a = d.sayfaAyar || {}
  if (!a.formAcik || a.kurulum || sessionStorage.getItem('pp-form-sonra-' + d.pid)) return
  if (document.querySelector('.perde')) return
  formAc()
}
// 15.12 (Aytaç): selamlama proje adıyla, her kelimenin baş harfi büyük ("GULLER V GUNAHLAR" → "Guller V Gunahlar")
const basHarfler = (s) => String(s || '').toLocaleLowerCase('tr').replace(/(^|[\s\-_/·])(\S)/g, (m, a, b) => a + b.toLocaleUpperCase('tr'))
// 15.12 (Aytaç): teslim biçimi hazır seçeneklerden; listede yoksa "Diğer" ile elle yazılır
const CODECLER = ['ProRes 4444', 'ProRes 4444 XQ', 'ProRes 422 HQ', 'ProRes 422', 'DNxHR 444', 'DNxHR HQX', 'DNxHR HQ', 'DNxHD 185', 'H.264', 'H.265 (HEVC)', 'EXR dizisi', 'DPX dizisi', 'PNG dizisi']
const COZUNURLUKLER = ['Gönderdiğimiz görüntüyle aynı', '1920×1080 (HD)', '3840×2160 (UHD 4K)', '4096×2160 (DCI 4K)', '2048×1080 (DCI 2K)', '1080×1920 (dikey 9:16)', '1080×1350 (4:5)', '1080×1080 (kare)']
const secimKutusu = (id, liste) => `<select id="${id}"><option value="">seçilmedi</option>${liste.map((x) => `<option>${esc(x)}</option>`).join('')}<option value="diger">Diğer (kendim yazayım)</option></select><input id="${id}Diger" placeholder="yazın" hidden>`
const secimDegeri = (k, id) => { const v = k.querySelector('#' + id).value; return v === 'diger' ? k.querySelector('#' + id + 'Diger').value.trim() : v }
function formAc() {
  const bolumlu = (d.proje?.bolumler || []).length > 0
  const ekip = esc(basHarfler(d.proje?.ad || ''))
  const DUR = ['', 'ONAYLANDI', 'REVİZYON', 'EKSİK', 'İPTAL']
  const ornek = [['001', 'Duvardaki tabelayı silelim', 'ONAYLANDI', 'TESLİM EDİLDİ'], ['002', 'Telefon ekranına mesaj yerleştirelim', '', 'ÇALIŞILIYOR'], ['003', 'Plaka blur', 'REVİZYON', 'REVİZE']]
  const k = pencere(`<h3>Merhaba ${ekip} ekibi</h3>
    <div>Sizinle çalışmaktan çok mutluyuz. İş akışımızı rahat ve hızlı yürütebilmek için birkaç sorumuz var. Cevaplarınıza göre Animasal'daki proje kendini sizin düzeninize göre hazırlar; sonradan Animasal'la konuşarak değiştirebilirsiniz.</div>
    <fieldset class="soru"><legend>1. Plan açıklamalarını (brief) nereden gireceksiniz?</legend>
      <label class="secenek"><input type="radio" name="fK" value="sayfa" checked> Bu sayfadan, her planın yanına yazarak <b class="oner">Önerilen</b></label>
      <label class="secenek"><input type="radio" name="fK" value="dosya"> Video dosyalarının adında (ör. <code>001 TABELAYI SİLELİM.mov</code>)</label>
      <label class="secenek"><input type="radio" name="fK" value="kendi"> Kendi Google sheet'imizde</label>
      <label class="secenek"><input type="radio" name="fK" value="animasal"> Animasal'ın hazır sheet'inde</label>
      <div class="sheet-onizle"><small>Animasal sheet'i örneği (deneyin; bu önizleme kaydedilmez):</small>
        <table><thead><tr><th>PLAN NO</th><th>AÇIKLAMA</th><th>DURUM <small>(siz)</small></th><th>ANIMASAL DURUM</th></tr></thead><tbody>${ornek.map((r) => `<tr><td><input value="${r[0]}"></td><td><input value="${esc(r[1])}"></td><td><select>${DUR.map((x) => `<option ${x === r[2] ? 'selected' : ''}>${x}</option>`).join('')}</select></td><td class="an">${r[3]}</td></tr>`).join('')}</tbody></table></div>
    </fieldset>
    <fieldset class="soru" id="fKendi" hidden><legend>Kendi sheet'iniz</legend>
      <label>Sheet linki<input id="fLink" placeholder="https://docs.google.com/spreadsheets/d/…"></label>
      <label class="secenek"><input type="checkbox" id="fIzin"> Animasal'ın Google hesabına düzenleme izni verdik (yalnızca kendi durum sütunumuza yazar, sizin sütunlarınıza dokunmaz)</label>
      <label>Animasal'ın yazacağı sütunun adı<input id="fSutun" value="ANIMASAL DURUM"></label>
    </fieldset>
    <fieldset class="soru"><legend>2. Plan adlarınız nasıl? <small>(boş bırakabilirsiniz)</small></legend>
      <label>Plan adı kalıbı<input id="fOnEk" placeholder="ör. ABC_P{NNN}  ·  XYZ_P{NNN}  ·  boş = 001, 002 …"></label>
      <small id="fOrnek" class="gizli-not">{NNN} plan numarası${bolumlu ? ', {BLM} bölüm numarası' : ''}.</small>
    </fieldset>
    ${bolumlu ? `<fieldset class="soru"><legend>3. Bölümleri nasıl ayıracaksınız?</legend>
      <label class="secenek"><input type="radio" name="fB" value="link" checked> Her bölümün görüntüleri ayrı linkle gelir (bu sayfada bölüm sekmesinden) <b class="oner">Önerilen</b></label>
      <label class="secenek"><input type="radio" name="fB" value="adda"> Dosya adında bölüm kodu var (ör. <code>ABC_BL05_VFX_P001</code>)</label></fieldset>` : ''}
    <fieldset class="soru"><legend>${bolumlu ? '4' : '3'}. Revize ve onayları nereden vereceksiniz?</legend>
      <label class="secenek"><input type="radio" name="fR" value="sayfa" checked> Bu sayfadan (Onayla / Revize / Eksik; geçmişi burada kayıtlı) <b class="oner">Önerilen</b></label>
      <label class="secenek"><input type="radio" name="fR" value="sheet"> Sheet'teki durum sütunundan</label>
      <small class="gizli-not">Tek yer seçmeniz karışıklığı önler.</small></fieldset>
    <fieldset class="soru"><legend>İsteğe bağlı</legend>
      <label>Teslim codec'i${secimKutusu('fCodec', CODECLER)}</label>
      <label>Teslim çözünürlüğü${secimKutusu('fCoz', COZUNURLUKLER)}</label>
      <label>İletişim kişisi<input id="fIlet" placeholder="ad, telefon"></label></fieldset>
    <div class="satir"><button class="btn" id="fKapat">Kapat</button><button class="btn ana" id="fGon">Gönder</button></div>`)
  k.querySelector('.pencere').classList.add('genis')
  k.onclick = null // dışarı tıklamak kapatmasın
  const kaynak = () => k.querySelector('input[name="fK"]:checked').value
  const guncelle = () => {
    k.querySelector('#fKendi').hidden = kaynak() !== 'kendi'
    for (const id of ['fCodec', 'fCoz']) k.querySelector('#' + id + 'Diger').hidden = k.querySelector('#' + id).value !== 'diger'
    const v = k.querySelector('#fOnEk').value.trim()
    k.querySelector('#fOrnek').textContent = v ? `Planlarınız şöyle görünecek: ${kalipOrnekPP(v, 1)}, ${kalipOrnekPP(v, 2)}, ${kalipOrnekPP(v, 3)}` : `{NNN} plan numarası${bolumlu ? ', {BLM} bölüm numarası' : ''}.`
  }
  k.querySelectorAll('input, select').forEach((x) => { x.addEventListener('input', guncelle); x.addEventListener('change', guncelle) })
  guncelle()
  // 15.12 (Aytaç): "Sonra yanıtlarım" yerine "Kapat"; bu oturumda kendiliğinden yeniden açılmaz, sayfanın üstündeki "Soruları yanıtla" ile açılır
  k.querySelector('#fKapat').onclick = () => { sessionStorage.setItem('pp-form-sonra-' + d.pid, '1'); k.remove(); tost('Form kapandı. Sayfanın üstündeki “Soruları yanıtla” ile istediğiniz zaman doldurabilirsiniz.') }
  k.querySelector('#fGon').onclick = async () => {
    const c = { briefKaynak: kaynak(), onEk: k.querySelector('#fOnEk').value.trim().toUpperCase() || null,
      bolumAyrimi: bolumlu ? k.querySelector('input[name="fB"]:checked').value : null, kararYeri: k.querySelector('input[name="fR"]:checked').value,
      format: [secimDegeri(k, 'fCodec'), secimDegeri(k, 'fCoz')].filter(Boolean).join(', ') || null, iletisim: k.querySelector('#fIlet').value.trim() || null }
    if (c.briefKaynak === 'kendi') {
      c.sheetLink = k.querySelector('#fLink').value.trim()
      if (!/docs\.google\.com\/spreadsheets/.test(c.sheetLink)) return tost('Sheet linkini yapıştırın (docs.google.com/spreadsheets/…).')
      c.sheetIzin = k.querySelector('#fIzin').checked; c.sutunAdi = k.querySelector('#fSutun').value.trim() || 'ANIMASAL DURUM'
    }
    const r = await sb.rpc('musteri_kurulum', { p_pid: d.pid, p_cevap: c, p_kim: al('pp-kim') || null })
    if (r.error) return tost('Gönderilemedi: ' + r.error.message)
    k.remove(); d.sayfaAyar = { ...(d.sayfaAyar || {}), kurulum: { cevap: c } }; tost("Teşekkürler! Cevaplarınız Animasal'a iletildi."); ciz()
  }
}

// 15.12 (Aytaç: "böyle bir kullanım kılavuzu hazırlasan ne güzel olur" → sayfanın içinde tur):
// sayfadaki gerçek kutuların üstünde renkli balonlar, adım adım (İleri / Geri / Kapat, ← → Esc).
// İlk girişte bu tarayıcıda bir kez kendiliğinden açılır; sonra üst şeritteki "Nasıl kullanılır?" ile.
// Tur hiçbir şeyi değiştirmez: plan listesini yalnızca göstermek için açar, sonunda kapatır (boş satır kaydedilmez).
const TUR_RENK = ['#f07c00', '#e5484d', '#c2185b', '#7b3fc4', '#0a9fb5', '#0d63c7', '#b8329f']
function turAdimlari() {
  const liste = () => { if (!$('#lKod') && $('#planEkle')) $('#planEkle').click() }
  const listeKapat = () => { if ($('#lKapat')) $('#lKapat').click() }
  const kartOf = (metin) => [...document.querySelectorAll('.kart h2')].find((h) => h.textContent.includes(metin))?.closest('.kart')
  const planEkle = !!$('#planEkle')
  return [
    { hedef: () => $('.sekmeler'), hazirla: listeKapat, metin: 'Her bölüm burada bir sekme. Çalıştığınız bölümü seçin; turuncu olanlar devam eden bölümler.' },
    planEkle && { hedef: () => $('#planEkle'), hazirla: listeKapat, metin: '+ Plan ekle: bölümün bütün planlarını sırayla girebilirsiniz. Enter\'a bastıkça yeni satır açılır, numara kendiliğinden sıradakidir.' },
    planEkle && { hedef: () => $('#lKod'), hazirla: liste, metin: 'Bölüm kodunu girin (ör. GK). Plan numaraları bu kodla başlar: GK_001, GK_002 …' },
    planEkle && { hedef: () => [$('#lE')?.closest('label'), $('#lOnek')?.closest('label')], hazirla: liste, metin: 'Bölüm no ve Ön ek isteğe bağlı. Gerek yoksa boş bırakın.' },
    planEkle && { hedef: () => $('.l-ac'), hazirla: liste, metin: 'Açıklamayı buraya yazın ve Enter\'a basın: alta yeni satır açılır. Yanlış satırı yanındaki Sil ile silebilirsiniz.' },
    planEkle && { hedef: () => $('#lGonder'), hazirla: liste, metin: 'Bütün planlar bitince Onayla ve gönder: liste Animasal\'a tek seferde gelir. O zamana kadar yazdıklarınız bu tarayıcıda saklanır.' },
    { hedef: () => $('#linkForm'), hazirla: listeKapat, metin: 'Görüntüleri WeTransfer\'e yükleyin, linkini buraya yapıştırıp Ekle\'ye basın. Link doğrudan Animasal\'a gelir. Dosya adları plan numarasıyla başlasın.' },
    { hedef: () => $('.karar') || $('#kalanlar')?.closest('.kart')?.querySelector('thead'), hazirla: listeKapat, metin: 'Animasal bir planı gönderince durumu "Onayınızı bekliyor" olur. Satırdan Onayla, Revize (notunuzla) ya da Eksik deyin. ACİL ile planı öne aldırabilirsiniz.' },
    { hedef: () => $('.uc-btn'), hazirla: listeKapat, metin: 'Her plan satırının sonundaki ⋯ ya da satıra sağ tık: o planla yapabileceğiniz her şey orada (açıklamayı değiştir, yazımı düzelt, geçmiş, bu plan hakkında yaz, ACİL). Birkaç planı soldaki kutularla seçip birine sağ tıklarsanız Onayla, Revize, Eksik ve ACİL seçilenlerin hepsine uygulanır.' },
    { hedef: () => $('#kalanlar'), hazirla: listeKapat, metin: 'Revize ve eksiklerinizi işaretledikten sonra Kalanları onayla: onayınızı bekleyen bütün planlar tek tıkla onaylanır.' },
    { hedef: () => $('#refAc') || $('#refForm'), hazirla: listeKapat, metin: 'Referans / örnek videoları bu kırmızı düğmeyle ayrı bir linkle gönderin. Plan açılmaz, Animasal\'a bildirim olarak gider. Plan görüntüleri her zaman yukarıdaki Bölüm linklerine.' },
    { hedef: () => kartOf('Animasal teslimleri'), hazirla: listeKapat, metin: 'Bizim gönderdiğimiz teslim linkleri burada. İndirdikten sonra "indirildi" kutusunu işaretleyin.' },
    { hedef: () => (d.mpKapali ? $('#mpAcKapa') : $('#mpForm')), hazirla: listeKapat, metin: 'Buradan yazdıklarınızı anında görürüz; WhatsApp\'a gerek yok. Enter gönderir, Shift+Enter yeni satır. Ortak hesapta "Yazan" kutusuna adınızı yazın.' },
    { hedef: () => $('#ppTelefon'), hazirla: listeKapat, metin: '📱 Telefona ekle: sayfayı telefonunuzun ana ekranına uygulama gibi ekleyin. Düğme iPhone, Android ve bilgisayar için adım adım gösterir.' },
    { hedef: () => $('#ppPush'), hazirla: listeKapat, metin: 'Bildirimleri aç: Animasal mesaj yazınca, plan için soru sorunca ve teslim linki gönderince telefonunuza haber gelir. iPhone\'da önce ana ekrana ekleyin, sonra ana ekrandaki simgeden açıp buraya basın.' },
    { hedef: () => $('#ppTur'), hazirla: listeKapat, metin: 'Bu kılavuzu istediğiniz zaman buradan yeniden açabilirsiniz.' }
  ].filter(Boolean)
}
// 16.12 (Aytaç: "bu gibi güncellemelerde yeni balonlar ne değiştiğini anlatsın"): sayfa güncellenince yalnızca değişen yerler
// balonla gösterilir. Her güncellemede YENILIKLER listesinin BAŞINA { id, tarih, adimlar } eklenir (id bir daha değişmez);
// kişi bu tarayıcıda görmediği yenilikleri bir kez görür (pp-yenilik-gordu-<e-posta>). Tam kullanım turunu hiç görmemiş kişiye
// yenilikler ayrıca gösterilmez (tur zaten hepsini anlatır), tur bitince hepsi görülmüş sayılır.
const YENILIKLER = [
  { id: '2026-12-23-link-brief', tarih: '23.12', adimlar: () => [
    { hedef: () => $('[data-linkbrief]') || $('#planEkle'), metin: 'Yeni: gönderdiğiniz link Animasal\'a iletilirken planların açıklamalarını hemen yazabilirsiniz: “✎ Açıklamaları yaz”.' },
  ] },
  { id: '2026-12-22-dikey-alan', tarih: '22.12', adimlar: () => [
    { hedef: () => $('[data-izle]') || $('[data-oniz]'), metin: 'Yeni: önizleme penceresinde “▯ 9:16 alanı” düğmesi. Yatay görüntünün ortasındaki dikey alanı gösterir, sağı ve solu perdeyle kapatır; perdenin koyuluğunu sürgüyle, alanın yerini ⇔ tutamağıyla ayarlayabilirsiniz. Yalnızca görünüm; videoya ve gönderdiklerinize bir şey eklenmez. Seçiminiz bu tarayıcıda proje başına hatırlanır.' },
  ] },
  { id: '2026-12-22-maskot', tarih: '22.12', adimlar: () => [
    { hedef: () => $('#ppSes'), metin: 'Yeni: Animasal ahtapotu! Link gönderince ve bölümün bütün planları onaylanınca kısa, sessiz bir animasyon oynar. İstemezseniz bu düğmeden “Animasyonlar: Kapalı” seçebilirsiniz.' },
  ] },
  { id: '2026-12-21-ses-secimi', tarih: '21.12', adimlar: () => [
    { hedef: () => $('#ppSes'), metin: 'Yeni: uyarı sesini seçebilirsiniz: Kapalı / Hafif / Belirgin. Butona basıp her sesi dinleyebilirsiniz; Belirgin’de Animasal soru sorunca zil iki kez çalar.' },
  ] },
  { id: '2026-12-21-oniz-onay', tarih: '21.12', adimlar: () => [
    { hedef: () => $('[data-oniz]') || $('[data-izle]'), metin: 'Yeni: önizlemesi açılan planı teslim dosyası gelmeden “Önizlemeden onayla” ile onaylayabilirsiniz (▶ önizleme penceresinde de). Plan “Onaylandı · önizlemeden” görünür; teslim dosyası gelince sorun görürseniz yine “Revize iste” diyebilirsiniz.' },
  ] },
  { id: '2026-12-19-oniz-tarih', tarih: '19.12', adimlar: () => [
    { hedef: () => $('.oniz-tarih') || $('[data-izle]'), metin: 'Yeni: ▶ Önizleme’nin yanında önizlemenin yüklendiği tarih. Revize istediğiniz bir planda yeni hali henüz gelmediyse kırmızı “revizeden önceki” yazar; Animasal yeni önizleme yükleyince tarih değişir.' },
  ] },
  { id: '2026-12-17-dokunma', tarih: '17.12', adimlar: () => [
    { hedef: () => $('[data-izle]'), metin: 'Telefonda önizlemede çizim artık yarım saniye basılı tutunca başlar (kısa titreşim); iki parmakla büyütürken ya da kaydırırken çizmez. Bilgisayarda fareyle eskisi gibi hemen çizilir.' }
  ] },
  { id: '2026-12-17-telefon', tarih: '17.12', adimlar: () => [
    { hedef: () => $('#ppTelefon'), metin: 'Yeni: 📱 Telefona ekle. Sayfayı telefonunuzun ana ekranına ekleyip bildirimleri açın; Animasal mesaj yazınca, soru sorunca ve teslim linki gönderince telefonunuza haber gelir. Düğme adımları gösterir.' },
    { hedef: () => $('#ppPush'), metin: 'Bildirimleri buradan açarsınız (iPhone\'da önce ana ekrana ekleyin, sonra ana ekrandaki simgeden açıp basın).' }
  ] },
  { id: '2026-12-16-sagtik', tarih: '16.12', adimlar: () => [
    { hedef: () => $('.uc-btn'), metin: 'Yeni: bir planın bütün işlemleri tek yerde. Satırın sonundaki ⋯ ya da satıra sağ tık: Açıklamayı değiştir, Yazımı düzelt, Geçmiş, Bu plan hakkında yaz, ACİL. Onayla / Revize / Eksik ve ▶ Önizleme satırda duruyor. Birkaç planı seçip sağ tıklarsanız toplu yapılır.' }
  ] },
  { id: '2026-12-16-referans', tarih: '16.12', adimlar: () => [
    { hedef: () => $('#refAc') || $('#refForm'), metin: 'Yeni: Referans videosu gönder. Örnek / referans videolarını buradan ayrı bir linkle gönderin; plan açılmaz, Animasal\'a bildirim olarak gider. Plan görüntüleri her zaman yukarıdaki Bölüm linklerine.' }
  ] },
  { id: '2026-12-16-bolum', tarih: '16.12', adimlar: () => [
    { hedef: () => $('.sekmeler'), metin: 'Yeni: seçtiğiniz bölüm artık hatırlanır. Sayfayı yeniden açınca en son baktığınız bölüm açılır; ilk açılışta planı olan son bölüm gelir.' }
  ] }
]
const yenilikAnahtari = () => 'pp-yenilik-gordu-' + (d.giris?.eposta || '')
const gorulenYenilikler = () => { try { return JSON.parse(al(yenilikAnahtari()) || '[]') } catch { return [] } }
const yenilikleriGorulduSay = (idler) => sakla(yenilikAnahtari(), JSON.stringify([...new Set([...gorulenYenilikler(), ...idler])].slice(-200)))
function yenilikleriGoster() {
  const gorulen = new Set(gorulenYenilikler())
  const yeni = YENILIKLER.filter((y) => !gorulen.has(y.id))
  if (!yeni.length) return false
  const adimlar = yeni.slice().reverse().flatMap((y) => y.adimlar().filter(Boolean).map((a) => ({ ...a, etiket: 'Yenilik · ' + y.tarih })))
  if (!adimlar.length) { yenilikleriGorulduSay(yeni.map((y) => y.id)); return false }
  turBaslat(adimlar, { bitince: () => yenilikleriGorulduSay(yeni.map((y) => y.id)) })
  return true
}
function turBaslat(verilen, { bitince } = {}) {
  document.querySelectorAll('.tur-kat').forEach((x) => x.remove())
  const adimlar = verilen || turAdimlari()
  const tamTur = !verilen
  let i = 0
  const kat = document.createElement('div'); kat.className = 'tur-kat'
  kat.innerHTML = '<div class="tur-engel"></div><div class="tur-isik"></div><div class="tur-balon"><div class="tur-ok"></div><div class="tur-metin"></div><div class="tur-alt"><span class="tur-say"></span><button class="tur-btn" data-t="kapat">Kapat</button><button class="tur-btn" data-t="geri">Geri</button><button class="tur-btn ana" data-t="ileri">İleri</button></div></div>'
  document.body.appendChild(kat)
  const isik = kat.querySelector('.tur-isik'), balon = kat.querySelector('.tur-balon'), ok = kat.querySelector('.tur-ok')
  const kutu = () => {
    let h = adimlar[i].hedef(); h = (Array.isArray(h) ? h : [h]).filter(Boolean)
    if (!h.length) return null
    const r = h.map((x) => x.getBoundingClientRect())
    return { l: Math.min(...r.map((x) => x.left)), t: Math.min(...r.map((x) => x.top)), r: Math.max(...r.map((x) => x.right)), b: Math.max(...r.map((x) => x.bottom)), el: h[0] }
  }
  const yerlestir = () => {
    if (!kat.isConnected) return
    const k = kutu(), p = 6, W = innerWidth, H = innerHeight
    const renk = TUR_RENK[i % TUR_RENK.length]
    balon.style.background = renk; ok.style.background = renk
    if (!k) { isik.style.display = 'none'; ok.style.display = 'none'; balon.style.left = (W - balon.offsetWidth) / 2 + 'px'; balon.style.top = (H - balon.offsetHeight) / 2 + 'px'; return }
    isik.style.display = ''; ok.style.display = ''
    Object.assign(isik.style, { left: k.l - p + 'px', top: k.t - p + 'px', width: k.r - k.l + 2 * p + 'px', height: k.b - k.t + 2 * p + 'px', borderColor: renk })
    const bw = balon.offsetWidth, bh = balon.offsetHeight, ort = (k.l + k.r) / 2
    const alta = H - k.b > bh + 30 || k.t < bh + 30
    const top = alta ? Math.min(k.b + p + 16, H - bh - 8) : Math.max(8, k.t - p - 16 - bh)
    const left = Math.max(8, Math.min(W - bw - 8, ort - bw / 2))
    balon.style.left = left + 'px'; balon.style.top = top + 'px'
    ok.style.left = Math.max(14, Math.min(bw - 28, ort - left - 7)) + 'px'
    ok.style.top = alta ? '-7px' : bh - 7 + 'px'
  }
  const goster = () => {
    const a = adimlar[i]
    try { a.hazirla?.() } catch (e) {}
    setTimeout(() => {
      kat.querySelector('.tur-metin').textContent = a.metin
      kat.querySelector('.tur-say').textContent = `${a.etiket ? a.etiket + ' · ' : ''}${i + 1} / ${adimlar.length}`
      kat.querySelector('[data-t="geri"]').disabled = i === 0
      kat.querySelector('[data-t="ileri"]').textContent = i === adimlar.length - 1 ? 'Bitti' : 'İleri'
      const k = kutu(); if (k) k.el.scrollIntoView({ block: 'center', behavior: 'instant' })
      yerlestir()
    }, 60)
  }
  const bitir = () => { kat.remove(); clearInterval(zam); removeEventListener('resize', yerlestir); removeEventListener('keydown', tus, true); if ($('#lKapat')) $('#lKapat').click(); if (tamTur) { sakla(turAnahtari(), '1'); yenilikleriGorulduSay(YENILIKLER.map((y) => y.id)) } bitince?.() }
  const git = (n) => { if (n < 0) return; if (n >= adimlar.length) return bitir(); i = n; goster() }
  const tus = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); bitir() } else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); git(i + 1) } else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); git(i - 1) } }
  kat.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => (b.dataset.t === 'kapat' ? bitir() : git(i + (b.dataset.t === 'ileri' ? 1 : -1))) })
  addEventListener('resize', yerlestir); addEventListener('keydown', tus, true)
  const zam = setInterval(yerlestir, 400) // sayfa 30 sn'de bir yeniden çizilince de balon yerinde kalsın
  goster()
}
const turAnahtari = () => 'pp-tur-gordu-' + (d.giris?.eposta || '')
let turBekliyor = false
function turKendiliginden() {
  if (turBekliyor) return
  const turGordu = !!al(turAnahtari())
  if (turGordu && YENILIKLER.every((y) => gorulenYenilikler().includes(y.id))) return
  turBekliyor = true
  const dene = (n) => setTimeout(() => {
    if (document.querySelector('.tur-kat')) return
    if (document.querySelector('.perde') && n < 120) return dene(n + 1) // tanışma formu ya da başka pencere açıksa kapanınca
    if (document.querySelector('.perde')) return
    if (!al(turAnahtari())) turBaslat()
    else yenilikleriGoster()
  }, 1500)
  dene(0)
}
