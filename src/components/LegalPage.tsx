import { ArrowLeft, ExternalLink, FileText, Mail, ShieldCheck } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type { Language } from '../i18n/translations';
import type { AppRoute } from '../utils/routing';

interface LegalPageProps {
  page: 'privacy' | 'terms';
  onNavigateRoute: (route: AppRoute) => void;
}

interface LegalSection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

const CONTACT_EMAIL = 'mustaphasoufisme@gmail.com';

function getCurrentSiteOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://marocseo.vercel.app';
}

function buildPrivacySections(siteUrl: string, lang: Language): LegalSection[] {
  if (lang === 'ar') {
    return [
      {
        id: 'editeur',
        number: '01.',
        title: 'هوية الخدمة ونطاق السياسة',
        paragraphs: [
          `توضح سياسة الخصوصية هذه كيفية تعامل MarocSEO Audit (المتاح على العنوان ${siteUrl}) مع البيانات وحمايتها عند استخدام أداة فحص SEO و PageSpeed Insights و Google Search Console المخصصة للمتاجر الإلكترونية.`,
          `باستخدامك لـ MarocSEO Audit فإنك توافق على الممارسات الموضحة في هذه الصفحة. لأي استفسار يتعلق ببياناتك الشخصية يمكنك التواصل معنا مباشرة عبر البريد الإلكتروني ${CONTACT_EMAIL}.`,
        ],
      },
      {
        id: 'donnees-traitees',
        number: '02.',
        title: 'البيانات المعالجة أثناء الفحص',
        paragraphs: [
          `صُمم MarocSEO Audit وفق مبدأ التقليل الصارم للبيانات. نعالج فقط المعلومات الضرورية لتنفيذ عملية الفحص:`,
        ],
        bullets: [
          `رابط الموقع العام المُدخل للفحص: يُرسل إلى خادم الفحص الآمن لقراءة بنية HTML العامة (وسوم Title و Meta Description والبيانات المهيكلة Schema.org/Product مع العملة MAD/ISO والتوفر ووسوم lang/hreflang والصور) وإلى واجهة Google PageSpeed Insights الرسمية.`,
          `بيانات Google Search Console (اختيارية): تُقرأ فقط إذا نقرت على « ربط Google Search Console » ومنحت موافقتك عبر Google OAuth 2.0 بصلاحية القراءة فقط (https://www.googleapis.com/auth/webmasters.readonly).`,
          `نطاق بيانات Google المقروءة: قائمة مواقعك الموثقة في Search Console ومؤشرات البحث لآخر 28 يوماً (الكلمات المفتاحية، النقرات، مرات الظهور، متوسط CTR ومتوسط الترتيب).`,
        ],
      },
      {
        id: 'google-api-policy',
        number: '03.',
        title: 'استخدام بيانات واجهات Google API (سياسة الاستخدام المحدود)',
        paragraphs: [
          `يلتزم MarocSEO Audit بشكل صارم بسياسة بيانات المستخدم لخدمات Google API (Google API Services User Data Policy)، بما في ذلك متطلبات الاستخدام المحدود (Limited Use).`,
          `وبشكل خاص، فيما يتعلق ببيانات Google Search Console الخاصة بك:`,
        ],
        bullets: [
          `تُستخدم حصرياً لعرض مؤشرات أداء SEO في لوحة التحكم وتصدير تقرير PDF محلياً في متصفحك عند الطلب.`,
          `لا يتم بيعها أو تأجيرها أو مشاركتها إطلاقاً مع أي طرف ثالث لأغراض إعلانية أو تجارية.`,
          `لا تُستخدم لتدريب نماذج الذكاء الاصطناعي أو التعلم الآلي.`,
          `لا يُجرى أي تعديل على حسابك في Google Search Console (الوصول مقيد بالقراءة فقط).`,
        ],
      },
      {
        id: 'stockage-securite',
        number: '04.',
        title: 'التخزين والحفظ والأمان',
        paragraphs: [
          `يُحفظ رمز الوصول Google OAuth (access_token) حصرياً في الذاكرة المؤقتة (RAM) لتبويب المتصفح خلال الجلسة الحالية، ولا يُخزن في قاعدة بيانات على خوادمنا.`,
          `بمجرد النقر على « قطع الاتصال » أو إغلاق المتصفح، تُمسح جلسة Google Search Console فوراً ويُبطل رمز الوصول.`,
          `جميع الاتصالات بين متصفحك وخوادمنا وخدمات Google مشفرة بالكامل عبر بروتوكول HTTPS (TLS).`,
        ],
      },
      {
        id: 'cookies-journaux',
        number: '05.',
        title: 'ملفات الارتباط والسجلات التقنية',
        paragraphs: [
          `لا يستخدم MarocSEO Audit أي ملفات ارتباط إعلانية أو أدوات تتبع سلوكي خارجية. يُستخدم التخزين المحلي (localStorage) فقط لحفظ تفضيل اللغة وسجل تقييمات SEO وحالة ترخيص Pro محلياً على جهازك.`,
        ],
      },
      {
        id: 'droits-revocation',
        number: '06.',
        title: 'إلغاء الصلاحية وحقوق المستخدمين',
        paragraphs: [
          `يحق لك الوصول إلى بياناتك وتصحيحها وحذفها، كما يمكنك إلغاء صلاحية MarocSEO Audit للوصول إلى حساب Google في أي وقت:`,
        ],
        bullets: [
          `بالنقر على زر « قطع الاتصال » مباشرة من شريط التنقل العلوي.`,
          `بإزالة الصلاحية من إعدادات حسابك على Google عبر: https://myaccount.google.com/permissions.`,
          `بالتواصل معنا عبر ${CONTACT_EMAIL} لأي طلب يتعلق بالخصوصية.`,
        ],
      },
      {
        id: 'modifications-privacy',
        number: '07.',
        title: 'تحديثات سياسة الخصوصية',
        paragraphs: [
          `قد نقوم بتحديث هذه السياسة لمواكبة التطورات التقنية أو التنظيمية أو متطلبات Google API. يشير تاريخ آخر تحديث في أعلى الصفحة إلى النسخة السارية حالياً.`,
        ],
      },
    ];
  }

  return [
    {
      id: 'editeur',
      number: '01.',
      title: 'Identité du service et portée',
      paragraphs: [
        `La présente Politique de confidentialité explique comment MarocSEO Audit (accessible à l'adresse ${siteUrl}) collecte, utilise et protège les informations lors de l'utilisation de notre outil d'audit SEO, PageSpeed Insights et Google Search Console dédié aux boutiques e-commerce.`,
        `En utilisant MarocSEO Audit, vous acceptez les pratiques décrites sur cette page. Pour toute question relative à vos données personnelles, vous pouvez nous contacter directement à l'adresse ${CONTACT_EMAIL}.`,
      ],
    },
    {
      id: 'donnees-traitees',
      number: '02.',
      title: 'Données traitées lors des audits',
      paragraphs: [
        `MarocSEO Audit est conçu selon un principe de minimisation stricte des données. Nous traitons uniquement les informations nécessaires à l'exécution de votre audit :`,
      ],
      bullets: [
        `URL publique soumise pour l'analyse : transmise à notre relais serveur sécurisé pour inspecter le code HTML public (balises title, meta description, données structurées Schema.org/Product avec devise MAD/ISO et stock, balises lang/hreflang, images) ainsi qu'à l'API officielle Google PageSpeed Insights.`,
        `Données Google Search Console (optionnelles) : uniquement si vous cliquez sur « Connecter Google Search Console » et accordez votre consentement via Google OAuth 2.0 avec la permission en lecture seule (https://www.googleapis.com/auth/webmasters.readonly).`,
        `Portée exacte des données Google lues : la liste de vos propriétés Search Console vérifiées ainsi que les indicateurs de recherche des 28 derniers jours (mots-clés, clics, impressions, CTR moyen et position moyenne).`,
      ],
    },
    {
      id: 'google-api-policy',
      number: '03.',
      title: 'Utilisation des données Google API (Google Limited Use)',
      paragraphs: [
        `L'utilisation et le transfert par MarocSEO Audit des informations reçues des API Google respectent strictement la Politique relative aux données utilisateur des services d'API Google (Google API Services User Data Policy), y compris les exigences d'Utilisation limitée (Limited Use).`,
        `Plus précisément, concernant vos données Google Search Console :`,
      ],
      bullets: [
        `Elles servent exclusivement à afficher vos indicateurs de performance SEO dans votre tableau de bord et, si vous cliquez sur « Télécharger le rapport PDF », à générer le rapport directement dans votre navigateur.`,
        `Elles ne sont jamais vendues, louées, ni partagées avec des tiers à des fins publicitaires, commerciales ou de courtage de données.`,
        `Elles ne sont pas utilisées pour entraîner des modèles d'intelligence artificielle ou d'apprentissage automatique.`,
        `Aucune modification n'est jamais apportée à votre compte Google Search Console (accès strictement limité à la lecture seule).`,
      ],
    },
    {
      id: 'stockage-securite',
      number: '04.',
      title: 'Stockage, conservation et sécurité',
      paragraphs: [
        `Votre jeton d'accès Google OAuth (access_token) est conservé exclusivement dans la mémoire temporaire (RAM) de votre onglet de navigateur pendant la session en cours. Il n'est ni écrit dans le stockage local (localStorage), ni envoyé ou stocké dans une base de données sur nos serveurs.`,
        `Dès que vous cliquez sur « Déconnecter » ou fermez votre onglet, la session Google Search Console est immédiatement effacée et le jeton révoqué côté client.`,
        `Toutes les communications entre votre navigateur, nos routes serveur sécurisées et les services Google sont chiffrées via HTTPS (TLS). Les clés techniques côté serveur (comme la clé API PageSpeed) ne sont jamais exposées au navigateur.`,
      ],
    },
    {
      id: 'cookies-journaux',
      number: '05.',
      title: 'Cookies et journaux techniques',
      paragraphs: [
        `MarocSEO Audit n'utilise aucun cookie publicitaire ni outil de suivi comportemental tiers. Des journaux techniques standard d'hébergement (adresse IP anonymisée ou horodatage de requête) peuvent être traités temporairement par l'infrastructure d'hébergement afin d'assurer la sécurité, prévenir les abus et limiter le débit des requêtes.`,
      ],
    },
    {
      id: 'droits-revocation',
      number: '06.',
      title: 'Révocation de l’accès et droits des utilisateurs',
      paragraphs: [
        `Conformément aux principes internationaux de protection des données personnelles et au RGPD, vous disposez d'un droit d'accès, de rectification, d'opposition et de suppression de vos données.`,
        `Vous pouvez révoquer l'accès de MarocSEO Audit à votre compte Google à tout moment :`,
      ],
      bullets: [
        `En cliquant sur le bouton « Déconnecter » directement dans l'en-tête de MarocSEO Audit.`,
        `En supprimant l'autorisation depuis votre compte Google : https://myaccount.google.com/permissions.`,
        `En nous écrivant à ${CONTACT_EMAIL} pour toute demande liée à la confidentialité.`,
      ],
    },
    {
      id: 'modifications-privacy',
      number: '07.',
      title: 'Mises à jour de cette politique',
      paragraphs: [
        `Nous pouvons mettre à jour la présente Politique de confidentialité afin de refléter les évolutions techniques, réglementaires ou les exigences des API Google. La date de dernière mise à jour affichée en haut de cette page indique la version actuellement en vigueur.`,
      ],
    },
  ];
}

