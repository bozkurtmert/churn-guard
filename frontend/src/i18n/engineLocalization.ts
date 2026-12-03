import { fmtCurrency } from '../api/client'
import { Lang, tpl } from './translations'

interface EngineStrings {
  features: Record<string, string>
  segments: Record<string, string>
  driftStable: string
  driftModerateWithFeat: string
  driftModerateFallback: string
  driftHighWithFeat: string
  driftHighFallback: string
  warnings: {
    missingIds: string
    invalidDates: string
    duplicates: string
    returns: string
    dateRange: string
  }
  drivers: {
    recency_days: string
    spend_dormant: string
    spend_drop: string
    spend_healthy: string
    freq_dormant: string
    freq_slow: string
    freq_steady: string
    return_rate: string
    frequency: string
    avg_days_between_orders: string
    recency_to_interval_ratio: string
    orders_per_month: string
    monetary_total: string
    category_diversity: string
    tenure_days: string
    avg_order_value: string
    max_single_order: string
  }
  offers: {
    chPersonal: string
    chAutomated: string
    chLoyalty: string
    chNewsletter: string
    vipCareTitle: string
    vipCareMsg: string
    vipWinbackTitle: string
    vipWinbackMsg: string
    autoWinbackTitle: string
    autoWinbackMsg: string
    loyaltyTitle: string
    loyaltyMsg: string
    organicTitle: string
    organicMsg: string
  }
}

