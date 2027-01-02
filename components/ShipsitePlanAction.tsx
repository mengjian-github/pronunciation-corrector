"use client";

// The provider returns to the site's own pricing page. A yearly plan may
// now be hidden behind the default monthly switch. Reveal its existing
// terms and button only. A return query is neither an order nor a price.
import { useEffect, useRef, useState, type ReactNode } from "react";

const hints: Record<string, string> = {
  en: "To try again, review this plan and its price.",
  zh: "如需重试，请先确认这个套餐和价格。",
  ja: "再試行する前に、このプランと料金をご確認ください。",
  ko: "다시 시도하려면 이 요금제와 가격을 확인하세요.",
  es: "Antes de volver a intentarlo, revisa este plan y su precio.",
  pt: "Confira este plano e o preço antes de tentar novamente.",
  fr: "Vérifiez cette offre et son prix avant de réessayer.",
  de: "Prüfe diesen Tarif und den Preis vor einem erneuten Versuch.",
  it: "Prima di riprovare, controlla questo piano e il prezzo.",
  nl: "Controleer dit abonnement en de prijs voordat je het opnieuw probeert.",
  ru: "Перед повторной попыткой проверьте тариф и цену.",
  pl: "Przed kolejną próbą sprawdź ten plan i jego cenę.",
  tr: "Tekrar denemeden önce bu planı ve fiyatı kontrol edin.",
  id: "Periksa paket dan harganya sebelum mencoba lagi.",
  vi: "Kiểm tra gói này và giá trước khi thử lại.",
  th: "ตรวจสอบแพ็กเกจและราคาก่อนลองอีกครั้ง",
  ar: "راجع هذه الباقة وسعرها قبل إعادة المحاولة.",
  hi: "दोबारा कोशिश करने से पहले यह प्लान और इसकी कीमत जाँच लें।",
};

const tag = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;

// A completed purchase returns to the plans page: thank the buyer and invite
// feedback through the site's own contact page. No promise, no review text.
const feedback: Record<string, { text: string; link: string }> = {
  en: { text: "Payment complete — thank you. How is the plan working for you?", link: "Leave feedback" },
  zh: { text: "付款已完成，谢谢您。这个套餐用起来怎么样？", link: "留下反馈" },
  ja: { text: "お支払いが完了しました。ありがとうございます。プランの使い心地をお聞かせください。", link: "フィードバックを送る" },
  ko: { text: "결제가 완료되었습니다. 감사합니다. 플랜은 어떤가요?", link: "피드백 보내기" },
  es: { text: "Pago completado, gracias. ¿Qué tal funciona el plan?", link: "Dejar comentarios" },
  pt: { text: "Pagamento concluído, obrigado. Como está o plano?", link: "Deixar feedback" },
  fr: { text: "Paiement effectué, merci. Que pensez-vous de cette offre ?", link: "Donner votre avis" },
  de: { text: "Zahlung abgeschlossen, danke. Wie funktioniert der Tarif für dich?", link: "Feedback geben" },
  it: { text: "Pagamento completato, grazie. Come funziona questo piano?", link: "Lascia un feedback" },
  nl: { text: "Betaling voltooid, bedankt. Hoe bevalt het abonnement?", link: "Feedback geven" },
  ru: { text: "Оплата прошла, спасибо. Как вам тариф?", link: "Оставить отзыв" },
  pl: { text: "Płatność zakończona, dziękujemy. Jak działa ten plan?", link: "Prześlij opinię" },
  tr: { text: "Ödeme tamamlandı, teşekkürler. Paket nasıl gidiyor?", link: "Geri bildirim gönder" },
  id: { text: "Pembayaran selesai, terima kasih. Bagaimana paket ini bekerja untuk Anda?", link: "Beri masukan" },
  vi: { text: "Thanh toán hoàn tất, cảm ơn bạn. Gói này dùng thế nào?", link: "Gửi phản hồi" },
  th: { text: "ชำระเงินเรียบร้อย ขอบคุณ แพ็กเกจใช้ได้ดีแค่ไหน?", link: "ส่งความคิดเห็น" },
  ar: { text: "تم الدفع، شكرًا لك. كيف يعمل هذا الباقة لديك؟", link: "أرسل ملاحظاتك" },
  hi: { text: "भुगतान पूरा हुआ, धन्यवाद। यह प्लान कैसा लग रहा है?", link: "फ़ीडबैक भेजें" },
};