function buildTermsSections(siteUrl: string, lang: Language): LegalSection[] {
  if (lang === 'ar') {
    return [
      {
        id: 'acceptation',
        number: '01.',
        title: 'موضوع الخدمة وقبول الشروط',
        paragraphs: [
          `تنظم شروط الاستخدام هذه الوصول إلى تطبيق الويب MarocSEO Audit واستخدامه عبر العنوان ${siteUrl}.`,
          `عند دخولك إلى المنصة أو تشغيل فحص SEO أو ربط حساب Google Search Console، فإنك توافق على هذه الشروط بالكامل.`,
        ],
      },
      {
        id: 'description-service',
        number: '02.',
        title: 'وصف الخدمة',
        paragraphs: [
          `يوفر MarocSEO Audit لوحة تحكم احترافية لتحليل SEO وسرعة الأداء للمتاجر الإلكترونية، وتشمل:`,
        ],
        bullets: [
          `التحليل التقني لكود HTML للصفحات العامة (وسوم Title و Meta Description وبيانات Schema.org/Product مع العملة MAD/ISO والتوفر، ووسوم hreflang، و HTTPS، وسمات ALT للصور).`,
          `قياس السرعة ومؤشرات Core Web Vitals (LCP و CLS و INP) على الهاتف 4G والحاسوب عبر Google PageSpeed Insights.`,
          `عرض إحصائيات آخر 28 يوماً للقراءة فقط من Google Search Console بعد التفويض الصريح عبر OAuth 2.0.`,
          `تصدير تقرير فحص منظم بصيغة PDF محلياً.`,
        ],
      },
      {
        id: 'utilisation-autorisee',
        number: '03.',
        title: 'الاستخدام السليم والتزامات المستخدم',
        paragraphs: [
          `تلتزم باستخدام MarocSEO Audit بشكل مسؤول ومتوافق مع القوانين المعمول بها، ويُمنع بشكل خاص:`,
        ],
        bullets: [
          `إدخال روابط خاصة أو محلية أو مواقع لا تملك صلاحية تحليلها.`,
          `محاولة تجاوز آليات الأمان أو حدود الطلبات أو إثقال خادم الفحص عمداً.`,
          `استخدام الخدمة لأغراض الاستخراج الآلي المكثف (scraping) أو الإضرار بحقوق الغير.`,
        ],
      },
      {
        id: 'services-tiers',
        number: '04.',
        title: 'تكاملات Google والخدمات الخارجية',
        paragraphs: [
          `تعتمد مزايا PageSpeed Insights و Google Search Console على واجهات Google الرسمية. يبقى ربط حساب Search Console اختيارياً بالكامل وبصلاحية القراءة فقط.`,
          `قد تستخدم بعض المتاجر جدران حماية (WAF) تمنع قراءة HTML عن بُعد؛ وفي هذه الحالة يعرض التطبيق تنبيهاً واضحاً مع بقاء تحليلات السرعة و Search Console متاحة.`,
        ],
      },
      {
        id: 'propriete-intellectuelle',
        number: '05.',
        title: 'الملكية الفكرية',
        paragraphs: [
          `الواجهة والبرمجيات والعلامة MarocSEO Audit محمية بحقوق الملكية الفكرية. يمكنك استخدام تقارير PDF المُصدرة من فحوصاتك بحرية لمتجرك أو فريقك أو عملائك.`,
        ],
      },
      {
        id: 'responsabilite',
        number: '06.',
        title: 'حدود المسؤولية والتوفر',
        paragraphs: [
          `يُقدّم MarocSEO Audit « كما هو » وحسب التوفر. تهدف التقييمات والتوصيات إلى المساعدة التقنية في اتخاذ القرار ولا تُشكّل ضماناً للترتيب في نتائج Google أو لحجم المبيعات.`,
        ],
      },
      {
        id: 'droit-applicable',
        number: '07.',
        title: 'التعديلات والتواصل',
        paragraphs: [
          `نحتفظ بحق تعديل هذه الشروط لمواكبة تطور الخدمة. لأي سؤال أو طلب، يمكنك مراسلتنا عبر البريد الإلكتروني ${CONTACT_EMAIL}.`,
        ],
      },
    ];
  }

  return [
    {
      id: 'acceptation',
      number: '01.',
      title: 'Objet et acceptation des conditions',
      paragraphs: [
        `Les présentes Conditions d'utilisation régissent l'accès et l'utilisation de l'application web MarocSEO Audit, accessible à l'adresse ${siteUrl}.`,
        `En accédant à la plateforme, en lançant un audit SEO ou en connectant un compte Google Search Console, vous acceptez sans réserve les présentes conditions. Si vous n'acceptez pas ces termes, veuillez ne pas utiliser le service.`,
      ],
    },
    {
      id: 'description-service',
      number: '02.',
      title: 'Description du service',
      paragraphs: [
        `MarocSEO Audit met à disposition un tableau de bord d'analyse SEO pensé pour les boutiques e-commerce. Le service comprend notamment :`,
      ],
      bullets: [
        `L'analyse technique HTML de pages publiques (balises Title et Meta Description, données structurées Schema.org/Product avec devise MAD/ISO et stock, ciblage linguistique hreflang FR/AR, HTTPS, attributs alt des images).`,
        `L'évaluation de la vitesse et des Core Web Vitals (LCP, CLS, INP) sur mobile 4G et ordinateur via l'API Google PageSpeed Insights.`,
        `L'affichage en lecture seule des performances des 28 derniers jours issues de Google Search Console après autorisation OAuth explicite de l'utilisateur.`,
        `L'export local d'un rapport d'audit au format PDF.`,
      ],
    },
    {
      id: 'utilisation-autorisee',
      number: '03.',
      title: 'Utilisation loyale et obligations de l’utilisateur',
      paragraphs: [
        `Vous vous engagez à utiliser MarocSEO Audit de manière responsable et conforme aux lois en vigueur. Il est strictement interdit de :`,
      ],
      bullets: [
        `Soumettre des URLs privées, locales, internes ou des sites que vous n'êtes pas autorisé à analyser.`,
        `Tenter de contourner les mécanismes de sécurité, les limites de requêtes (rate limiting) ou de surcharger volontairement le relais serveur.`,
        `Utiliser le service à des fins d'extraction automatisée massive (scraping abusif) ou d'atteinte aux droits de tiers.`,
      ],
    },
    {
      id: 'services-tiers',
      number: '04.',
      title: 'Intégrations Google et services tiers',
      paragraphs: [
        `Les fonctionnalités PageSpeed Insights et Google Search Console reposent sur les API officielles de Google. Votre connexion à Google Search Console est entièrement facultative, s'effectue en lecture seule et reste soumise aux Conditions d'utilisation de Google.`,
        `Certains sites cibles utilisent des pare-feux applicatifs (WAF) ou des protections anti-bot susceptibles de bloquer la lecture HTML distante. Dans ce cas, MarocSEO Audit affiche un avertissement clair sans perturber les autres modules d'analyse.`,
      ],
    },
    {
      id: 'propriete-intellectuelle',
      number: '05.',
      title: 'Propriété intellectuelle',
      paragraphs: [
        `L'interface, l'architecture logicielle, les textes et la marque MarocSEO Audit sont protégés par le droit de la propriété intellectuelle. Toute reproduction ou redistribution non autorisée de la plateforme est interdite.`,
        `Les rapports PDF générés à partir de vos propres audits restent librement utilisables pour votre activité e-commerce, vos équipes internes ou vos clients.`,
      ],
    },
    {
      id: 'responsabilite',
      number: '06.',
      title: 'Limitation de responsabilité et disponibilité',
      paragraphs: [
        `MarocSEO Audit est fourni « en l'état » et selon disponibilité. Les scores SEO, recommandations techniques et indicateurs de performance ont une vocation informative et d'aide à la décision : ils ne constituent pas une garantie de positionnement dans Google ni une garantie de chiffre d'affaires.`,
        `L'éditeur ne saurait être tenu responsable des dommages indirects, pertes d'exploitation, indisponibilités temporaires des API tierces ou erreurs d'interprétation liées aux modifications que vous appliquez sur votre boutique.`,
      ],
    },
    {
      id: 'droit-applicable',
      number: '07.',
      title: 'Modification des conditions, droit applicable et contact',
      paragraphs: [
        `Nous nous réservons le droit d'adapter les présentes Conditions d'utilisation à tout moment afin de suivre l'évolution du service. Les conditions applicables sont celles en vigueur à la date de votre utilisation.`,
        `Les présentes conditions sont régies par le droit applicable au lieu d'établissement de l'éditeur, sans préjudice des dispositions impératives applicables aux consommateurs. Pour toute question ou réclamation, veuillez nous contacter par e-mail à ${CONTACT_EMAIL}.`,
      ],
    },
  ];
}

