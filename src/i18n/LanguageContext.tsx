import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  applyDocumentLanguage,
  getDirectionForLanguage,
  type Language,
  loadStoredLanguage,
  saveStoredLanguage,
  type TextDirection,
  type TranslationDictionary,
  translations,
} from './translations';

interface LanguageContextValue {
  lang: Language;
  dir: TextDirection;
  isRtl: boolean;
  t: TranslationDictionary;
  setLanguage: (next: Language) => void;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => loadStoredLanguage());

  useEffect(() => {
    applyDocumentLanguage(lang);
    saveStoredLanguage(lang);
  }, [lang]);

  const setLanguage = useCallback((next: Language) => {
    setLangState(next);
  }, []);

  const toggleLanguage = useCallback(() => {
    setLangState((prev) => (prev === 'fr' ? 'ar' : 'fr'));
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      dir: getDirectionForLanguage(lang),
      isRtl: lang === 'ar',
      t: translations[lang],
      setLanguage,
      toggleLanguage,
    }),
    [lang, setLanguage, toggleLanguage],
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
