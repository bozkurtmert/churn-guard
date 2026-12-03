from __future__ import annotations

from typing import Any

import httpx
import numpy as np
import pandas as pd

from app.config import settings
from app.core.email_service import _fmt_money


def assign_priority_quadrants(
    scored_df: pd.DataFrame,
    high_risk_threshold: float = 0.50,
    clv_quantile: float = 0.60,
) -> pd.Series:
    """
    2x2 Business Strategy Matrix (CLV x Churn Risk):
      - vip_rescue:        High CLV & High Risk  -> Immediate personal outreach / VIP incentive
      - automated_winback: Low/Mid CLV & High Risk -> Low-cost automated email/push coupon
      - loyalty_reward:    High CLV & Low Risk   -> Loyalty perks & early access (avoid margin-burning discounts)
      - low_priority:      Low/Mid CLV & Low Risk -> Standard organic newsletter
    """
    if scored_df.empty:
        return pd.Series([], dtype=str)

    clv_cutoff = float(scored_df["predicted_clv"].quantile(min(0.95, max(0.30, clv_quantile))))
    quadrants: list[str] = []
    for clv, prob in zip(scored_df["predicted_clv"], scored_df["churn_probability"]):
        high_clv = clv >= clv_cutoff
        high_risk = prob >= high_risk_threshold
        if high_clv and high_risk:
            quadrants.append("vip_rescue")
        elif (not high_clv) and high_risk:
            quadrants.append("automated_winback")
        elif high_clv and (not high_risk):
            quadrants.append("loyalty_reward")
        else:
            quadrants.append("low_priority")
    return pd.Series(quadrants, index=scored_df.index)