const ENGINE_LOCALE: Record<Lang, EngineStrings> = {
  en: {
    features: {
      recency_days: 'Days Since Last Purchase',
      frequency: 'Total Order Count',
      monetary_total: 'Cumulative Net Spend',
      avg_order_value: 'Average Order Value',
      tenure_days: 'Customer Tenure (Days)',
      avg_days_between_orders: 'Avg. Days Between Orders',
      recency_to_interval_ratio: 'Overdue Order Ratio',
      orders_per_month: 'Monthly Order Velocity',
      spend_trend_ratio: '90-Day Spend Momentum',
      freq_trend_ratio: '90-Day Order Frequency Trend',
      category_diversity: 'Product Category Breadth',
      return_rate: 'Return / Cancellation Rate',
      max_single_order: 'Highest Single Order',
    },
    segments: {
      Champions: 'Champions',
      'Loyal Customers': 'Loyal Customers',
      'Potential Loyalists': 'Potential Loyalists',
      'Cant Lose Them': "Can't Lose Them",
      'At Risk': 'At Risk',
      'Need Attention': 'Need Attention',
      Hibernating: 'Hibernating',
    },
    driftStable: 'Customer behavior matches the training baseline well. No immediate action is required.',
    driftModerateWithFeat:
      "Moderate behavioral movement in '{feature}' ({train} → {current}). Retraining on the exact same file won't change this; upload newer period orders when available and retrain.",
    driftModerateFallback: 'Moderate data shift detected. Upload newer orders when available and retrain.',
    driftHighWithFeat:
      "High behavioral shift in '{feature}' ({train} → {current}). Upload fresh recent transactions (Excel/CSV/SQL) and retrain the model.",
    driftHighFallback: 'Significant distribution shift detected. Upload fresh recent data and retrain the model.',
    warnings: {
      missingIds: '{n} rows had missing customer IDs and were excluded.',
      invalidDates: '{n} rows had invalid dates and were excluded.',
      duplicates: '{n} exact duplicate records were automatically deduplicated.',
      returns: '{n} return/cancellation rows ({pct}%) detected and encoded as return-rate features.',
      dateRange: 'Date range is {days} days; 180+ days is ideal for seasonal churn accuracy.',
    },
    drivers: {
      recency_days: 'No purchase for {val} days',
      spend_dormant: 'No spending activity in the last 180 days (dormant)',
      spend_drop: 'Recent 90-day spending dropped ~{pct}% vs prior period',
      spend_healthy: 'Healthy spending momentum ({val}x recent vs prior)',
      freq_dormant: 'No orders placed in the last 180 days (dormant)',
      freq_slow: 'Order cadence slowed down ({val}x vs prior 90d)',
      freq_steady: 'Consistent order cadence ({val}x vs prior 90d)',
      return_rate: 'Return/cancellation rate is {pct}%',
      frequency: 'Completed {val} total orders',
      avg_days_between_orders: 'Buys every ~{val} days on average',
      recency_to_interval_ratio: 'Wait time is {val}x longer than usual reorder cycle',
      orders_per_month: 'Places ~{val} orders per month on average',
      monetary_total: 'Lifetime net spend is {money}',
      category_diversity: 'Shops across {val} product categories',
      tenure_days: 'Customer tenure is {val} days',
      avg_order_value: 'Average basket size is {money}',
      max_single_order: 'Max single order value is {money}',
    },
    offers: {
      chPersonal: 'Personal Account Manager + Email',
      chAutomated: 'Automated Email / Push',
      chLoyalty: 'VIP Loyalty Club',
      chNewsletter: 'Monthly Newsletter',
      vipCareTitle: 'VIP Quality Care + Concierge Follow-up',
      vipCareMsg:
        "Hi {name}, we noticed some recent returns in {cat}. We'd love to make it right — your dedicated specialist reserved a {discount}% VIP credit and complimentary express shipping on your next order.",
      vipWinbackTitle: 'VIP Win-Back Offer ({discount}% Off)',
      vipWinbackMsg:
        "Hi {name}, it's been {recency} days since your last order in {cat}. As one of our top members (est. annual value {clv}), enjoy an exclusive {discount}% privilege code valid for 7 days.",
      autoWinbackTitle: 'Automated Win-Back Coupon ({discount}%)',
      autoWinbackMsg:
        "We miss you, {name}! Discover what's new in {cat} and unlock {discount}% off your next checkout.",
      loyaltyTitle: 'Early Access & Loyalty Perks (No Discount Needed)',
      loyaltyMsg:
        "Thank you for being a loyal member, {name}! You've unlocked early access to upcoming {cat} drops and double loyalty points.",
      organicTitle: 'Organic Nurture & Cross-Sell',
      organicMsg: 'Hi {name}, check out curated picks matching your interest in {cat}.',
    },
  },
  tr: {
    features: {
      recency_days: 'Son Siparişten Geçen Gün',
      frequency: 'Toplam Sipariş Sayısı',
      monetary_total: 'Toplam Net Harcama',
      avg_order_value: 'Ortalama Sepet Tutarı',
      tenure_days: 'Müşteri Kıdemi (Gün)',
      avg_days_between_orders: 'Siparişler Arası Ortalama Gün',
      recency_to_interval_ratio: 'Sipariş Gecikme Katsayısı',
      orders_per_month: 'Aylık Sipariş Hızı',
      spend_trend_ratio: '90 Günlük Harcama Trendi',
      freq_trend_ratio: '90 Günlük Sipariş Sıklığı Trendi',
      category_diversity: 'Satın Alınan Kategori Çeşitliliği',
      return_rate: 'İade / İptal Oranı',
      max_single_order: 'En Yüksek Tekil Sipariş',
    },
    segments: {
      Champions: 'Şampiyonlar',
      'Loyal Customers': 'Sadık Müşteriler',
      'Potential Loyalists': 'Potansiyel Sadıklar',
      'Cant Lose Them': 'Kaybedilmemesi Gerekenler',
      'At Risk': 'Risk Altındakiler',
      'Need Attention': 'İlgi Gerektirenler',
      Hibernating: 'Uykuda Olanlar',
    },
    driftStable: 'Müşteri davranışları modelin eğitildiği dönemle uyumlu ve stabil. Şu an acil bir işlem gerekmiyor.',
    driftModerateWithFeat:
      "'{feature}' metriğinde orta düzey hareketlilik var ({train} → {current}). Aynı dosyada yeniden eğitmek sonucu değiştirmez; yeni döneme ait güncel sipariş verisi yüklediğinizde modeli yeniden eğitmeniz önerilir.",
    driftModerateFallback: 'Orta düzey hareketlilik tespit edildi. Yeni dönem verisi geldiğinde modeli güncelleyin.',
    driftHighWithFeat:
      "'{feature}' metriğinde yüksek davranışsal kayma var ({train} → {current}). Aynı dosya yerine yeni dönem sipariş verilerini (Excel/CSV/SQL) yükleyip modeli yeniden eğitmeniz önerilir.",
    driftHighFallback: 'Yüksek veri kayması tespit edildi. Yeni dönem verilerini yükleyip modeli yeniden eğitin.',
    warnings: {
      missingIds: '{n} satırda müşteri ID’si eksikti ve temizlendi.',
      invalidDates: '{n} satırda geçersiz tarih formatı vardı ve çıkarıldı.',
      duplicates: '{n} mükerrer kayıt otomatik olarak tekilleştirildi.',
      returns: '{n} iade/iptal işlemi (%{pct}) tespit edilip iade oranı özelliği olarak modele eklendi.',
      dateRange: 'Veri aralığı {days} gün; mevsimsel doğruluk için 180+ gün önerilir.',
    },
    drivers: {
      recency_days: '{val} gündür sipariş vermedi',
      spend_dormant: 'Son 180 günde hiç harcama yapılmadı (pasif müşteri)',
      spend_drop: 'Son 90 günlük harcaması önceki döneme göre ~%{pct} düştü',
      spend_healthy: 'Harcama ivmesi güçlü (önceki döneme göre {val}x)',
      freq_dormant: 'Son 180 günde hiç sipariş verilmedi (pasif müşteri)',
      freq_slow: 'Sipariş sıklığı yavaşladı (önceki 90 güne göre {val}x)',
      freq_steady: 'Sipariş sıklığı istikrarlı ({val}x)',
      return_rate: 'İade/iptal oranı %{pct}',
      frequency: 'Toplam {val} sipariş verdi',
      avg_days_between_orders: 'Ortalama her ~{val} günde bir sipariş veriyor',
      recency_to_interval_ratio: 'Bekleme süresi normal sipariş döngüsünün {val} katına çıktı',
      orders_per_month: 'Ayda ortalama ~{val} sipariş veriyor',
      monetary_total: 'Toplam net harcaması {money}',
      category_diversity: '{val} farklı ürün kategorisinden alışveriş yapıyor',
      tenure_days: 'Müşteri ilişkisi süresi {val} gün',
      avg_order_value: 'Ortalama sepet tutarı {money}',
      max_single_order: 'En yüksek tekil siparişi {money}',
    },
    offers: {
      chPersonal: 'Özel Müşteri Temsilcisi + E-posta',
      chAutomated: 'Otomatik E-posta / Bildirim',
      chLoyalty: 'VIP Sadakat Kulübü',
      chNewsletter: 'Aylık Bülten',
      vipCareTitle: 'VIP Memnuniyet Görüşmesi + Özel Destek',
      vipCareMsg:
        'Merhaba {name}, {cat} kategorisinde son dönemde yaşadığınız iadeleri fark ettik. Deneyiminizi telafi etmek için bir sonraki siparişinizde geçerli %{discount} VIP indirim ve ücretsiz hızlı kargo tanımladık.',
      vipWinbackTitle: 'VIP Geri Kazanım Teklifi (%{discount} İndirim)',
      vipWinbackMsg:
        'Merhaba {name}, {cat} kategorisindeki son siparişinizin üzerinden {recency} gün geçti. Öncelikli müşterimiz olarak (tahmini yıllık değer {clv}) 7 gün geçerli özel %{discount} VIP indirim kodunuzu hemen kullanabilirsiniz.',
      autoWinbackTitle: 'Otomatik Geri Kazanım Kuponu (%{discount})',
      autoWinbackMsg:
        'Sizi özledik {name}! {cat} kategorisindeki yeni ürünleri keşfedin ve sonraki siparişinizde %{discount} indirim kazanın.',
      loyaltyTitle: 'Erken Erişim & Sadakat Ayrıcalığı (İndirimsiz)',
      loyaltyMsg:
        'Sadık müşterimiz olduğunuz için teşekkürler {name}! Yeni {cat} koleksiyonuna erken erişim ve 2x puan ayrıcalığınız tanımlandı.',
      organicTitle: 'Organik Bülten & Çapraz Satış',
      organicMsg: 'Merhaba {name}, {cat} ilgi alanınıza göre seçtiğimiz yeni önerilere göz atın.',
    },
  },
  de: {
    features: {
      recency_days: 'Tage seit letztem Kauf',
      frequency: 'Gesamtanzahl Bestellungen',
      monetary_total: 'Gesamter Nettoumsatz',
      avg_order_value: 'Durchschnittlicher Warenkorb',
      tenure_days: 'Kundendauer (Tage)',
      avg_days_between_orders: 'Ø Tage zwischen Bestellungen',
      recency_to_interval_ratio: 'Überfälligkeitsfaktor',
      orders_per_month: 'Bestellungen pro Monat',
      spend_trend_ratio: '90-Tage-Ausgabentrend',
      freq_trend_ratio: '90-Tage-Bestellfrequenztrend',
      category_diversity: 'Kategorienvielfalt',
      return_rate: 'Retouren- / Stornoquote',
      max_single_order: 'Höchste Einzelbestellung',
    },
    segments: {
      Champions: 'Champions',
      'Loyal Customers': 'Treue Kunden',
      'Potential Loyalists': 'Potenzielle Stammkunden',
      'Cant Lose Them': 'Unverzichtbare Kunden',
      'At Risk': 'Abwanderungsgefährdet',
      'Need Attention': 'Brauchen Aufmerksamkeit',
      Hibernating: 'Inaktiv',
    },
    driftStable: 'Das Kundenverhalten entspricht der Trainingsbasis. Derzeit ist kein sofortiges Handeln erforderlich.',
    driftModerateWithFeat:
      "Moderate Verhaltensverschiebung bei „{feature}“ ({train} → {current}). Ein erneutes Training mit derselben Datei ändert dies nicht; laden Sie neuere Bestellungen hoch und trainieren Sie das Modell erneut.",
    driftModerateFallback: 'Moderate Datenverschiebung erkannt. Laden Sie neuere Bestellungen hoch und trainieren Sie neu.',
    driftHighWithFeat:
      "Starke Verhaltensverschiebung bei „{feature}“ ({train} → {current}). Laden Sie aktuelle Transaktionen (Excel/CSV/SQL) hoch und trainieren Sie das Modell neu.",
    driftHighFallback: 'Erhebliche Verteilungsverschiebung erkannt. Laden Sie aktuelle Daten hoch und trainieren Sie neu.',
    warnings: {
      missingIds: '{n} Zeilen ohne Kunden-ID wurden ausgeschlossen.',
      invalidDates: '{n} Zeilen mit ungültigem Datum wurden ausgeschlossen.',
      duplicates: '{n} exakte Duplikate wurden automatisch bereinigt.',
      returns: '{n} Retouren/Stornierungen ({pct}%) erkannt und als Retourenquote modelliert.',
      dateRange: 'Der Zeitraum beträgt {days} Tage; 180+ Tage sind ideal für saisonale Genauigkeit.',
    },
    drivers: {
      recency_days: 'Seit {val} Tagen kein Kauf',
      spend_dormant: 'Keine Ausgaben in den letzten 180 Tagen (inaktiv)',
      spend_drop: 'Ausgaben der letzten 90 Tage sanken um ~{pct}% gegenüber der Vorperiode',
      spend_healthy: 'Gesunde Ausgabenentwicklung ({val}x vs. Vorperiode)',
      freq_dormant: 'Keine Bestellungen in den letzten 180 Tagen (inaktiv)',
      freq_slow: 'Bestellfrequenz verlangsamt ({val}x vs. vorherige 90 Tage)',
      freq_steady: 'Stabile Bestellfrequenz ({val}x)',
      return_rate: 'Retouren-/Stornoquote liegt bei {pct}%',
      frequency: 'Insgesamt {val} Bestellungen abgeschlossen',
      avg_days_between_orders: 'Bestellt durchschnittlich alle ~{val} Tage',
      recency_to_interval_ratio: 'Wartezeit ist {val}x länger als der übliche Bestellzyklus',
      orders_per_month: 'Gibt im Schnitt ~{val} Bestellungen pro Monat auf',
      monetary_total: 'Gesamter Nettoumsatz beträgt {money}',
      category_diversity: 'Kauft in {val} verschiedenen Produktkategorien',
      tenure_days: 'Kundenbeziehung besteht seit {val} Tagen',
      avg_order_value: 'Durchschnittlicher Warenkorb beträgt {money}',
      max_single_order: 'Höchste Einzelbestellung beträgt {money}',
    },
    offers: {
      chPersonal: 'Persönlicher Kundenbetreuer + E-Mail',
      chAutomated: 'Automatisierte E-Mail / Push',
      chLoyalty: 'VIP-Treueclub',
      chNewsletter: 'Monatlicher Newsletter',
      vipCareTitle: 'VIP-Qualitätspflege + Persönlicher Service',
      vipCareMsg:
        'Hallo {name}, wir haben kürzliche Retouren in {cat} bemerkt. Ihr persönlicher Ansprechpartner hat {discount}% VIP-Guthaben und kostenlosen Expressversand für Ihre nächste Bestellung reserviert.',
      vipWinbackTitle: 'VIP-Rückgewinnungsangebot ({discount}% Rabatt)',
      vipWinbackMsg:
        'Hallo {name}, Ihre letzte Bestellung in {cat} liegt {recency} Tage zurück. Als geschätztes VIP-Mitglied (geschätzter Jahreswert {clv}) erhalten Sie 7 Tage lang {discount}% Exklusivrabatt.',
      autoWinbackTitle: 'Automatisierter Rückgewinnungs-Gutschein ({discount}%)',
      autoWinbackMsg:
        'Wir vermissen Sie, {name}! Entdecken Sie Neuheiten in {cat} und sichern Sie sich {discount}% Rabatt.',
      loyaltyTitle: 'Frühzugang & Treuevorteile (ohne Rabatt)',
      loyaltyMsg:
        'Vielen Dank für Ihre Treue, {name}! Sie erhalten Vorabzugang zu neuen {cat}-Kollektionen und doppelte Treuepunkte.',
      organicTitle: 'Organische Kundenpflege & Cross-Selling',
      organicMsg: 'Hallo {name}, entdecken Sie kuratierte Empfehlungen passend zu {cat}.',
    },
  },
  fr: {
    features: {
      recency_days: 'Jours depuis le dernier achat',
      frequency: 'Nombre total de commandes',
      monetary_total: 'Dépense nette cumulée',
      avg_order_value: 'Panier moyen',
      tenure_days: 'Ancienneté client (jours)',
      avg_days_between_orders: 'Jours moyens entre commandes',
      recency_to_interval_ratio: 'Ratio de retard de commande',
      orders_per_month: 'Fréquence mensuelle',
      spend_trend_ratio: 'Tendance des dépenses (90 j)',
      freq_trend_ratio: 'Tendance de fréquence (90 j)',
      category_diversity: 'Diversité des catégories',
      return_rate: 'Taux de retour / annulation',
      max_single_order: 'Commande maximale',
    },
    segments: {
      Champions: 'Champions',
      'Loyal Customers': 'Clients fidèles',
      'Potential Loyalists': 'Fidèles potentiels',
      'Cant Lose Them': 'À ne pas perdre',
      'At Risk': 'À risque',
      'Need Attention': 'À surveiller',
      Hibernating: 'Inactifs',
    },
    driftStable: 'Le comportement client reste aligné sur la période d’entraînement. Aucune action immédiate requise.',
    driftModerateWithFeat:
      "Mouvement comportemental modéré sur « {feature} » ({train} → {current}). Réentraîner sur le même fichier ne changera rien ; importez des commandes plus récentes puis réentraînez.",
    driftModerateFallback: 'Dérive modérée détectée. Importez des commandes plus récentes et réentraînez.',
    driftHighWithFeat:
      "Forte dérive comportementale sur « {feature} » ({train} → {current}). Importez des transactions récentes (Excel/CSV/SQL) et réentraînez le modèle.",
    driftHighFallback: 'Dérive importante détectée. Importez des données récentes et réentraînez le modèle.',
    warnings: {
      missingIds: '{n} lignes sans identifiant client ont été exclues.',
      invalidDates: '{n} lignes avec une date invalide ont été exclues.',
      duplicates: '{n} doublons exacts ont été automatiquement supprimés.',
      returns: '{n} retours/annulations ({pct}%) détectés et intégrés comme taux de retour.',
      dateRange: 'La période couvre {days} jours ; 180+ jours sont recommandés pour la précision saisonnière.',
    },
    drivers: {
      recency_days: 'Aucun achat depuis {val} jours',
      spend_dormant: 'Aucune dépense au cours des 180 derniers jours (inactif)',
      spend_drop: 'Les dépenses sur 90 jours ont baissé de ~{pct}%',
      spend_healthy: 'Bonne dynamique de dépenses ({val}x vs période précédente)',
      freq_dormant: 'Aucune commande au cours des 180 derniers jours (inactif)',
      freq_slow: 'Rythme de commande ralenti ({val}x sur 90 jours)',
      freq_steady: 'Rythme de commande stable ({val}x)',
      return_rate: 'Taux de retour/annulation de {pct}%',
      frequency: '{val} commandes effectuées au total',
      avg_days_between_orders: 'Achète en moyenne tous les ~{val} jours',
      recency_to_interval_ratio: 'Temps d’attente {val}x plus long que le cycle habituel',
      orders_per_month: 'Passe environ ~{val} commandes par mois',
      monetary_total: 'Dépense nette totale de {money}',
      category_diversity: 'Achète dans {val} catégories de produits',
      tenure_days: 'Client depuis {val} jours',
      avg_order_value: 'Panier moyen de {money}',
      max_single_order: 'Commande la plus élevée : {money}',
    },
    offers: {
      chPersonal: 'Conseiller dédié + E-mail',
      chAutomated: 'E-mail / Notification automatisé',
      chLoyalty: 'Club Fidélité VIP',
      chNewsletter: 'Newsletter mensuelle',
      vipCareTitle: 'Suivi Qualité VIP + Conciergerie',
      vipCareMsg:
        'Bonjour {name}, nous avons remarqué vos retours récents en {cat}. Votre conseiller dédié vous offre {discount}% de crédit VIP et la livraison express gratuite sur votre prochaine commande.',
      vipWinbackTitle: 'Offre de Reconquête VIP (-{discount}%)',
      vipWinbackMsg:
        'Bonjour {name}, cela fait {recency} jours depuis votre dernière commande en {cat}. En tant que membre privilégié (valeur annuelle estimée {clv}), profitez de -{discount}% pendant 7 jours.',
      autoWinbackTitle: 'Coupon de Reconquête Automatisé (-{discount}%)',
      autoWinbackMsg:
        'Vous nous manquez, {name} ! Découvrez les nouveautés en {cat} avec -{discount}% sur votre prochain panier.',
      loyaltyTitle: 'Accès Anticipé & Avantages Fidélité (sans remise)',
      loyaltyMsg:
        'Merci pour votre fidélité, {name} ! Vous bénéficiez d’un accès anticipé aux nouveautés {cat} et de points doublés.',
      organicTitle: 'Animation Organique & Vente Croisée',
      organicMsg: 'Bonjour {name}, découvrez notre sélection personnalisée autour de {cat}.',
    },
  },
  es: {
    features: {
      recency_days: 'Días desde la última compra',
      frequency: 'Total de pedidos',
      monetary_total: 'Gasto neto acumulado',
      avg_order_value: 'Ticket medio',
      tenure_days: 'Antigüedad del cliente (días)',
      avg_days_between_orders: 'Días promedio entre pedidos',
      recency_to_interval_ratio: 'Índice de retraso de recompra',
      orders_per_month: 'Pedidos mensuales',
      spend_trend_ratio: 'Tendencia de gasto (90 días)',
      freq_trend_ratio: 'Tendencia de frecuencia (90 días)',
      category_diversity: 'Diversidad de categorías',
      return_rate: 'Tasa de devoluciones / cancelaciones',
      max_single_order: 'Pedido individual más alto',
    },
    segments: {
      Champions: 'Campeones',
      'Loyal Customers': 'Clientes leales',
      'Potential Loyalists': 'Leales potenciales',
      'Cant Lose Them': 'Imprescindibles',
      'At Risk': 'En riesgo',
      'Need Attention': 'Requieren atención',
      Hibernating: 'Inactivos',
    },
    driftStable: 'El comportamiento coincide con el periodo de entrenamiento. No se requiere acción inmediata.',
    driftModerateWithFeat:
      "Movimiento moderado en «{feature}» ({train} → {current}). Reentrenar con el mismo archivo no cambiará esto; sube pedidos más recientes cuando estén disponibles y reentrena.",
    driftModerateFallback: 'Desviación moderada detectada. Sube pedidos más recientes y reentrena el modelo.',
    driftHighWithFeat:
      "Fuerte desviación en «{feature}» ({train} → {current}). Sube transacciones recientes (Excel/CSV/SQL) y reentrena el modelo.",
    driftHighFallback: 'Desviación significativa detectada. Sube datos recientes y reentrena el modelo.',
    warnings: {
      missingIds: 'Se excluyeron {n} filas sin ID de cliente.',
      invalidDates: 'Se excluyeron {n} filas con fechas no válidas.',
      duplicates: 'Se eliminaron automáticamente {n} registros duplicados.',
      returns: 'Se detectaron {n} devoluciones/cancelaciones ({pct}%) y se integraron al modelo.',
      dateRange: 'El rango de fechas es de {days} días; se recomiendan 180+ días para mayor precisión estacional.',
    },
    drivers: {
      recency_days: 'Sin compras durante {val} días',
      spend_dormant: 'Sin actividad de gasto en los últimos 180 días (inactivo)',
      spend_drop: 'El gasto de los últimos 90 días cayó ~{pct}% frente al periodo anterior',
      spend_healthy: 'Buen ritmo de gasto ({val}x frente al periodo anterior)',
      freq_dormant: 'Sin pedidos en los últimos 180 días (inactivo)',
      freq_slow: 'La frecuencia de pedidos se desaceleró ({val}x vs 90d previos)',
      freq_steady: 'Frecuencia de pedidos constante ({val}x)',
      return_rate: 'Tasa de devolución/cancelación del {pct}%',
      frequency: 'Completó {val} pedidos en total',
      avg_days_between_orders: 'Compra en promedio cada ~{val} días',
      recency_to_interval_ratio: 'Tiempo de espera {val}x mayor que su ciclo habitual',
      orders_per_month: 'Realiza ~{val} pedidos por mes en promedio',
      monetary_total: 'Gasto neto acumulado de {money}',
      category_diversity: 'Compra en {val} categorías de productos',
      tenure_days: 'Antigüedad como cliente de {val} días',
      avg_order_value: 'Ticket medio de {money}',
      max_single_order: 'Pedido máximo de {money}',
    },
    offers: {
      chPersonal: 'Gestor personal + Correo electrónico',
      chAutomated: 'Correo / Notificación automatizada',
      chLoyalty: 'Club de Fidelidad VIP',
      chNewsletter: 'Boletín mensual',
      vipCareTitle: 'Atención de Calidad VIP + Seguimiento Personal',
      vipCareMsg:
        'Hola {name}, notamos devoluciones recientes en {cat}. Tu especialista asignado reservó un {discount}% de crédito VIP y envío exprés gratuito en tu próximo pedido.',
      vipWinbackTitle: 'Oferta VIP de Recuperación ({discount}% Dto.)',
      vipWinbackMsg:
        'Hola {name}, han pasado {recency} días desde tu último pedido en {cat}. Como miembro destacado (valor anual est. {clv}), disfruta un {discount}% exclusivo durante 7 días.',
      autoWinbackTitle: 'Cupón Automatizado de Recuperación ({discount}%)',
      autoWinbackMsg:
        '¡Te echamos de menos, {name}! Descubre lo nuevo en {cat} con un {discount}% en tu próxima compra.',
      loyaltyTitle: 'Acceso Anticipado y Beneficios VIP (sin descuento)',
      loyaltyMsg:
        '¡Gracias por tu fidelidad, {name}! Tienes acceso anticipado a lanzamientos de {cat} y puntos dobles.',
      organicTitle: 'Fidelización Orgánica y Venta Cruzada',
      organicMsg: 'Hola {name}, explora nuestras recomendaciones seleccionadas en {cat}.',
    },
  },
  it: {
    features: {
      recency_days: 'Giorni dall’ultimo acquisto',
      frequency: 'Numero totale di ordini',
      monetary_total: 'Spesa netta totale',
      avg_order_value: 'Valore medio ordine',
      tenure_days: 'Anzianità cliente (giorni)',
      avg_days_between_orders: 'Giorni medi tra gli ordini',
      recency_to_interval_ratio: 'Rapporto di ritardo riordino',
      orders_per_month: 'Ordini al mese',
      spend_trend_ratio: 'Andamento spesa (90 giorni)',
      freq_trend_ratio: 'Andamento frequenza (90 giorni)',
      category_diversity: 'Varietà di categorie',
      return_rate: 'Tasso di reso / annullamento',
      max_single_order: 'Ordine singolo massimo',
    },
    segments: {
      Champions: 'Campioni',
      'Loyal Customers': 'Clienti fedeli',
      'Potential Loyalists': 'Potenziali fedeli',
      'Cant Lose Them': 'Da non perdere',
      'At Risk': 'A rischio',
      'Need Attention': 'Richiedono attenzione',
      Hibernating: 'Inattivi',
    },
    driftStable: 'Il comportamento dei clienti è in linea con la fase di addestramento. Nessuna azione urgente richiesta.',
    driftModerateWithFeat:
      "Variazione moderata in «{feature}» ({train} → {current}). Riaddestrare sullo stesso file non cambierà il risultato; carica ordini più recenti e riaddestra.",
    driftModerateFallback: 'Variazione moderata rilevata. Carica ordini più recenti e riaddestra il modello.',
    driftHighWithFeat:
      "Forte variazione in «{feature}» ({train} → {current}). Carica nuove transazioni recenti (Excel/CSV/SQL) e riaddestra il modello.",
    driftHighFallback: 'Variazione significativa rilevata. Carica dati recenti e riaddestra il modello.',
    warnings: {
      missingIds: '{n} righe senza ID cliente sono state escluse.',
      invalidDates: '{n} righe con date non valide sono state escluse.',
      duplicates: '{n} record duplicati sono stati rimossi automaticamente.',
      returns: 'Rilevati {n} resi/annullamenti ({pct}%) inclusi come tasso di reso.',
      dateRange: 'L’intervallo è di {days} giorni; 180+ giorni sono ideali per la precisione stagionale.',
    },
    drivers: {
      recency_days: 'Nessun acquisto da {val} giorni',
      spend_dormant: 'Nessuna spesa negli ultimi 180 giorni (inattivo)',
      spend_drop: 'Spesa negli ultimi 90 giorni diminuita del ~{pct}%',
      spend_healthy: 'Buon andamento della spesa ({val}x rispetto al periodo precedente)',
      freq_dormant: 'Nessun ordine negli ultimi 180 giorni (inattivo)',
      freq_slow: 'Frequenza ordini rallentata ({val}x rispetto ai 90 giorni precedenti)',
      freq_steady: 'Frequenza ordini stabile ({val}x)',
      return_rate: 'Tasso di reso/annullamento del {pct}%',
      frequency: '{val} ordini completati in totale',
      avg_days_between_orders: 'Acquista in media ogni ~{val} giorni',
      recency_to_interval_ratio: 'Tempo di attesa {val}x superiore al ciclo abituale',
      orders_per_month: 'Effettua ~{val} ordini al mese in media',
      monetary_total: 'Spesa netta complessiva di {money}',
      category_diversity: 'Acquista in {val} categorie di prodotti',
      tenure_days: 'Cliente da {val} giorni',
      avg_order_value: 'Scontrino medio di {money}',
      max_single_order: 'Ordine singolo massimo di {money}',
    },
    offers: {
      chPersonal: 'Account Manager dedicato + Email',
      chAutomated: 'Email / Notifica automatizzata',
      chLoyalty: 'Club Fedeltà VIP',
      chNewsletter: 'Newsletter mensile',
      vipCareTitle: 'Cura Qualità VIP + Supporto Dedicato',
      vipCareMsg:
        'Ciao {name}, abbiamo notato alcuni resi recenti in {cat}. Il tuo referente ha riservato un credito VIP del {discount}% e spedizione espressa gratuita sul prossimo ordine.',
      vipWinbackTitle: 'Offerta VIP di Recupero (-{discount}%)',
      vipWinbackMsg:
        'Ciao {name}, sono passati {recency} giorni dal tuo ultimo ordine in {cat}. Come cliente VIP (valore annuo stimato {clv}), usa il codice esclusivo del {discount}% valido per 7 giorni.',
      autoWinbackTitle: 'Coupon Automatico di Recupero (-{discount}%)',
      autoWinbackMsg:
        'Ci manchi, {name}! Scopri le novità in {cat} con il {discount}% di sconto sul prossimo acquisto.',
      loyaltyTitle: 'Accesso Anticipato e Vantaggi VIP (senza sconto)',
      loyaltyMsg:
        'Grazie per la tua fedeltà, {name}! Accesso anticipato alle novità {cat} e punti doppi attivi per te.',
      organicTitle: 'Relazione Organica e Cross-Sell',
      organicMsg: 'Ciao {name}, scopri le novità selezionate per il tuo interesse in {cat}.',
    },
  },
  ru: {
    features: {
      recency_days: 'Дней с последней покупки',
      frequency: 'Всего заказов',
      monetary_total: 'Суммарные чистые траты',
      avg_order_value: 'Средний чек',
      tenure_days: 'Срок с клиентом (дней)',
      avg_days_between_orders: 'Средний интервал между заказами',
      recency_to_interval_ratio: 'Коэффициент задержки заказа',
      orders_per_month: 'Заказов в месяц',
      spend_trend_ratio: 'Динамика трат за 90 дней',
      freq_trend_ratio: 'Динамика частоты за 90 дней',
      category_diversity: 'Разнообразие категорий',
      return_rate: 'Доля возвратов / отмен',
      max_single_order: 'Максимальный заказ',
    },
    segments: {
      Champions: 'Чемпионы',
      'Loyal Customers': 'Лояльные клиенты',
      'Potential Loyalists': 'Потенциально лояльные',
      'Cant Lose Them': 'Нельзя потерять',
      'At Risk': 'В зоне риска',
      'Need Attention': 'Требуют внимания',
      Hibernating: 'Спящие',
    },
    driftStable: 'Поведение клиентов соответствует обучающей выборке. Срочных действий не требуется.',
    driftModerateWithFeat:
      "Умеренное изменение показателя «{feature}» ({train} → {current}). Переобучение на том же файле не изменит результат; загрузите новые заказы за свежий период и переобучите модель.",
    driftModerateFallback: 'Обнаружен умеренный сдвиг данных. Загрузите более свежие заказы и переобучите модель.',
    driftHighWithFeat:
      "Сильный сдвиг показателя «{feature}» ({train} → {current}). Загрузите свежие транзакции (Excel/CSV/SQL) и переобучите модель.",
    driftHighFallback: 'Обнаружен значительный сдвиг данных. Загрузите свежие данные и переобучите модель.',
    warnings: {
      missingIds: 'Исключено {n} строк без идентификатора клиента.',
      invalidDates: 'Исключено {n} строк с некорректной датой.',
      duplicates: 'Автоматически удалено {n} точных дубликатов.',
      returns: 'Обнаружено {n} возвратов/отмен ({pct}%), учтено в признаке доли возвратов.',
      dateRange: 'Охват дат — {days} дней; для сезонной точности рекомендуется 180+ дней.',
    },
    drivers: {
      recency_days: 'Нет покупок уже {val} дн.',
      spend_dormant: 'Нет покупок за последние 180 дней (неактивный клиент)',
      spend_drop: 'Траты за последние 90 дней снизились примерно на {pct}%',
      spend_healthy: 'Устойчивая динамика трат ({val}x к прошлому периоду)',
      freq_dormant: 'Нет заказов за последние 180 дней (неактивный клиент)',
      freq_slow: 'Частота заказов снизилась ({val}x к прошлым 90 дням)',
      freq_steady: 'Стабильная частота заказов ({val}x)',
      return_rate: 'Доля возвратов/отмен составляет {pct}%',
      frequency: 'Выполнено всего {val} заказов',
      avg_days_between_orders: 'Покупает в среднем каждые ~{val} дн.',
      recency_to_interval_ratio: 'Ожидание в {val}x дольше обычного цикла покупок',
      orders_per_month: 'В среднем ~{val} заказов в месяц',
      monetary_total: 'Суммарные чистые траты: {money}',
      category_diversity: 'Покупает в {val} категориях товаров',
      tenure_days: 'Срок взаимодействия с клиентом: {val} дн.',
      avg_order_value: 'Средний чек: {money}',
      max_single_order: 'Максимальный заказ: {money}',
    },
    offers: {
      chPersonal: 'Персональный менеджер + Email',
      chAutomated: 'Автоматический Email / Push',
      chLoyalty: 'VIP-клуб лояльности',
      chNewsletter: 'Ежемесячная рассылка',
      vipCareTitle: 'VIP-забота о качестве + Персональная поддержка',
      vipCareMsg:
        'Здравствуйте, {name}! Мы заметили недавние возвраты в категории «{cat}». Ваш персональный менеджер подготовил VIP-скидку {discount}% и бесплатную экспресс-доставку на следующий заказ.',
      vipWinbackTitle: 'VIP-предложение по возврату (скидка {discount}%)',
      vipWinbackMsg:
        'Здравствуйте, {name}! С вашего последнего заказа в категории «{cat}» прошло {recency} дн. Для вас как для VIP-клиента (оценка годовой ценности {clv}) действует персональный код на {discount}% в течение 7 дней.',
      autoWinbackTitle: 'Автоматический купон возврата ({discount}%)',
      autoWinbackMsg:
        'Мы скучаем по вам, {name}! Посмотрите новинки в «{cat}» и получите скидку {discount}% на следующий заказ.',
      loyaltyTitle: 'Ранний доступ и VIP-привилегии (без скидки)',
      loyaltyMsg:
        'Спасибо за вашу лояльность, {name}! Для вас открыт ранний доступ к новинкам «{cat}» и двойные баллы.',
      organicTitle: 'Органическая коммуникация и допродажи',
      organicMsg: 'Здравствуйте, {name}! Ознакомьтесь с подборкой новинок в категории «{cat}».',
    },
  },
  ar: {
    features: {
      recency_days: 'الأيام منذ آخر عملية شراء',
      frequency: 'إجمالي عدد الطلبات',
      monetary_total: 'إجمالي الإنفاق الصافي',
      avg_order_value: 'متوسط قيمة الطلب',
      tenure_days: 'مدة علاقة العميل (بالأيام)',
      avg_days_between_orders: 'متوسط الأيام بين الطلبات',
      recency_to_interval_ratio: 'معدل تأخر إعادة الطلب',
      orders_per_month: 'معدل الطلبات الشهري',
      spend_trend_ratio: 'اتجاه الإنفاق خلال 90 يوماً',
      freq_trend_ratio: 'اتجاه تكرار الطلبات (90 يوماً)',
      category_diversity: 'تنوع فئات المنتجات',
      return_rate: 'معدل المرتجعات / الإلغاء',
      max_single_order: 'أعلى طلب فردي',
    },
    segments: {
      Champions: 'الأبطال',
      'Loyal Customers': 'العملاء الأوفياء',
      'Potential Loyalists': 'أوفياء محتملون',
      'Cant Lose Them': 'لا يمكن خسارتهم',
      'At Risk': 'معرضون للخطر',
      'Need Attention': 'يحتاجون اهتماماً',
      Hibernating: 'غير نشطين',
    },
    driftStable: 'يتطابق سلوك العملاء بشكل جيد مع فترة التدريب. لا يلزم اتخاذ إجراء فوري حالياً.',
    driftModerateWithFeat:
      'يوجد تغير سلوكي متوسط في «{feature}» ({train} → {current}). إعادة التدريب على نفس الملف لن تغير النتيجة؛ قم برفع طلبات أحدث عند توفرها ثم أعد التدريب.',
    driftModerateFallback: 'تم رصد تغير متوسط في البيانات. قم برفع طلبات أحدث وأعد التدريب.',
    driftHighWithFeat:
      'يوجد انزياح سلوكي مرتفع في «{feature}» ({train} → {current}). يرجى رفع معاملات حديثة (Excel/CSV/SQL) وإعادة تدريب النموذج.',
    driftHighFallback: 'تم رصد انزياح كبير في التوزيع. يرجى رفع بيانات حديثة وإعادة تدريب النموذج.',
    warnings: {
      missingIds: 'تم استبعاد {n} صفاً لعدم وجود معرف عميل.',
      invalidDates: 'تم استبعاد {n} صفاً لتواريخ غير صالحة.',
      duplicates: 'تمت إزالة {n} سجلاً مكرراً تلقائياً.',
      returns: 'تم رصد {n} عملية إرجاع/إلغاء ({pct}%) وإدراجها كميزة لمعدل المرتجعات.',
      dateRange: 'النطاق الزمني هو {days} يوماً؛ يُفضّل 180 يوماً فأكثر لدقة التنبؤ الموسمي.',
    },
    drivers: {
      recency_days: 'لم يقم بالشراء منذ {val} يوماً',
      spend_dormant: 'لا يوجد إنفاق خلال آخر 180 يوماً (عميل غير نشط)',
      spend_drop: 'انخفض الإنفاق في آخر 90 يوماً بنحو {pct}% مقارنة بالفترة السابقة',
      spend_healthy: 'زخم إنفاق صحي ({val}x مقارنة بالفترة السابقة)',
      freq_dormant: 'لا توجد طلبات خلال آخر 180 يوماً (عميل غير نشط)',
      freq_slow: 'تباطأ معدل الطلبات ({val}x مقارنة بآخر 90 يوماً)',
      freq_steady: 'معدل طلبات مستقر ({val}x)',
      return_rate: 'معدل الإرجاع/الإلغاء هو {pct}%',
      frequency: 'أتم إجمالي {val} طلباً',
      avg_days_between_orders: 'يشتري كل ~{val} يوماً في المتوسط',
      recency_to_interval_ratio: 'مدة الانتظار أطول بـ {val}x من دورة الشراء المعتادة',
      orders_per_month: 'يقدم ~{val} طلبات شهرياً في المتوسط',
      monetary_total: 'إجمالي الإنفاق الصافي {money}',
      category_diversity: 'يتسوق من {val} فئات منتجات',
      tenure_days: 'مدة علاقة العميل {val} يوماً',
      avg_order_value: 'متوسط سلة الشراء {money}',
      max_single_order: 'أعلى طلب فردي {money}',
    },
    offers: {
      chPersonal: 'مدير حساب شخصي + بريد إلكتروني',
      chAutomated: 'بريد إلكتروني / إشعار تلقائي',
      chLoyalty: 'نادي ولاء كبار العملاء (VIP)',
      chNewsletter: 'النشرة الشهرية',
      vipCareTitle: 'رعاية جودة VIP + متابعة شخصية',
      vipCareMsg:
        'مرحباً {name}، لاحظنا بعض المرتجعات الأخيرة في فئة {cat}. قام مستشارك المخصص بتجهيز رصيد VIP بخصم {discount}% وشحن سريع مجاني لطلبك القادم.',
      vipWinbackTitle: 'عرض استعادة VIP (خصم {discount}%)',
      vipWinbackMsg:
        'مرحباً {name}، مرّت {recency} يوماً منذ آخر طلب لك في {cat}. بصفتك من عملائنا المميزين (القيمة السنوية المقدرة {clv})، استمتع بخصم حصري {discount}% لمدة 7 أيام.',
      autoWinbackTitle: 'قسيمة استعادة تلقائية ({discount}%)',
      autoWinbackMsg:
        'نفتقدك يا {name}! اكتشف أحدث منتجات {cat} واحصل على خصم {discount}% في طلبك القادم.',
      loyaltyTitle: 'وصول مبكر ومزايا ولاء (دون خصم)',
      loyaltyMsg:
        'شكراً لولائك يا {name}! تم تفعيل الوصول المبكر لإصدارات {cat} ومضاعفة نقاط الولاء لحسابك.',
      organicTitle: 'تواصل عضوي ومبيعات متقاطعة',
      organicMsg: 'مرحباً {name}، تصفح اختياراتنا المنسقة لك في فئة {cat}.',
    },
  },
  zh: {
    features: {
      recency_days: '距上次购买天数',
      frequency: '总订单数',
      monetary_total: '累计净消费额',
      avg_order_value: '平均客单价',
      tenure_days: '客户存续天数',
      avg_days_between_orders: '平均下单间隔天数',
      recency_to_interval_ratio: '复购逾期倍数',
      orders_per_month: '月均下单频次',
      spend_trend_ratio: '90天消费趋势',
      freq_trend_ratio: '90天下单频率趋势',
      category_diversity: '购买品类广度',
      return_rate: '退货 / 取消率',
      max_single_order: '最高单笔订单',
    },
    segments: {
      Champions: '核心冠军客户',
      'Loyal Customers': '忠诚客户',
      'Potential Loyalists': '潜力忠诚客户',
      'Cant Lose Them': '重点挽留客户',
      'At Risk': '高流失风险客户',
      'Need Attention': '需关注客户',
      Hibernating: '沉睡客户',
    },
    driftStable: '当前客户行为与模型训练基准高度一致，暂无需立即采取行动。',
    driftModerateWithFeat:
      '「{feature}」出现中度行为波动（{train} → {current}）。使用完全相同的数据文件重新训练不会改变此结果；请在获得更新周期订单数据后上传并重新训练。',
    driftModerateFallback: '检测到中度数据偏移。请在有新订单数据时上传并重新训练模型。',
    driftHighWithFeat:
      '「{feature}」出现显著行为偏移（{train} → {current}）。请上传最新交易数据（Excel/CSV/SQL）并重新训练模型。',
    driftHighFallback: '检测到显著数据分布偏移。请上传最新交易数据并重新训练模型。',
    warnings: {
      missingIds: '已排除 {n} 条缺少客户编号的记录。',
      invalidDates: '已排除 {n} 条日期格式无效的记录。',
      duplicates: '已自动去重 {n} 条完全重复的记录。',
      returns: '检测到 {n} 条退货/取消记录（{pct}%），已编码为退货率特征。',
      dateRange: '当前数据跨度为 {days} 天；建议 180 天以上以获得更准确的季节性预测。',
    },
    drivers: {
      recency_days: '已连续 {val} 天未购买',
      spend_dormant: '近180天无任何消费记录（沉睡客户）',
      spend_drop: '近90天消费额较前期下降约 {pct}%',
      spend_healthy: '消费势头良好（较前期为 {val}x）',
      freq_dormant: '近180天无任何下单记录（沉睡客户）',
      freq_slow: '下单频率放缓（较前90天为 {val}x）',
      freq_steady: '下单频率保持稳定（{val}x）',
      return_rate: '退货/取消率为 {pct}%',
      frequency: '累计完成 {val} 笔订单',
      avg_days_between_orders: '平均每 ~{val} 天购买一次',
      recency_to_interval_ratio: '未购时长已达平常复购周期的 {val} 倍',
      orders_per_month: '月均下单约 {val} 次',
      monetary_total: '累计净消费额为 {money}',
      category_diversity: '跨越 {val} 个商品品类购物',
      tenure_days: '客户关系存续 {val} 天',
      avg_order_value: '平均客单价为 {money}',
      max_single_order: '最高单笔订单为 {money}',
    },
    offers: {
      chPersonal: '专属客户经理 + 邮件',
      chAutomated: '自动化邮件 / 推送',
      chLoyalty: 'VIP 忠诚度俱乐部',
      chNewsletter: '月度资讯邮件',
      vipCareTitle: 'VIP 品质关怀 + 专属客服跟进',
      vipCareMsg:
        '{name} 您好，我们注意到您在「{cat}」品类近期有退货记录。专属顾问已为您预留 {discount}% VIP 礼遇折扣及下次订单免费加急配送。',
      vipWinbackTitle: 'VIP 专属挽回礼遇（立减 {discount}%）',
      vipWinbackMsg:
        '{name} 您好，距离您上次购买「{cat}」已过去 {recency} 天。作为尊贵 VIP 会员（预估年价值 {clv}），您可享 7 天有效的 {discount}% 专属优惠码。',
      autoWinbackTitle: '自动化挽回优惠券（{discount}% 折扣）',
      autoWinbackMsg: '好久不见，{name}！探索「{cat}」新品，下一笔订单立享 {discount}% 折扣。',
      loyaltyTitle: '优先购与双倍积分礼遇（无需折扣）',
      loyaltyMsg: '感谢您的长期支持，{name}！您已解锁「{cat}」新品抢先体验及双倍积分权益。',
      organicTitle: '常规互动与交叉推荐',
      organicMsg: '{name} 您好，快来看看为您精选的「{cat}」热门好物。',
    },
  },
  ja: {
    features: {
      recency_days: '最終購入からの経過日数',
      frequency: '累計注文回数',
      monetary_total: '累計純購入金額',
      avg_order_value: '平均注文単価',
      tenure_days: '顧客継続日数',
      avg_days_between_orders: '平均注文間隔（日）',
      recency_to_interval_ratio: '再購入遅延倍率',
      orders_per_month: '月間注文ペース',
      spend_trend_ratio: '90日間の支出トレンド',
      freq_trend_ratio: '90日間の注文頻度トレンド',
      category_diversity: '購入カテゴリー数',
      return_rate: '返品・キャンセル率',
      max_single_order: '最高単一注文額',
    },
    segments: {
      Champions: '優良顧客（チャンピオン）',
      'Loyal Customers': 'ロイヤル顧客',
      'Potential Loyalists': '準ロイヤル顧客',
      'Cant Lose Them': '最優先維持顧客',
      'At Risk': '離脱リスク顧客',
      'Need Attention': '要注意顧客',
      Hibernating: '休眠顧客',
    },
    driftStable: '顧客行動は学習時の基準と十分に一致しています。直ちに対応する必要はありません。',
    driftModerateWithFeat:
      '「{feature}」に中程度の行動変化が見られます（{train} → {current}）。同じデータファイルで再学習しても結果は変わりません。新しい期間の注文データをアップロードしてから再学習してください。',
    driftModerateFallback: '中程度のデータ変化を検出しました。新しい期間のデータをアップロードして再学習してください。',
    driftHighWithFeat:
      '「{feature}」に大きな行動シフトが発生しています（{train} → {current}）。最新の取引データ（Excel/CSV/SQL）をアップロードし、モデルを再学習してください。',
    driftHighFallback: '大きな分布シフトを検出しました。最新の取引データをアップロードしてモデルを再学習してください。',
    warnings: {
      missingIds: '顧客IDが欠損している {n} 行を除外しました。',
      invalidDates: '日付形式が無効な {n} 行を除外しました。',
      duplicates: '完全一致する重複レコード {n} 件を自動で除去しました。',
      returns: '返品・キャンセル行 {n} 件（{pct}%）を検出し、返品率特徴量として反映しました。',
      dateRange: 'データ期間は {days} 日間です。季節性を正確に捉えるため 180 日以上を推奨します。',
    },
    drivers: {
      recency_days: '{val} 日間購入がありません',
      spend_dormant: '直近180日間の購入実績がありません（休眠顧客）',
      spend_drop: '直近90日間の支出が前期比で約 {pct}% 減少しています',
      spend_healthy: '支出の勢いは良好です（前期比 {val}倍）',
      freq_dormant: '直近180日間の注文がありません（休眠顧客）',
      freq_slow: '注文ペースが低下しています（前90日比 {val}倍）',
      freq_steady: '安定した注文ペースです（{val}倍）',
      return_rate: '返品・キャンセル率は {pct}% です',
      frequency: '累計 {val} 回の注文を完了しています',
      avg_days_between_orders: '平均して約 {val} 日ごとに購入しています',
      recency_to_interval_ratio: '通常の再購入サイクルの {val} 倍の期間が経過しています',
      orders_per_month: '月平均 約 {val} 回注文しています',
      monetary_total: '累計純購入金額は {money} です',
      category_diversity: '{val} 個の商品カテゴリーで購入しています',
      tenure_days: '顧客継続期間は {val} 日です',
      avg_order_value: '平均バスケット単価は {money} です',
      max_single_order: '最高単一注文額は {money} です',
    },
    offers: {
      chPersonal: '専任担当者 ＋ メール',
      chAutomated: '自動メール ／ プッシュ通知',
      chLoyalty: 'VIP ロイヤルティクラブ',
      chNewsletter: '月次ニュースレター',
      vipCareTitle: 'VIP 品質ケア ＋ 専任コンシェルジュ対応',
      vipCareMsg:
        '{name} 様、「{cat}」カテゴリーでの最近の返品を確認いたしました。次回ご注文時にご利用いただける {discount}% VIPクレジットと無料お急ぎ便をご用意しております。',
      vipWinbackTitle: 'VIP 特別復帰オファー（{discount}% OFF）',
      vipWinbackMsg:
        '{name} 様、「{cat}」での前回のご注文から {recency} 日が経過しました。大切なお得意様（推定年間価値 {clv}）限定で、7日間有効な {discount}% 特別コードをお届けします。',
      autoWinbackTitle: '自動復帰クーポン（{discount}% OFF）',
      autoWinbackMsg:
        '{name} 様、お久しぶりです！「{cat}」の新作をチェックして、次回のご注文で {discount}% OFFをご利用ください。',
      loyaltyTitle: '先行アクセス＆ロイヤルティ特典（割引不要）',
      loyaltyMsg:
        '{name} 様、いつもご利用ありがとうございます！「{cat}」の新作先行アクセスとポイント2倍特典が適用されました。',
      organicTitle: '通常フォロー＆クロスセル提案',
      organicMsg: '{name} 様、ご興味のある「{cat}」のおすすめセレクションをぜひご覧ください。',
    },
  },
}