function matches(link: HTMLAnchorElement, plan: string, offer: string | null): boolean {
  if (link.closest("[hidden],[inert],[aria-hidden=true],[disabled],[aria-disabled=true]")) return false;
  let url: URL;
  try { url = new URL(link.href); } catch { return false; }
  const q = url.searchParams;
  if (url.origin !== location.origin || !/^\/api\/pay\/checkout\/?$/.test(url.pathname)
    || q.getAll("plan").length !== 1 || q.get("plan") !== plan || q.getAll("offer").length > 1) return false;
  if ([link.dataset.product, ...q.getAll("product")].some((id) => id !== undefined && id !== plan)) return false;
  const ids = [q.get("offer"), link.dataset.offer, link.dataset.shipsiteOffer].filter((id) => id != null);
  // Without an offer on the return we can only restore the ordinary plan.
  return (offer === null || ids.length > 0) && ids.every((id) => id === (offer ?? plan));
}

export function ShipsitePlanAction({ children }: { children: ReactNode }) {
  const action = useRef<HTMLDivElement>(null);
  const [hint, setHint] = useState("");
  const [thanks, setThanks] = useState<{ text: string; link: string } | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const checkout = q.get("checkout");
    if (q.getAll("checkout").length !== 1 || checkout === null) return;
    const lang = document.documentElement.lang.toLowerCase().split("-")[0] ?? "";
    if (checkout === "success" || checkout === "completed") {
      // A completed purchase: invite feedback; plan matching stays for retries only.
      if (Object.hasOwn(feedback, lang)) setThanks(feedback[lang]);
      return;
    }
    if (!["canceled", "failed"].includes(checkout)) return;
    const plan = q.get("plan"), offer = q.get("offer");
    if (!plan || !tag.test(plan) || q.getAll("plan").length !== 1 || q.getAll("offer").length > 1 || (offer !== null && !tag.test(offer))) return;
    const box = action.current;
    const wrap = box?.closest(".ss-plans-wrap");
    if (!box || !wrap || document.querySelector("[data-shipsite-checkout-retry]")) return;
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(".ss-plan-action a[href]"))
      .filter((link) => matches(link, plan, offer));
    if (links.length !== 1 || !box.contains(links[0])) return;
    const period = box.closest<HTMLElement>(".ss-plan")?.dataset.billing;
    const switcher = wrap.querySelector(".ss-plan-periods");
    if (period && switcher) {
      const radios = Array.from(switcher.querySelectorAll<HTMLInputElement>('input[type="radio"][name="ss-billing"]'));
      const target = radios.find((radio) => radio.value === period);
      // Never override a visitor who already picked another period while the page hydrated.
      if (!target || target.matches(":disabled") || radios.some((radio) => radio.checked && !radio.defaultChecked && radio !== target)) return;
      if (document.querySelectorAll(".ss-plan-periods").length > 1) return;
      target.checked = true;
    }
    if (Object.hasOwn(hints, lang)) setHint(hints[lang]);
  }, []);
  return <div className="ss-plan-action" ref={action}>
    {hint ? <p data-shipsite-checkout-retry="" role="status" className="ss-plan-terms">{hint}</p> : null}
    {thanks ? (
      <p data-shipsite-checkout-feedback="" role="status" className="ss-plan-terms">
        {thanks.text} <a href="/contact/">{thanks.link}</a>
      </p>
    ) : null}
    {children}
  </div>;
}