def build_default_action(
    row: dict[str, Any],
    tone: str = "balanced",
    max_discount_pct: int | None = None,
    currency: str = "USD",
) -> dict[str, Any]:
    """Deterministic, margin-aware bilingual retention recommendation per customer with tone variations."""
    quadrant = row["priority_quadrant"]
    cat = row.get("favorite_category", "General")
    name = row.get("customer_name", "Valued Customer")
    recency = int(round(float(row.get("recency_days", 0))))
    ret_rate = float(row.get("return_rate", 0.0))
    clv = float(row.get("predicted_clv", 0.0))
    prob = float(row.get("churn_probability", 0.0))
    clv_str = _fmt_money(clv, currency)

    def _cap(val: int) -> int:
        return min(val, max_discount_pct) if max_discount_pct is not None else val

    if quadrant == "vip_rescue":
        discount = _cap(20 if prob >= 0.78 else 15)
        if tone == "concierge":
            channel = "Dedicated VIP Concierge Call + Email"
            en_title = "Executive Concierge Outreach"
            tr_title = "Özel Müşteri Temsilcisi İletişimi"
            en_msg = (
                f"Dear {name}, your dedicated account director would love to personally check in on your {cat} experience "
                f"and share a complimentary {discount}% VIP privilege credit with priority white-glove delivery."
            )
            tr_msg = (
                f"Sayın {name}, özel müşteri direktörümüz {cat} deneyiminiz hakkında birebir görüşmek "
                f"ve öncelikli VIP teslimat eşliğinde %{discount} ayrıcalık kredinizi tanımlamak istiyor."
            )
        elif tone == "urgency":
            channel = "Priority SMS + VIP Email"
            en_title = f"72-Hour VIP Retention Offer ({discount}% Off)"
            tr_title = f"72 Saatlik Acil VIP Teklifi (%{discount} İndirim)"
            en_msg = (
                f"Hi {name}, your exclusive {discount}% VIP privilege in {cat} expires in 72 hours. "
                f"Complete your next order this week to retain your priority member benefits."
            )
            tr_msg = (
                f"Merhaba {name}, {cat} kategorisinde geçerli %{discount} özel VIP indiriminiz 72 saat içinde sona eriyor. "
                f"Öncelikli üyelik ayrıcalıklarınızı korumak için bu hafta fırsatınızı değerlendirin."
            )
        elif tone == "value_add":
            channel = "VIP Loyalty Club + Email"
            val_disc = _cap(min(discount, 10))
            discount = val_disc
            en_title = "VIP Experience Upgrade + Bonus Credit"
            tr_title = "VIP Deneyim Yükseltmesi + Ek Puan"
            en_msg = (
                f"Hi {name}, we upgraded your account with complimentary express shipping, priority support, "
                f"and {discount}% courtesy credit for your next {cat} selection."
            )
            tr_msg = (
                f"Merhaba {name}, hesabınıza ücretsiz hızlı kargo, öncelikli destek ve bir sonraki {cat} "
                f"siparişiniz için %{discount} nezaket indirimi tanımladık."
            )
        else:
            channel = "Personal Account Manager + Email"
            if ret_rate >= 0.15:
                en_title = "VIP Quality Care + Concierge Follow-up"
                tr_title = "VIP Memnuniyet Görüşmesi + Özel Destek"
                en_msg = (
                    f"Hi {name}, we noticed some recent returns in {cat}. We'd love to make it right — "
                    f"your dedicated specialist reserved a {discount}% VIP credit and complimentary express shipping on your next order."
                )
                tr_msg = (
                    f"Merhaba {name}, {cat} kategorisinde son dönemde yaşadığınız iadeleri fark ettik. "
                    f"Deneyiminizi telafi etmek için bir sonraki siparişinizde geçerli %{discount} VIP indirim ve ücretsiz hızlı kargo tanımladık."
                )
            else:
                en_title = f"VIP Win-Back Offer ({discount}% Off)"
                tr_title = f"VIP Geri Kazanım Teklifi (%{discount} İndirim)"
                en_msg = (
                    f"Hi {name}, it's been {recency} days since your last order in {cat}. "
                    f"As one of our top members (est. annual value {clv_str}), enjoy an exclusive {discount}% privilege code valid for 7 days."
                )
                tr_msg = (
                    f"Merhaba {name}, {cat} kategorisindeki son siparişinizin üzerinden {recency} gün geçti. "
                    f"Öncelikli müşterimiz olarak 7 gün geçerli özel %{discount} VIP indirim kodunuzu hemen kullanabilirsiniz."
                )
    elif quadrant == "automated_winback":
        discount = _cap(12 if prob >= 0.72 else 10)
        if tone == "urgency":
            channel = "Automated Push + SMS"
            en_title = f"48-Hour Win-Back Flash Code ({discount}%)"
            tr_title = f"48 Saatlik Geri Kazanım Kodu (%{discount})"
            en_msg = (
                f"Hurry {name} — unlock {discount}% off trending {cat} essentials before midnight tomorrow."
            )
            tr_msg = (
                f"Acele edin {name}! {cat} kategorisindeki favori ürünlerde geçerli %{discount} indiriminiz yarın gece sona eriyor."
            )
        elif tone == "value_add":
            channel = "Automated Email"
            discount = _cap(5)
            en_title = "Free Express Shipping + Bonus Points"
            tr_title = "Ücretsiz Hızlı Kargo + Bonus Puan"
            en_msg = (
                f"Hi {name}, enjoy complimentary express delivery plus {discount}% off curated {cat} picks this week."
            )
            tr_msg = (
                f"Merhaba {name}, bu hafta {cat} seçkisinde ücretsiz hızlı kargo ve %{discount} ek avantaj sizi bekliyor."
            )
        elif tone == "concierge":
            channel = "Customer Success Email"
            is_dormant = recency > 90
            en_title = f"Personal Check-In & {discount}% {'Win-Back' if is_dormant else 'Welcome Back'}"
            tr_title = f"Kişisel Memnuniyet Notu & %{discount} {'Geri Dönüş Teklifi' if is_dormant else 'Özel Teklif'}"
            en_msg = (
                f"Hi {name}, we'd love to welcome you back. Here is a personal {discount}% win-back code for {cat}, no minimum spend."
                if is_dormant
                else f"Hi {name}, we value having you with us. Here is a personal {discount}% welcome-back code for {cat}, no minimum spend."
            )
            tr_msg = (
                f"Merhaba {name}, sizi tekrar aramızda görmek isteriz. {cat} kategorisinde alt limitsiz %{discount} size özel geri dönüş kodu tanımladık."
            )
        else:
            channel = "Automated Email / Push"
            en_title = f"Automated Win-Back Coupon ({discount}%)"
            tr_title = f"Otomatik Geri Kazanım Kuponu (%{discount})"
            en_msg = (
                f"We miss you, {name}! Discover what's new in {cat} and unlock {discount}% off your next checkout."
            )
            tr_msg = (
                f"Sizi özledik {name}! {cat} kategorisindeki yeni ürünleri keşfedin ve sonraki siparişinizde %{discount} indirim kazanın."
            )
    elif quadrant == "loyalty_reward":
        discount = 0
        channel = "VIP Loyalty Club"
        if tone == "concierge":
            en_title = "Private Preview Invitation (No Discount)"
            tr_title = "Özel Koleksiyon Daveti (İndirimsiz)"
            en_msg = (
                f"Dear {name}, as a valued loyal partner, you're invited to our private {cat} preview 48 hours before public release."
            )
            tr_msg = (
                f"Sayın {name}, sadık üyemiz olarak yeni {cat} koleksiyonumuzun 48 saat erken özel ön gösterimine davetlisiniz."
            )
        elif tone == "value_add":
            en_title = "Double Points & Priority Fulfillment"
            tr_title = "2x Sadakat Puanı & Öncelikli Teslimat"
            en_msg = (
                f"Hi {name}, your account now earns 2x loyalty rewards and complimentary priority dispatch on all {cat} orders."
            )
            tr_msg = (
                f"Merhaba {name}, tüm {cat} siparişlerinizde 2 kat sadakat puanı ve ücretsiz öncelikli gönderim tanımlandı."
            )
        else:
            en_title = "Early Access & Loyalty Perks (No Discount Needed)"
            tr_title = "Erken Erişim & Sadakat Ayrıcalığı (İndirimsiz)"
            en_msg = (
                f"Thank you for being a loyal member, {name}! You've unlocked early access to upcoming {cat} drops and double loyalty points."
            )
            tr_msg = (
                f"Sadık müşterimiz olduğunuz için teşekkürler {name}! Yeni {cat} koleksiyonuna erken erişim ve 2x puan ayrıcalığınız tanımlandı."
            )
    else:
        discount = 0
        channel = "Monthly Newsletter"
        if tone == "value_add":
            en_title = "Curated Category Digest & Bundle Guide"
            tr_title = "Kişiselleştirilmiş Kategori Özeti & Rehber"
            en_msg = (
                f"Hi {name}, explore top-rated {cat} combinations and seasonal tips tailored to your past orders."
            )
            tr_msg = (
                f"Merhaba {name}, önceki siparişlerinize göre seçtiğimiz en popüler {cat} kombinasyonlarını inceleyin."
            )
        else:
            en_title = "Organic Nurture & Cross-Sell"
            tr_title = "Organik Bülten & Çapraz Satış"
            en_msg = (
                f"Hi {name}, check out curated picks matching your interest in {cat}."
            )
            tr_msg = (
                f"Merhaba {name}, {cat} ilgi alanınıza göre seçtiğimiz yeni önerilere göz atın."
            )

    return {
        "quadrant": quadrant,
        "suggested_discount_pct": discount,
        "channel": channel,
        "tone": tone,
        "title_en": en_title,
        "title_tr": tr_title,
        "message_en": en_msg,
        "message_tr": tr_msg,
        "source": "rule_engine",
    }