const CHANNEL_LOCALE: Record<Lang, Record<string, string>> = {
  en: {
    'Personal Account Manager + Email': 'Personal Account Manager + Email',
    'Dedicated VIP Concierge Call + Email': 'Dedicated VIP Concierge Call + Email',
    'Priority SMS + VIP Email': 'Priority SMS + VIP Email',
    'VIP Loyalty Club + Email': 'VIP Loyalty Club + Email',
    'Automated Email / Push': 'Automated Email / Push',
    'Automated Push + SMS': 'Automated Push + SMS',
    'Automated Email': 'Automated Email',
    'Customer Success Email': 'Customer Success Email',
    'VIP Loyalty Club': 'VIP Loyalty Club',
    'Monthly Newsletter': 'Monthly Newsletter',
  },
  tr: {
    'Personal Account Manager + Email': 'Özel Müşteri Temsilcisi + E-posta',
    'Dedicated VIP Concierge Call + Email': 'VIP Müşteri Temsilcisi Araması + E-posta',
    'Priority SMS + VIP Email': 'Öncelikli SMS + VIP E-posta',
    'VIP Loyalty Club + Email': 'VIP Sadakat Kulübü + E-posta',
    'Automated Email / Push': 'Otomatik E-posta / Bildirim',
    'Automated Push + SMS': 'Otomatik Bildirim + SMS',
    'Automated Email': 'Otomatik E-posta',
    'Customer Success Email': 'Müşteri Başarı Ekibi E-postası',
    'VIP Loyalty Club': 'VIP Sadakat Kulübü',
    'Monthly Newsletter': 'Aylık Bülten',
  },
  de: {
    'Personal Account Manager + Email': 'Persönlicher Kundenbetreuer + E-Mail',
    'Dedicated VIP Concierge Call + Email': 'VIP-Concierge-Anruf + E-Mail',
    'Priority SMS + VIP Email': 'Prioritäts-SMS + VIP-E-Mail',
    'VIP Loyalty Club + Email': 'VIP-Treueclub + E-Mail',
    'Automated Email / Push': 'Automatisierte E-Mail / Push',
    'Automated Push + SMS': 'Automatisierte Push + SMS',
    'Automated Email': 'Automatisierte E-Mail',
    'Customer Success Email': 'Customer-Success-E-Mail',
    'VIP Loyalty Club': 'VIP-Treueclub',
    'Monthly Newsletter': 'Monatlicher Newsletter',
  },
  fr: {
    'Personal Account Manager + Email': 'Conseiller dédié + E-mail',
    'Dedicated VIP Concierge Call + Email': 'Appel Concierge VIP + E-mail',
    'Priority SMS + VIP Email': 'SMS Prioritaire + E-mail VIP',
    'VIP Loyalty Club + Email': 'Club Fidélité VIP + E-mail',
    'Automated Email / Push': 'E-mail / Notification automatisé',
    'Automated Push + SMS': 'Notification + SMS automatisés',
    'Automated Email': 'E-mail automatisé',
    'Customer Success Email': 'E-mail Succès Client',
    'VIP Loyalty Club': 'Club Fidélité VIP',
    'Monthly Newsletter': 'Newsletter mensuelle',
  },
  es: {
    'Personal Account Manager + Email': 'Gestor personal + Correo',
    'Dedicated VIP Concierge Call + Email': 'Llamada VIP + Correo',
    'Priority SMS + VIP Email': 'SMS Prioritario + Correo VIP',
    'VIP Loyalty Club + Email': 'Club VIP + Correo',
    'Automated Email / Push': 'Correo / Notificación automatizada',
    'Automated Push + SMS': 'Notificación + SMS automatizados',
    'Automated Email': 'Correo automatizado',
    'Customer Success Email': 'Correo de Éxito del Cliente',
    'VIP Loyalty Club': 'Club de Fidelidad VIP',
    'Monthly Newsletter': 'Boletín mensual',
  },
  it: {
    'Personal Account Manager + Email': 'Account Manager + Email',
    'Dedicated VIP Concierge Call + Email': 'Chiamata Concierge VIP + Email',
    'Priority SMS + VIP Email': 'SMS Prioritario + Email VIP',
    'VIP Loyalty Club + Email': 'Club Fedeltà VIP + Email',
    'Automated Email / Push': 'Email / Notifica automatizzata',
    'Automated Push + SMS': 'Notifica + SMS automatizzati',
    'Automated Email': 'Email automatizzata',
    'Customer Success Email': 'Email Customer Success',
    'VIP Loyalty Club': 'Club Fedeltà VIP',
    'Monthly Newsletter': 'Newsletter mensile',
  },
  ru: {
    'Personal Account Manager + Email': 'Персональный менеджер + Email',
    'Dedicated VIP Concierge Call + Email': 'VIP-консьерж звонок + Email',
    'Priority SMS + VIP Email': 'Приоритетное SMS + VIP Email',
    'VIP Loyalty Club + Email': 'VIP-клуб + Email',
    'Automated Email / Push': 'Автоматический Email / Push',
    'Automated Push + SMS': 'Автоматический Push + SMS',
    'Automated Email': 'Автоматический Email',
    'Customer Success Email': 'Письмо отдела заботы о клиентах',
    'VIP Loyalty Club': 'VIP-клуб лояльности',
    'Monthly Newsletter': 'Ежемесячная рассылка',
  },
  ar: {
    'Personal Account Manager + Email': 'مدير حساب شخصي + بريد',
    'Dedicated VIP Concierge Call + Email': 'اتصال VIP مخصص + بريد',
    'Priority SMS + VIP Email': 'رسالة أولوية + بريد VIP',
    'VIP Loyalty Club + Email': 'نادي ولاء VIP + بريد',
    'Automated Email / Push': 'بريد / إشعار تلقائي',
    'Automated Push + SMS': 'إشعار + رسالة نصية تلقائية',
    'Automated Email': 'بريد إلكتروني تلقائي',
    'Customer Success Email': 'بريد نجاح العملاء',
    'VIP Loyalty Club': 'نادي ولاء كبار العملاء (VIP)',
    'Monthly Newsletter': 'النشرة الشهرية',
  },
  zh: {
    'Personal Account Manager + Email': '专属客户经理 + 邮件',
    'Dedicated VIP Concierge Call + Email': 'VIP 专属顾问致电 + 邮件',
    'Priority SMS + VIP Email': '优先短信 + VIP 邮件',
    'VIP Loyalty Club + Email': 'VIP 忠诚度俱乐部 + 邮件',
    'Automated Email / Push': '自动化邮件 / 推送',
    'Automated Push + SMS': '自动化推送 + 短信',
    'Automated Email': '自动化邮件',
    'Customer Success Email': '客户成功团队邮件',
    'VIP Loyalty Club': 'VIP 忠诚度俱乐部',
    'Monthly Newsletter': '月度资讯邮件',
  },
  ja: {
    'Personal Account Manager + Email': '専任担当者 ＋ メール',
    'Dedicated VIP Concierge Call + Email': 'VIP 専任コンシェルジュ通話 ＋ メール',
    'Priority SMS + VIP Email': '優先 SMS ＋ VIP メール',
    'VIP Loyalty Club + Email': 'VIP ロイヤルティクラブ ＋ メール',
    'Automated Email / Push': '自動メール ／ プッシュ通知',
    'Automated Push + SMS': '自動プッシュ通知 ＋ SMS',
    'Automated Email': '自動メール',
    'Customer Success Email': 'カスタマーサクセスメール',
    'VIP Loyalty Club': 'VIP ロイヤルティクラブ',
    'Monthly Newsletter': '月次ニュースレター',
  },
}

