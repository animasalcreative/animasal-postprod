// 29.11 (Aytaç: "render edilmiş planların post prod tarafından anında görülmesi web browser'da güzel olur"): post prod sayfasında
// render önizlemesi. Kare kare gezinme, zaman kodu, kareye çizim (kalem / ok / daire / kutu) + not → "Revize iste".
// Çizim biçimi Pipeline'daki işaretlerle aynı (0–1 koordinat): { t: 'kalem', r, p: [[x, y]…] } | { t: 'ok'|'daire'|'kutu', r, x1, y1, x2, y2 }.
// Revize isteği musteri_istek('karar', { karar: 'rev', not, isaret: { kare, tc, cizim, renk, onizleme: true } }) → Pipeline planı
// revizeye alır, işareti plana ekler (sanatçının Görevlerim'i, oynatıcısı ve After Effects kompu).
// window.ppIzle({ baslik, dosyalar: [{ url, ad, fps, kare, tcSn }], durum, onRevize(not, isaret) → Promise<bool>, onOnay() → Promise<bool> })
(function () {
  const iki = (n) => String(n).padStart(2, '0')
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  function tcYaz(kare, fps, tcSn) {
    const f = Math.round(fps) || 25
    const top = Math.round((tcSn || 0) * f) + kare
    return `${iki(Math.floor(top / (3600 * f)) % 24)}:${iki(Math.floor(top / (60 * f)) % 60)}:${iki(Math.floor(top / f) % 60)}:${iki(top % f)}`
  }
  const RENKLER = ['#ff3b30', '#ffcc00', '#34c759', '#0a84ff', '#ffffff']

  window.ppIzle = function (o) {
    let dosya = 0, sekiller = [], arac = 'kalem', renk = RENKLER[0], ciziyor = null, mesgul = false
    const k = document.createElement('div')
    k.className = 'perde izle-perde'
    k.innerHTML = `<div class="izle-kutu" role="dialog" aria-label="${esc(o.baslik)}">
      <div class="izle-ust"><b>${esc(o.baslik)}</b>${o.dosyalar.length > 1 ? `<span class="izle-sec">${o.dosyalar.map((d, i) => `<button class="gbtn" data-d="${i}" aria-pressed="${i === 0}">${esc(d.ad.replace(/\.[^.]+$/, '').split('_').slice(-2).join('_'))}</button>`).join('')}</span>` : ''}<button class="btn" data-x>Kapat</button></div>
      <div class="izle-sahne"><video playsinline preload="auto"></video><div class="izle-916" hidden><div class="izle-916-sol"></div><div class="izle-916-orta"><span class="izle-916-tut" title="Sürükleyip 9:16 alanını sağa / sola kaydırın">⇔</span></div><div class="izle-916-sag"></div></div><canvas></canvas><div class="izle-yuk">Yükleniyor…</div></div>
      <div class="izle-kontrol">
        <button class="btn" data-k="-1" title="Bir kare geri (←)">◀︎ kare</button><button class="btn ana" data-oy title="Oynat / durdur (Boşluk)">▶︎</button><button class="btn" data-k="1" title="Bir kare ileri (→)">kare ▶︎</button>
        <input type="range" class="izle-cubuk" min="0" max="0" value="0" aria-label="Kare">
        <span class="izle-tc mono">00:00:00:00</span><span class="izle-kare mono">kare 0</span>
      </div>
      <div class="izle-916-ayar" hidden>
        <button class="gbtn" data-916 aria-pressed="false" title="Görüntünün ortasındaki dikey (9:16) alanı gösterir; sağ ve sol perdeyle kapanır">▯ 9:16 alanı</button>
        <label class="izle-916-etiket">Perde <input type="range" class="izle-916-saydam" min="0" max="100" step="5" aria-label="Perdenin koyuluğu"> <span class="izle-916-yuzde mono"></span></label>
        <button class="btn" data-916-orta title="Alanı yeniden ortaya al">Ortala</button>
        <small class="gizli-not">Yalnızca görünüm: videoya, çizime ve gönderilenlere bir şey eklenmez. Alanı ⇔ tutamağıyla kaydırabilirsiniz.</small>
      </div>
      <div class="izle-cizim">
        <span>Kareye işaretle${navigator.maxTouchPoints > 0 ? ' <small style="opacity:.7">(parmakla: yarım saniye basılı tutup çizin; iki parmakla büyütün)</small>' : ''}:</span>${['kalem', 'ok', 'daire', 'kutu'].map((a) => `<button class="gbtn" data-a="${a}" aria-pressed="${a === 'kalem'}">${{ kalem: 'Kalem', ok: 'Ok', daire: 'Daire', kutu: 'Kutu' }[a]}</button>`).join('')}
        ${RENKLER.map((r) => `<button class="izle-renk" data-r="${r}" style="background:${r}" aria-pressed="${r === renk}" aria-label="Renk ${r}"></button>`).join('')}
        <button class="btn" data-geri title="Son çizimi sil">Geri al</button><button class="btn" data-temiz>Temizle</button>
      </div>
      <div class="izle-not"><textarea placeholder="${esc(o.notIpucu || 'Bu karede ne düzelsin? (Çizim isteğe bağlı; not zorunlu)')}"></textarea>
        <div class="izle-dug"><button class="btn ana" data-rev>${esc(o.gonderEtiket || 'Revize iste · bu kare')}</button>${o.onOnay ? '<button class="btn" data-onay>Onayla</button>' : ''}</div>
        <small class="gizli-not">${esc(o.gonderAciklama || '“Revize iste”: plan Animasal’da revizeye döner; notunuz ve çiziminiz o kareyle birlikte sanatçıya gider. Henüz işlenmediyse plan satırındaki “Vazgeç” ile geri çekebilirsiniz. Kapat: hiçbir şey gönderilmez.')}</small></div>
    </div>`
    document.body.appendChild(k)
    const $k = (s) => k.querySelector(s)
    const v = $k('video'), c = $k('canvas'), g = c.getContext('2d'), cubuk = $k('.izle-cubuk')
    const d = () => o.dosyalar[dosya]
    const fps = () => d().fps || 25
    const kareSay = () => d().kare || Math.max(1, Math.round((v.duration || 0) * fps()))
    const kareOf = () => Math.min(kareSay() - 1, Math.max(0, Math.floor(v.currentTime * fps() + 0.001))) // kareyeGit kare ortasına gider (+0,5); aşağı yuvarlanır
    const kareyeGit = (n) => { v.pause(); v.currentTime = (Math.max(0, Math.min(kareSay() - 1, n)) + 0.5) / fps() }
    function yukle() {
      $k('.izle-yuk').hidden = false
      v.src = d().url
      sekiller = []
      ciz()
    }
    v.addEventListener('loadedmetadata', () => { $k('.izle-yuk').hidden = true; if (v.videoWidth && v.videoHeight) $k('.izle-sahne').style.setProperty('--oran', v.videoWidth / v.videoHeight); /* 14.12: dikey / kare video kendi oranında */ cubuk.max = kareSay() - 1; perdeHazirla(); boyutla(); guncelle() })
    v.addEventListener('error', () => { $k('.izle-yuk').hidden = false; $k('.izle-yuk').textContent = 'Önizleme açılamadı (bağlantı süresi dolmuş olabilir). Pencereyi kapatıp yeniden “Önizleme”ye basın.' })
    v.addEventListener('timeupdate', guncelle)
    v.addEventListener('seeked', guncelle)
    v.addEventListener('play', () => { $k('[data-oy]').textContent = '❚❚'; sekiller = []; ciz() })
    v.addEventListener('pause', () => { $k('[data-oy]').textContent = '▶︎' })
    function guncelle() { const n = kareOf(); cubuk.value = n; $k('.izle-tc').textContent = tcYaz(n, fps(), d().tcSn); $k('.izle-kare').textContent = 'kare ' + n }
    // çizim katmanı görüntünün gerçek alanına oturur (letterbox hariç)
    let alan = { x: 0, y: 0, w: 1, h: 1 }
    function boyutla() {
      const s = $k('.izle-sahne').getBoundingClientRect()
      c.width = s.width; c.height = s.height
      const vw = v.videoWidth || 16, vh = v.videoHeight || 9, o2 = Math.min(s.width / vw, s.height / vh)
      alan = { w: vw * o2, h: vh * o2, x: (s.width - vw * o2) / 2, y: (s.height - vh * o2) / 2 }
      perdeCiz()
      ciz()
    }
    window.addEventListener('resize', boyutla)
    // 22.12 (Aytaç, BİM dikey dizi): yatay görüntüde ortadaki 9:16 alanı; sağ ve sol ayarlanabilir koyulukta perdeyle kapanır.
    // Açık / kapalı ve koyuluk bu tarayıcıda proje başına hatırlanır; kaydırma yalnızca bu pencerede (kaydedilmez).
    const perdeAnahtar = o.ayarAnahtar || ''
    const perdeOku = () => { try { return JSON.parse(localStorage.getItem(perdeAnahtar) || 'null') || {} } catch (e) { return {} } }
    const perdeYaz = () => { if (!perdeAnahtar) return; try { localStorage.setItem(perdeAnahtar, JSON.stringify({ acik: perde.acik, saydam: perde.saydam })) } catch (e) {} }
    const perde = { acik: false, saydam: 70, kayma: 0, ...perdeOku() }
    perde.kayma = 0
    function perdeHazirla() {
      const yatay = v.videoWidth && v.videoHeight && v.videoWidth / v.videoHeight > 1.2
      $k('.izle-916-ayar').hidden = !yatay
      if (!yatay) { $k('.izle-916').hidden = true; return }
      $k('[data-916]').setAttribute('aria-pressed', perde.acik)
      $k('.izle-916-saydam').value = perde.saydam
      $k('.izle-916-yuzde').textContent = perde.saydam + ' %'
      $k('.izle-916-saydam').disabled = !perde.acik
    }
    function perdeCiz() {
      const el = $k('.izle-916')
      const yatay = v.videoWidth && v.videoHeight && v.videoWidth / v.videoHeight > 1.2
      el.hidden = !(perde.acik && yatay)
      if (el.hidden) return
      const ow = Math.min(alan.w, alan.h * 9 / 16), bos = alan.w - ow
      perde.kayma = Math.max(-bos / 2, Math.min(bos / 2, perde.kayma))
      const sol = bos / 2 + perde.kayma
      Object.assign(el.style, { left: alan.x + 'px', top: alan.y + 'px', width: alan.w + 'px', height: alan.h + 'px' })
      const renk = 'rgba(0,0,0,' + (perde.saydam / 100) + ')'
      Object.assign($k('.izle-916-sol').style, { width: sol + 'px', background: renk })
      Object.assign($k('.izle-916-orta').style, { left: sol + 'px', width: ow + 'px' })
      Object.assign($k('.izle-916-sag').style, { width: Math.max(0, bos - sol) + 'px', background: renk })
    }
    const tut = $k('.izle-916-tut')
    tut.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation()
      tut.setPointerCapture(e.pointerId)
      const bas = e.clientX, ilk = perde.kayma
      const tasi = (m) => { perde.kayma = ilk + (m.clientX - bas); perdeCiz() }
      const birak = () => { tut.removeEventListener('pointermove', tasi); tut.removeEventListener('pointerup', birak); tut.removeEventListener('pointercancel', birak) }
      tut.addEventListener('pointermove', tasi); tut.addEventListener('pointerup', birak); tut.addEventListener('pointercancel', birak)
    })
    $k('.izle-916-saydam').addEventListener('input', (e) => { perde.saydam = +e.target.value; $k('.izle-916-yuzde').textContent = perde.saydam + ' %'; perdeYaz(); perdeCiz() })
    function sekil(s) {
      const X = (q) => alan.x + q * alan.w, Y = (q) => alan.y + q * alan.h
      g.save(); g.strokeStyle = s.r; g.fillStyle = s.r; g.lineWidth = Math.max(2, alan.w / 300); g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 3
      if (s.t === 'kalem') { g.beginPath(); (s.p || []).forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke() }
      else if (s.t === 'kutu') g.strokeRect(X(Math.min(s.x1, s.x2)), Y(Math.min(s.y1, s.y2)), Math.abs(s.x2 - s.x1) * alan.w, Math.abs(s.y2 - s.y1) * alan.h)
      else if (s.t === 'daire') { g.beginPath(); g.ellipse(X((s.x1 + s.x2) / 2), Y((s.y1 + s.y2) / 2), (Math.abs(s.x2 - s.x1) * alan.w) / 2, (Math.abs(s.y2 - s.y1) * alan.h) / 2, 0, 0, Math.PI * 2); g.stroke() }
      else if (s.t === 'ok') { const x1 = X(s.x1), y1 = Y(s.y1), x2 = X(s.x2), y2 = Y(s.y2), a = Math.atan2(y2 - y1, x2 - x1), u = Math.max(10, alan.w / 60); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - u * Math.cos(a - 0.5), y2 - u * Math.sin(a - 0.5)); g.lineTo(x2 - u * Math.cos(a + 0.5), y2 - u * Math.sin(a + 0.5)); g.closePath(); g.fill() }
      g.restore()
    }
    function ciz() { g.clearRect(0, 0, c.width, c.height); sekiller.forEach(sekil); if (ciziyor) sekil(ciziyor) }
    const nokta = (e) => { const r = c.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left - alan.x) / alan.w)), Math.min(1, Math.max(0, (e.clientY - r.top - alan.y) / alan.h))] }
    // 17.12 (Aytaç: "telefonda büyütmeye çalışırken hemen çizdi"): parmakla çizim ancak 0,4 sn basılı tutunca başlar
    // (kısa titreşim); iki parmak (büyütme) ya da basar basmaz kaydırma çizmez. Fare ve kalem eskisi gibi hemen çizer.
    const basla = (e) => {
      if (!v.paused) v.pause()
      const [x, y] = nokta(e)
      ciziyor = arac === 'kalem' ? { t: 'kalem', r: renk, p: [[x, y]] } : { t: arac, r: renk, x1: x, y1: y, x2: x, y2: y }
    }
    let bekleyen = null // { id, x, y, zaman, son }
    const parmaklar = new Set()
    const bekleyeniBirak = () => { if (bekleyen) { clearTimeout(bekleyen.zaman); bekleyen = null; c.classList.remove('izle-bekle') } }
    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') { try { c.setPointerCapture(e.pointerId) } catch {} return basla(e) }
      parmaklar.add(e.pointerId)
      if (parmaklar.size > 1) { bekleyeniBirak(); if (ciziyor && ciziyor.t === 'kalem' && ciziyor.p.length < 4) { ciziyor = null; ciz() } return }
      bekleyeniBirak()
      bekleyen = { id: e.pointerId, x: e.clientX, y: e.clientY, son: e }
      c.classList.add('izle-bekle')
      bekleyen.zaman = setTimeout(() => {
        if (!bekleyen || parmaklar.size !== 1) return bekleyeniBirak()
        const ev = bekleyen.son
        try { c.setPointerCapture(bekleyen.id) } catch {}
        bekleyeniBirak()
        navigator.vibrate?.(25)
        basla(ev); ciz()
      }, 400)
    })
    const parmakBitti = (e) => { if (e.pointerType === 'touch') { parmaklar.delete(e.pointerId); if (bekleyen?.id === e.pointerId) bekleyeniBirak() } }
    c.addEventListener('pointercancel', (e) => { parmakBitti(e); if (e.pointerType === 'touch') { ciziyor = null; ciz() } })
    c.addEventListener('pointermove', (e) => {
      if (bekleyen && e.pointerId === bekleyen.id) {
        if (Math.hypot(e.clientX - bekleyen.x, e.clientY - bekleyen.y) > 10) bekleyeniBirak() // basar basmaz kaydırdı: çizim değil
        else bekleyen.son = e
        return
      }
      if (!ciziyor) return
      const [x, y] = nokta(e)
      if (ciziyor.t === 'kalem') ciziyor.p.push([x, y]); else { ciziyor.x2 = x; ciziyor.y2 = y }
      ciz()
    })
    c.addEventListener('pointerup', (e) => {
      parmakBitti(e)
      if (!ciziyor) return
      if (ciziyor.t === 'kalem') { const p = ciziyor.p, adim = Math.max(1, Math.ceil(p.length / 200)); ciziyor.p = p.filter((_, i) => i % adim === 0 || i === p.length - 1).map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)]) }
      else for (const a of ['x1', 'y1', 'x2', 'y2']) ciziyor[a] = +ciziyor[a].toFixed(4)
      sekiller.push(ciziyor); ciziyor = null; ciz()
    })
    function kapat() { v.pause(); v.removeAttribute('src'); window.removeEventListener('resize', boyutla); document.removeEventListener('keydown', tus); k.remove() }
    function tus(e) {
      if (e.target.tagName === 'TEXTAREA') return
      if (e.key === 'Escape') kapat()
      else if (e.key === 'ArrowLeft') { e.preventDefault(); kareyeGit(kareOf() - (e.shiftKey ? 10 : 1)) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); kareyeGit(kareOf() + (e.shiftKey ? 10 : 1)) }
      else if (e.key === ' ') { e.preventDefault(); v.paused ? v.play() : v.pause() }
    }
    document.addEventListener('keydown', tus)
    cubuk.addEventListener('input', () => { kareyeGit(+cubuk.value); sekiller = []; ciz() })
    k.addEventListener('click', async (e) => {
      const b = e.target.closest('button')
      if (b && b.hasAttribute('data-x')) return kapat() // dışarı tıklamak kapatmaz (çizim kaybolmasın)
      if (!b) return
      if (b.dataset.k) { kareyeGit(kareOf() + +b.dataset.k); sekiller = []; ciz(); return }
      if (b.hasAttribute('data-oy')) { v.paused ? v.play() : v.pause(); return }
      if (b.hasAttribute('data-916')) { perde.acik = !perde.acik; perdeYaz(); perdeHazirla(); perdeCiz(); return }
      if (b.hasAttribute('data-916-orta')) { perde.kayma = 0; perdeCiz(); return }
      if (b.dataset.d != null) { dosya = +b.dataset.d; k.querySelectorAll('[data-d]').forEach((x) => x.setAttribute('aria-pressed', x === b)); yukle(); return }
      if (b.dataset.a) { arac = b.dataset.a; k.querySelectorAll('[data-a]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return }
      if (b.dataset.r) { renk = b.dataset.r; k.querySelectorAll('[data-r]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return }
      if (b.hasAttribute('data-geri')) { sekiller.pop(); ciz(); return }
      if (b.hasAttribute('data-temiz')) { sekiller = []; ciz(); return }
      if (b.hasAttribute('data-rev') && !mesgul) {
        const not = $k('textarea').value.trim()
        if (!not) { $k('textarea').focus(); $k('textarea').placeholder = o.notZorunlu || 'Önce bu karede ne düzeleceğini yazın'; return }
        mesgul = true; b.disabled = true
        const n = kareOf()
        const ok = await o.onRevize(not, { kare: n, tc: tcYaz(n, fps(), d().tcSn), cizim: sekiller, renk, onizleme: true, dosya: d().ad })
        mesgul = false; b.disabled = false
        if (ok) kapat()
        return
      }
      if (b.hasAttribute('data-onay') && !mesgul) { mesgul = true; const ok = await o.onOnay(); mesgul = false; if (ok) kapat() }
    })
    yukle()
  }
})()