def generate_personalized_offer(
    customer: dict[str, Any],
    language: str = "en",
    max_discount_pct: int = 25,
    use_llm: bool = False,
    tone: str = "balanced",
    currency: str = "USD",
) -> dict[str, Any]:
    """Generate a tailored retention offer, optionally enhanced by OpenAI when configured."""
    base = build_default_action(customer, tone=tone, max_discount_pct=max_discount_pct, currency=currency)

    if use_llm and settings.openai_api_key:
        lang_label = "Turkish" if language == "tr" else "English"
        prompt = (
            f"Write a concise, empathetic 2-sentence e-commerce retention message in {lang_label} for customer "
            f"{customer['customer_name']}. Favorite category: {customer['favorite_category']}. "
            f"Days since last order: {customer['recency_days']}. Churn probability: {customer['churn_probability']*100:.0f}%. "
            f"Max discount allowed: {base['suggested_discount_pct']}%. Do not sound pushy."
        )
        try:
            resp = httpx.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                json={
                    "model": settings.openai_model,
                    "messages": [
                        {"role": "system", "content": "You are a senior CRM & retention strategist."},
                        {"role": "user", "content": prompt},
                    ],
                    "max_tokens": 140,
                    "temperature": 0.6,
                },
                timeout=12.0,
            )
            resp.raise_for_status()
            llm_text = resp.json()["choices"][0]["message"]["content"].strip()
            if language == "tr":
                base["message_tr"] = llm_text
            else:
                base["message_en"] = llm_text
            base["source"] = f"llm:{settings.openai_model}"
        except Exception:
            base["source"] = "rule_engine_fallback"

    return base