const MODEL_NAME_LOCALE: Record<Lang, Record<string, string>> = {
  en: {},
  tr: {
    'Logistic Regression': 'Lojistik Regresyon',
    'Random Forest': 'Rastgele Orman',
    'Gradient Boosting': 'Gradyan Artırma',
  },
  de: {
    'Logistic Regression': 'Logistische Regression',
    'Random Forest': 'Random Forest',
    'Gradient Boosting': 'Gradient Boosting',
  },
  fr: {
    'Logistic Regression': 'Régression logistique',
    'Random Forest': 'Forêt aléatoire',
    'Gradient Boosting': 'Gradient Boosting',
  },
  es: {
    'Logistic Regression': 'Regresión logística',
    'Random Forest': 'Bosque aleatorio',
    'Gradient Boosting': 'Gradient Boosting',
  },
  it: {
    'Logistic Regression': 'Regressione logistica',
    'Random Forest': 'Random Forest',
    'Gradient Boosting': 'Gradient Boosting',
  },
  ru: {
    'Logistic Regression': 'Логистическая регрессия',
    'Random Forest': 'Случайный лес',
    'Gradient Boosting': 'Градиентный бустинг',
  },
  ar: {
    'Logistic Regression': 'الانحدار اللوجستي',
    'Random Forest': 'الغابة العشوائية',
    'Gradient Boosting': 'تعزيز التدرج',
  },
  zh: {
    'Logistic Regression': '逻辑回归',
    'Random Forest': '随机森林',
    'Gradient Boosting': '梯度提升',
  },
  ja: {
    'Logistic Regression': 'ロジスティック回帰',
    'Random Forest': 'ランダムフォレスト',
    'Gradient Boosting': '勾配ブースティング',
  },
}