export function LegalPage({ page, onNavigateRoute }: LegalPageProps) {
  const { lang, t } = useLanguage();
  const isPrivacy = page === 'privacy';
  const siteUrl = getCurrentSiteOrigin();
  const sections = isPrivacy
    ? buildPrivacySections(siteUrl, lang)
    : buildTermsSections(siteUrl, lang);

  const handleRouteClick =
    (target: AppRoute) => (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      e.preventDefault();
      onNavigateRoute(target);
    };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Top breadcrumb / back navigation */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <a
          href="/"
          onClick={handleRouteClick('home')}
          className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700"
        >
          <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
          <span>{t.legal.backToAudit}</span>
        </a>

        <nav
          aria-label={t.legal.navAria}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1"
        >
          <a
            href="/privacy"
            onClick={handleRouteClick('privacy')}
            aria-current={isPrivacy ? 'page' : undefined}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
              isPrivacy
                ? 'bg-slate-950 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.legal.privacyTab}</span>
          </a>
          <a
            href="/terms"
            onClick={handleRouteClick('terms')}
            aria-current={!isPrivacy ? 'page' : undefined}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
              !isPrivacy
                ? 'bg-slate-950 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.legal.termsTab}</span>
          </a>
        </nav>
      </div>

      {/* Main Legal Document Card (Single-Elevation Surface) */}
      <article className="overflow-hidden rounded-xl border border-slate-200 bg-white text-start">
        {/* Document Header */}
        <header className="border-b border-slate-200 px-6 py-8 sm:px-10 sm:py-10">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
            <span dir="ltr" className="inline-block">
              {t.footer.brand}
            </span>
            <span aria-hidden="true">·</span>
            <span dir="ltr" className="inline-block font-mono text-slate-700">
              {isPrivacy ? '/privacy' : '/terms'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {t.legal.updatedPrefix} {t.legal.updatedDate}
            </span>
          </div>

          <h1
            className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            {isPrivacy ? t.legal.privacyTitle : t.legal.termsTitle}
          </h1>

          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            {isPrivacy ? t.legal.privacySubtitle : t.legal.termsSubtitle}
          </p>

          {/* Key commitments summary strip */}
          <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-6 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-slate-500">
                {t.legal.metaOauthLabel}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {isPrivacy ? t.legal.metaOauthPrivacy : t.legal.metaOauthTerms}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                {t.legal.metaStorageLabel}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {isPrivacy ? t.legal.metaStoragePrivacy : t.legal.metaStorageTerms}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                {t.legal.metaContactLabel}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  dir="ltr"
                  className="inline-block text-emerald-800 underline decoration-emerald-700/40 underline-offset-4 hover:text-emerald-950"
                >
                  {CONTACT_EMAIL}
                </a>
              </dd>
            </div>
          </dl>
        </header>

        {/* Quick Table of Contents */}
        <div className="border-b border-slate-100 bg-slate-50/70 px-6 py-5 sm:px-10">
          <p className="text-xs font-semibold text-slate-500">{t.legal.tocHeading}</p>
          <ol className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="inline-flex items-baseline gap-2 text-slate-700 transition-colors hover:text-emerald-800 hover:underline underline-offset-4"
                >
                  <span
                    dir="ltr"
                    className="font-mono text-xs text-slate-400 tabular-nums"
                  >
                    {section.number}
                  </span>
                  <span>{section.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </div>

        {/* Document Body */}
        <div className="divide-y divide-slate-100 px-6 sm:px-10">
          {sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-24 py-7 sm:py-8"
            >
              <h2 className="font-display text-lg font-bold tracking-tight text-slate-950 sm:text-xl">
                <span
                  dir="ltr"
                  className="me-2 inline-block font-mono text-sm font-semibold text-emerald-700 tabular-nums"
                >
                  {section.number}
                </span>
                {section.title}
              </h2>

              <div className="mt-3 max-w-3xl space-y-3 text-sm leading-7 text-slate-700 sm:text-[15px]">
                {section.paragraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>

              {section.bullets && section.bullets.length > 0 && (
                <ul className="mt-4 max-w-3xl list-disc space-y-2 ps-5 text-sm leading-7 text-slate-700 marker:text-emerald-700 sm:text-[15px]">
                  {section.bullets.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        {/* Footer action bar inside legal document */}
        <div className="flex flex-col gap-4 border-t border-slate-200 bg-slate-50/70 px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-10">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="inline-flex items-center gap-2 font-medium text-slate-900 transition-colors hover:text-emerald-800"
            >
              <Mail className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span dir="ltr">{CONTACT_EMAIL}</span>
            </a>
            {isPrivacy && (
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 underline underline-offset-4 hover:text-slate-950"
              >
                <span dir="ltr">Google API User Data Policy</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            )}
          </div>

          <a
            href={isPrivacy ? '/terms' : '/privacy'}
            onClick={handleRouteClick(isPrivacy ? 'terms' : 'privacy')}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            {isPrivacy ? t.legal.readTerms : t.legal.readPrivacy}
          </a>
        </div>
      </article>
    </div>
  );
}