def simulate_retention_roi(
    customers: list[dict[str, Any]],
    risk_threshold: float = 0.65,
    discount_pct: float = 15.0,
    expected_save_rate: float = 0.28,
    campaign_fixed_cost: float = 250.0,
    min_clv: float = 0.0,
    quadrant_filter: str | None = None,
) -> dict[str, Any]:
    """
    Financial ROI & Revenue Recovery Simulator for management decision-making.
    """
    targeted = [
        c for c in customers
        if c["churn_probability"] >= risk_threshold
        and c["predicted_clv"] >= min_clv
        and (not quadrant_filter or quadrant_filter == "all" or c["priority_quadrant"] == quadrant_filter)
    ]

    target_count = len(targeted)
    if target_count == 0:
        return {
            "target_customer_count": 0,
            "at_risk_revenue": 0.0,
            "expected_saved_customers": 0,
            "projected_saved_revenue": 0.0,
            "discount_cost": 0.0,
            "total_campaign_cost": round(campaign_fixed_cost, 2),
            "net_revenue_impact": round(-campaign_fixed_cost, 2),
            "projected_roi_pct": 0.0,
            "break_even_save_rate_pct": 0.0,
            "top_targets": [],
        }

    # Expected revenue at risk = sum(predicted_clv * churn_probability)
    at_risk_rev = float(sum(c["predicted_clv"] * c["churn_probability"] for c in targeted))
    # Discount applies on rescued customers' next order cycle (~45% of annual CLV)
    saved_rev = at_risk_rev * expected_save_rate
    discount_cost = saved_rev * (discount_pct / 100.0) * 0.45
    total_cost = campaign_fixed_cost + discount_cost
    net_impact = saved_rev - total_cost
    if total_cost > 0:
        roi_pct = (net_impact / total_cost) * 100.0
    elif saved_rev > 0:
        roi_pct = 999.9
    else:
        roi_pct = 0.0
    expected_saved_customers = int(round(target_count * expected_save_rate))

    # Break-even save rate
    denom = at_risk_rev * (1.0 - (discount_pct / 100.0) * 0.45)
    break_even = (campaign_fixed_cost / denom) * 100.0 if denom > 0 else 0.0

    top_targets = sorted(targeted, key=lambda x: x["predicted_clv"] * x["churn_probability"], reverse=True)[:6]

    return {
        "target_customer_count": target_count,
        "at_risk_revenue": round(at_risk_rev, 2),
        "expected_saved_customers": expected_saved_customers,
        "projected_saved_revenue": round(saved_rev, 2),
        "discount_cost": round(discount_cost, 2),
        "total_campaign_cost": round(total_cost, 2),
        "net_revenue_impact": round(net_impact, 2),
        "projected_roi_pct": round(roi_pct, 1),
        "break_even_save_rate_pct": round(min(100.0, break_even), 2),
        "top_targets": [
            {
                "customer_id": c["customer_id"],
                "customer_name": c["customer_name"],
                "churn_probability": c["churn_probability"],
                "predicted_clv": c["predicted_clv"],
                "priority_quadrant": c["priority_quadrant"],
            }
            for c in top_targets
        ],
    }