export function localizeChannelName(channel: string, lang: Lang): string {
  return CHANNEL_LOCALE[lang]?.[channel] || channel
}

export function localizeModelName(name: string, lang: Lang): string {
  return MODEL_NAME_LOCALE[lang]?.[name] || name
}

export function localizeFeatureName(feature: string, lang: Lang, fallback?: string): string {
  return ENGINE_LOCALE[lang].features[feature] || fallback || feature
}

export function localizeDefaultSegmentName(key: string, lang: Lang): string {
  return ENGINE_LOCALE[lang].segments[key] || key
}

export function localizeDriftRecommendation(driftReport: any, lang: Lang): string {
  const dict = ENGINE_LOCALE[lang]
  if (!driftReport) return dict.driftModerateFallback
  const status = driftReport.overall_status as string
  const topFeat = driftReport.features?.[0]
  if (status === 'stable') return dict.driftStable
  if (status === 'moderate') {
    if (topFeat) {
      return tpl(dict.driftModerateWithFeat, {
        feature: localizeFeatureName(topFeat.feature, lang, topFeat.label_en),
        train: topFeat.train_mean,
        current: topFeat.current_mean,
      })
    }
    return dict.driftModerateFallback
  }
  if (topFeat) {
    return tpl(dict.driftHighWithFeat, {
      feature: localizeFeatureName(topFeat.feature, lang, topFeat.label_en),
      train: topFeat.train_mean,
      current: topFeat.current_mean,
    })
  }
  return dict.driftHighFallback
}

export function localizeQualityWarning(warning: { en?: string; tr?: string }, qr: any, lang: Lang): string {
  const dict = ENGINE_LOCALE[lang].warnings
  const raw = warning?.en || ''
  if (raw.includes('missing customer IDs')) {
    const n = raw.match(/^(\d+)/)?.[1] || qr?.missing_customer_ids || '0'
    return tpl(dict.missingIds, { n })
  }
  if (raw.includes('invalid dates')) {
    const n = raw.match(/^(\d+)/)?.[1] || qr?.invalid_dates || '0'
    return tpl(dict.invalidDates, { n })
  }
  if (raw.includes('duplicate records')) {
    const n = raw.match(/^(\d+)/)?.[1] || qr?.duplicate_rows_removed || '0'
    return tpl(dict.duplicates, { n })
  }
  if (raw.includes('return/cancellation rows')) {
    const n = raw.match(/^(\d+)/)?.[1] || qr?.return_rows_detected || '0'
    const pct = raw.match(/\(([0-9.]+)%\)/)?.[1] || qr?.return_rate_pct || '0'
    return tpl(dict.returns, { n, pct })
  }
  if (raw.includes('Date range is')) {
    const days = raw.match(/(\d+)\s+days/)?.[1] || '0'
    return tpl(dict.dateRange, { days })
  }
  return lang === 'tr' ? warning.tr || raw : raw
}

export function localizeDriverReason(
  d: { feature: string; value: number; reason_en?: string; reason_tr?: string },
  lang: Lang
): string {
  const drv = ENGINE_LOCALE[lang].drivers
  const col = d.feature
  const v = Number(d.value ?? 0)
  if (col === 'recency_days') return tpl(drv.recency_days, { val: Math.round(v) })
  if (col === 'spend_trend_ratio') {
    if (v <= 0.05) return drv.spend_dormant
    if (v < 0.85) return tpl(drv.spend_drop, { pct: Math.round((1 - v) * 100) })
    return tpl(drv.spend_healthy, { val: v.toFixed(2) })
  }
  if (col === 'freq_trend_ratio') {
    if (v <= 0.05) return drv.freq_dormant
    if (v < 0.85) return tpl(drv.freq_slow, { val: v.toFixed(2) })
    return tpl(drv.freq_steady, { val: v.toFixed(2) })
  }
  if (col === 'return_rate') return tpl(drv.return_rate, { pct: (v * 100).toFixed(1) })
  if (col === 'frequency') return tpl(drv.frequency, { val: Math.round(v) })
  if (col === 'avg_days_between_orders') return tpl(drv.avg_days_between_orders, { val: Math.round(v) })
  if (col === 'recency_to_interval_ratio') return tpl(drv.recency_to_interval_ratio, { val: v.toFixed(1) })
  if (col === 'orders_per_month') return tpl(drv.orders_per_month, { val: v.toFixed(1) })
  if (col === 'monetary_total') return tpl(drv.monetary_total, { money: fmtCurrency(v) })
  if (col === 'category_diversity') return tpl(drv.category_diversity, { val: Math.round(v) })
  if (col === 'tenure_days') return tpl(drv.tenure_days, { val: Math.round(v) })
  if (col === 'avg_order_value') return tpl(drv.avg_order_value, { money: fmtCurrency(v) })
  if (col === 'max_single_order') return tpl(drv.max_single_order, { money: fmtCurrency(v) })
  return lang === 'tr' ? d.reason_tr || d.reason_en || '' : d.reason_en || ''
}

export function localizeRetentionOffer(customer: any, lang: Lang): {
  title: string
  channel: string
  message: string
} {
  const o = ENGINE_LOCALE[lang].offers
  const action = customer.recommended_action || {}
  const quadrant = action.quadrant || customer.priority_quadrant || 'low_priority'
  const discount = action.suggested_discount_pct ?? 0
  const name = customer.customer_name || ''
  const cat = customer.favorite_category || ''
  const recency = Math.round(Number(customer.recency_days ?? 0))
  const retRate = Number(customer.return_rate ?? 0)
  const clv = fmtCurrency(Number(customer.predicted_clv ?? 0))

  // Preserve custom LLM-generated copy if OpenAI generated it
  const isLlm = typeof action.source === 'string' && action.source.startsWith('llm:')
  const llmMsg = lang === 'tr' ? action.message_tr : action.message_en

  // For EN and TR, backend rule_engine already renders tone-aware, discount-capped localized copy
  if (lang === 'tr' && action.message_tr) {
    return {
      channel: localizeChannelName(action.channel || o.chPersonal, lang),
      title: action.title_tr || o.vipWinbackTitle,
      message: action.message_tr.replace(/\$[0-9,]+(?:\.\d+)?/g, clv),
    }
  }
  if (lang === 'en' && action.message_en) {
    return {
      channel: localizeChannelName(action.channel || o.chPersonal, lang),
      title: action.title_en || o.vipWinbackTitle,
      message: action.message_en.replace(/\$[0-9,]+(?:\.\d+)?/g, clv),
    }
  }

  if (quadrant === 'vip_rescue') {
    if (retRate >= 0.15) {
      return {
        channel: o.chPersonal,
        title: o.vipCareTitle,
        message: isLlm && llmMsg ? llmMsg : tpl(o.vipCareMsg, { name, cat, discount }),
      }
    }
    return {
      channel: o.chPersonal,
      title: tpl(o.vipWinbackTitle, { discount }),
      message: isLlm && llmMsg ? llmMsg : tpl(o.vipWinbackMsg, { name, cat, recency, clv, discount }),
    }
  }
  if (quadrant === 'automated_winback') {
    return {
      channel: o.chAutomated,
      title: tpl(o.autoWinbackTitle, { discount }),
      message: isLlm && llmMsg ? llmMsg : tpl(o.autoWinbackMsg, { name, cat, discount }),
    }
  }
  if (quadrant === 'loyalty_reward') {
    return {
      channel: o.chLoyalty,
      title: o.loyaltyTitle,
      message: isLlm && llmMsg ? llmMsg : tpl(o.loyaltyMsg, { name, cat }),
    }
  }
  return {
    channel: o.chNewsletter,
    title: o.organicTitle,
    message: isLlm && llmMsg ? llmMsg : tpl(o.organicMsg, { name, cat }),
  }
}
